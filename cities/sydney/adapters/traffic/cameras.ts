import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

const URL = 'https://api.transport.nsw.gov.au/v1/live/cameras';

export default defineAdapter({
  id: 'cameras-nsw',
  intervalMs: 120_000,
  staleAfterMs: 30 * 60e3,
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
    const out: Entity[] = [];

    for (const f of data.features ?? []) {
      const coords = f.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const [lon, lat] = coords;
      if (!inBounds(lat, lon, 0.05)) continue;

      const p = f.properties ?? {};
      const title = p.title ?? 'Traffic Camera';
      const direction = p.direction ? ` (${p.direction})` : '';

      out.push({
        id: `tfnsw-cam:${f.id ?? title}`,
        kind: 'camera',
        source: 'cameras-nsw',
        basis: 'observed',
        label: `${title}${direction}`,
        lat,
        lon,
        t: now,
        props: {
          view: p.view ?? '',
          direction: p.direction ?? '',
          region: p.region ?? '',
          image: p.href ?? '',
          url: p.href ?? 'https://www.livetraffic.com/'
        }
      });
    }

    ctx.setEntities(out);
  }
});
