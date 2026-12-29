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

import {
  ownerWrite,
  ownerAccess,
  rating,
  weight,
  selectBooks,
  profile,
  blogOf,
} from "../lib/library.ts";
import { decay } from "../lib/daily.ts";
const sample = {
  kind: "blog",
  id: "2026-01-02:alpha",
  key: "alpha",
  day: "2026-01-02",
  source: "A",
  title: "文章标题",
  original: "Test article",
  topic: "系统",
  short: "简述",
  summary: "摘要",
  basis: "原文",
  language: "英语",
  tier: "关注",
  skill: "入门",
  url: "https://example.org/blog/topic",
  links: [],
  steps: [],
  blog: {
    by: ["A", "贝塔"],
    subjects: ["系统"],
    type: "api",
    quality: 86,
    format: "索引",
    reason: "有可验证的成果",
  },
};
const p1 = {
  ...profile.parse({
    name: "B",
    roles: ["工程师"],
    aliases: ["贝塔"],
    fields: ["系统"],
    home: "https://example.org",
    bio: "介绍技术实测",
    reason: "实测对照可复核",
    reviewed: "2026-01-10",
    rubric: [5, 5, 5, 4, 5],
  }),
  manual: "观察",
};
test("按作者别名合并并在全库取交集，再分页", () => {
  const rows = Array.from({ length: 121 }, (_, i) => ({
    ...sample,
    id: String(i),
    blog: { ...sample.blog, by: i === 106 ? ["A", "贝塔"] : ["A"] },
  }));
  const result = selectBooks(
    rows,
    new URLSearchParams({
      pane: "全部文章",
      topic: "系统",
      who: "B",
      rank: "观察",
      role: "工程师",
      lang: "英语",
    }),
    [p1],
  );
  assert.equal(result.total, 1);
  assert.equal(result.selected[0].id, "106");
  assert.equal(
    selectBooks(rows, new URLSearchParams({ pane: "全部文章", who: "B", lang: "中文" }), [p1])
      .total,
    0,
  );
  assert.equal(
    selectBooks(rows, new URLSearchParams({ pane: "全部文章", offset: 108 }), [p1]).selected.length,
    13,
  );
  assert.equal(selectBooks(rows, new URLSearchParams({ id: "106", topic: "其他" }), [p1]).total, 1);
  assert.equal(blogOf({ ...sample, blog: undefined, source: "A、B", tags: ["绘画"] }).by[1], "B");
});
test("首发与实质修订分离，旧作补录不能进入当日精选", () => {
  const old = { ...sample, day: "2026-01-18", classicDate: "2026-01-02" };
  const query = new URLSearchParams({ pane: "每日精选", day: old.day });
  assert.equal(selectBooks([old], query, [p1]).total, 0);
  const revision = {
    date: "2026-01-18",
    kind: "新实验",
    change: "增加两个同配置的对照组",
    proof: "https://example.org/change",
  };
  const changed = { ...old, blog: { ...sample.blog, revision } };
  assert.equal(selectBooks([changed], query, [p1]).total, 1);
  assert.equal(mergeEntry(changed, old).blog.revision.date, revision.date);
  assert.equal(
    entry.safeParse({ ...old, blog: { ...old.blog, revision: { ...revision, kind: "排版" } } })
      .success,
    false,
  );
  assert.equal(
    entry.safeParse({ ...old, blog: { ...old.blog, revision: { ...revision, proof: "" } } })
      .success,
    false,
  );
  assert.equal(
    entry.safeParse({ ...old, blog: { ...old.blog, validity: "已被替代" } }).success,
    false,
  );
  assert.equal(canonical(sample.url + "/index.html?utm_medium=x"), canonical(sample.url));
});
test("不同技术的时间权重依次按 7、14、30、90、365 天折半", () => {
  assert.deepEqual(Object.values(decay), [7, 14, 30, 90, 365]);
  for (const [type, n] of Object.entries(decay)) {
    const a = { ...sample, blog: { ...sample.blog, type } },
      start = Date.parse(sample.day);
    const fresh = weight(a, "优质", start);
    assert.equal(weight(a, "优质", start + n * 86400000), fresh / 2);
    assert.ok(
      weight({ ...a, blog: { ...a.blog, validity: "部分过时" } }, "优质", start) < fresh / 2,
    );
  }
});
test("索引升级精读保留身份，遇到摘要补录不丢失精读", () => {
  const rich = {
    ...sample,
    key: "beta",
    blog: { ...sample.blog, format: "精读" },
    steps: Array.from({ length: 3 }, () => ({ title: "手动对照", text: "修改一个变量" })),
    exercise: "练习",
    goal: "验收",
    note: "限制",
  };
  assert.ok(entry.safeParse(sample).success);
  assert.ok(entry.safeParse(rich).success);
  const merged = mergeEntry(sample, rich);
  assert.equal(merged.key, sample.key);
  assert.equal(merged.blog.format, "精读");
  assert.equal(mergeEntry(merged, sample).steps.length, 3);
});
test("自动重评不覆盖手动选择，只有同源站主可写入", () => {
  assert.deepEqual(rating(p1.rubric, [93], "观察"), {
    auto: "核心",
    grade: "观察",
    manual: "观察",
  });
  assert.equal(rating(p1.rubric, [93], null).grade, "核心");
  assert.equal(rating([1, 1, 1, 1, 1], [12], null).grade, "观察");
  const url = "https://example.org/api/library",
    owner = "admin@example.org";
  const headers = {
    "Content-Type": "application/json",
    "X-Library-Action": "rank",
    Origin: "https://example.org",
    "oai-authenticated-user-id": "a",
    "oai-authenticated-user-email": owner,
  };
  const ok = new Request(url, { headers });
  assert.equal(ownerWrite(ok, owner), true);
  assert.equal(ownerAccess(ok), false);
  assert.equal(ownerWrite(ok, "someone@example.org"), false);
  assert.equal(
    ownerWrite(
      new Request(url, { headers: { ...headers, Origin: "https://other.example.org" } }),
      owner,
    ),
    false,
  );
  assert.equal(ownerWrite(new Request(url), owner), false);
});
test("作者源保留时间差异供复核，历史分页可以看到旧作", () => {
  const xml =
    '<feed><entry><published>2026-01-03T03:00Z</published><updated>2026-02-03T03:00Z</updated><title>Revision</title><link href="https://example.org/post" /></entry></feed>';
  assert.equal(candidates(xml, "2026-02-03").records.length, 0);
  const a = candidates(xml, "2026-02-03", "author").records[0];
  assert.match(a.dateBasis, /仅更新/);
  assert.match(a.sourceDate, /01-03/);
  assert.equal(candidates(xml, "", "archive").records.length, 1);
  assert.ok(isLane("global"));
});
test("作者表迁移保留旧记录，编辑资料时不覆盖手动级别", () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync("drizzle/0000_perpetual_hannibal_king.sql", "utf8"));
  sql.exec("INSERT INTO issues(day,updated,coverage) VALUES('2026-01-01','today','{}')");
  sql.exec(readFileSync("drizzle/0001_absent_johnny_storm.sql", "utf8"));
  assert.equal(sql.prepare("SELECT count(*) n FROM issues").get().n, 1);
  sql.exec(
    "INSERT INTO blog_authors(name,profile,updated,manual) VALUES('a','{}','2026-01-02','核心')",
  );
  sql.exec(
    "INSERT INTO blog_authors(name,profile,updated) VALUES('a','{}','2026-01-03') ON CONFLICT(name) DO UPDATE SET profile=excluded.profile,updated=excluded.updated",
  );
  assert.equal(sql.prepare("SELECT manual FROM blog_authors").get().manual, "核心");
  sql.close();
});
import { intake } from "../lib/intake.ts";
import { createHash } from "node:crypto";
test("原作只出现一次，推荐按页面合并，署名、收藏编号、时效与手动等级不受影响", () => {
  const a = {
    name: "Alice",
    url: "https://alice.example.com/posts/review",
    date: "2026-01-23",
    comment: "推荐者提出需要补充对照试验。",
  };
  const b = {
    ...a,
    name: "Sara",
    url: "https://sara.example.com/posts/review",
    date: "2026-01-24",
    comment: "复现实验后记录了额外的回归误差。",
  };
  const withRefs = (...recommendations) => ({
    ...sample,
    blog: { ...sample.blog, recommendations },
  });
  const both = mergeEntry(
    mergeEntry(sample, withRefs(a)),
    withRefs(b, {
      ...a,
      url: a.url + "?utm_source=abc",
      comment: "更新后的观点建议检查模型方差。",
    }),
  );
  const merged = mergeEntry(both, withRefs(b));
  assert.equal(merged.blog.recommendations.length, 2);
  assert.deepEqual(merged.blog.by, sample.blog.by);
  assert.equal(merged.blog.recommendations[1].comment, "更新后的观点建议检查模型方差。");
  assert.equal(merged.key, sample.key);
  assert.equal(merged.day, sample.day);
  assert.equal(merged.blog.revision, undefined);
  const now = Date.parse("2026-01-25");
  assert.equal(weight(merged, "优质", now), weight(sample, "优质", now));
  const filter = (q) =>
    selectBooks([merged], new URLSearchParams({ pane: "全部文章", format: "博主推荐", ...q }), [
      p1,
    ]);
  assert.equal(filter({ text: "Sara" }).total, 1);
  assert.equal(filter({ text: "模型方差" }).total, 1);
  assert.equal(filter({ who: "Alice" }).total, 0);
  assert.equal(filter({ who: "B", rank: "观察" }).total, 1);
  assert.ok(entry.safeParse(merged).success);
  for (const bad of [
    { name: "A" },
    { url: sample.url },
    { url: "javascript:alert(1)" },
    { date: "2999-10-11" },
  ])
    assert.equal(entry.safeParse(withRefs({ ...a, ...bad })).success, false);
});
test("预采集限定 GitHub 路径、日期与分片校验，过期、缺片和篡改均回退", async () => {
  const day = "2026-01-01",
    snapshot = day + "-23-1",
    part = "daily-0.json";
  let body = JSON.stringify({ day, snapshot, part: "daily", rows: [{ title: "Test" }] }) + "\n";
  const m = {
    schema: 1,
    day,
    snapshot,
    generatedAt: "2026-01-02T00:00:00.000Z",
    stats: { read: 1, attempted: 1 },
    pieces: [{ name: part, count: 1, sha256: createHash("sha256").update(body).digest("hex") }],
  };
  const request = async (url, opts) => {
    assert.equal(opts.redirect, "manual");
    const root = "https://raw.githubusercontent.com/VinceTree/AI-News/blog-candidates/";
    assert.ok(url === root + "latest.json" || url === root + snapshot + "/" + part);
    return new Response(url.endsWith("/latest.json") ? JSON.stringify(m) : body);
  };
  assert.equal((await intake(day, null, request)).ready, true);
  assert.equal((await intake(day, part, request)).rows[0].title, "Test");
  assert.equal((await intake("2026-01-02", null, request)).reason, "different-day");
  assert.equal((await intake(day, "daily-1.json", request)).reason, "unknown-piece");
  assert.equal((await intake(day, "../latest.json", request)).reason, "invalid-query");
  body += " ";
  assert.equal((await intake(day, part, request)).reason, "checksum");
  assert.equal(
    (await intake(day, null, async () => new Response("offline", { status: 404 }))).ready,
    false,
  );
});
test("原始文件服务失效时从同仓库读取，绝不跟随重定向", async () => {
  const day = "2026-01-01";
  const req = async (url, init) => {
    assert.equal(init.redirect, "manual");
    if (url.startsWith("https://raw.githubusercontent.com/"))
      return new Response(null, { status: 302, headers: { Location: "https://example.com/" } });
    assert.equal(
      url,
      "https://api.github.com/repos/VinceTree/AI-News/contents/latest.json?ref=blog-candidates",
    );
    assert.equal(init.headers.Accept, "application/vnd.github.raw+json");
    return Response.json({
      schema: 1,
      day,
      snapshot: day + "-11-1",
      generatedAt: "2026-01-02T00:00:00.000Z",
      stats: { read: 1, attempted: 1 },
      pieces: [{ name: "daily-0.json", count: 1, sha256: "a".repeat(64) }],
    });
  };
  assert.equal((await intake(day, null, req)).ready, true);
});

