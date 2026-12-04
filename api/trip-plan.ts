import { sharedRateLimited } from './_lib/shared-rate-limit.mjs';
import { readJsonRequest, requestErrorResponse, createLimiter } from './_lib/request-security.mjs';
import { readOrigin, originLabel, origins, type Origin } from '../src/utils/sage/tripOrigins.js';
import { getFamilyTripFacts, formatFamilyTripFacts } from '../src/data/familyTripFacts.js';
import { GoogleGenAI } from '@google/genai';
import { parsePlan, tripPlanSchema } from './_lib/trip-plan-output.mjs';
import { tripPlanFailureDetails } from './_lib/trip-plan-diagnostics.mjs';
import { applyWeatherBackup } from '../src/utils/sage/weatherBackup.js';
import { getArizonaWeather } from './_lib/nws-weather.mjs';

const limited = createLimiter(8, 60_000);

type TripPlanRequest = {
  origin: Origin;
  destination: string;
  group: string;
  activity: string;
  length: string;
  season: string;
  kidAgeGroup: string;
  wantsShade: boolean;
  needsBathrooms: boolean;
  needsStrollerAccess: boolean;
  prefersEasyWalking: boolean;
  maxDriveMinutes: number;
  outingDate: string;
  dietaryNeeds: string[];
};

function cleanString(value: unknown, maxLength = 120): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned && cleaned.length <= maxLength ? cleaned : null;
}

function parseRequest(value: unknown): TripPlanRequest | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  const destination = cleanString(body.destination, 100);
  const group = cleanString(body.group, 60);
  const activity = cleanString(body.activity, 40);
  const length = cleanString(body.length, 40);
  const season = cleanString(body.season, 30);
  const kidAgeGroup = cleanString(body.kidAgeGroup, 40);
  const maxDriveMinutes = Number(body.maxDriveMinutes);
  const outingDate = cleanString(body.outingDate, 10);
  const allowedDietaryNeeds = new Set(['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'nut-allergy']);
  const dietaryNeeds = Array.isArray(body.dietaryNeeds) && body.dietaryNeeds.length <= 5 && body.dietaryNeeds.every(item => typeof item === 'string' && allowedDietaryNeeds.has(item))
    ? [...new Set(body.dietaryNeeds as string[])]
    : body.dietaryNeeds === undefined ? [] : null;
  const dateParts = outingDate?.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  const validDate = dateParts && new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))).toISOString().slice(0, 10) === outingDate;
  if (body.origin !== undefined && !origins.some(option => option.value === body.origin)) return null;

  if (
    !destination ||
    !group ||
    !activity ||
    !length ||
    !season ||
    !kidAgeGroup ||
    !validDate ||
    dietaryNeeds === null ||
    !Number.isFinite(maxDriveMinutes) ||
    maxDriveMinutes < 15 ||
    maxDriveMinutes > 600
  ) {
    return null;
  }

  return {
    destination,
    origin: readOrigin(body.origin),
    group,
    activity,
    length,
    season,
    kidAgeGroup,
    wantsShade: body.wantsShade === true,
    needsBathrooms: body.needsBathrooms === true,
    needsStrollerAccess: body.needsStrollerAccess === true,
    prefersEasyWalking: body.prefersEasyWalking === true,
    maxDriveMinutes,
    outingDate: outingDate!,
    dietaryNeeds: dietaryNeeds!,
  };
}

export async function GET() {
  return Response.json({ error: 'Method not allowed' }, { status: 405 });
}

