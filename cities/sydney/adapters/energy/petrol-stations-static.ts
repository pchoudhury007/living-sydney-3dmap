import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { Entity } from '../../../../shared/model.ts';

export default defineAdapter({
  id: 'petrol-stations-static',
  intervalMs: 60 * 60e3,
  staleAfterMs: 24 * 60 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    const filePath = path.resolve(process.cwd(), 'cities/sydney/o/petrol-stations.json.gz');
    if (!fs.existsSync(filePath)) {
      ctx.setEntities([]);
      return;
    }

    const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString('utf8'));
    const features: any[] = Array.isArray(raw?.features) ? raw.features : [];
    const entities: Entity[] = [];

    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      const coords = f?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const props = f?.properties ?? {};
      const name = String(props.station_name || props.name || `Petrol Station #${i + 1}`).trim();
      const owner = String(props.station_owner || props.brand || '').trim();
      const address = [
        props.station_address || props.gnaf_formatted_address || '',
        props.station_suburb || props.gnaf_suburb || '',
        props.station_postcode || props.gnaf_postcode || ''
      ]
        .map((v: any) => String(v ?? '').trim())
        .filter(Boolean)
        .join(', ');

      entities.push({
        id: `petrol:${props.objectid ?? f.id ?? i}`,
        kind: 'place',
        source: 'petrol-stations-static',
        basis: 'observed',
        label: address ? `${name} (${address})` : name,
        lat,
        lon,
        t: now,
        props: {
          owner,
          address,
          suburb: props.station_suburb || props.gnaf_suburb || '',
          postcode: props.station_postcode || props.gnaf_postcode || '',
          status: props.operational_status || 'OPERATIONAL'
        }
      });
    }

    ctx.setEntities(entities);
  }
});
