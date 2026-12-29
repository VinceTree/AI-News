import { readFile } from "node:fs/promises";
import { close } from "./net.mjs";
import { encoder, build, posts } from "./build-index.mjs";
import { similar } from "../lib/search-model.ts";
import { fuse } from "../lib/fuse.ts";
const tests = JSON.parse(await readFile("evaluation/questions.json", "utf8"));
const docs = process.argv.includes("--cached")
  ? JSON.parse(await readFile(".run/bench/posts.json", "utf8"))
  : await posts().finally(close);
const encode = await encoder();
const table = await build(docs, encode);
console.log("Blog collection", docs.length);
for (const [name, set] of Object.entries(tests)) {
  let hits = 0,
    topTen = 0;
  for (const [q, key] of set) {
    const indexes = [...fuse(q, docs, similar(await encode(q), table)).keys()];
    const rank = indexes.findIndex((id) => id.endsWith(":" + key)) + 1;
    if (rank && rank <= 10) topTen++;
    if (rank && rank <= 5) hits++;
    else console.log("outside top 5", key, rank || "no match");
  }
  console.log(name, "top5", hits, "/", set.length, "top10", topTen, "/", set.length);
}
