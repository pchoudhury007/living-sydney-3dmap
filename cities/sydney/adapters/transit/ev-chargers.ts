import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

const URL = 'https://api.openchargemap.io/v3/poi/?output=json&latitude=-33.85&longitude=151.12&distance=30&maxresults=150&compact=true&verbose=false';

export default defineAdapter({
  id: 'ev-chargers-sydney',
  intervalMs: 30 * 60e3,
  staleAfterMs: 3 * 60 * 60e3,
  async poll(ctx) {
    const headers: Record<string, string> = { 'User-Agent': 'LivingSydney/1.0' };
    if (process.env.OCM_API_KEY) {
      headers['X-API-Key'] = process.env.OCM_API_KEY;
    }

    try {
      const rows = await ctx.json<any[]>(URL, { timeoutMs: 12e3, headers });
      const now = Date.now();
      const entities: Entity[] = [];

      for (const item of rows ?? []) {
        const addr = item?.AddressInfo;
        const lat = Number(addr?.Latitude);
        const lon = Number(addr?.Longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inBounds(lat, lon, 0.05)) continue;

        const title = addr?.Title ?? 'EV Charging Station';
        const suburb = addr?.Town ? ` (${addr.Town})` : '';
        entities.push({
          id: `ocm:${item.ID ?? `${lat},${lon}`}`,
          kind: 'ev',
          source: 'ev-chargers-sydney',
          basis: 'observed',
          label: `${title}${suburb}`,
          lat,
          lon,
          t: now,
          props: {
            address: addr?.AddressLine1 ?? '',
            suburb: addr?.Town ?? '',
            connections: Array.isArray(item?.Connections) ? item.Connections.length : 0,
            url: 'https://openchargemap.org/'
          }
        });
      }

      ctx.setEntities(entities);
    } catch {
      ctx.setEntities([]);
    }
  }
});
