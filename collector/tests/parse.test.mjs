import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { discoverFeeds } from "feedscout";
import { clean, key, close } from "../net.mjs";
import { parse, collectOnce, score, day, seeds } from "../parse.mjs";
import { after } from "node:test";
after(close);
test("pinned public seed inventories are intact", () => {
  const { blogs, feeds } = seeds();
  assert.equal(blogs.length, 59);
  assert.equal(feeds.length, 78);
  assert.ok(blogs.some((x) => x.name.includes("Gundersen")));
});
test("automatic feed discovery uses the bounded transport", async () => {
  const result = await discoverFeeds(
    {
      url: "https://example.org/",
      content: '<head><link rel="alternate" type="application/rss+xml" href="/index.xml"></head>',
    },
    {
      methods: ["html"],
      fetchFn: async (url) => ({
        url,
        status: 200,
        headers: new Headers({ "content-type": "application/rss+xml" }),
        body: '<rss version="2.0"><channel><title>Alice</title></channel></rss>',
      }),
    },
  );
  assert.equal(result[0].url, "https://example.org/index.xml");
});
test("author, source time, revision and external link survive Atom parsing", () => {
  const [a] = parse(
    '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Lesson</title><link href="/one"/><author><name>Alice</name></author><published>2026-10-01T17:00:00Z</published><updated>2026-10-08T00:00:00Z</updated><summary type="html">&lt;a href="https://other.org/note"&gt;note&lt;/a&gt;</summary></entry></feed>',
    "https://example.org/atom",
  );
  assert.equal(a.posted, "2026-10-02");
  assert.equal(a.updated, "2026-10-08");
  assert.deepEqual(a.authors, ["Alice"]);
  assert.equal(a.links[0], "https://other.org/note");
  assert.equal(day("no date"), "");
});
test("deduplicate the original while retaining two distinct recommendations", () => {
  const row = {
    url: "https://example.org/post",
    score: 30,
    via: [{ kind: "recommendation", url: "https://alice.com/one" }],
  };
  const other = {
    ...row,
    url: row.url + "/?utm_source=feed",
    via: [{ kind: "recommendation", url: "https://bob.com/2" }],
  };
  const out = collectOnce([row, row, other]);
  assert.equal(out.length, 1);
  assert.equal(out[0].via.length, 2);
  assert.ok(
    score({ title: "Agent baseline benchmark and limitations" }) >
      score({ title: "AI weekly roundup" }),
  );
});
test("never publish credential, non-web or private literal addresses", () => {
  for (const a of [
    "file:///tmp/demo",
    "https://user:pw@example.org/",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://x.test/?api_key=example",
    "http://localhost/",
  ])
    assert.equal(clean(a), "");
  assert.equal(key("https://example.org/a/index.html?utm_campaign=x"), "https://example.org/a");
});
test("Trafilatura parses local content and sitemap offline, preserving only metadata", () => {
  const jobs = [
    { kind: "reading" },
    {
      kind: "map",
      url: "https://example.org/sitemap.xml",
      body: '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.org/machine-learning/</loc></url></urlset>',
    },
    {
      kind: "post",
      url: "https://example.org/long",
      body:
        '<html><head><title>Test article</title><meta name="author" content="Alice Yang"></head><body><article><h1>Example</h1><p>' +
        "A sample paragraph describes a published experiment and its baseline for testing an AI model. ".repeat(
          18,
        ) +
        "</p></article></body></html>",
    },
  ];
  const proc = spawnSync(
    existsSync(".venv/Scripts/python.exe") ? ".venv/Scripts/python.exe" : "python",
    ["-W", "ignore", "extract.py"],
    {
      input: jobs.map((j) => JSON.stringify(j)).join("\n") + "\n",
      encoding: "utf8",
      timeout: 60000,
    },
  );
  assert.equal(proc.status, 0, proc.stderr);
  const [reading, urls, article] = proc.stdout
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  assert.equal(reading.length, 216);
  assert.ok(urls[0].includes("machine-learning"));
  assert.ok(article.chars > 200);
  assert.equal(article.names[0], "Alice Yang");
  assert.equal(article.text, undefined);
});
test("a popular new referral cannot overwrite an older original", () => {
  const url = "https://example.org/blog/original";
  const original = {
    url,
    title: "Original",
    posted: "2024-12-01",
    authors: ["A"],
    via: [{ kind: "archive", url: "https://example.org/rss" }],
    score: 1,
  };
  const ref = {
    url,
    title: "Link",
    authors: [],
    via: [{ kind: "recommendation", url: "https://ref.example.com/blog/post", date: "2026-12-28" }],
    score: 90,
  };
  for (const rows of [
    [ref, original],
    [original, ref, ref],
  ]) {
    const [picked] = collectOnce(rows);
    assert.equal(picked.posted, original.posted);
    assert.equal(picked.title, "Original");
    assert.equal(picked.via.length, 2);
  }
});
import { publicSources, sourcesByFeed } from "../live.mjs";
test("a new author enters the next scan automatically, including paginated known URLs", async () => {
  const author = {
    name: "New author",
    home: "https://example.org/",
    feed: "https://example.org/rss",
    manual: "观察",
  };
  const live = await publicSources("https://example.net", async (url) => {
    const offset = Number(new URL(url).searchParams.get("offset"));
    return {
      body: JSON.stringify({
        schema: 1,
        people: offset ? [] : [author],
        urls: ["https://example.org/" + offset],
        next: offset ? null : 500,
      }),
    };
  });
  const { byFeed } = sourcesByFeed([...live.profiles, { ...author, name: "Directory duplicate" }]);
  assert.equal(byFeed.size, 1);
  assert.equal(byFeed.get(author.feed).name, author.name);
  assert.equal(byFeed.get(author.feed).manual, undefined);
  assert.equal(live.known.size, 2);
});
import { recoveryHomes, register } from "../live.mjs";
test("recover moved feeds once, ignore comments, do not retry access denials", () => {
  const old = {
    name: "Research",
    home: "https://example.org/lab/",
    feed: "https://example.org/feed",
  };
  const { byFeed } = sourcesByFeed([old]);
  for (const reason of ["HTTP-403", "HTTP-429", "timeout"])
    assert.equal(recoveryHomes([{ url: old.feed, reason }], byFeed).length, 0);
  const [s] = recoveryHomes([{ url: old.feed, reason: "HTTP-404" }], byFeed);
  const newUrl = "https://example.org/lab/atom.xml";
  const added = register(
    [
      s,
      { ...s, feed: newUrl },
      { ...s, feed: newUrl },
      { ...s, feed: "https://example.org/comments/feed/" },
    ],
    byFeed,
  );
  assert.equal(added.length, 1);
  assert.equal(added[0].feed, newUrl);
  assert.equal(added[0].replaces, old.feed);
});
