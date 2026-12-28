import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { canonical, dayAt, daySchema, entry, identifier, order, issue } from "../lib/daily.ts";
import { candidates } from "../lib/feeds.ts";
import { sources } from "../lib/catalog.ts";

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
