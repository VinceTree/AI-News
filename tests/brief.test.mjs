import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  mergeEntry,
  distinctStories,
  platform,
  archived,
  canonical,
  dayAt,
  daySchema,
  entry,
  identifier,
  order,
  issue,
} from "../lib/daily.ts";
import { allowedEdition } from "../lib/daily.ts";
import { choose, creatorPage, isLane, models, papers, releases } from "../lib/discovery.ts";
import { writerAllowed } from "../lib/writer.ts";
import { candidates } from "../lib/feeds.ts";
import { searches, socialSources, writers, sources } from "../lib/catalog.ts";

const a = {
  key: "research-update",
  kind: "news",
  topic: "视觉",
  tier: "必读",
  title: "模型更新",
  source: "实验室",
  short: "摘要",
  summary: "变更说明",
  basis: "官网日期",
  url: "https://example.org/news",
};
const day = "2026-12-27";
test("上海时区的两个自然日边界", () => {
  assert.equal(dayAt(Date.parse("2026-12-26T15:59:59Z")), "2026-12-26");
  assert.equal(dayAt(Date.parse("2026-12-26T16:00:00Z")), day);
  assert.equal(dayAt(Date.parse("2026-12-27T15:59:59Z")), day);
  assert.equal(dayAt(Date.parse("2026-12-27T16:00:00Z")), "2026-12-28");
  assert.ok(!daySchema.safeParse("2026-02-29").success);
});
test("同日不同版本共享论文 ID，网址跟踪参数不参与比较", () => {
  const s = "https://arxiv.org/";
  assert.equal(
    identifier(day, { ...a, url: s + "html/2506.09985v2" }),
    identifier(day, { ...a, url: s + "abs/2506.09985" }),
  );
  assert.equal(canonical(s + "pdf/2506.09985v1.pdf"), canonical(s + "abs/2506.09985"));
  assert.equal(canonical(a.url + "/?utm_source=test#more"), a.url);
});
test("不发布无依据论文、无效链接和缺少覆盖说明的日报", () => {
  assert.ok(entry.safeParse(a).success);
  assert.ok(!entry.safeParse({ ...a, kind: "paper" }).success);
  assert.ok(!entry.safeParse({ ...a, url: "file:///example" }).success);
  assert.ok(!issue.safeParse({ day, articles: [a] }).success);
  assert.ok(
    entry.safeParse({ ...a, kind: "paper", original: "Paper", authors: "A", fallback: "仅有摘要" })
      .success,
  );
});
test("RSS 与 Atom 处理换日、CDATA 和实体，排除昨天之外的条目", () => {
  const rss =
    "<item><title><![CDATA[模型 &amp; 数据]]></title><link>https://example.org/a</link><pubDate>Sat, 26 Dec 2026 16:01:00 GMT</pubDate></item>";
  const atom =
    '<entry><title>beta</title><link href="https://example.org/b"/><published>2026-12-27T00:01:01Z</published></entry>';
  const r = candidates(rss + atom + rss.replace("16:01", "15:59"), day);
  assert.equal(r.seen, 3);
  assert.deepEqual(
    r.records.map((x) => x.title),
    ["模型 & 数据", "beta"],
  );
  assert.equal(r.records[1].url, "https://example.org/b");
});
test("排序先看日期再看重要性，固定源不重复", () => {
  const b = { ...a, day, id: "a" };
  assert.ok(order(b, { ...b, tier: "动态" }) < 0);
  assert.ok(order(b, { ...b, day: "2026-12-26" }) < 0);
  assert.equal(new Set(sources.map((x) => x[0])).size, sources.length);
});
test("数据库限制重复收藏，按读者隔离", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(new URL("../drizzle/0000_perpetual_hannibal_king.sql", import.meta.url), "utf8"),
  );
  db.prepare("insert into issues values (?,?,?)").run(day, "now", "{}");
  db.prepare("insert into articles values (?,?,?,?)").run("item", day, "{}", "abc");
  const save = db.prepare("insert or replace into bookmarks values (?,?,?)");
  for (const user of ["A", "A", "B"]) save.run(user, "item", "now");
  assert.equal(db.prepare("select count(*) n from bookmarks").get().n, 2);
  assert.throws(() => save.run("A", "absent", "now"));
  db.close();
});

