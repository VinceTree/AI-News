import { load, db, reader, result } from "../../../lib/storage";
import { daySchema } from "../../../lib/daily";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const day = new URL(req.url).searchParams.get("day");
  if (day && !daySchema.safeParse(day).success) return result({ error: "日期无效" }, 400);
  return result(await load(req));
}
export async function POST(req: Request) {
  const uid = reader(req);
  if (!uid) return result({ error: "请用站点账号登录后收藏" }, 401);
  if (
    !req.headers.get("content-type")?.includes("application/json") ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return result({ error: "无效请求" }, 403);
  const data = (await req.json().catch(() => null)) as { id: string; saved: boolean } | null;
  if (!data || typeof data.id !== "string" || data.id.length > 160 || typeof data.saved !== "boolean")
    return result({ error: "收藏参数无效" }, 400);
  if (data.saved) {
    const r = await db()
      .prepare(
        "INSERT OR REPLACE INTO bookmarks(reader,article,saved) SELECT ?,id,? FROM articles WHERE id=?",
      )
      .bind(uid, new Date().toISOString(), data.id)
      .run();
    if (!r.meta.changes) return result({ error: "没有找到这篇文章" }, 404);
  } else
    await db().prepare("DELETE FROM bookmarks WHERE reader=? AND article=?").bind(uid, data.id).run();
  return result({ saved: data.saved });
}
