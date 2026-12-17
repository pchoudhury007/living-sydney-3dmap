import { defineAdapter } from '../../../../server/src/core/adapter.ts';

const URL = 'https://www.rfs.nsw.gov.au/feeds/majorIncidents.json';
const BOUNDS = { south: -34.15, west: 150.85, north: -33.55, east: 151.55 };

export default defineAdapter({
  id: 'rfs-nsw',
  intervalMs: 10 * 60e3,
  staleAfterMs: 60 * 60e3,
  async poll(ctx) {
    const data = await ctx.json<{ features?: any[] }>(URL);
    const now = Date.now();
    const entities = [];

    for (const f of data.features ?? []) {
      const p = f.properties ?? {};
      const coords = f.geometry?.type === 'Point'
        ? f.geometry.coordinates
        : f.geometry?.geometries?.find((g: any) => g.type === 'Point')?.coordinates;
      if (!coords || coords.length < 2) continue;
      const [lon, lat] = coords;
      if (lat < BOUNDS.south || lat > BOUNDS.north || lon < BOUNDS.west || lon > BOUNDS.east) continue;

      entities.push({
        id: `rfs:${p.guid ?? p.title}`,
        kind: 'incident',
        source: 'rfs-nsw',
        basis: 'observed',
        label: p.title ?? 'RFS Incident',
        lat,
        lon,
        t: now,
        status: p['alert-level'] ?? p.category ?? 'Advice',
        props: {
          description: p.description ?? '',
          url: p.link ?? 'https://www.rfs.nsw.gov.au/fire-information/fires-near-me'
        }
      });
    }

    ctx.setEntities(entities as any);
  }
});
