import React from 'react';
import { trackEvent } from '../utils/analytics';
import { buildCrossSiteUrl } from '../utils/crossSiteLinks';

export default function NextAdventureNewsletter() {
  return (
    <aside aria-labelledby="next-adventure-title" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6 print:hidden">
      <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Ideas for your next outing</p>
      <h3 id="next-adventure-title" className="mt-2 text-xl font-black text-zinc-950">Make next weekend easier, too.</h3>
      <p className="mt-3 text-sm leading-relaxed text-zinc-700">
        Get one free Health &amp; Travels email every Monday with Arizona outing ideas for families and friends,
        practical planning tips, and the free Arizona Family Adventure Starter Pack when you sign up.
      </p>
      <a
        href={buildCrossSiteUrl({
          destination: 'subscribe',
          path: '/subscribe',
          medium: 'cta',
          campaign: 'trip_plan_newsletter',
          content: 'trip_builder_result',
        })}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent('sage_to_newsletter', { location: 'trip_builder_result' })}
        className="mt-4 inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-900 px-5 py-3 text-center text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-900"
      >
        Get Free Monday Adventure Ideas <span className="sr-only">(opens in a new tab)</span>
      </a>
      <p className="mt-3 text-xs leading-relaxed text-zinc-600">
        Optional. Your trip stays open while you sign up in a new tab. Planning or emailing a trip does not subscribe you.
      </p>
    </aside>
  );
}
