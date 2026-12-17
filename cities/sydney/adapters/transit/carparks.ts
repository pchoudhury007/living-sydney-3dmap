import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

const ALL_URL = 'https://api.transport.nsw.gov.au/v1/carpark';

export default defineAdapter({
  id: 'carparks-nsw',
  intervalMs: 2 * 60e3,
  staleAfterMs: 15 * 60e3,
  async poll(ctx) {
    const apiKey = process.env.TFNSW_API_KEY;
    if (!apiKey) {
      ctx.setEntities([]);
      return;
    }

    const headers = { Authorization: `apikey ${apiKey}` };
    const list = await ctx.json<Record<string, string>>(ALL_URL, { timeoutMs: 12e3, headers });
    const ids = Object.keys(list ?? {});
    const now = Date.now();
    const out: Entity[] = [];

    for (const id of ids) {
      try {
        const detail = await ctx.json<any>(`${ALL_URL}?facility=${encodeURIComponent(id)}`, {
          timeoutMs: 8e3,
          headers
        });
        const lat = parseFloat(detail?.location?.latitude);
        const lon = parseFloat(detail?.location?.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inBounds(lat, lon, 0.05)) continue;

        const spots = parseInt(detail?.spots ?? '0', 10);
        const occupied = parseInt(detail?.occupancy?.total ?? '0', 10);
        const free = Number.isFinite(spots) && Number.isFinite(occupied) ? Math.max(0, spots - occupied) : null;
        const name = detail?.facility_name ?? list[id] ?? `Carpark ${id}`;

        out.push({
          id: `tfnsw-park:${id}`,
          kind: 'parking',
          source: 'carparks-nsw',
          basis: 'observed',
          label: free != null ? `${name} (${free}/${spots} free)` : name,
          lat,
          lon,
          t: now,
          props: {
            freeSpaces: free,
            capacity: spots,
            occupied,
            url: 'https://transportnsw.info/travel-info/ways-to-get-around/drive/parking/transport-parkride-car-parks'
          }
        });
      } catch {
        // Skip individual facility if offline or under maintenance
      }
    }

    ctx.setEntities(out);
  }
});
