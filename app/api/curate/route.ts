import { env } from "cloudflare:workers";
import { z } from "zod";
import { writerAllowed } from "../../../lib/writer";
import { db, result } from "../../../lib/storage";
import { digests, profiles } from "../../../lib/books-server";
import { profile, buildIndex, fresh } from "../../../lib/library";
import { dayAt } from "../../../lib/daily";
import { archives } from "../../../lib/discovery";
export const dynamic = "force-dynamic";
const batch = z.object({ authors: z.array(profile).min(1).max(60) }).strict();
export async function POST(req: Request) {
  if (
    !(await writerAllowed(req, (env as unknown as { BRIEF_PROOF_HASH?: string }).BRIEF_PROOF_HASH))
  )
    return result({ error: "仅接受站点服务写入" }, 403);
  if (!req.headers.get("content-type")?.includes("application/json"))
    return result({ error: "需要 JSON" }, 415);
  const raw = await req.text();
  if (raw.length > 500000) return result({ error: "请分批写入" }, 413);
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return result({ error: "无效 JSON" }, 400);
  }
  if (data?.queue === true) {
    const { people, grouped } = buildIndex(await digests(), await profiles());
    const queue = people
      .map((p) => ({ ...p, sourceIndex: archives.findIndex((x) => x[2] === p.feed && !!p.feed) }))
      .sort(
        (a, b) =>
          Number(a.progress === "已核完") - Number(b.progress === "已核完") ||
          a.reviewed.localeCompare(b.reviewed),
      );
    if (data.name) {
      const works = (grouped.get(data.name) || []).map((a) => ({
        url: a.url,
        id: a.id,
        latest: fresh(a),
        original: a.original,
        blog: a.blog,
      }));
      return result({ profile: queue.find((a) => a.name === data.name), works });
    }
    return result({ queue });
  }
  const parsed = batch.safeParse(data);
  if (!parsed.success) return result({ error: parsed.error.issues.slice(0, 15) }, 422);
  const current = await profiles(),
    names = new Map(current.map((p) => [p.name, p]));
  const now = new Date();
  for (const a of parsed.data.authors) {
    if (a.reviewed > dayAt(+now) || a.reviewed < (names.get(a.name)?.reviewed || ""))
      return result({ error: "请核对审核日期", name: a.name }, 409);
    names.set(a.name, { ...a, manual: null });
  }
  const aliases = new Map<string, string>();
  for (const a of names.values())
    for (const n of [a.name, ...a.aliases]) {
      const key = n.trim().toLowerCase();
      if (aliases.has(key) && aliases.get(key) !== a.name)
        return result({ error: "署名冲突", name: a.name }, 409);
      aliases.set(key, a.name);
    }
  const sql = db();
  await sql.batch(
    parsed.data.authors.map((a) =>
      sql
        .prepare(
          "INSERT INTO blog_authors(name,profile,updated) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET profile=excluded.profile,updated=excluded.updated",
        )
        .bind(a.name, JSON.stringify(a), now.toISOString()),
    ),
  );
  return result({ written: parsed.data.authors.map((a) => a.name) });
}
