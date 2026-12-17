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

const titleCase = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

const cleanVal = (v: unknown) => {
  const s = String(v ?? '').trim();
  if (!s || s === 'None' || s.startsWith('1970-01-01')) return '';
  return s;
};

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

          const suburb = titleCase(r?.cityname ?? r?.suburb ?? r?.city ?? r?.locality);
          const street = titleCase(r?.street_name ?? r?.streetaddress);
          const postcode = cleanVal(r?.postcode);
          const incidentId = cleanVal(r?.incident_id ?? r?.outage_id ?? r?.asset_name ?? r?.asset_num ?? r?.feeder_num);
          const status = cleanVal(r?.incident_status ?? r?.state);
          const cause = cleanVal(r?.outage_cause_main) || cleanVal(r?.cause);
          const customers = Number.isFinite(Number(r?.customers_affected))
            ? Number(r.customers_affected)
            : undefined;
          const startTime = cleanVal(r?.start_date_time);
          const estRestore = cleanVal(r?.est_restore_time);

          const locality = [suburb, postcode].filter(Boolean).join(' ');
          const locationText = [street, suburb].filter(Boolean).join(', ') || locality || 'Western Sydney';

          const label = ds.isOutage
            ? [
                locationText,
                incidentId ? `(${incidentId})` : '',
                customers != null ? `· ${customers} affected` : ''
              ]
                .filter(Boolean)
                .join(' ')
            : `${r?.feature_type ?? ds.label}${incidentId ? ` ${incidentId}` : ''}${locality ? ` (${locality})` : ''}`;

          entities.push({
            id: `ee:${ds.id}:${r?.uid ?? r?.g3e_fid ?? r?.recordid ?? r?.id ?? i}`,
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
              suburb,
              street,
              postcode,
              locality,
              incidentId,
              status,
              cause,
              customersAffected: customers ?? '',
              startTime,
              estRestore,
              url: 'https://data.endeavourenergy.com.au/explore/'
            }
          });
        }
      } catch {
        // Continue with remaining datasets if one is temporarily unavailable
      }
    }

    ctx.setEntities(entities);

    const outageEvents = entities
      .filter((e) => (e.kind as any) === 'hazard')
      .slice(0, 15)
      .map((e) => {
        const p = (e.props ?? {}) as Record<string, any>;
        const summaryParts = [
          p.status ? `Status: ${p.status}` : '',
          p.customersAffected !== '' ? `${p.customersAffected} customer(s)` : '',
          p.startTime ? `Started: ${p.startTime}` : '',
          p.cause ? `Cause: ${p.cause}` : ''
        ].filter(Boolean);

        return {
          id: `ev:${e.id}`,
          kind: 'power-outage' as const,
          source: 'endeavour-energy-live',
          basis: 'observed' as const,
          title: e.label,
          place: String(p.suburb || p.locality || 'Western Sydney'),
          lat: e.lat,
          lon: e.lon,
          t: e.t,
          start: e.t,
          severity: 2 as const,
          props: {
            state: 'live',
            status: p.status,
            incidentId: p.incidentId,
            customersAffected: p.customersAffected,
            startTime: p.startTime,
            estRestore: p.estRestore,
            cause: p.cause,
            summary: summaryParts.join(' · ')
          }
        };
      });

    ctx.setEvents?.(outageEvents);
    ctx.setEvents(events);
  }
});
