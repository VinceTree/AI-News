import { classify, prioritize } from "./v7-rank.mjs";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { discoverFeeds, discoverBlogrolls } from "feedscout";
import { parseOpml } from "feedsmith";
import { creators, writers, globalWriters } from "../lib/catalog.ts";
import { clean, close, get, key, host } from "./net.mjs";
import { day, dayAt, xmlSafe, parse, seeds, topical, collectOnce, score } from "./parse.mjs";
import { publicSources, sourcesByFeed, articleFeed, recoveryHomes, register } from "./live.mjs";
const site = "https://zhixin-ai-daily-7p4h.dearmacaron2048.chatgpt.site";
const now = Date.now(),
  target = process.argv[2] || dayAt(now - 86400000);
if (
  !/^\d{4}-\d\d-\d\d$/.test(target) ||
  dayAt(Date.parse(target)) !== target ||
  target >= dayAt(now)
)
  throw Error("Expected a completed Shanghai day");
const index = Math.floor(Date.parse(target) / 86400000),
  stamp = process.env.GITHUB_RUN_ID
    ? process.env.GITHUB_RUN_ID + "-" + process.env.GITHUB_RUN_ATTEMPT
    : "local";
const snapshot = target + "-" + stamp;
const output = ".run/" + snapshot;
mkdirSync(output, { recursive: true });
const py = spawn(
  existsSync(".venv/Scripts/python.exe") ? ".venv/Scripts/python.exe" : "python",
  ["-W", "ignore", "extract.py"],
  { stdio: ["pipe", "pipe", "inherit"] },
);
const lines = createInterface({ input: py.stdout })[Symbol.asyncIterator]();
let queue = Promise.resolve();
function extract(kind, url = "", body = "") {
  queue = queue.then(async () => {
    py.stdin.write(JSON.stringify({ kind, url, body }) + "\n");
    const answer = await lines.next();
    if (answer.done) throw Error("parser-stopped");
    return JSON.parse(answer.value);
  });
  return queue;
}
async function pool(list, work, limit = 6) {
  let i = 0;
  return Promise.all(
    Array.from({ length: Math.min(limit, list.length) }, async () => {
      while (i < list.length) await work(list[i++]);
    }),
  );
}
function rotate(list, count) {
  if (list.length <= count) return list;
  const i = (index * count) % list.length;
  return [...list.slice(i), ...list.slice(0, i)].slice(0, count);
}
const snippets = new Map(),
  sketches = new Map();
const errors = [],
  sources = [],
  discovered = [],
  leads = [],
  backfill = [],
  outbound = [],
  known = new Set(),
  uniqueAuthors = new Map();
let profiles = [],
  coverage = false;
const problem = (url, e) => {
  const message = String(e?.message || "");
  errors.push({
    url: clean(url),
    reason:
      /^(?:HTTP-\d+|too-large|invalid-url|redirect-limit|nonpublic-address|no-valid-feed|unsupported-xml|empty-feed|unsupported)$/.test(
        message,
      )
        ? message
        : e?.name === "TimeoutError"
          ? "timeout"
          : "fetch-or-parse",
  });
};
function candidate(r, source, kind) {
  const url = clean(r.url);
  if (!url) return;
  if (r.text) snippets.set(url, r.text.slice(0, 500));
  const item = {
    url,
    title: r.title?.slice(0, 220) || "",
    posted: r.posted || "",
    updated: r.updated || "",
    basis: r.basis || "",
    authors: r.authors || [],
    relevant: topical.test((r.title || "") + " " + (r.text || "")),
    score: score(r),
    via: [{ kind, name: source.name, url: source.feed || source.home }],
  };
  if (kind === "first" || kind === "update" || kind === "check-date") leads.push(item);
  else backfill.push(item);
}
const skip =
  /^(?:www\.)?(?:x\.com|twitter\.com|github\.com|arxiv\.org|huggingface\.co|youtube\.com|linkedin\.com|news\.ycombinator\.com|bsky\.app|t\.co|facebook\.com|reddit\.com|lobste\.rs|en\.wikipedia\.org)$/;