test("只把四个平台的具体原帖和视频认作社交来源", () => {
  const examples = {
    X: "https://x.com/author/status/1234",
    Reddit: "https://www.reddit.com/r/LocalLLaMA/comments/abc123/a_post/",
    Facebook: "https://www.facebook.com/groups/demo/posts/123/",
    YouTube: "https://www.youtube.com/watch?v=abcdefghijk",
  };
  for (const [name, url] of Object.entries(examples)) {
    assert.equal(platform(url), name);
    assert.ok(entry.safeParse({ ...a, url }).success);
  }
  for (const url of [
    "https://www.youtube.com/@channel",
    "https://x.com/name",
    "https://www.facebook.com/demo",
    "https://reddit.com/r/LLM",
  ]) {
    assert.equal(platform(url), null);
    assert.ok(!entry.safeParse({ ...a, url }).success);
  }
  assert.equal(platform("https://x.com.example.org/u/status/1"), null);
  assert.equal(platform("https://www.facebook.com/story.php?story_fbid=abc&id=123"), "Facebook");
  assert.equal(platform("http://x.com/demo/status/1"), null);
  assert.equal(platform("nonsense"), null);
});
test("相同帖子、短链接、评论链接和分享参数不应重复入库", () => {
  assert.equal(
    canonical("https://twitter.com/author/status/123?s=2"),
    canonical("https://x.com/i/web/status/123"),
  );
  assert.equal(
    canonical("https://old.reddit.com/r/test/comments/a61/title/abc/"),
    canonical("https://reddit.com/comments/a61/"),
  );
  assert.equal(
    canonical("https://youtu.be/abcdefghijk?si=x"),
    canonical("https://www.youtube.com/watch?v=abcdefghijk&t=19s"),
  );
  assert.equal(
    canonical("https://facebook.com/demo/posts/123?fbclid=x"),
    canonical("https://www.facebook.com/demo/posts/123/"),
  );
});
test("正式发布的优先级高于一般社交帖，低价值转载不进入新增日报", () => {
  assert.ok(
    order(
      { ...a, day, id: "post", tier: "关注", url: "https://x.com/a/status/1" },
      { ...a, day, id: "official" },
    ) > 0,
  );
  for (const domain of [
    "m.ithome.com",
    "www.douyin.com",
    "js.news.cn",
    "36kr.com",
    "techcrunch.com",
  ]) {
    assert.ok(!entry.safeParse({ ...a, url: "https://" + domain + "/story" }).success);
  }
  assert.ok(!sources.some((s) => archived(s[1])));
  assert.ok(writers.length >= 20);
  for (const [name, domain] of Object.entries({
    X: "x.com",
    Reddit: "reddit.com",
    Facebook: "facebook.com",
    YouTube: "youtube.com",
  })) {
    assert.ok(socialSources.some((s) => s[1].includes(domain)));
    assert.ok(searches("2027-01-01")[name].includes("after:2026-12-31 before:2027-01-02"));
  }
});
test("实战文章须有作者原文、可执行步骤、练习和验收标准，常读精选单列", () => {
  const post = {
    ...a,
    kind: "blog",
    skill: "入门",
    language: "英语",
    exercise: "试用",
    goal: "验证",
    steps: [
      { title: "一步", text: "输入" },
      { title: "二步", text: "检查" },
    ],
  };
  assert.ok(entry.safeParse(post).success);
  for (const k of ["skill", "language", "exercise", "goal", "steps"])
    assert.ok(!entry.safeParse({ ...post, [k]: undefined }).success);
  assert.ok(!entry.safeParse({ ...post, url: "https://example.org/" }).success);
  assert.ok(!entry.safeParse({ ...post, url: "https://x.com/person/status/688" }).success);
  const cov = { checked: [], failed: [], web: true, note: "", partial: true };
  assert.ok(
    !issue.safeParse({ day, coverage: cov, articles: [{ ...post, classicDate: day }] }).success,
  );
  assert.ok(
    issue.safeParse({ day, coverage: cov, articles: [{ ...post, classicDate: "2024-08-01" }] })
      .success,
  );
  assert.ok(
    order(
      { ...post, day, id: "today" },
      { ...post, day, classicDate: "2024-08-01", id: "classic" },
    ) < 0,
  );
});
test("Atom 优先原始发布日期和正文链接，跳过重复视频与仅更新的旧内容", () => {
  const body =
    '<entry><title>教程</title><link rel="self" href="https://example.org/feed"/><link href="https://www.youtube.com/watch?v=abcdefghijk&amp;t=1" rel="alternate"/><published>2026-12-26T16:01:00Z</published><updated>2026-12-28T04:15:00Z</updated></entry>';
  const parsed = candidates(body + body, day);
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].url, "https://www.youtube.com/watch?v=abcdefghijk&t=1");
  assert.equal(candidates(body, "2026-12-28").records.length, 0);
});

