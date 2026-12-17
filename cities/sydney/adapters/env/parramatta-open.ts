import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { Entity } from '../../../../shared/model.ts';

// Key City of Parramatta civic & riverfront landmarks for quick spatial inspection
const PARRAMATTA_LANDMARKS = [
  { id: 'parra-sq', label: 'Parramatta Square Civic Precinct', lat: -33.8148, lon: 151.0034, category: 'Civic & Public Realm' },
  { id: 'old-govt-house', label: 'Old Government House (UNESCO Heritage)', lat: -33.8087, lon: 151.0044, category: 'Heritage' },
  { id: 'elizabeth-farm', label: 'Elizabeth Farm Historic Precinct', lat: -33.8131, lon: 151.0169, category: 'Heritage' },
  { id: 'parra-river-walk', label: 'Parramatta River Foreshore & Cycleway', lat: -33.8124, lon: 151.0058, category: 'River & Active Transport' }
];

export default defineAdapter({
  id: 'parramatta-civic',
  intervalMs: 60 * 60e3,
  staleAfterMs: 6 * 60 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    const entities: Entity[] = PARRAMATTA_LANDMARKS.map((p) => ({
      id: `parra:${p.id}`,
      kind: 'place',
      source: 'parramatta-civic',
      basis: 'observed',
      label: p.label,
      lat: p.lat,
      lon: p.lon,
      t: now,
      props: {
        category: p.category,
        url: 'https://open-data-parracity.hub.arcgis.com/'
      }
    }));
    ctx.setEntities(entities);
  }
});