import { unpack, similar, modelName } from "../lib/search-model.ts";
import { fuse } from "../lib/fuse.ts";

test("语义结果合并后分页，关键词优先，别名与手动等级仍可筛选", () => {
  const rows = Array.from({ length: 22 }, (_, i) => ({
    ...sample,
    id: "doc-" + i,
    title: i === 0 ? "xyzzytext" : "其他文章",
    blog: { ...sample.blog, by: i === 21 ? ["贝塔"] : ["A"] },
  }));
  const scores = new Map(rows.map((a, i) => [a.id, 0.4 + i / 50]));
  const search = (filter = {}, hits = scores) =>
    selectBooks(
      rows,
      new URLSearchParams({ pane: "全部文章", text: "xyzzytext", ...filter }),
      [p1],
      Date.now(),
      hits,
    );
  const first = search(),
    next = search({ offset: "18" });
  assert.equal(first.total, 22);
  assert.deepEqual(
    first.selected.slice(0, 2).map((a) => a.id),
    ["doc-0", "doc-21"],
  );
  assert.equal(first.semanticIds.length, 17);
  assert.equal(next.semanticIds.length, 4);
  assert.equal(new Set([...first.selected, ...next.selected].map((a) => a.id)).size, 22);
  assert.deepEqual(search({ who: "B", rank: "观察" }).semanticIds, ["doc-21"]);
  assert.equal(search({ who: "B", lang: "中文" }).total, 0);
  assert.equal(search({}, new Map()).total, 1);
});
test("索引只接受同一模型，损坏或零向量可安全回退", () => {
  const table = JSON.parse(
    readFileSync(new URL("../lib/starter-vectors.json", import.meta.url), "utf8"),
  );
  assert.equal(table.model, modelName);
  const [id, vec] = table.rows[0];
  assert.ok(similar(vec, table).has(id));
  assert.equal(similar(vec, { ...table, model: "old" }).size, 0);
  assert.equal(similar("bad", table).size, 0);
  assert.equal(unpack("0." + Buffer.alloc(128, 128).toString("base64url")), undefined);
  assert.ok(table.rows.every(([, v]) => unpack(v)?.v.length === 128));
});
test("混合检索以少见术语区分语义接近的博客", () => {
  const docs = [
    { id: "a", title: "分块探索", short: "检索开销" },
    { id: "b", title: "分块探索", short: "向量索引的召回率" },
  ];
  const hits = fuse(
    "怎么优化向量索引的召回率",
    docs,
    new Map([
      ["a", 0.6],
      ["b", 0.59],
    ]),
  );
  assert.deepEqual([...hits.keys()], ["b", "a"]);
});
test("全站搜索分开合并精确结果与博客，并在分页前排除重复和跨栏目向量", () => {
  const code = readFileSync(new URL("../lib/storage.ts", import.meta.url), "utf8");
  const sql = code.match(/SELECT id,day,payload,semantic FROM \([\s\S]*?OFFSET \?3/)[0];
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE articles(id TEXT PRIMARY KEY,day TEXT,lookup TEXT,payload TEXT)");
    for (const [id, kind, lookup] of [
      ["a", "blog", "abc"],
      ["b", "paper", "abc"],
      ["c", "news", "else"],
      ["d", "blog", "else"],
      ["e", "paper", "else"],
    ])
      db.prepare("INSERT INTO articles VALUES(?,?,?,?)").run(
        id,
        "2026-02-03",
        lookup,
        JSON.stringify({ kind }),
      );
    const result = db
      .prepare(sql)
      .all({ "?1": "abc", "?2": JSON.stringify(["a", "e", "c", "d", "nonexistent"]), "?3": 0 });
    assert.deepEqual(
      result.map((r) => [r.id, r.semantic]),
      [
        ["a", 0],
        ["b", 0],
        ["d", 1],
      ],
    );
  } finally {
    db.close();
  }
});
