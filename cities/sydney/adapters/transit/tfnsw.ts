import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity, type EntityKind } from '../../../../shared/model.ts';
import { vehiclePositions } from '../../../../server/src/adapters/transit/_gtfs.ts';

interface TfnswFeed {
  id: string;
  agency: string;
  url: string;
  defaultKind: EntityKind;
}

const FEEDS: TfnswFeed[] = [
  {
    id: 'ferries',
    agency: 'Sydney Ferries (incl. F3 Parramatta)',
    url: 'https://api.transport.nsw.gov.au/v1/gtfs/vehiclepos/ferries/sydneyferries',
    defaultKind: 'ferry'
  },
  {
    id: 'trains',
    agency: 'Sydney Trains',
    url: 'https://api.transport.nsw.gov.au/v2/gtfs/vehiclepos/sydneytrains',
    defaultKind: 'commuter'
  },
  {
    id: 'metro',
    agency: 'Sydney Metro',
    url: 'https://api.transport.nsw.gov.au/v2/gtfs/vehiclepos/metro',
    defaultKind: 'subway'
  },
  {
    id: 'lr-parramatta',
    agency: 'Parramatta Light Rail (L4)',
    url: 'https://api.transport.nsw.gov.au/v1/gtfs/vehiclepos/lightrail/parramatta',
    defaultKind: 'lightrail'
  },
  {
    id: 'lr-innerwest',
    agency: 'Inner West Light Rail (L1)',
    url: 'https://api.transport.nsw.gov.au/v2/gtfs/vehiclepos/lightrail/innerwest',
    defaultKind: 'lightrail'
  },
  {
    id: 'lr-cbd',
    agency: 'CBD & South East Light Rail (L2/L3)',
    url: 'https://api.transport.nsw.gov.au/v1/gtfs/vehiclepos/lightrail/cbdandsoutheast',
    defaultKind: 'lightrail'
  },
  {
    id: 'buses',
    agency: 'Sydney Buses',
    url: 'https://api.transport.nsw.gov.au/v1/gtfs/vehiclepos/buses',
    defaultKind: 'bus'
  }
];

export default defineAdapter({
  id: 'tfnsw-transit',
  intervalMs: 20e3,
  staleAfterMs: 120e3,
  async poll(ctx) {
    const apiKey = process.env.TFNSW_API_KEY;
    if (!apiKey) {
      ctx.setEntities([]);
      return;
    }

    const now = Date.now();
    const out: Entity[] = [];
    const headers = { Authorization: `apikey ${apiKey}` };

    for (const feed of FEEDS) {
      try {
        const buf = await ctx.buffer(feed.url, { timeoutMs: 12e3, headers });
        const decoded = vehiclePositions(buf);
        for (const v of decoded.vehicles) {
          if (!v.id || !inBounds(v.lat, v.lon, 0.05)) continue;
          const t = v.t ?? (v as any).d ?? now;
          if (now - t > 10 * 60e3) continue;
          const label = v.route ? `${v.route}` : feed.agency;

          out.push({
            id: `tfnsw:${feed.id}:${v.id}`,
            kind: feed.defaultKind,
            source: 'tfnsw-transit',
            basis: 'observed',
            label,
            lat: v.lat,
            lon: v.lon,
            heading: v.bearing,
            speed: v.speed,
            t,
            expires: now + 90e3,
            props: {
              route: v.route,
              agency: feed.agency,
              vehicle: v.label ?? v.id,
              trip: v.trip
            }
          });
        }
      } catch {
        // Skip individual sub-feed if unsubscribed or temporarily unavailable
      }
    }

    ctx.setEntities(out);
  }
});
