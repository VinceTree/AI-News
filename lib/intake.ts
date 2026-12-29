import { z } from "zod";
import { daySchema } from "./daily";

const base = "https://raw.githubusercontent.com/VinceTree/AI-News/blog-candidates/";
const partName = z
  .string()
  .regex(/^(daily|review|authors|related|coverage|failures|history)-\d{1,5}\.json$/);
const manifest = z.object({
  schema: z.literal(1),
  day: daySchema,
  snapshot: z.string().regex(/^\d{4}-\d\d-\d\d-\d+-\d+$/),
  generatedAt: z.string().datetime(),
  stats: z
    .object({ read: z.number().int().positive(), attempted: z.number().int().positive() })
    .catchall(z.union([z.number(), z.boolean()])),
  pieces: z
    .array(
      z.object({
        name: partName,
        count: z.number().int().min(1).max(24),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
      }),
    )
    .min(1)
    .max(1500),
});

async function read(file: string, request: typeof fetch) {
  try {
    return await download(base + file, request, "application/json, text/plain, */*");
  } catch {
    // Use the same public branch via GitHub's contents endpoint if the raw host times out.
    return download(
      "https://api.github.com/repos/VinceTree/AI-News/contents/" + file + "?ref=blog-candidates",
      request,
      "application/vnd.github.raw+json",
    );
  }
}
async function download(url: string, request: typeof fetch, accept: string) {
  const res = await request(url, {
    redirect: "manual",
    headers: { "User-Agent": "ZhixinAI-Daily/3.0", Accept: accept },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok || !res.body) throw Error("HTTP-" + res.status);
  const reader = res.body.getReader(),
    decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0,
    text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 1500000) {
      await reader.cancel();
      throw Error("oversized");
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

export async function intake(day: string, part: string | null, request: typeof fetch = fetch) {
  const fallback = { ready: false, day, fallback: "继续查作者订阅、固定源、归档与全网补搜。" };
  if (!daySchema.safeParse(day).success || (part !== null && !partName.safeParse(part).success))
    return { ...fallback, reason: "invalid-query" };
  try {
    const m = manifest.parse(JSON.parse(await read("latest.json", request)));
    if (m.day !== day || !m.snapshot.startsWith(day + "-"))
      return { ...fallback, reason: "different-day", available: m.day };
    if (!part) return { ready: true, ...m };
    const piece = m.pieces.find((p) => p.name === part);
    if (!piece) return { ...fallback, reason: "unknown-piece" };
    const raw = await read(m.snapshot + "/" + piece.name, request);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
    if (
      [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("") !==
      piece.sha256
    )
      return { ...fallback, reason: "checksum" };
    const data = JSON.parse(raw);
    if (
      data.snapshot !== m.snapshot ||
      data.day !== day ||
      data.part !== part.split("-")[0] ||
      !Array.isArray(data.rows) ||
      data.rows.length !== piece.count
    )
      return { ...fallback, reason: "invalid-piece" };
    return { ready: true, day, snapshot: m.snapshot, part: data.part, rows: data.rows };
  } catch {
    return { ...fallback, reason: "unavailable" };
  }
}