test("专业报道须有具体原文和独立来源的增量，演示和求助不得标成必读", () => {
  const reported = {
    ...a,
    url: "https://techcrunch.com/test",
    eventId: "model-release",
    impact: "有新证据",
    section: "重大发布",
    evidence: "原创报道",
    note: "局限",
  };
  assert.equal(entry.safeParse(reported).success, false);
  const links = [
    { name: "模型卡", url: "https://huggingface.co/org/project", contribution: "版本和参数" },
  ];
  assert.ok(entry.safeParse({ ...reported, links }).success);
  assert.ok(!entry.safeParse({ ...reported, links, url: "https://techcrunch.com/" }).success);
  assert.ok(!entry.safeParse({ ...reported, links, evidence: "社区讨论" }).success);
  assert.ok(!entry.safeParse({ ...reported, links, evidence: "作者演示" }).success);
  assert.ok(
    !entry.safeParse({
      ...reported,
      links: [{ ...links[0], url: "https://www.theverge.com/test" }],
    }).success,
  );
});
test("模型权重、论文登榜与版本更正各用各的时间口径", () => {
  const when = "2026-12-28";
  const repo = "unslothai/unsloth";
  const record = {
    html_url: "https://github.com/" + repo + "/releases/tag/v0.1.943-beta",
    tag_name: "v0.1.943-beta",
    published_at: "2026-12-28T15:48:55Z",
    updated_at: "2026-12-28T16:59:27Z",
  };
  assert.equal(releases([record], when, repo).length, 1);
  assert.equal(releases([record], "2026-12-29", repo).length, 0);
  const atom =
    "<entry><title>Dynamic v3.5</title><link href='" +
    record.html_url +
    "'/><updated>" +
    record.updated_at +
    "</updated></entry>";
  assert.match(candidates(atom, when).records[0].dateBasis, /需回查/);
  assert.equal(candidates(atom.replace("github.com", "news.example"), when).records.length, 0);
  assert.equal(
    models(
      [
        {
          id: "Dexmal/DM1-Flash",
          createdAt: "2026-12-25T04:10:08Z",
          lastModified: "2026-12-28T14:31:00Z",
        },
      ],
      when,
    )[0].review,
    true,
  );
  assert.equal(
    papers(
      [{ paper: { id: "2612.41456", title: "older", publishedAt: "2026-12-23T19:00:00Z" } }],
      when,
    )[0].review,
    true,
  );
  assert.equal(
    canonical("https://huggingface.co/papers/2612.04570"),
    canonical("https://arxiv.org/abs/2612.04570v2"),
  );
});
test("分组覆盖发布、性能、开源、产业与论文，候选保留小众来源并优先具体实验", () => {
  const queries = searches(day);
  for (const label of ["重大发布", "更新与性能", "社区与开源", "行业动态", "blog", "paper"])
    assert.ok(queries[label].length >= 3);
  const lead = {
    source: "A",
    url: "https://a.test/release",
    title: "Release: 4B benchmarks",
    snippet: "vs baseline",
    review: false,
  };
  const other = { ...lead, source: "B", url: "https://b.test/test", title: "Open weights" };
  const roundup = { ...lead, url: "https://a.test/top", title: "Top 10 daily digest" };
  const order = choose([roundup, lead, other, { ...lead, url: lead.url + "?utm_source=other" }]);
  assert.deepEqual(
    order.map((l) => l.url),
    [lead.url, other.url, roundup.url],
  );
});
test("同一事件合并多条报道，保留身份和原文链接；已有重复仅在主稿包含来源后折叠", () => {
  const primary = { ...entry.parse(a), day, id: "one", eventId: "app-event" };
  const extra = {
    ...primary,
    key: "extra",
    url: "https://example.net/article",
    source: "独立评测",
    id: "two",
    relatedTo: primary.key,
  };
  const combined = mergeEntry(primary, extra);
  assert.equal(combined.key, primary.key);
  assert.equal(combined.links.length, 1);
  assert.deepEqual(mergeEntry(combined, extra).links, combined.links);
  assert.equal(distinctStories([primary, extra]).length, 2);
  assert.equal(distinctStories([combined, extra]).length, 1);
  assert.equal(distinctStories([combined, { ...extra, day: "2026-12-26" }]).length, 2);
});
test("公开阅读和采编授权相互独立", async () => {
  const headers = { "X-Brief-Writer": "1" };
  const req = (host, more = {}) =>
    new Request("https://" + host + "/api/edition", {
      method: "POST",
      headers: { ...headers, ...more },
    });
  assert.ok(!(await writerAllowed(req("example.org"))));
  assert.ok(await writerAllowed(req("localhost")));
  const proof = "a".repeat(64);
  const digest = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof)),
  ).toString("hex");
  const auth = { "X-Brief-Proof": proof };
  assert.ok(await writerAllowed(req("example.org", auth), digest));
  assert.ok(!(await writerAllowed(req("example.org", auth), "c".repeat(64))));
  assert.ok(
    !(await writerAllowed(req("example.org", { ...auth, origin: "https://example.org" }), digest)),
  );
});
const story = {
  ...a,
  kind: "blog",
  skill: "深入",
  language: "中文",
  original: "我的短片工作流",
  exercise: "剪一条样片",
  goal: "给同伴试播",
  note: "模型不能证明事实",
  steps: ["粗剪", "分镜", "样片"].map((title) => ({ title, text: "核实" })),
  workshop: {
    tags: ["影音创作", "Prompt 分享"],
    tools: ["Codex"],
    input: "口播",
    output: "视频",
    prompts: [{ title: "审片", text: "按时间段列出修改" }],
    checks: ["核对时长", "核对画面"],
  },
};
test("高手博客必须包含可复用模板、明确边界和至少三步实践", () => {
  assert.ok(entry.safeParse(story).success);
  for (const item of [
    { ...story, note: undefined },
    { ...story, skill: "入门" },
    { ...story, steps: story.steps.slice(1) },
    { ...story, kind: "news" },
    { ...story, workshop: { ...story.workshop, prompts: [] } },
    { ...story, workshop: { ...story.workshop, checks: ["过一遍"] } },
  ])
    assert.equal(entry.safeParse(item).success, false);
  const base = entry.parse(story);
  assert.deepEqual(mergeEntry(base, { ...base, workshop: undefined }), base);
});
test("高手博客可以独立发布，不能借此提前发未来文章或普通日报", () => {
  const now = Date.parse("2026-12-28T16:01:00Z");
  const body = { day: "2026-12-29", articles: [story] };
  assert.equal(allowedEdition(body, true, now), true);
  assert.equal(allowedEdition(body, false, now), false);
  assert.equal(allowedEdition({ ...body, articles: [story, a] }, true, now), false);
  assert.equal(allowedEdition({ ...body, day: "2026-12-30" }, true, now), false);
  assert.equal(allowedEdition({ ...body, day: "2026-12-28" }, false, now), true);
});
test("作者主页按日期和署名文章入口采集，改版时暴露缺口", () => {
  assert.equal(isLane("studio"), true);
  assert.ok(
    searches(day).studio.some((q) => q.includes("卡兹克") && q.includes("after:2026-12-26")),
  );
  const card =
    '<div class="post--card color"><h2 class="post--card__title"><a href="https://www.woshipm.com/ai/123.html">视频实战</a></h2><time>2026-12-27</time></div>';
  const result = creatorPage(card + card.replace(day, "2026-12-26"), day);
  assert.equal(result.seen, 2);
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].source, "数字生命卡兹克");
  assert.ok(creatorPage("<html/>", day).error);
  const item = { source: "作者", section: "高手博客", snippet: "", review: false };
  assert.equal(
    choose([
      { ...item, title: "趋势洞察", url: "https://example.org/a" },
      { ...item, title: "我用 Codex 做视频的全流程", url: "https://example.org/b" },
    ])[0].title,
    "我用 Codex 做视频的全流程",
  );
});
