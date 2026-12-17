import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity, type CityEvent } from '../../../../shared/model.ts';

const URL = 'https://api.beachwatch.nsw.gov.au/public/sites/geojson';

export default defineAdapter({
  id: 'beachwatch-nsw',
  intervalMs: 60 * 60e3,
  staleAfterMs: 6 * 60 * 60e3,
  async poll(ctx) {
    const data = await ctx.json<{ features?: any[] }>(URL, { timeoutMs: 15e3 });
    const now = Date.now();
    const entities: Entity[] = [];
    const events: CityEvent[] = [];

    for (const f of data.features ?? []) {
      const coords = f.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const [lon, lat] = coords;
      if (!inBounds(lat, lon, 0.05)) continue;

      const p = f.properties ?? {};
      const name = p.siteName ?? p.site_name ?? p.name ?? 'Beachwatch Site';
      const grade = String(p.latestResult ?? p.pollutionForecast ?? p.status ?? 'Good');

      entities.push({
        id: `beachwatch:${p.siteId ?? name}`,
        kind: 'gauge',
        source: 'beachwatch-nsw',
        basis: 'observed',
        label: `${name} (${grade})`,
        lat,
        lon,
        t: now,
        props: {
          grade,
          siteType: p.siteType ?? '',
          lastTested: p.latestResultObservationDate ?? '',
          url: 'https://www.beachwatch.nsw.gov.au/'
        }
      });

      if (grade.toLowerCase().includes('poor') || grade.toLowerCase().includes('bad')) {
        events.push({
          id: `bw-ev:${p.siteId ?? name}`,
          kind: 'water-quality',
          source: 'beachwatch-nsw',
          basis: 'observed',
          title: `Water Quality Alert: ${name}`,
          detail: `Beachwatch forecast: ${grade}`,
          lat,
          lon,
          t: now,
          severity: 2,
          props: {}
        });
      }
    }

    ctx.setEntities(entities);
    ctx.setEvents(events);
  }
});
