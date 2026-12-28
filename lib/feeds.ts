import { dayAt, canonical } from "./daily";
import { sources } from "./catalog";

const feeds = sources.filter((s) => s[2]);
export const batches = Math.ceil(feeds.length / 4);
function decode(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}
export function candidates(xml: string, day: string) {
  const raw = xml.match(/<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi) || [];
  const records = [];
  const seen = new Set<string>();
  for (const block of raw) {
    const tag = (name: string) =>
      decode(
        block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"))?.[1] ||
          "",
      );
    const title = tag("title");
    const links = [...block.matchAll(/<link\b[^>]*>/gi)].map((x) => x[0]);
    const alternate =
      links.find((x) => /\brel=["']alternate["']/i.test(x)) || links.find((x) => !/\brel=/i.test(x));
    const url = decode(alternate?.match(/\bhref=["']([^"']+)/i)?.[1] || "") || tag("link");
    const date = tag("published") || tag("pubDate") || tag("dc:date") || tag("updated");
    const timestamp = Date.parse(date);
    if (!title || !/^https:\/\//i.test(url) || !Number.isFinite(timestamp) || dayAt(timestamp) !== day)
      continue;
    if (!URL.canParse(url) || new URL(url).username || new URL(url).password) continue;
    const id = canonical(url);
    if (seen.has(id)) continue;
    seen.add(id);
    records.push({ title: title.slice(0, 220), url, sourceDate: date });
  }
  return { seen: raw.length, records };
}
export async function collect(index: number, day: string, offset: number) {
  const results = await Promise.all(
    feeds.slice(index * 4, index * 4 + 4).map(async ([source, , url]) => {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(8500),
          headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
        });
        if (!response.ok) throw Error(String(response.status));
        const xml = await response.text();
        if (!/<(rss|feed|rdf:RDF)\b/i.test(xml)) throw Error("非订阅内容");
        const { seen, records } = candidates(xml, day);
        return {
          source,
          seen,
          total: records.length,
          records: records.slice(offset, offset + 40),
          next: records.length > offset + 40 ? offset + 40 : null,
        };
      } catch (e) {
        return { source, error: e instanceof Error ? e.message : "读取失败" };
      }
    }),
  );
  return { day, index, batches, results };
}
