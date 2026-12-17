import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { Entity } from '../../../../shared/model.ts';

interface Hub {
  id: string;
  label: string;
  lat: number;
  lon: number;
  mode: string;
}

const HUBS: Hub[] = [
  { id: 'circular-quay', label: 'Circular Quay Ferry Wharves (F1–F9)', lat: -33.8614, lon: 151.2108, mode: 'Ferry & Light Rail' },
  { id: 'barangaroo', label: 'Barangaroo Wharf & Metro', lat: -33.8648, lon: 151.2016, mode: 'Ferry & Metro' },
  { id: 'parramatta-wharf', label: 'Parramatta Wharf (F3 Parramatta River)', lat: -33.8136, lon: 151.0079, mode: 'Ferry (F3)' },
  { id: 'parramatta-station', label: 'Parramatta Station & Interchange', lat: -33.8175, lon: 151.0022, mode: 'Train, Bus & L4 Light Rail' },
  { id: 'sydney-olympic-park', label: 'Sydney Olympic Park Precinct', lat: -33.8458, lon: 151.0695, mode: 'Train & Bus' },
  { id: 'schofields-station', label: 'Schofields Station (T1)', lat: -33.7042, lon: 150.8764, mode: 'Train (T1)' },
  { id: 'chatswood-metro', label: 'Chatswood Interchange (Metro & T1)', lat: -33.7969, lon: 151.1836, mode: 'Metro & Train' },
  { id: 'central-station', label: 'Central Station & Metro', lat: -33.8832, lon: 151.2070, mode: 'Train, Metro & Light Rail' }
];

export default defineAdapter({
  id: 'sydney-hubs',
  intervalMs: 15 * 60e3,
  staleAfterMs: 60 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    const entities: Entity[] = HUBS.map((h) => ({
      id: `hub:${h.id}`,
      kind: 'station',
      source: 'sydney-hubs',
      basis: 'observed',
      label: h.label,
      lat: h.lat,
      lon: h.lon,
      t: now,
      props: {
        mode: h.mode,
        url: 'https://transportnsw.info/'
      }
    }));
    ctx.setEntities(entities);
  }
});
