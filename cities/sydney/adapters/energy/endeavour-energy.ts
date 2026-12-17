import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity, type CityEvent } from '../../../../shared/model.ts';

const API_BASE = 'https://data.endeavourenergy.com.au/api/explore/v2.1';
const HEADERS = {
  'User-Agent': 'LivingSydney/1.0',
  Accept: 'application/json'
};

const DATASETS = [
  { id: 'outagecustomerlive', label: 'Unplanned Outage', isOutage: true },
  { id: 'plannedoutagecustomer', label: 'Planned Outage', isOutage: true },
  { id: 'single_premise_outage_customer_live', label: 'Single Premise Outage', isOutage: true },
  { id: 'networkassets_otherassets', label: 'Network Asset', isOutage: false }
];

export default defineAdapter({
  id: 'endeavour-energy-live',
  intervalMs: 10 * 60e3,
  staleAfterMs: 30 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    const entities: Entity[] = [];
    const events: CityEvent[] = [];

    for (const ds of DATASETS) {
      try {
        const res = await ctx.json<any>(
          `${API_BASE}/catalog/datasets/${encodeURIComponent(ds.id)}/records?limit=100`,
          { timeoutMs: 12e3, headers: HEADERS }
        );
        const rows: any[] = res?.results ?? [];

        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const geo = r?.geom ?? r?.geo_point_2d ?? r?.location ?? null;
          const lat = Number(geo?.lat ?? geo?.latitude ?? r?.lat ?? r?.latitude);
          const lon = Number(geo?.lon ?? geo?.lng ?? geo?.longitude ?? r?.lon ?? r?.lng ?? r?.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inBounds(lat, lon, 0.25)) continue;

          const locality =
            r?.suburb ?? r?.city ?? r?.locality ?? r?.streetaddress ?? r?.postcode ?? '';
          const assetOrId =
            r?.asset_name ?? r?.asset_num ?? r?.outage_id ?? r?.feeder_num ?? `#${i + 1}`;
          const baseName = r?.feature_type
            ? `${r.feature_type} ${assetOrId}`
            : `${ds.label} ${assetOrId}`;
          const label = locality ? `${baseName} (${locality})` : String(baseName);

          entities.push({
            id: `ee:${ds.id}:${r?.g3e_fid ?? r?.recordid ?? r?.id ?? i}`,
            kind: (ds.isOutage ? 'hazard' : 'place') as any,
            source: 'endeavour-energy-live',
            basis: 'observed',
            label,
            lat,
            lon,
            t: now,
            props: {
              dataset: ds.id,
              featureType: r?.feature_type ?? ds.label,
              assetNum: r?.asset_num ?? '',
              feeder: r?.feeder_num ?? '',
              state: r?.state ?? '',
              locality,
              url: 'https://data.endeavourenergy.com.au/explore/'
            }
          });

          if (ds.isOutage && events.length < 25) {
            events.push({
              id: `ee-evt:${ds.id}:${r?.g3e_fid ?? r?.recordid ?? i}`,
              kind: 'power-outage',
              basis: 'observed',
              props: {},
              source: 'endeavour-energy-live',
              // category: 'power',
              severity: 2 as const,
              title: `${ds.label}: ${label}`,
              lat,
              lon,
              t: now
            });
          }
        }
      } catch {
        // Continue with remaining datasets if one is temporarily unavailable
      }
    }

    ctx.setEntities(entities);

    const outageEvents = entities
      .filter((e) => (e.kind as any) === 'hazard')
      .slice(0, 15)
      .map((e) => ({
        id: `ev:${e.id}`,
        kind: 'power-outage' as const,
        source: 'endeavour-energy-live',
        basis: 'observed' as const,
        title: e.label,
        place: String((e.props as any)?.suburb || 'Western Sydney'),
        lat: e.lat,
        lon: e.lon,
        t: e.t,
        start: e.t,
        severity: 2 as const,
        props: { state: 'live' }
      }));
    ctx.setEvents?.(outageEvents);
    ctx.setEvents(events);
  }
});
