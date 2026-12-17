import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

// TfNSW Open Data endpoints for Maritime Boat Ramps & Public Moorings
const ENDPOINTS = [
  {
    url: 'https://api.transport.nsw.gov.au/v1/maritime/boat-ramps',
    kindLabel: 'Boat Ramp',
    prefix: 'ramp'
  },
  {
    url: 'https://api.transport.nsw.gov.au/v1/maritime/moorings',
    kindLabel: 'Public Mooring',
    prefix: 'mooring'
  }
];

export default defineAdapter({
  id: 'maritime-nsw',
  intervalMs: 60 * 60e3,
  staleAfterMs: 12 * 60 * 60e3,
  async poll(ctx) {
    const apiKey = process.env.TFNSW_API_KEY;
    if (!apiKey) {
      ctx.setEntities([]);
      return;
    }

    const headers = { Authorization: `apikey ${apiKey}` };
    const now = Date.now();
    const entities: Entity[] = [];

    for (const ep of ENDPOINTS) {
      try {
        const geo = await ctx.json<{ features?: any[] }>(ep.url, { timeoutMs: 12e3, headers });
        for (const f of geo.features ?? []) {
          const coords = f.geometry?.coordinates;
          if (!Array.isArray(coords) || coords.length < 2) continue;
          const [lon, lat] = coords;
          if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inBounds(lat, lon, 0.05)) continue;

          const p = f.properties ?? {};
          const name = p.name ?? p.siteName ?? p.location ?? ep.kindLabel;
          const suburb = p.suburb ? ` (${p.suburb})` : '';

          entities.push({
            id: `maritime:${ep.prefix}:${f.id ?? `${lat},${lon}`}`,
            kind: 'place',
            source: 'maritime-nsw',
            basis: 'observed',
            label: `${name}${suburb} — ${ep.kindLabel}`,
            lat,
            lon,
            t: now,
            props: {
              facilityType: ep.kindLabel,
              suburb: p.suburb ?? '',
              url: 'https://www.nsw.gov.au/driving-boating-and-transport/boating-and-marine'
            }
          });
        }
      } catch {
        // Skip endpoint if path differs or is unsubscribed on the TfNSW portal
      }
    }

    ctx.setEntities(entities);
  }
});
