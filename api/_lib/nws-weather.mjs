const points = [
  { label: 'Phoenix metro', aliases: ['phoenix', 'tempe', 'scottsdale', 'avondale', 'goodyear', 'papago', 'estrella', 'white tank', 'lake pleasant'], lat: 33.4484, lon: -112.0740 },
  { label: 'Sedona / Verde Valley', aliases: ['sedona', 'cottonwood', 'red rock', 'oak creek', 'wet beaver', 'bell rock'], lat: 34.8697, lon: -111.7610 },
  { label: 'Flagstaff', aliases: ['flagstaff', 'oak creek canyon', 'san francisco peaks'], lat: 35.1983, lon: -111.6513 },
  { label: 'Payson / Rim Country', aliases: ['payson', 'mogollon rim', 'woods canyon', 'pine', 'strawberry'], lat: 34.2309, lon: -111.3251 },
  { label: 'Grand Canyon South Rim', aliases: ['grand canyon', 'south rim'], lat: 36.0544, lon: -112.1401 },
  { label: 'Prescott', aliases: ['prescott', 'watson lake'], lat: 34.5400, lon: -112.4685 },
  { label: 'Tucson', aliases: ['tucson', 'saguaro'], lat: 32.2226, lon: -110.9747 },
  { label: 'Pinetop-Lakeside', aliases: ['pinetop', 'lakeside', 'big lake', 'eagar', 'springerville'], lat: 34.1425, lon: -109.9604 },
  { label: 'Bisbee', aliases: ['bisbee', 'tombstone'], lat: 31.4482, lon: -109.9284 },
  { label: 'Wickenburg', aliases: ['wickenburg'], lat: 33.9686, lon: -112.7296 },
];

function arizonaToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Phoenix',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function findPoint(destination) {
  const normalized = String(destination || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return points
    .flatMap(point => point.aliases.map(alias => ({ point, alias })))
    .sort((a, b) => b.alias.length - a.alias.length)
    .find(item => normalized.includes(item.alias))?.point;
}

function unavailable(date, location, message, sourceUrl = 'https://www.weather.gov/') {
  return {
    status: 'unavailable',
    date,
    location: location || null,
    summary: null,
    highF: null,
    lowF: null,
    precipitationChance: null,
    alerts: [],
    message,
    sourceUrl,
  };
}

async function getJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/geo+json',
      'User-Agent': 'HealthAndTravelsSage/1.0 (https://healthandtravels.com)',
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error('NWS request failed');
  return response.json();
}

export async function getArizonaWeather(destination, requestedDate) {
  const date = requestedDate || arizonaToday();
  const point = findPoint(destination);
  if (!point) {
    return unavailable(date, null, 'A live forecast is not connected for this destination yet. Check official weather and alerts before leaving.');
  }

  const sourceUrl = 'https://forecast.weather.gov/MapClick.php?lat=' + point.lat + '&lon=' + point.lon;
  try {
    const pointData = await getJson('https://api.weather.gov/points/' + point.lat + ',' + point.lon);
    const hourlyUrl = pointData?.properties?.forecastHourly;
    if (typeof hourlyUrl !== 'string' || !hourlyUrl.startsWith('https://api.weather.gov/')) {
      return unavailable(date, point.label, 'The National Weather Service did not return an hourly forecast for this area yet.', sourceUrl);
    }

    const [forecast, alertData] = await Promise.all([
      getJson(hourlyUrl),
      getJson('https://api.weather.gov/alerts/active?point=' + point.lat + ',' + point.lon).catch(() => null),
    ]);
    const periods = Array.isArray(forecast?.properties?.periods) ? forecast.properties.periods : [];
    const dayPeriods = periods.filter(period => typeof period?.startTime === 'string' && period.startTime.slice(0, 10) === date);
    if (!dayPeriods.length) {
      return unavailable(date, point.label, 'A forecast for this date is not available yet. Check again closer to your outing and verify conditions before leaving.', sourceUrl);
    }

    const temperatures = dayPeriods
      .filter(period => typeof period.temperature === 'number' && period.temperatureUnit === 'F')
      .map(period => period.temperature);
    const precipitationValues = dayPeriods
      .map(period => period.probabilityOfPrecipitation?.value)
      .filter(value => typeof value === 'number');
    const daySummary = dayPeriods.find(period => period.isDaytime)?.shortForecast || dayPeriods[0].shortForecast || 'Forecast available';
    const alerts = Array.isArray(alertData?.features)
      ? [...new Set(alertData.features
          .map(feature => feature?.properties?.event || feature?.properties?.headline)
          .filter(value => typeof value === 'string' && value.trim())
          .map(value => value.trim()))].slice(0, 3)
      : [];

    return {
      status: 'available',
      date,
      location: point.label,
      summary: daySummary,
      highF: temperatures.length ? Math.max(...temperatures) : null,
      lowF: temperatures.length ? Math.min(...temperatures) : null,
      precipitationChance: precipitationValues.length ? Math.max(...precipitationValues) : null,
      alerts,
      message: 'This is an area forecast, not a trailhead measurement. Recheck official alerts and conditions before departure.',
      sourceUrl,
    };
  } catch {
    return unavailable(date, point.label, 'The live forecast is temporarily unavailable. Check official weather and alerts before leaving.', sourceUrl);
  }
}
