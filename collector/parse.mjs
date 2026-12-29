import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename } from "node:path";
import { Parser } from "htmlparser2";
import { parseOpml, parseFeed } from "feedsmith";
import { clean, host, key } from "./net.mjs";
export const dayAt = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
export function day(value) {
  if (!value) return "";
  if (/^\d{4}-\d\d-\d\d$/.test(value)) return value;
  const d = Date.parse(value);
  return Number.isFinite(d) ? dayAt(d) : "";
}
export function xmlSafe(t) {
  if (/<!DOCTYPE[^>]*\[|<!ENTITY/i.test(t)) throw Error("unsupported-xml");
  return t;
}
export function seeds() {
  const base = new URL("./seeds/", import.meta.url);
  const files = JSON.parse(readFileSync(new URL("sources.json", base), "utf8"));
  const [md, opml] = files.map((row) => {
    const content = readFileSync(new URL(row.repo.split("/")[1] + "/" + basename(row.path), base));
    if (createHash("sha256").update(content).digest("hex") !== row.sha256)
      throw Error("seed-integrity " + row.repo);
    return content.toString("utf8");
  });
  const blogs = Array.from(
    md.matchAll(
      /\* \*\*Author\*\*\s*:\s*([^\r\n]+)\r?\n\* \*\*URL\*\*\s*:\s*[^\n]+?\((https?:\/\/[^ )]+)\s*\)/g,
    ),
    (m) => ({ name: m[1].trim(), home: clean(m[2]), origin: "ml-blogs" }),
  ).filter((x) => x.home);
  const feeds = parseOpml(xmlSafe(opml)).body.outlines.flatMap((group) =>
    group.outlines.map((o) => ({
      name: o.text,
      home: clean(o.htmlUrl),
      feed: clean(o.xmlUrl),
      origin: "aiweekly",
      category: group.text,
    })),
  );
  if (!blogs.length || !feeds.length) throw Error("empty-seeds");
  return { blogs, feeds };
}
export function html(raw, base) {
  let text = "",
    links = [];
  const parser = new Parser({
    ontext(t) {
      text += t + " ";
    },
    onopentag(tag, attrs) {
      if (tag === "a" && attrs.href && links.length < 40) {
        const link = clean(attrs.href, base);
        if (link && host(link) !== host(base)) links.push(link);
      }
    },
  });
  parser.end(String(raw || "").slice(0, 85000));
  return { text: text.replace(/\s+/g, " ").trim(), links: [...new Set(links)] };
}
const str = (v) => String(v?.value ?? v ?? "").trim();
export function parse(body, base) {
  const { format, feed } = parseFeed(xmlSafe(body));
  return (feed.entries || feed.items || []).flatMap((x) => {
    const url = clean(
      x.links?.find((l) => !l.rel || l.rel === "alternate")?.href ||
        x.link ||
        x.url ||
        x.externalUrl ||
        x.id ||
        x.guid?.value,
      base,
    );
    const title = str(x.title);
    if (!url || !title) return [];
    const raw = str(
      x.content?.encoded ||
        x.content?.value ||
        x.contentHtml ||
        x.contentText ||
        x.summary ||
        x.description,
    );
    const { text, links } = html(raw, url);
    const date = x.published || x.pubDate || x.datePublished || x.dc?.date || x.dc?.dates?.[0];
    const updated = x.updated || x.dateModified || x.dcterms?.modified;
    const authorNames = [...(x.authors || []).map((a) => a.name || a), ...(x.dc?.creators || [])]
      .filter((a) => typeof a === "string" && a && !a.includes("@"))
      .slice(0, 12)
      .map((a) => a.slice(0, 100));
    return [
      {
        title: title.slice(0, 220),
        url,
        format,
        authors: authorNames,
        posted: day(date),
        updated: day(updated),
        basis: String(date || updated || "").slice(0, 65),
        text: text.slice(0, 3000),
        links,
      },
    ];
  });
}
export const topical =
  /\b(?:ai|agi|whisper|text[- ]to[- ]speech|tts|ollama|chatgpt|gpt\w*|llms?|rag|agents?|agentic|codex|anthropic|transformers?|gemini|claude|pytorch|ml|rlhf|evals?|qwen|deepseek|inference|embeddings?|diffusion|fine[- ]?tun\w+|cuda|robotics|lora|nlp|vit|rl|vlm)\b|machine learning|deep learning|model train|neural net|computer vision|reinforcement learning|language models?|模型|智能体|推理|神经网络|深度学习|机器学习|多模态|机器人|强化学习|生成式|生成AI|生成系|人工知能|人工智能|머신러닝|인공지능/i;
export function score(row) {
  const s = row.title + " " + (row.text || "");
  const evidence = [
    /baseline|ablation|compared? |benchmark|测评|对照|消融/i,
    /limitations?|failures?|trade.?offs?|mistake|失败|局限|取舍|踩坑/i,
    /\d+(?:\.\d+)?(?:%|ms|GB| tokens)|throughput|latency|显存|吞吐/i,
    /open source|github|source code|implementation|实现|代码|复现/i,
    /how (I|we)|what (I|we) learned|production|postmortem|实测|经验|实践|复盘/i,
  ];
  return (
    (topical.test(row.title) ? 32 : topical.test(s) ? 19 : 0) +
    evidence.filter((x) => x.test(s)).length * 7 +
    (row.code ? 6 : 0) +
    Math.min(9, Number(row.signals) || 0) +
    (row.chars >= 1800 ? 5 : 0) -
    (/weekly|digest|sponsored|round.?up|合集|周报|日报|快讯|广告/i.test(row.title) ? 22 : 0)
  );
}
export function collectOnce(rows) {
  const index = new Map();
  for (const a of rows) {
    const id = key(a.url);
    if (!id) continue;
    const before = index.get(id);
    // The score of a referring page is never evidence for changing an original byline or date.
    const rank = (r) =>
      r.via.some((v) => v.kind === "first") ? 3 : r.posted ? 2 : r.updated ? 1 : 0;
    const best =
      before && (rank(before) > rank(a) || (rank(before) === rank(a) && before.score >= a.score))
        ? before
        : a;
    const provenance = new Map(
      [...(before?.via || []), ...(a.via || [])].map((v) => [key(v.url) + "|" + v.kind, v]),
    );
    index.set(id, {
      ...best,
      relevant: !!(before?.relevant || a.relevant),
      via: [...provenance.values()],
      authors: [...new Set([...(before?.authors || []), ...(a.authors || [])])],
    });
  }
  return [...index.values()].sort((a, b) => b.score - a.score || a.url.localeCompare(b.url));
}
