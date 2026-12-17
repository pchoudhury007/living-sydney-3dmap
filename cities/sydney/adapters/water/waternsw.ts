import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

const BASE = 'https://realtimedata.waternsw.com.au/cgi/webservice.exe';
const HEADERS = {
  'User-Agent': 'LivingSydney/1.0',
  Accept: 'application/json'
};

export default defineAdapter({
  id: 'waternsw-live',
  intervalMs: 15 * 60e3,
  staleAfterMs: 60 * 60e3,
  async poll(ctx) {
    // Step 1: Fetch site IDs for basin 213 (Sydney / Georges / Parramatta)
    const listQuery = JSON.stringify({
      function: 'get_site_list',
      version: 1,
      params: { site_list: 'MATCH(213*)' }
    });
    const listRes = await ctx.json<any>(`${BASE}?${encodeURIComponent(listQuery)}&ver=2`, {
      timeoutMs: 15e3,
      headers: HEADERS
    });

    const ids: string[] = (listRes?.return?.sites ?? [])
      .filter((id: string) => /^\d+$/.test(String(id)))
      .slice(0, 60);
    if (!ids.length) {
      ctx.setEntities([]);
      return;
    }

    // Step 2: Fetch GeoJSON coordinates & station names
    const geoQuery = JSON.stringify({
      function: 'get_site_geojson',
      version: 2,
      params: {
        site_list: ids.join(','),
        fields: ['site', 'stname', 'latitude', 'longitude']
      }
    });
    const geoRes = await ctx.json<any>(`${BASE}?${encodeURIComponent(geoQuery)}&ver=2`, {
      timeoutMs: 15e3,
      headers: HEADERS
    });

    const features = geoRes?.return?.features ?? geoRes?.features ?? [];
    const now = Date.now();
    const entities: Entity[] = [];

    for (const f of features) {
      const coords = f?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const [lon, lat] = coords.map(Number);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inBounds(lat, lon, 0.25)) continue;

      const p = f?.properties ?? {};
      const id = String(f.id ?? p.site ?? `${lat},${lon}`).trim();
      const name = String(p.stname ?? p.name ?? id).trim();

      entities.push({
        id: `waternsw:${id}`,
        kind: 'gauge',
        source: 'waternsw-live',
        basis: 'observed',
        label: `${name} (WaterNSW ${id})`,
        lat,
        lon,
        t: now,
        props: {
          stationId: id,
          url: 'https://realtimedata.waternsw.com.au/'
        }
      });
    }

    ctx.setEntities(entities);
  }
});
