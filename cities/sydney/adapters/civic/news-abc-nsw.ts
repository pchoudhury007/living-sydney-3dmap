import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';

const FEED_URL = 'https://www.abc.net.au/news/feed/51120/rss.xml';
const SYDNEY_RE = /\b(sydney|nsw|new south wales|parramatta|western sydney|bondi|harbour|metro|tfnsw|rfs|ses|manly|penrith|liverpool|campbelltown|chatswood|north shore)\b/i;

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim();
}

function getTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? decodeXml(m[1]) : '';
}

export default defineAdapter({
  id: 'news-abc-nsw',
  intervalMs: 15 * 60e3,
  staleAfterMs: 60 * 60e3,
  async poll(ctx) {
    const res = await fetch(FEED_URL, {
      headers: { 'user-agent': 'living-sydney/1.0' }
    });
    if (!res.ok) throw new Error(`ABC RSS HTTP ${res.status}`);
    const xml = await res.text();
    const now = Date.now();

    const items = [...xml.matchAll(/<item[^>]*>([\s\S]*?)<\/item>/gi)].map((m, idx) => {
      const block = m[1];
      const title = getTag(block, 'title');
      const desc = getTag(block, 'description');
      const link = getTag(block, 'link');
      const pubRaw = getTag(block, 'pubDate');
      const parsed = Date.parse(pubRaw);
      const t = Number.isFinite(parsed) ? parsed : now - idx * 60e3;
      const isLocal = SYDNEY_RE.test(`${title} ${desc}`);
      return { idx, title, desc, link, t, isLocal };
    }).filter((x) => x.title.length > 0);

    // Prefer Sydney/NSW stories, then top up to 8 with latest Just In headlines
    const local = items.filter((x) => x.isLocal);
    const others = items.filter((x) => !x.isLocal);
    const picked = [...local, ...others].slice(0, 8);

    const events: CityEvent[] = picked.map((x) => ({
      id: `abc-news:${x.link || x.idx}`,
      kind: 'news',
      source: 'news-abc-nsw',
      basis: 'observed',
      title: x.title,
      detail: x.desc ? x.desc.slice(0, 200) : 'ABC News',
      place: x.isLocal ? 'Sydney / NSW' : 'ABC News',
      url: x.link || undefined,
      lat: -33.8688,
      lon: 151.2093,
      t: x.t,
      start: x.t,
      end: x.t + 6 * 60 * 60e3,
      severity: 1,
      props: { state: 'live' }
    }));

    ctx.setEvents(events);
  }
});
