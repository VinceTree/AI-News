import { yesterday, daySchema, issue } from "../../../lib/daily";
import { sources, guide, searches } from "../../../lib/catalog";
import { batches, collect } from "../../../lib/feeds";
import { publish, result } from "../../../lib/storage";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const day = p.get("day") || yesterday();
  if (!daySchema.safeParse(day).success) return result({ error: "日期无效" }, 400);
  if (!p.has("batch")) return result({ day, batches, guide, sources, searches: searches(day) });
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
  // The site is owner-private. Sites dispatch authenticates service traffic before
  // it reaches the Worker. This operation is never exposed to a browser visitor.
  if (
    req.headers.get("X-Brief-Writer") !== "1" ||
    req.headers.has("origin") ||
    req.headers.has("oai-authenticated-user-id") ||
    req.headers.has("sec-fetch-site")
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
  if (parsed.data.day > yesterday()) return result({ error: "只归档已结束的上海自然日" }, 422);
  return publish(parsed.data);
}
