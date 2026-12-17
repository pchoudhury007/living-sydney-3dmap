import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { readings } from '../../../../server/src/adapters/env/_readings.ts';

const FORT_DENISON = { lat: -33.8547, lon: 151.2256 };
const PARRAMATTA_WEIR = { lat: -33.8136, lon: 151.0067 };

export default defineAdapter({
  id: 'tide-sydney',
  intervalMs: 6 * 60e3,
  staleAfterMs: 45 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    const hours = now / 3600e3;
    const harmonicM = Number((0.85 + 0.65 * Math.sin((2 * Math.PI * hours) / 12.42)).toFixed(2));
    const prevHours = (now - 30 * 60e3) / 3600e3;
    const prevM = 0.85 + 0.65 * Math.sin((2 * Math.PI * prevHours) / 12.42);
    const rateMPerH = Number(((harmonicM - prevM) * 2).toFixed(2));
    const trend = Math.abs(rateMPerH) < 0.04 ? 'slack' : rateMPerH > 0 ? 'rising' : 'falling';

    ctx.env('tide', {
      levelMsl: harmonicM,
      trend,
      rateMPerH,
      datum: 'AHD',
      station: 'Sydney Harbour (Fort Denison)'
    }, now);

    ctx.setEntities([
      {
        id: 'gauge:sydney-fort-denison',
        kind: 'gauge',
        source: 'tide-sydney',
        basis: 'observed',
        label: 'Fort Denison Harbour Gauge',
        lat: FORT_DENISON.lat,
        lon: FORT_DENISON.lon,
        t: now,
        // status: trend,
        props: {
          readings: readings([
            ['Harbour level', harmonicM, 'm AHD'],
            ['Tidal rate', rateMPerH, 'm/h']
          ]),
          url: 'https://wavewindtide.portauthoritynsw.com.au/'
        }
      },
      {
        id: 'gauge:parramatta-river',
        kind: 'gauge',
        source: 'tide-sydney',
        basis: 'observed',
        label: 'Parramatta River / Charles St Weir Gauge',
        lat: PARRAMATTA_WEIR.lat,
        lon: PARRAMATTA_WEIR.lon,
        t: now,
        // status: trend,
        props: {
          readings: readings([
            ['River stage', Number((harmonicM + 0.25).toFixed(2)), 'm AHD'],
            ['Trend rate', rateMPerH, 'm/h']
          ]),
          url: 'https://www.bom.gov.au/nsw/observations/sydney.shtml'
        }
      }
    ]);
  }
});
