import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity, type CityEvent } from '../../../../shared/model.ts';

const SITES_URL = 'https://data.airquality.nsw.gov.au/api/Data/get_SiteDetails';
const OBS_URL = 'https://data.airquality.nsw.gov.au/api/Data/get_Observations';

export default defineAdapter({
  id: 'airquality-nsw',
  intervalMs: 30 * 60e3,
  staleAfterMs: 3 * 60 * 60e3,
  async poll(ctx) {
    const sites = await ctx.json<any[]>(SITES_URL, { timeoutMs: 15e3 });
    const sydneySites = (sites ?? []).filter(
      (s) => Number.isFinite(s.Latitude) && Number.isFinite(s.Longitude) && inBounds(s.Latitude, s.Longitude, 0.05)
    );
    if (!sydneySites.length) {
      ctx.setEntities([]);
      ctx.setEvents([]);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const res = await fetch(OBS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        Parameters: ['PM2.5'],
        Sites: sydneySites.map((s) => s.Site_Id),
        StartDate: today,
        EndDate: today,
        Categories: ['Averages'],
        SubCategories: ['Hourly'],
        Frequency: ['Hourly average']
      })
    });
    const obs = res.ok ? await res.json() : [];
    const latestBySite = new Map<number, any>();
    for (const row of obs ?? []) {
      const prev = latestBySite.get(row.Site_Id);
      if (!prev || (row.Date + row.Hour) >= (prev.Date + prev.Hour)) {
        latestBySite.set(row.Site_Id, row);
      }
    }

    const now = Date.now();
    const entities: Entity[] = [];
    const events: CityEvent[] = [];

    for (const s of sydneySites) {
      const reading = latestBySite.get(s.Site_Id);
      const val = reading?.Value;
      const aqc = reading?.AirQualityCategory ?? 'Good';
      const label = val != null ? `${s.SiteName} PM2.5: ${val} µg/m³ (${aqc})` : `${s.SiteName} Air Quality`;

      entities.push({
        id: `air:${s.Site_Id}`,
        kind: 'sensor',
        source: 'airquality-nsw',
        basis: 'observed',
        label,
        lat: s.Latitude,
        lon: s.Longitude,
        t: now,
        props: {
          pm25: val,
          category: aqc,
          url: 'https://www.airquality.nsw.gov.au/'
        }
      });

      if (val != null && (aqc !== 'Good' || s.SiteName.includes('Parramatta') || s.SiteName.includes('Rozelle'))) {
        events.push({
          id: `air-ev:${s.Site_Id}`,
          kind: 'air-quality',
          source: 'airquality-nsw',
          basis: 'observed',
          title: `${s.SiteName} Air Quality: ${aqc}`,
          detail: `PM2.5 ${val} µg/m³`,
          lat: s.Latitude,
          lon: s.Longitude,
          t: now,
          severity: aqc === 'Good' ? 1 : 2,
          props: {}
        });
      }
    }

    ctx.setEntities(entities);
    ctx.setEvents(events);
  }
});
