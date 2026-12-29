import { existsSync } from "node:fs";
import { resolve } from "node:path";
const anchors = [
  "technical AI research: transformer architectures, model training, reinforcement learning, robot learning and multimodal reasoning",
  "an original engineering experiment on AI agents, running language models, RAG evaluation, benchmarks, ablations and limitations",
  "人工智能技术实测：大模型评测、推理成本、可复现实验、开源代码和智能体编程实践",
  "creative workflows using generative AI for image, video, speech, design or music",
  "ordinary career advice, news roundup, lifestyle and personal announcements",
  "software engineering unrelated to machine learning, networking, operating systems and web development",
];
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const clamp = (x) => Math.max(0, Math.min(100, x));
// Query to passage distance is topic evidence. It never measures originality.
export async function classify(items, evidence) {
  let extractor;
  const base = resolve(".models") + "/";
  if (!existsSync(base + "e5/ready")) return false;
  try {
    const { env, pipeline } = await import("@huggingface/transformers");
    env.allowRemoteModels = false;
    env.localModelPath = base;
    extractor = await pipeline("feature-extraction", "e5", {
      dtype: "int8",
      device: "cpu",
      session_options: { intraOpNumThreads: 2 },
    });
    const encode = async (input) =>
      (
        await extractor(input, {
          pooling: "mean",
          normalize: true,
          truncation: true,
          max_length: 192,
        })
      ).tolist();
    const q = await encode(anchors.map((s) => "query: " + s));
    const rows = items.slice(0, 240);
    const predictions = [];
    for (let i = 0; i < rows.length; i += 8) {
      const vectors = await encode(
        rows.slice(i, i + 8).map((r) => "passage: " + r.title + " " + (evidence.get(r.url) || "")),
      );
      for (const v of vectors) {
        const sim = q.map((a) => dot(a, v));
        const margin = Math.max(...sim.slice(0, 4)) - Math.max(...sim.slice(4));
        predictions.push({ v, affinity: Math.round(clamp(50 + 1000 * margin)) });
      }
    }
    rows.forEach((r, i) => {
      const { v, affinity } = predictions[i];
      r.topicAffinity = affinity;
      r.score = Math.round(0.72 * r.score + 0.28 * affinity);
      if (!r.relevant && affinity >= 77) {
        r.relevant = true;
        r.checkTopic = true;
      }
      for (let j = 0; j < i; j++) {
        if (dot(v, predictions[j].v) >= 0.973) {
          r.similarTo = rows[j].url;
          break;
        }
      }
    });
    return true;
  } catch (e) {
    console.warn("Semantic classification unavailable, using evidence rules", e.name);
    return false;
  } finally {
    if (extractor) await extractor.dispose();
  }
}
export function prioritize(rows, sketches) {
  const seen = [];
  for (const row of rows) {
    if (!row.quality) continue;
    const q = row.quality;
    row.score = Math.round(
      0.68 * q.score + 0.22 * clamp(row.score) + 0.1 * (row.topicAffinity ?? 50),
    );
  }
  rows.sort((a, b) => b.score - a.score || a.url.localeCompare(b.url));
  for (const row of rows) {
    const hashes = sketches.get(row.url);
    if (hashes?.length >= 50) {
      const near = seen.find(
        (s) =>
          hashes.filter((h) => s.set.has(h)).length / Math.max(s.set.size, hashes.length) >= 0.82,
      );
      if (near) {
        row.possibleRepost = near.url;
        row.score = Math.round(row.score * 0.38);
      } else seen.push({ url: row.url, set: new Set(hashes) });
    }
    row.reviewLevel =
      !row.quality ||
      row.checkTopic ||
      row.possibleRepost ||
      row.quality.flags.some((f) => f !== "weak-evidence")
        ? "核验"
        : row.score >= 67 && !row.quality.flags.length
          ? "精读候选"
          : "常规";
  }
  return rows.sort((a, b) => b.score - a.score || a.url.localeCompare(b.url));
}