export async function POST(req: Request) {
  let body;
  try { body = await readJsonRequest(req, 10000); }
  catch (error) { return requestErrorResponse(error); }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  try {
    if (await sharedRateLimited('trip-plan', ip, 8, 60_000, limited)) return Response.json({error: 'Too many requests. Please try again shortly.'}, {status: 429, headers: {'Retry-After':'60','Cache-Control':'no-store'}});
  } catch {
    return Response.json({error: 'Service temporarily unavailable. Please try again shortly.'}, {status: 503, headers: {'Retry-After':'30','Cache-Control':'no-store'}});
  }

  const request = parseRequest(body);
  if (!request) {
    return Response.json({ error: 'Please provide a valid Arizona trip request.' }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('Structured trip planning failed', tripPlanFailureDetails('configuration'));
    return Response.json({ error: 'Trip planning is not configured.' }, { status: 500 });
  }

  let stage = 'provider';
  let providerResponse;
  try {
    const weather = await getArizonaWeather(request.destination, request.outingDate);
    const destinationFacts = getFamilyTripFacts(request.destination);
    const factContext = destinationFacts ? formatFamilyTripFacts(destinationFacts) : 'No reviewed destination snapshot is available.';
    const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 25_000 } });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      config: {
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
        responseSchema: tripPlanSchema,
        systemInstruction: `You are Sage, a careful Arizona family trip planner. Return only JSON matching the requested shape. Keep titles and place names short; use one or two concise sentences per descriptive field. Retain essential safety and uncertainty notes. Recommend one real, well-known outdoor anchor appropriate to the request. When prefersEasyWalking is true, favor a short, gentle walk and an early turnaround. Flag any unverified grade, distance, or surface. Never invent operating hours, fees, restroom availability, shade, drive times, restaurant details, or coordinates. Qualify anything that may change and tell the traveler to verify current conditions. Drive time is an estimate from ${originLabel(request.origin)}, the requested starting area, not live navigation. Never substitute Phoenix for another requested starting area. Food recommendations should be practical and kid-friendly, but avoid claiming current opening status. Arizona plans must address heat, hydration, weather, seasonal access, and a realistic backup. Use the supplied reviewed destination snapshot for factual constraints. Use the live weather conditions provided below as current forecast context; when an active alert is listed, prominently caution the traveler and recommend the safer backup. If forecast high is over 95°F and the group includes toddlers or young children, recommend the backup over exposed outdoor activity. Never claim food is allergy-safe: for allergies, tell the traveler to contact the venue directly about ingredients and cross-contact. Preserve its uncertainty and review date. Do not recommend facilities listed closed, assume a reopening, or replace unknown facts with guesses. If the group needs a facility or access the snapshot cannot support, recommend an alternative plan. The snapshot is not a live conditions feed.`,
      },
      contents: `Create a practical trip plan for this request:\n${JSON.stringify(request)}\n\nLive National Weather Service area forecast (may be unavailable; do not invent missing conditions):\n${JSON.stringify(weather)}\n\nReviewed destination snapshot:\n${factContext}\n\nReturn this exact JSON shape with no markdown:\n{"title":"","summary":"","outdoorAnchor":{"name":"","description":"","coordinates":{"latitude":0,"longitude":0}},"driveFromOrigin":"","foodStop":{"name":"","description":""},"facilities":{"restrooms":"","shade":""},"backupPlan":"","cautions":[""],"verificationNote":""}`,
    });

    providerResponse = response;
    stage = 'empty_response';
    const text = response.text;
    if (!text?.trim()) throw new Error('Empty trip plan');
    stage = 'json';
    const parsed = JSON.parse(text);
    stage = 'validation';
    const plan = parsePlan(parsed);
    if (!plan) throw new Error('Gemini returned an invalid trip plan');

    return Response.json(
      { plan: { ...applyWeatherBackup(plan), conditions: weather, outingDate: request.outingDate, dietaryNeeds: request.dietaryNeeds, ...(request.origin === 'phoenix' ? { driveFromPhoenix: plan.driveFromOrigin } : {}) } },
      { headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } }
    );
  } catch (error) {
    console.error('Structured trip planning failed', tripPlanFailureDetails(stage, error, providerResponse));
    return Response.json(
      { error: 'Sage could not personalize this plan right now. Your local starter plan is still available.' },
      { status: 502 }
    );
  }
}

