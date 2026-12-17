import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { CityEvent, Entity } from '../../../../shared/model.ts';

const METAR_URL = 'https://aviationweather.gov/api/data/metar?ids=YSSY&format=json';

export default defineAdapter({
  id: 'sydney-airport-metar',
  intervalMs: 15 * 60e3,
  staleAfterMs: 60 * 60e3,
  async poll(ctx) {
    const res = await fetch(METAR_URL, {
      headers: { 'user-agent': 'living-sydney/1.0' }
    });
    if (res.status === 204) {
      ctx.setEvents?.([]);
      return;
    }
    if (!res.ok) throw new Error(`AviationWeather HTTP ${res.status}`);
    const data = await res.json();
    const m = Array.isArray(data) ? data[0] : null;
    if (!m) return;

    const now = Date.now();
    const raw = String(m.rawOb ?? '').trim();
    const temp = m.temp ?? '—';
    const wdir = m.wdir ?? '—';
    const wspd = m.wspd ?? '—';
    const wgst = m.wgst ? `G${m.wgst}` : '';
    const visib = m.visib ?? '—';
    const fltCat = m.fltCat ?? 'VFR';
    const lat = Number(m.lat ?? -33.9461);
    const lon = Number(m.lon ?? 151.1772);

    const summary = `SYD (${fltCat}): ${temp}°C · Wind ${wdir}° at ${wspd}${wgst} kt · Vis ${visib}`;

    const entity: Entity = {
      id: 'metar:YSSY',
      kind: 'sensor',
      source: 'sydney-airport-metar',
      basis: 'observed',
      label: summary,
      lat,
      lon,
      t: now,
      props: {
        icao: 'YSSY',
        flightCategory: fltCat,
        temperatureC: m.temp,
        windDir: m.wdir,
        windSpeedKt: m.wspd,
        windGustKt: m.wgst,
        visibility: m.visib,
        altimeterHpa: m.altim,
        rawOb: raw
      }
    };
    ctx.setEntities([entity]);

    const isPoor = fltCat !== 'VFR' || Number(m.wspd ?? 0) >= 25;
    const events: CityEvent[] = [
      {
        id: 'metar:event:YSSY',
        kind: isPoor ? 'weather-alert' : 'other',
        source: 'sydney-airport-metar',
        basis: 'observed',
        title: summary,
        detail: raw || 'Sydney Airport (YSSY) METAR observation',
        place: 'Sydney Airport (SYD)',
        lat,
        lon,
        t: now,
        start: now,
        end: now + 60 * 60e3,
        severity: isPoor ? 2 : 1,
        props: { state: 'live' }
      }
    ];
    ctx.setEvents?.(events);
  }
});
