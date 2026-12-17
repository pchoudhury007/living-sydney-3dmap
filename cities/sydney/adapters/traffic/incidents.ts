import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds } from '../../../../shared/model.ts';

const URL = 'https://api.transport.nsw.gov.au/v1/live/hazards/incident/open';

export default defineAdapter({
  id: 'traffic-nsw',
  intervalMs: 120_000,
  staleAfterMs: 15 * 60e3,
  async poll(ctx) {
    const apiKey = process.env.TFNSW_API_KEY;
    if (!apiKey) {
      ctx.setEntities([]);
      return;
    }

    const data = await ctx.json<{ features?: any[] }>(URL, {
      timeoutMs: 12e3,
      headers: { Authorization: `apikey ${apiKey}` }
    });

    const now = Date.now();
    const entities = [];

    for (const f of data.features ?? []) {
      const coords = f.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const [lon, lat] = coords;
      if (!inBounds(lat, lon, 0.05)) continue;

      const p = f.properties ?? {};
      const roads = Array.isArray(p.roads) ? p.roads.map((r: any) => r.name).filter(Boolean).join(', ') : '';
      entities.push({
        id: `tfnsw-inc:${f.id ?? p.headline ?? `${lat},${lon}`}`,
        kind: 'incident',
        source: 'traffic-nsw',
        basis: 'observed',
        label: p.headline ?? 'Traffic Incident',
        lat,
        lon,
        t: now,
        status: p.displayPriority ?? p.incidentKind ?? 'Incident',
        props: {
          roads,
          description: p.adviceA ?? p.otherAdvice ?? ''
        }
      });
    }

    ctx.setEntities(entities as any);
  }
});
