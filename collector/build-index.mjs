import { Tokenizer } from "@huggingface/tokenizers";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { makeEncoder, searchText, modelName } from "../lib/search-model.ts";
import { close, get } from "./net.mjs";
export async function encoder() {
  const root = new URL("../public/bekko-v1/", import.meta.url);
  const t = new Tokenizer(JSON.parse(await readFile(new URL("tokenizer.json", root), "utf8")), {});
  return makeEncoder(
    (s) => t.encode(s, { add_special_tokens: false }).ids,
    async (id) => {
      const bytes = await readFile(new URL(id + ".bin", root));
      return new Uint8Array(bytes).buffer;
    },
  );
}
export async function posts() {
  const articles = [];
  while (true) {
    const url =
      "https://zhixin-ai-daily-7p4h.dearmacaron2048.chatgpt.site/api/library?pane=" +
      encodeURIComponent("全部文章") +
      "&offset=" +
      articles.length;
    const v = JSON.parse((await get(url)).body);
    if (
      !Array.isArray(v.items) ||
      !v.items.length ||
      v.items.some((a) => a.kind !== "blog" || !a.id)
    )
      throw Error("Incomplete blog response");
    articles.push(...v.items);
    if (!v.hasMore) {
      if (articles.length !== v.total || new Set(articles.map((a) => a.id)).size !== v.total)
        throw Error("Changed catalog, retry later");
      return articles;
    }
  }
}
export async function build(articles, encode) {
  const rows = [];
  for (const a of articles) {
    if (a.kind !== "blog") continue;
    const vector = await encode(searchText(a));
    if (vector) rows.push([a.id, vector]);
  }
  rows.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (!rows.length) throw Error("empty index");
  return { model: modelName, rows };
}
if (
  process.argv[1] &&
  import.meta.url === (await import("node:url")).pathToFileURL(process.argv[1]).href
) {
  try {
    const table = await build(await posts(), await encoder());
    await mkdir(".run", { recursive: true });
    await writeFile(".run/vectors.json", JSON.stringify(table) + "\n");
    console.log("blog vectors", table.rows.length);
  } finally {
    await close();
  }
}
