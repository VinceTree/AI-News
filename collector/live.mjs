import { get, clean, key } from "./net.mjs";
export async function publicSources(site, request = get) {
  const profiles = [],
    known = new Set();
  let offset = 0;
  do {
    const page = JSON.parse((await request(site + "/api/library?sources=1&offset=" + offset)).body);
    if (page.schema !== 1 || !Array.isArray(page.people) || !Array.isArray(page.urls))
      throw Error("unexpected-public-index");
    for (const { name, home, feed } of page.people) {
      if (typeof name === "string" && clean(home))
        profiles.push({ name, home: clean(home), feed: clean(feed), origin: "profile" });
    }
    for (const url of page.urls) if (key(url)) known.add(key(url));
    if (
      page.next !== null &&
      (!Number.isSafeInteger(page.next) || page.next <= offset || page.next > 500000)
    )
      throw Error("bad-offset");
    offset = page.next;
  } while (offset !== null);
  return { profiles, known };
}
export function sourcesByFeed(active) {
  const byFeed = new Map(),
    homes = new Map();
  for (const s of active) {
    if (clean(s.feed) && (!byFeed.has(key(s.feed)) || s.links))
      byFeed.set(key(s.feed), { ...s, feed: clean(s.feed) });
    if (clean(s.home) && !homes.has(key(s.home))) homes.set(key(s.home), s);
  }
  return { byFeed, homes };
}
