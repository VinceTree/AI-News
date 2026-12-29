// Shared by the offline indexer and the browser. ID 0–4 are special tokens.
export const modelName = "bekko-static-v1-int8-128-zhixin1";
const size = 128,
  block = 4096,
  stride = size + 4;
// Vocabulary hints supplement cosine similarity for bilingual engineering terms.
const concepts = [
  /可靠性|稳定性|连续.{0,6}(都对|成功|通过)|每次.{0,6}(对|成功|正确|通过)|偶尔|reliabilit|consistenc|pass[\^@]k/i,
  /召回|切片|上下文检索|分块|\brag\b|chunking|retrieval/i,
  /显存|显卡|vram|gpu memory|内存占用/i,
  /订阅|\brss\b|feed reader/i,
  /机器人|具身|robot|embodied/i,
  /评测|判分|测评|评估|\bevals?\b|benchmark|evaluation/i,
  /智能体|\bagents?\b|agentic/i,
  /量化|低比特|quantiz|[248][ -]?bit/i,
  /采样|温度|随机性|top[- ]?[kp]\b|sampling/i,
  /语音识别|语音转|字幕|speech recognition|transcri|captions/i,
  /工具调用|工具路由|选.{0,3}工具|function calling|tool (use|call|routing)/i,
  /并行|多机|分布式|parallelism|distributed training/i,
  /模型部署|本地推理|本地部署|local inference|run.{1,12}locally/i,
  /翻译|低资源语言|translation/i,
  /验收|编码规范|架构约束|代码规范|harness engineering/i,
  /图像生成|文生图|生图|image generation|text.to.image/i,
  /多模态|multimodal/i,
  /注意力|attention/i,
  /强化学习|reinforcement learning/i,
  /幻觉|hallucinat/i,
  /微调|fine.tun|lora\b/i,
];
export function searchText(a: {
  title: string;
  original?: string;
  short: string;
  summary: string;
  blog?: { subjects?: string[] };
}) {
  return [a.title, a.original, a.short, ...(a.blog?.subjects || []), a.summary]
    .filter(Boolean)
    .join(" ")
    .slice(0, 1800);
}
export function makeEncoder(
  tokenize: (text: string) => number[],
  read: (n: number) => Promise<ArrayBuffer>,
) {
  const cache = new Map<number, Promise<DataView>>();
  function page(n: number) {
    if (!cache.has(n))
      cache.set(
        n,
        read(n)
          .then((bytes) => {
            if (bytes.byteLength !== Math.min(block, 200000 - n * block) * stride)
              throw Error("invalid embedding block");
            return new DataView(bytes);
          })
          .catch((e) => {
            cache.delete(n);
            throw e;
          }),
      );
    return cache.get(n)!;
  }
  return async (text: string) => {
    const tokens = tokenize(text.normalize("NFKC"))
      .slice(0, 900)
      .filter((id) => id > 4 && id < 200000);
    const mask = concepts.reduce((n, re, i) => n + (re.test(text) ? 1 << i : 0), 0);
    const pages = await Promise.all(tokens.map((id) => page(Math.floor(id / block))));
    const vector = new Float64Array(size);
    for (const [index, id] of tokens.entries()) {
      const view = pages[index],
        pos = (id % block) * stride,
        scale = view.getFloat32(pos + size, true);
      for (let i = 0; i < size; i++) vector[i] += view.getInt8(pos + i) * scale;
    }
    const peak = Math.max(...vector.map(Math.abs));
    if (!peak) return "";
    return (
      mask.toString(36) +
      "." +
      btoa(String.fromCharCode(...Array.from(vector, (x) => 128 + Math.round((127 * x) / peak))))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replace(/=+$/, "")
    );
  };
}
export function unpack(value: string) {
  if (typeof value !== "string" || !/^[0-9a-z]{1,5}\.[\w-]{171}$/.test(value)) return;
  const [bits, raw] = value.split(".");
  const data = atob(raw.replaceAll("-", "+").replaceAll("_", "/") + "=");
  const unit = Array.from(data, (c) => c.charCodeAt(0) - 128);
  const norm = Math.hypot(...unit);
  if (!norm) return;
  return { mask: parseInt(bits, 36), v: unit.map((x) => x / norm) };
}
function count(n: number) {
  let k = 0;
  while (n) {
    n &= n - 1;
    k++;
  }
  return k;
}
export type VectorTable = { model: string; rows: [string, string][] };
export function similar(query: string, table: VectorTable) {
  const q = unpack(query);
  if (!q || table?.model !== modelName || !Array.isArray(table.rows))
    return new Map<string, number>();
  const scored: [string, number][] = [];
  for (const [id, vec] of table.rows) {
    const d = unpack(vec);
    if (!d) continue;
    const cosine = d.v.reduce((total, x, i) => total + x * q.v[i], 0);
    const matches = count(q.mask & d.mask);
    const boost = matches
      ? (0.23 * matches) / Math.max(1, count(q.mask)) + (matches > 1 ? 0.1 : 0)
      : 0;
    if (cosine >= 0.22 || (matches && cosine >= 0.12)) scored.push([id, cosine + boost]);
  }
  scored.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const cutoff = Math.max(0.33, (scored[0]?.[1] || 0) * 0.75);
  return new Map(scored.filter((s) => s[1] >= cutoff));
}
