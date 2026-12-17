import { defineAdapter } from '../../../../server/src/core/adapter.ts';

const ALERTS_URL = 'https://api.transport.nsw.gov.au/v2/gtfs/alerts/all';

export default defineAdapter({
  id: 'tfnsw-alerts',
  intervalMs: 2 * 60e3,
  staleAfterMs: 15 * 60e3,
  async poll(ctx) {
    const apiKey = process.env.TFNSW_API_KEY;
    if (!apiKey) {
      ctx.setEvents([]);
      return;
    }

    try {
      const buf = await ctx.buffer(ALERTS_URL, {
        timeoutMs: 12e3,
        headers: { Authorization: `apikey ${apiKey}` }
      });
      // Extract human-readable English strings from GTFS-RT FeedMessage buffer if present
      const text = Buffer.from(buf).toString('utf8');
      const matches = Array.from(new Set(text.match(/[A-Za-z0-9][A-Za-z0-9 ,.'()\-/:]{18,95}/g) ?? []))
        .filter((s) => /train|ferry|bus|metro|light rail|trackwork|delay|service|parramatta|quay/i.test(s))
        .slice(0, 12);

      const now = Date.now();
      const events: any[] = matches.map((msg, idx) => ({
        id: `tfnsw-alert:${idx}`,
        kind: 'transit-alert',
        source: 'tfnsw-alerts',
        basis: 'observed',
        title: msg.trim(),
        detail: msg.trim(),
        place: /ferry/i.test(msg) ? 'Sydney Ferries' : /metro/i.test(msg) ? 'Sydney Metro' : /light rail/i.test(msg) ? 'Light Rail' : /bus/i.test(msg) ? 'Sydney Buses' : 'Sydney Trains',
        lat: -33.8614,
        lon: 151.2108,
        t: now,
        start: now,
        severity: /delay|cancel|suspend|disrupt/i.test(msg) ? 2 : 1,
        props: { state: 'live' }
      }));

      ctx.setEvents(events);
    } catch {
      ctx.setEvents([]);
    }
  }
});