function refer(r, name, url, kind) {
  if (
    !url ||
    !key(url) ||
    host(url) === host(r.url) ||
    skip.test(host(url)) ||
    /\.(?:js|jpg|pdf|png|mp4|gif|svg|css|zip|webp)$/i.test(new URL(url).pathname)
  )
    return;
  outbound.push({
    url,
    title: "",
    authors: [],
    posted: "",
    updated: "",
    score: r.score || score(r),
    via: [{ kind, name, url: r.url, date: r.posted || "" }],
  });
}
async function probe(s) {
  try {
    const page = await get(s.home);
    const input = { url: page.url, content: page.body, headers: page.headers };
    let total = 0;
    const fetchFn = (url) => {
      if (++total > 6) throw Error("budget");
      return get(url);
    };
    const opt = { methods: ["html", "headers"], fetchFn };
    const feeds = (await discoverFeeds(input, opt))
      .filter((f) => f.isValid && articleFeed(f.url))
      .slice(0, 3);
    for (const f of feeds)
      discovered.push({ ...s, feed: clean(f.url), origin: s.origin || "discovered" });
    if (!feeds.length) problem(page.url, Error("no-valid-feed"));
    if (total < 6) {
      const rolls = await discoverBlogrolls(input, opt);
      for (const list of rolls.filter((f) => f.isValid).slice(0, 1)) {
        const roll = await get(list.url);
        const groups = parseOpml(xmlSafe(roll.body)).body?.outlines || [];
        for (const o of groups
          .flatMap((g) => g.outlines || [g])
          .filter((o) => o.xmlUrl && clean(o.xmlUrl))
          .slice(0, 12)) {
          uniqueAuthors.set(key(o.xmlUrl), {
            name: (o.text || o.title || "").slice(0, 120),
            home: clean(o.htmlUrl) || "",
            feed: clean(o.xmlUrl),
            origin: "blogroll",
            foundAt: page.url,
          });
        }
      }
    }
  } catch (e) {
    problem(s.home, e);
  }
}
async function scan(s) {
  try {
    const r = await get(s.feed),
      rows = parse(r.body, r.url);
    if (!rows.length) throw Error("empty-feed");
    sources.push({
      name: s.name,
      url: r.url,
      replaces: s.replaces,
      count: rows.length,
      latest: rows
        .map((x) => x.posted)
        .sort()
        .at(-1),
      origin: s.origin,
    });
    let top = 0;
    for (const row of rows) {
      if (row.posted > target || (row.updated > target && !row.posted)) continue;
      const primary = row.posted === target,
        update = row.updated === target && !primary;
      const relevant = topical.test(row.title + " " + row.text);
      if (s.links) {
        if (relevant && (primary || update || top++ < 4))
          refer(row, s.name, row.links[0], "recommendation");
        continue;
      }
      if (primary || update) {
        candidate(row, s, primary ? "first" : row.posted ? "update" : "check-date");
        if (relevant) for (const u of row.links.slice(0, 3)) refer(row, s.name, u, "citation");
      } else if (row.posted && relevant && !known.has(key(row.url)) && top++ < 2)
        candidate(row, s, "archive");
    }
  } catch (e) {
    problem(s.feed, e);
  }
}
async function detail(item) {
  try {
    const res = await get(item.url);
    if (!/html/i.test(res.headers.get("content-type") || "")) return;
    const d = await extract("post", res.url, res.body);
    if (!d?.chars) return;
    const hint = clean(d.canonical, res.url);
    const final = hint && host(hint) === host(res.url) ? hint : res.url;
    if (key(final) !== key(item.url)) item.alias = item.url;
    item.url = final;
    item.title = item.title || d.title;
    item.relevant ||= topical.test(item.title);
    item.authors = [
      ...new Set([...item.authors, ...d.names, ...(!d.names.length && d.author ? [d.author] : [])]),
    ]
      .filter((t) => !t.includes("@"))
      .slice(0, 12);
    item.dateHint = day(d.published) || day(d.dateHint);
    item.quality = d.quality;
    if (d.sketch?.length) sketches.set(item.url, d.sketch);
    item.chars = d.chars;
    item.code = d.code;
    item.signals = d.signals;
    item.score += Math.min(9, d.signals) + (d.code ? 6 : 0) + (d.chars >= 1800 ? 5 : 0);
    if (
      !item.via.some((v) => v.kind === "citation" || v.kind === "recommendation") &&
      topical.test(item.title)
    ) {
      const refs = [...new Set(d.refs.map((u) => clean(u, final)).filter(Boolean))];
      for (const u of refs.slice(0, 10))
        refer(item, item.authors[0] || item.via[0].name, u, "citation");
    }
  } catch (e) {
    problem(item.url, e);
  }
}
function publish(data, stats) {
  const pieces = [];
  for (const [part, rows] of Object.entries(data)) {
    for (let i = 0; i < rows.length; i += 24) {
      const chunk = rows.slice(i, i + 24),
        name = part + "-" + i / 24 + ".json";
      const content = JSON.stringify({ day: target, snapshot, part, rows: chunk }) + "\n";
      writeFileSync(output + "/" + name, content);
      pieces.push({
        name,
        count: chunk.length,
        sha256: createHash("sha256").update(content).digest("hex"),
      });
    }
  }
  const meta = {
    schema: 1,
    day: target,
    snapshot,
    generatedAt: new Date().toISOString(),
    stats,
    pieces,
  };
  writeFileSync(".run/latest.json", JSON.stringify(meta, null, 2) + "\n");
  console.log(JSON.stringify(stats));
}
async function run() {
  const { blogs, feeds } = seeds();
  const reading = await extract("reading");
  if (!reading?.length) throw Error("reading-list-empty");
  const fixed = [...writers, ...creators, ...globalWriters].map(([name, home, feed]) => ({
    name,
    home,
    feed,
    origin: "fixed",
  }));
  try {
    const live = await publicSources(site);
    profiles = live.profiles;
    for (const url of live.known) known.add(url);
    coverage = true;
  } catch (e) {
    problem(site + "/api/library", e);
  }
  console.log(
    "author profiles",
    profiles.length,
    "directory links",
    blogs.length,
    feeds.length,
    reading.length,
  );
  const active = [
    ...profiles,
    ...fixed,
    ...feeds.filter(
      (s) => !["AI Papers & Aggregators", "AI Coding & Agent Tools"].includes(s.category),
    ),
    {
      name: "Simon Willison",
      home: "https://simonwillison.net/",
      feed: "https://simonwillison.net/atom/links/",
      origin: "link-blog",
      links: true,
    },
  ];
  const { byFeed, homes } = sourcesByFeed(active);
  const missing = [...homes.values()].filter(
    (s) => !s.feed && ![...byFeed.values()].some((f) => key(f.home) === key(s.home)),
  );
  const extra = blogs.filter((s) => !homes.has(key(s.home)));
  const refresh = rotate(
    [...homes.values()].filter((s) => s.feed && s.origin === "profile"),
    6,
  );
  await pool([...missing, ...rotate(extra, 14), ...refresh], probe);
  register(discovered, byFeed);
  console.log("feed scan", byFeed.size);
  await pool([...byFeed.values()], scan);
  const repair = recoveryHomes(errors, byFeed);
  const start = discovered.length;
  await pool(repair, probe, 3);
  await pool(register(discovered.slice(start), byFeed), scan, 3);
  if (!sources.length) throw Error("no-readable-sources");
  const mapSources = rotate(
    [...homes.values()].filter((s) => s.origin === "profile" && s.home),
    5,
  );
  await pool(mapSources, async (s) => {
    const map = new URL("/sitemap.xml", s.home).href;
    try {
      let r = await get(map),
        links = await extract("map", r.url, r.body);
      if (links?.some((v) => /\.xml$/.test(v))) {
        const child = links
          .filter((v) => clean(v) && host(v) === host(map) && /\.xml$/.test(v))
          .sort((a, b) => Number(/post|blog/.test(b)) - Number(/post|blog/.test(a)))[0];
        if (child) {
          r = await get(child);
          links = await extract("map", r.url, r.body);
        }
      }
      const articles = (links || [])
        .map((v) => clean(v))
        .filter(
          (u) =>
            u &&
            host(u) === host(map) &&
            !known.has(key(u)) &&
            !/\/(category|tag|tags|page|author)\/|\.(xml|jpg|png|pdf)$/i.test(u) &&
            topical.test(new URL(u).pathname.replaceAll("-", " ")),
        );
      for (const u of rotate(articles, 3)) candidate({ url: u }, s, "sitemap");
    } catch (e) {
      problem(map, e);
    }
  });
  for (const r of rotate(
    reading.filter((x) => clean(x.url) && !known.has(key(x.url))),
    8,
  )) {
    candidate(
      { url: r.url, title: r.title },
      { name: r.source, home: "https://github.com/seyonv/agentic-reading-list" },
      "reading-list",
    );
  }
  const recent = collectOnce(leads),
    old = collectOnce(backfill);
  const semanticEnabled = await classify([...recent, ...old.slice(0, 80)], snippets);
  snippets.clear();
  recent.sort((a, b) => b.score - a.score);
  old.sort((a, b) => b.score - a.score);
  const originalFeeds = new Set(fixed.map((s) => key(s.feed)).filter(Boolean));
  const fromBaseline = (r) => r.via.some((v) => originalFeeds.has(key(v.url)));
  await pool(
    [
      ...new Set([
        ...recent.slice(0, 64),
        ...old.filter((x) => x.via.some((v) => v.kind === "sitemap" || v.kind === "reading-list")),
        ...old.slice(0, 6),
      ]),
    ],
    detail,
    4,
  );
  const refs = collectOnce(outbound)
    .sort(
      (a, b) =>
        Number(b.via.some((v) => v.kind === "recommendation")) -
          Number(a.via.some((v) => v.kind === "recommendation")) || b.score - a.score,
    )
    .slice(0, 160);
  await pool(refs.slice(0, 40), detail, 4);
  const all = prioritize(collectOnce([...recent, ...old, ...refs]), sketches);
  const byDay = [],
    review = [],
    archive = [],
    relations = [];
  for (const row of all) {
    if (row.via.some((v) => ["first", "check-date", "update"].includes(v.kind)))
      (row.relevant ? byDay : review).push(row);
    else if (row.via.some((v) => ["citation", "recommendation"].includes(v.kind)))
      relations.push(row);
    else if (!known.has(key(row.url))) archive.push(row);
  }
  const tracked = new Set(profiles.map((s) => key(s.home)));
  for (const s of [...blogs, ...discovered, ...feeds.filter((s) => s.category === "Individuals")]) {
    if (!tracked.has(key(s.home))) uniqueAuthors.set(key(s.home), s);
  }
  for (const r of relations) {
    if (!r.chars || !r.title) continue;
    const name = r.authors[0] || "",
      home = new URL("/", r.url).href;
    if (!tracked.has(key(home)))
      uniqueAuthors.set(key(r.url), {
        name,
        home,
        foundAt:
          r.via.find((v) => ["recommendation", "citation"].includes(v.kind))?.url || r.via[0].url,
        sample: r.url,
        origin: "reference",
      });
  }
  const candidates = [...uniqueAuthors.values()];
  const counts = {
    semanticEnabled,
    assessed: all.filter((r) => r.quality).length,
    potentialReposts: all.filter((r) => r.possibleRepost).length,
    deepCandidates: byDay.filter((r) => r.reviewLevel === "精读候选").length,
    profiles: profiles.length,
    profilesRead: coverage,
    known: known.size,
    personalSeeds: blogs.length,
    opmlSeeds: feeds.length,
    readingSeeds: reading.length,
    attempted: byFeed.size,
    read: sources.length,
    failed: errors.length,
    priorFeedMatches: [...byDay, ...review].filter(fromBaseline).length,
    additionalDaily: byDay.filter((r) => !fromBaseline(r)).length,
    unindexedDaily: byDay.filter((r) => !known.has(key(r.url))).length,
    dynamicFeeds: [...byFeed.values()].filter(
      (s) => s.origin === "profile" && !originalFeeds.has(key(s.feed)),
    ).length,
    dayCandidates: byDay.length,
    review: review.length,
    feedErrors: byFeed.size - sources.length,
    rediscovered: sources.filter((s) => s.replaces).length,
    archive: archive.length,
    related: relations.length,
    authors: candidates.length,
    analyzed: all.filter((x) => x.chars).length,
    merged: leads.length + backfill.length + refs.length - all.length,
  };
  publish(
    {
      daily: byDay,
      review,
      related: relations,
      history: archive,
      authors: candidates,
      coverage: sources,
      failures: errors,
    },
    counts,
  );
}
try {
  await run();
} finally {
  py.stdin.end();
  await close();
}
