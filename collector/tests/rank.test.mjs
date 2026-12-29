import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { prioritize } from "../v7-rank.mjs";
import { encoder, build } from "../build-index.mjs";
import { similar, unpack } from "../../lib/search-model.ts";

test("published blog vectors exclude news and use the browser model", async () => {
  const encode = await encoder();
  const result = await build(
    [
      { kind: "news", id: "1", title: "智能体" },
      {
        kind: "blog",
        id: "2",
        title: "机器人训练",
        short: "用于机器人的操作示范",
        summary: "robot demonstrations",
      },
    ],
    encode,
  );
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0][0], "2");
  assert.equal(unpack(result.rows[0][1]).v.length, 128);
  assert.ok(similar(await encode("机器人训练"), result).has("2"));
  assert.equal(similar("not-a-vector", result).size, 0);
  assert.equal(similar(await encode("智能体"), { ...result, model: "old" }).size, 0);
});

test("content quality uses different weights and does not publish source text", () => {
  const py = existsSync(".venv/Scripts/python.exe") ? ".venv/Scripts/python.exe" : "python";
  const result = spawnSync(
    py,
    [
      "-c",
      `from quality import assess,WEIGHTS
example='We built an implementation and ran a benchmark with 32 samples compared to a baseline. Limitations and latency. Reproduce with pip install. '
docs=[assess(t,example,["https://github.com/test/repo"],True) for t in ["Research","How to deploy","Survey","Production costs"]]
assert [x["quality"]["kind"] for x in docs]==["research","tutorial","survey","engineering"]
assert all(sum(v)==100 for v in WEIGHTS.values()) and len(set(x["quality"]["score"] for x in docs))>1
repeated=assess("Notes",(example+"\\n")*15,[],False)
assert 'repetition' in repeated["quality"]["flags"] and repeated["sketch"]
assert 'text' not in repeated
assert assess("News","buy now",[],False)["quality"]["score"]<docs[0]["quality"]["score"]`,
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
});
test("reposts remain reviewable without changing authors, dates or recommendation provenance", () => {
  const d = {
    score: 70,
    quality: { score: 90, flags: [] },
    posted: "2024-01-01",
    authors: ["A"],
    via: [{ kind: "recommendation" }],
  };
  const keys = Array.from({ length: 180 }, (_, i) => i);
  const ranked = prioritize(
    [
      { ...d, url: "one" },
      { ...d, url: "two", score: 60 },
      { url: "review", score: 42 },
    ],
    new Map([
      ["one", keys],
      ["two", keys.slice(1)],
    ]),
  );
  assert.equal(ranked[0].reviewLevel, "精读候选");
  const ref = ranked.find((r) => r.url === "two");
  assert.equal(ref.possibleRepost, "one");
  assert.equal(ref.posted, d.posted);
  assert.deepEqual(ref.via, d.via);
  assert.equal(ref.reviewLevel, "核验");
  assert.equal(ranked.find((r) => r.url === "review").reviewLevel, "核验");
});

test("reuses matching ID and content only, dropping deleted and non-blog documents", async () => {
  const encode = await encoder();
  const rows = ["a", "b", "c", "d"].map((id) => ({ kind: "blog", id, title: "学习智能体 " + id }));
  const old = new Map(),
    next = new Map(),
    log = [];
  await build(rows, encode, new Map(), old);
  const edited = [
    rows[0],
    { ...rows[1], short: "新增评估" },
    { ...rows[2], kind: "news" },
    { ...rows[3], id: "e" },
  ];
  const actual = await build(
    edited,
    (text) => {
      log.push(text);
      return encode(text);
    },
    old,
    next,
  );
  assert.equal(log.length, 2);
  assert.deepEqual([...next.keys()], ["a", "b", "e"]);
  assert.deepEqual(actual, await build(edited, encode));
  next.get("a").vector = "bad";
  const repaired = await build(edited, encode, next);
  assert.deepEqual(repaired, actual);
});
