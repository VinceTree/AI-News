import initial from "./starter-vectors.json";
import { type VectorTable, modelName, similar, unpack } from "./search-model";

const live = "https://raw.githubusercontent.com/VinceTree/AI-News/blog-index/vectors.json";
let cache: { until: number; table: VectorTable; backup: boolean } | undefined;
async function vectors() {
  if (cache && cache.until > Date.now()) return cache;
  try {
    let r: Response;
    const download = (url: string, accept: string) =>
      fetch(url, {
        signal: AbortSignal.timeout(3200),
        redirect: "manual",
        headers: { "User-Agent": "ZhixinAI-Blog/7", Accept: accept },
      });
    try {
      r = await download(live, "application/json, text/plain, */*");
      if (!r.ok) throw Error("raw unavailable");
    } catch {
      r = await download(
        "https://api.github.com/repos/VinceTree/AI-News/contents/vectors.json?ref=blog-index",
        "application/vnd.github.raw+json",
      );
    }
    if (!r.ok || !r.body || Number(r.headers.get("content-length")) > 8000000)
      throw Error("no index");
    const reader = r.body.getReader(),
      dec = new TextDecoder();
    let text = "",
      bytes = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 8000000) {
        await reader.cancel();
        throw Error("oversize");
      }
      text += dec.decode(value, { stream: true });
    }
    const table: VectorTable = JSON.parse(text + dec.decode());
    if (
      table.model !== modelName ||
      !Array.isArray(table.rows) ||
      !table.rows.length ||
      !table.rows.every(
        (a) =>
          Array.isArray(a) &&
          a.length === 2 &&
          /^\d{4}-\d\d-\d\d:[a-z0-9-]{2,90}$/.test(a[0]) &&
          typeof a[1] === "string" &&
          /^[a-z0-9]{1,5}\.[A-Za-z0-9_-]{171}$/.test(a[1]),
      )
    )
      throw Error("invalid index");
    cache = { table, until: Date.now() + 300000, backup: false };
  } catch {
    cache = { table: initial as VectorTable, until: Date.now() + 30000, backup: true };
  }
  return cache;
}
// No reader IDs or query results are cached. IDs are intersected with live blog records.
export async function semanticHits(p: URLSearchParams) {
  const vector = p.get("vec") || "";
  if (!unpack(vector)) return;
  const { table, backup } = await vectors();
  return { scores: similar(vector, table), status: { backup, indexed: table.rows.length } };
}
