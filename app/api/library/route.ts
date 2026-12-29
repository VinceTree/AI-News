import { semanticHits } from "../../../lib/semantic-server";
import { env } from "cloudflare:workers";
import { db, reader, result } from "../../../lib/storage";
import { digests, profiles } from "../../../lib/books-server";
import { manualChoice, ownerAccess, ownerWrite, selectBooks } from "../../../lib/library";
export const dynamic = "force-dynamic";
const owner = () => (env as unknown as { LIBRARY_OWNER_EMAIL?: string }).LIBRARY_OWNER_EMAIL;
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams,
    uid = reader(req),
    sql = db();
  // The public collector needs no reader identity, ratings, cursors or article bodies.
  if (p.get("sources") === "1") {
    const offset = Number(p.get("offset") || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return result({ error: "页码无效" }, 400);
    const [authors, links] = await Promise.all([
      offset === 0 ? profiles() : Promise.resolve([]),
      sql
        .prepare(
          "SELECT json_extract(payload,'$.url') AS url FROM articles WHERE json_extract(payload,'$.kind')='blog' ORDER BY id LIMIT 501 OFFSET ?",
        )
        .bind(offset)
        .all<{ url: string }>(),
    ]);
    return result({
      schema: 1,
      people: authors.map(({ name, home, feed }) => ({ name, home, feed })),
      urls: links.results.slice(0, 500).map((r) => r.url),
      next: links.results.length > 500 ? offset + 500 : null,
    });
  }
  if ((p.get("text")?.length || 0) > 120) return result({ error: "关键词过长" }, 400);
  const [rows, authors, fav, matches] = await Promise.all([
    digests(!!p.get("text")),
    profiles(),
    uid
      ? sql
          .prepare("SELECT article FROM bookmarks WHERE reader=?")
          .bind(uid)
          .all<{ article: string }>()
      : null,
    p.get("text") && !p.get("id") ? semanticHits(p) : undefined,
  ]);
  const { selected, people, semanticIds, ...summary } = selectBooks(
    rows,
    p,
    authors,
    Date.now(),
    matches?.scores,
  );
  const records = selected.length
    ? (
        await sql
          .prepare(
            "SELECT id,payload FROM articles WHERE id IN (" +
              selected.map(() => "?").join(",") +
              ")",
          )
          .bind(...selected.map((a) => a.id))
          .all<{ id: string; payload: string }>()
      ).results
    : [];
  const indexed = new Map(records.map((r) => [r.id, JSON.parse(r.payload)]));
  const items = selected.map((a) => ({
    ...indexed.get(a.id),
    blog: a.blog,
    id: a.id,
    day: a.day,
    semanticMatch: semanticIds.includes(a.id) || undefined,
  }));
  return result({
    ...summary,
    semantic: matches?.status,
    items,
    people: people.map(({ cursor, ...publicData }) => publicData),
    canEdit: ownerAccess(req, owner()),
    logged: !!uid,
    favorites: fav?.results.map((r) => r.article) || [],
  });
}
export async function POST(req: Request) {
  if (!ownerWrite(req, owner())) return result({ error: "请用站主账号登录" }, 403);
  const body = manualChoice.safeParse(await req.json().catch(() => null));
  if (!body.success) return result({ error: "等级或作者无效" }, 422);
  const { name, grade } = body.data;
  const r = await db()
    .prepare("UPDATE blog_authors SET manual=? WHERE name=?")
    .bind(grade, name)
    .run();
  return r.meta.changes ? result({ name, grade }) : result({ error: "请先补齐作者资料" }, 404);
}
