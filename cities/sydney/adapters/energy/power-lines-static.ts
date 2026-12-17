import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { Entity } from '../../../../shared/model.ts';

function pickLinePoint(geom: any): [number, number] | null {
  if (!geom) return null;
  if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
    return [Number(geom.coordinates[0]), Number(geom.coordinates[1])];
  }
  if (geom.type === 'LineString' && Array.isArray(geom.coordinates) && geom.coordinates.length > 0) {
    const mid = geom.coordinates[Math.floor(geom.coordinates.length / 2)];
    if (Array.isArray(mid) && mid.length >= 2) return [Number(mid[0]), Number(mid[1])];
  }
  if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates) && geom.coordinates.length > 0) {
    const firstLine = geom.coordinates[0];
    if (Array.isArray(firstLine) && firstLine.length > 0) {
      const mid = firstLine[Math.floor(firstLine.length / 2)];
      if (Array.isArray(mid) && mid.length >= 2) return [Number(mid[0]), Number(mid[1])];
    }
  }
  return null;
}

export default defineAdapter({
  id: 'power-lines-static',
  intervalMs: 60 * 60e3,
  staleAfterMs: 24 * 60 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    const filePath = path.resolve(process.cwd(), 'cities/sydney/o/power-transmission-lines.json.gz');
    if (!fs.existsSync(filePath)) {
      ctx.setEntities([]);
      return;
    }

    const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString('utf8'));
    const features: any[] = Array.isArray(raw?.features) ? raw.features : [];
    const entities: Entity[] = [];

    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      const pt = pickLinePoint(f?.geometry);
      if (!pt) continue;
      const [lon, lat] = pt;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const props = f?.properties ?? {};
      const title = String(
        props.generalname || props.alternativelabel || `Transmission Line #${props.objectid ?? i + 1}`
      ).trim();
      const voltage = props.voltage !== null && props.voltage !== undefined ? String(props.voltage) : '';
      const label = voltage ? `${title} (${voltage})` : title;

      entities.push({
        id: `pwrline:${props.objectid ?? f.id ?? i}`,
        kind: 'place',
        source: 'power-lines-static',
        basis: 'observed',
        label,
        lat,
        lon,
        t: now,
        props: {
          voltage,
          operationalStatus: props.operationalstatus ?? '',
          objectId: props.objectid ?? i + 1
        }
      });
    }

    ctx.setEntities(entities);
  }
});
