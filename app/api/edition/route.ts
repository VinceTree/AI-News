import { env } from "cloudflare:workers";
import { writerAllowed } from "../../../lib/writer";
import { archives, backlog, discovery, isLane, scan } from "../../../lib/discovery";
import { dayAt, yesterday, daySchema, issue, allowedEdition } from "../../../lib/daily";
import { sources, guide, searches } from "../../../lib/catalog";
import { batches, collect } from "../../../lib/feeds";
import { publish, result } from "../../../lib/storage";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const day = p.get("day") || yesterday();
  if (!daySchema.safeParse(day).success) return result({ error: "日期无效" }, 400);
  if (p.has("archive")) {
    const i = Number(p.get("archive")),
      offset = Number(p.get("offset") || 0);
    if (!Number.isInteger(i) || !archives[i] || !Number.isSafeInteger(offset) || offset < 0)
      return result({ error: "作者或页码无效" }, 400);
    return result(await backlog(i, offset));
  }
  if (p.has("lane")) {
    const lane = p.get("lane") || "",
      offset = Number(p.get("offset") || 0);
    const group = Number(p.get("group") || 0);
    if (!Number.isSafeInteger(group) || group < 0 || group > 500)
      return result({ error: "批次无效" }, 400);
    if (!isLane(lane) || !Number.isSafeInteger(offset) || offset < 0 || offset > 5000)
      return result({ error: "检索分组或分页无效" }, 400);
    return result(await scan(lane, day, offset, group));
  }
  if (!p.has("batch"))
    return result({ day, discovery, batches, guide, sources, archives, searches: searches(day) });
  const batch = Number(p.get("batch")),
    offset = Number(p.get("offset") || 0);
  if (
    !Number.isInteger(batch) ||
    batch < 0 ||
    batch >= batches ||
    !Number.isInteger(offset) ||
    offset < 0
  )
    return result({ error: "批次无效" }, 400);
  return result(await collect(batch, day, offset));
}
export async function POST(req: Request) {
  if (
    !(await writerAllowed(req, (env as unknown as { BRIEF_PROOF_HASH?: string }).BRIEF_PROOF_HASH))
  )
    return result({ error: "仅接受站点服务写入" }, 403);
  if (!req.headers.get("content-type")?.includes("application/json"))
    return result({ error: "需要 JSON" }, 415);
  const raw = await req.text();
  if (raw.length > 1100000) return result({ error: "请分批提交" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return result({ error: "JSON 无效" }, 400);
  }
  const parsed = issue.safeParse(body);
  if (!parsed.success) return result({ error: parsed.error.issues.slice(0, 15) }, 422);
  const weak = parsed.data.articles
    .filter(
      (a) => a.kind === "news" && (!a.section || !a.eventId || !a.evidence || !a.impact || !a.note),
    )
    .map((a) => a.key);
  if (weak.length && !["localhost", "127.0.0.1"].includes(new URL(req.url).hostname))
    return result(
      { error: "新闻需填写 section、eventId、evidence、impact、note", keys: weak },
      422,
    );
  if (new URL(req.url).searchParams.get("books") === "1") {
    if (
      parsed.data.day > dayAt(Date.now()) ||
      !parsed.data.articles.length ||
      !parsed.data.articles.every((a) => a.kind === "blog" && a.blog)
    )
      return result({ error: "独立补录只接收不晚于今天的 AI 技术博客" }, 422);
    return publish(parsed.data, true);
  }
  const standalone = new URL(req.url).searchParams.get("studio") === "1";
  if (!allowedEdition(parsed.data, standalone))
    return result(
      { error: "常规日报只归档已结束的上海自然日，独立专栏仅接收当日或更早的高手博客" },
      422,
    );
  return publish(parsed.data, standalone);
}
