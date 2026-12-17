import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { CityEvent, Entity } from '../../../../shared/model.ts';

const URL =
  'https://api.open-meteo.com/v1/forecast?latitude=-33.8688&longitude=151.2093&current=temperature_2m,precipitation,cloud_cover,wind_speed_10m,weather_code&daily=sunrise,sunset&timezone=Australia%2FSydney';

export default defineAdapter({
  id: 'weather-openmeteo',
  intervalMs: 10 * 60e3,
  staleAfterMs: 60 * 60e3,
  async poll(ctx) {
    const res = await fetch(URL);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const d = await res.json();
    const cur = d?.current ?? {};
    const daily = d?.daily ?? {};
    const now = Date.now();

    const temp = cur.temperature_2m ?? '—';
    const wind = cur.wind_speed_10m ?? '—';
    const rain = Number(cur.precipitation ?? 0);
    const cloud = cur.cloud_cover ?? '—';
    const sunrise = Array.isArray(daily.sunrise) ? daily.sunrise[0]?.slice(11, 16) : '';
    const sunset = Array.isArray(daily.sunset) ? daily.sunset[0]?.slice(11, 16) : '';

    const entity: Entity = {
      id: 'wx:sydney-cbd',
      kind: 'sensor',
      source: 'weather-openmeteo',
      basis: 'observed',
      label: `Sydney Weather: ${temp}°C · Wind ${wind} km/h`,
      lat: -33.8688,
      lon: 151.2093,
      t: now,
      props: {
        temperatureC: cur.temperature_2m,
        windKmh: cur.wind_speed_10m,
        precipitationMm: rain,
        cloudCoverPct: cur.cloud_cover,
        sunrise,
        sunset,
        model: 'Open-Meteo Forecast'
      }
    };
    ctx.setEntities([entity]);

    const isWetOrWindy = rain > 0.2 || Number(cur.wind_speed_10m ?? 0) >= 35;
    const events: CityEvent[] = [
      {
        id: 'wx:event:sydney-now',
        kind: isWetOrWindy ? 'weather-alert' : 'other',
        source: 'weather-openmeteo',
        basis: 'observed',
        title: isWetOrWindy
          ? `Sydney weather: ${rain > 0.2 ? `${rain} mm rain` : `strong wind ${wind} km/h`} (${temp}°C)`
          : `Sydney now: ${temp}°C, wind ${wind} km/h, ${cloud}% cloud`,
        detail: `Sunrise ${sunrise || '—'} · Sunset ${sunset || '—'} · Open-Meteo Forecast`,
        place: 'Sydney CBD',
        lat: -33.8688,
        lon: 151.2093,
        t: now,
        start: now,
        end: now + 60 * 60e3,
        severity: isWetOrWindy ? 2 : 1,
        props: { state: 'live' }
      }
    ];
    ctx.setEvents?.(events);
  }
});
