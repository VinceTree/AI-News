const base = new URL(process.argv[2] || "http://127.0.0.1:5173");
if (!["127.0.0.1", "localhost"].includes(base.hostname) || base.protocol !== "http:")
  throw Error("Only local development is supported");
const draft = {
  day: "2000-01-01",
  coverage: { checked: [], failed: [], web: false, note: "本地演示数据", partial: true },
  articles: [
    {
      key: "local-example",
      kind: "news",
      tier: "关注",
      title: "本地演示 · 日报已经可以写入",
      source: "本地示例",
      topic: "功能检查",
      url: "https://example.org/",
      short: "演示用内容。",
      summary: "可测试收藏、筛选及历史搜索。",
      basis: "演示日期",
      cover: "Local demo",
    },
  ],
};
const r = await fetch(new URL("/api/edition", base), {
  method: "POST",
  redirect: "error",
  headers: { "Content-Type": "application/json", "X-Brief-Writer": "1" },
  body: JSON.stringify(draft),
});
console.log(r.status, await r.text());
if (!r.ok) process.exitCode = 1;
