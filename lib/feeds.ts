import { dayAt, canonical } from "./daily";
import { sources, projects } from "./catalog";

const feeds = sources.filter((s) => s[2] && !projects.includes(s[0]));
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
export function candidates(
  xml: string,
  day: string,
  mode: "daily" | "archive" | "author" = "daily",
) {
  const raw = xml.match(/<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi) || [];
  const records = [];
  const seen = new Set<string>();
  for (const block of raw) {
    const tag = (name: string) =>
      decode(
        block.match(
          new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"),
        )?.[1] || "",
      );
    const title = tag("title");
    const links = [...block.matchAll(/<link\b[^>]*>/gi)].map((x) => x[0]);
    const alternate =
      links.find((x) => /\brel=["']alternate["']/i.test(x)) ||
      links.find((x) => !/\brel=/i.test(x));
    const url = decode(alternate?.match(/\bhref=["']([^"']+)/i)?.[1] || "") || tag("link");
    const posted = tag("published") || tag("pubDate") || tag("dc:date");
    const date = posted || tag("updated");
    const timestamp = Date.parse(date);
    if (!title || !/^https:\/\//i.test(url) || !Number.isFinite(timestamp)) continue;
    if (!URL.canParse(url) || new URL(url).username || new URL(url).password) continue;
    const actual = dayAt(timestamp);
    // Atom release entries often supply only updated, which can fall after midnight.
    const revisedRelease =
      !posted && new URL(url).hostname === "github.com" && url.includes("/releases/tag/");
    const updated = tag("updated") || tag("modified") || tag("dcterms:modified");
    const modified = Date.parse(updated);
    const revised =
      mode === "author" && actual < day && modified > timestamp && dayAt(modified) === day;
    if (
      mode !== "archive" &&
      !revised &&
      actual !== day &&
      !(revisedRelease && dayAt(timestamp - 86400000) === day)
    )
      continue;
    const id = canonical(url);
    if (seen.has(id)) continue;
    seen.add(id);
    const snippet = (
      tag("description") ||
      tag("summary") ||
      tag("media:description") ||
      tag("content")
    )
      .replace(/&lt;.*?&gt;/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 320);
    records.push({
      title: title.slice(0, 220),
      url,
      sourceDate: date,
      snippet,
      updated: modified > timestamp ? updated : undefined,
      dateBasis: revised
        ? "仅更新线索，核对版本差异"
        : posted
          ? "来源发布日期"
          : "仅更新时间，需回查首发",
    });
  }
  return { seen: raw.length, records };
}
export async function collect(index: number, day: string, offset: number) {
  const results = await Promise.all(
    feeds.slice(index * 4, index * 4 + 4).map(async ([source, , url]) => {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(8500),
          headers: {
            Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
          },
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
