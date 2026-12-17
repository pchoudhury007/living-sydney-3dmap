import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity, type CityEvent } from '../../../../shared/model.ts';

const VMS_URL = 'https://api.transport.nsw.gov.au/v1/live/vms';
const ROADWORK_URL = 'https://api.transport.nsw.gov.au/v1/live/hazards/roadwork/open';
const FLOOD_URL = 'https://api.transport.nsw.gov.au/v1/live/hazards/flood/open';

export default defineAdapter({
  id: 'vms-hazards-nsw',
  intervalMs: 3 * 60e3,
  staleAfterMs: 20 * 60e3,
  async poll(ctx) {
    const apiKey = process.env.TFNSW_API_KEY;
    if (!apiKey) {
      ctx.setEntities([]);
      ctx.setEvents([]);
      return;
    }

    const headers = { Authorization: `apikey ${apiKey}` };
    const now = Date.now();
    const entities: Entity[] = [];
    const events: CityEvent[] = [];

    // 1. Overhead Variable Message Signs (kind: 'sign')
    try {
      const vms = await ctx.json<{ features?: any[] }>(VMS_URL, { timeoutMs: 12e3, headers });
      for (const f of vms.features ?? []) {
        const coords = f.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const [lon, lat] = coords;
        if (!inBounds(lat, lon, 0.05)) continue;

        const p = f.properties ?? {};
        const msg = [p.messageLine1, p.messageLine2, p.messageLine3].filter(Boolean).join(' / ') || p.displayName || 'VMS Sign';
        entities.push({
          id: `tfnsw-vms:${f.id ?? `${lat},${lon}`}`,
          kind: 'sign',
          source: 'vms-hazards-nsw',
          basis: 'observed',
          label: msg,
          lat,
          lon,
          t: now,
          props: {
            road: p.roadName ?? '',
            suburb: p.suburb ?? '',
            message: msg
          }
        });
      }
    } catch {
      // Skip VMS if not subscribed on token
    }

    // 2. Roadworks & Flood Closures -> City Activity feed
    for (const [feedUrl, kind, prefix] of [
      [ROADWORK_URL, 'road-closure', 'rw'],
      [FLOOD_URL, 'flood', 'fl']
    ] as const) {
      try {
        const data = await ctx.json<{ features?: any[] }>(feedUrl, { timeoutMs: 12e3, headers });
        for (const f of data.features ?? []) {
          const coords = f.geometry?.coordinates;
          if (!Array.isArray(coords) || coords.length < 2) continue;
          const [lon, lat] = coords;
          if (!inBounds(lat, lon, 0.05)) continue;

          const p = f.properties ?? {};
          const roads = Array.isArray(p.roads) ? p.roads.map((r: any) => r.name).filter(Boolean).join(', ') : '';
          events.push({
            id: `tfnsw-${prefix}:${f.id ?? `${lat},${lon}`}`,
            kind,
            source: 'vms-hazards-nsw',
            basis: 'observed',
            title: p.headline ?? (kind === 'flood' ? 'Flood Closure' : 'Roadwork'),
            detail: roads || p.adviceA || '',
            lat,
            lon,
            t: now,
            severity: kind === 'flood' ? 2 : 1,
            props: {}
          });
        }
      } catch {
        // Skip individual hazard feed if unavailable
      }
    }

    ctx.setEntities(entities);
    ctx.setEvents(events);
  }
});
