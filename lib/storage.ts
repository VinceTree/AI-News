import { fuse } from "./fuse";
import { semanticHits } from "./semantic-server";
import { env } from "cloudflare:workers";
import {
  mergeEntry,
  type Entry,
  platform,
  canonical,
  identifier,
  order,
  issue,
  yesterday,
  type Article,
  type Edition,
} from "./daily";
import type { z } from "zod";

const noCache = { "Cache-Control": "private, no-store" };
export function result(value: unknown, status = 200) {
  return Response.json(value, { status, headers: noCache });
}
export function db() {
  if (!env.DB) throw Error("DB missing");
  return env.DB;
}
export function reader(req: Request) {
  const id = req.headers.get("oai-authenticated-user-id");
  if (id) return id;
  return ["localhost", "127.0.0.1"].includes(new URL(req.url).hostname) ? "local-preview" : null;
}
export async function load(req: Request): Promise<Edition> {
  const url = new URL(req.url),
    p = url.searchParams,
    uid = reader(req),
    target = yesterday();
  const sql = db();
  const dates = (
    await sql
      .prepare(
        "SELECT day FROM issues WHERE json_extract(coverage,'$.studioOnly') IS NULL ORDER BY day DESC",
      )
      .all<{ day: string }>()
  ).results.map((r) => r.day);
  const day = p.get("day") || dates[0] || target;
  const meta = await sql
    .prepare("SELECT updated,coverage FROM issues WHERE day=?")
    .bind(day)
    .first<{ updated: string; coverage: string }>();
  const bookmarks = uid
    ? (
        await sql
          .prepare("SELECT article FROM bookmarks WHERE reader=? ORDER BY saved DESC")
          .bind(uid)
          .all<{ article: string }>()
      ).results.map((x) => x.article)
    : [];
  const q = p.get("q")?.trim().toLowerCase().slice(0, 80);
  const offset = Math.max(0, parseInt(p.get("offset") || "0") || 0);
  const fav = p.get("saved") === "1";
  const studio = p.get("studio") === "1";
  const library = p.get("library") === "1" || studio;
  const matches = q && !library && !fav ? await semanticHits(p) : undefined;
  if (q && matches?.scores.size) {
    const titles = await sql
      .prepare(
        "SELECT id,json_extract(payload,'$.title') as title,json_extract(payload,'$.short') as short,json_extract(payload,'$.original') as original FROM articles WHERE json_extract(payload,'$.kind')='blog'",
      )
      .all<{ id: string; title: string; short: string; original: string }>();
    matches.scores = fuse(q, titles.results, matches.scores);
  }
  const query = fav
    ? sql
        .prepare(
          "SELECT a.id,a.day,a.payload FROM articles a JOIN bookmarks b ON a.id=b.article WHERE reader=? ORDER BY b.saved DESC LIMIT 101 OFFSET ?",
        )
        .bind(uid || "", offset)
    : library
      ? sql
          .prepare(
            `SELECT id,day,payload FROM articles WHERE json_extract(payload,'$.kind')='blog' AND json_extract(payload,'$.workshop') IS ${studio ? "NOT" : ""} NULL ORDER BY json_extract(payload,'$.classicDate') IS NOT NULL, coalesce(json_extract(payload,'$.classicDate'),day) DESC, id LIMIT 101 OFFSET ?`,
          )
          .bind(offset)
      : matches && q
        ? sql
            .prepare(
              `
       SELECT id,day,payload,semantic FROM (
          SELECT id,day,payload,0 AS semantic,0 AS position FROM articles WHERE instr(lookup,?1)>0
          UNION ALL
          SELECT a.id,a.day,a.payload,1 AS semantic,s.key AS position
          FROM json_each(?2) s JOIN articles a ON a.id=s.value
          WHERE json_extract(a.payload,'$.kind')='blog' AND instr(a.lookup,?1)=0
       ) ORDER BY semantic,position,day DESC,id LIMIT 101 OFFSET ?3`,
            )
            .bind(q, JSON.stringify([...matches.scores.keys()]), offset)
        : q
          ? sql
              .prepare(
                "SELECT id,day,payload FROM articles WHERE instr(lookup,?)>0 ORDER BY day DESC,id LIMIT 101 OFFSET ?",
              )
              .bind(q, offset)
          : sql
              .prepare(
                "SELECT id,day,payload FROM articles WHERE day=? AND json_extract(payload,'$.classicDate') IS NULL ORDER BY id",
              )
              .bind(day);
  const rows = (await query.all<{ id: string; day: string; payload: string; semantic?: number }>())
    .results;
  const hasMore = !!(q || fav || library) && rows.length > 100;
  const items: Article[] = (hasMore ? rows.slice(0, 100) : rows).map((r) => ({
    ...JSON.parse(r.payload),
    id: r.id,
    day: r.day,
    ...(r.semantic ? { semanticMatch: true } : {}),
  }));
  if (!fav)
    items.sort((a, b) =>
      a.semanticMatch || b.semanticMatch
        ? Number(!!a.semanticMatch) - Number(!!b.semanticMatch)
        : order(a, b),
    );
  return {
    day,
    dates,
    semantic: matches?.status,
    items,
    hasMore,
    favorites: bookmarks,
    updated: meta?.updated || null,
    coverage: meta ? JSON.parse(meta.coverage) : null,
    target,
  };
}
export async function publish(data: z.infer<typeof issue>, standalone = false) {
  const { day, articles, coverage } = data;
  const sql = db(),
    updated = new Date().toISOString();
  const existing = (
    await sql
      .prepare("SELECT id,payload FROM articles WHERE day=?")
      .bind(day)
      .all<{ id: string; payload: string }>()
  ).results;
  const urls = new Map(existing.map((r) => [canonical(JSON.parse(r.payload).url), r.id]));
  const keys = new Map(existing.map((r) => [r.id, canonical(JSON.parse(r.payload).url)]));
  if (articles.some((a) => a.kind === "blog")) {
    const past = await sql
      .prepare(
        "SELECT id,json_extract(payload,'$.url') url FROM articles WHERE day<>? AND json_extract(payload,'$.kind')='blog'",
      )
      .bind(day)
      .all<{ id: string; url: string }>();
    const targets = new Set(articles.filter((a) => a.kind === "blog").map((a) => canonical(a.url)));
    const matches = past.results.filter((r) => targets.has(canonical(r.url)));
    if (matches.length) {
      const others = await sql
        .prepare(
          "SELECT id,payload FROM articles WHERE id IN (" + matches.map(() => "?").join(",") + ")",
        )
        .bind(...matches.map((r) => r.id))
        .all<{ id: string; payload: string }>();
      existing.push(...others.results);
      for (const r of matches) {
        urls.set(canonical(r.url), r.id);
        keys.set(r.id, canonical(r.url));
      }
    }
  }
  // One durable article ID per event and day, including later reporting.
  const byId = new Map(existing.map((r) => [r.id, JSON.parse(r.payload) as Entry]));
  const events = new Map<string, string>();
  for (const [id, x] of byId) if (x.eventId) events.set(x.eventId, id);
  const pending = new Map<string, Entry>();
  const operations = [
    sql
      .prepare(
        standalone
          ? "INSERT INTO issues(day,updated,coverage) VALUES(?,?,?) ON CONFLICT(day) DO NOTHING"
          : "INSERT INTO issues(day,updated,coverage) VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET updated=excluded.updated, coverage=excluded.coverage",
      )
      .bind(
        day,
        updated,
        JSON.stringify(standalone ? { ...coverage, studioOnly: true } : coverage),
      ),
  ];
  const written = new Set<string>();
  for (const incoming of articles) {
    const url = canonical(incoming.url),
      matching = incoming.eventId && events.get(incoming.eventId);
    const id = matching || urls.get(url) || identifier(day, incoming);
    const previous = pending.get(id) || byId.get(id);
    if (
      (keys.has(id) && keys.get(id) !== url && !matching) ||
      (urls.has(url) && urls.get(url) !== id) ||
      (previous?.eventId && previous.eventId !== incoming.eventId) ||
      (previous && previous.kind !== incoming.kind)
    )
      return result({ error: "事件编号、来源或栏目冲突，请核对", id }, 409);
    if (incoming.eventId) events.set(incoming.eventId, id);
    const merged = mergeEntry(previous, incoming);
    if (previous?.kind === "blog") {
      merged.classicDate = previous.classicDate;
      merged.time = previous.time;
      if (
        merged.blog?.revision &&
        merged.blog.revision.date <= (previous.classicDate || id.slice(0, 10))
      )
        return result({ error: "修订日期需晚于首发", id }, 422);
    }
    if (merged.blog?.recommendations?.some((r) => r.date < (merged.classicDate || id.slice(0, 10))))
      return result({ error: "推荐早于原文首发", id }, 422);
    pending.set(id, merged);
    urls.set(url, id);
    keys.set(id, canonical(merged.url));
  }
  for (const [id, a] of pending) {
    const lookup = [
      a.source,
      a.title,
      a.short,
      a.original,
      a.topic,
      a.summary,
      a.authors,
      a.section,
      a.eventId,
      a.impact,
      a.note,
      a.evidence,
      ...a.links.flatMap((l) => [l.name, l.contribution]),
      platform(a.url),
      a.kind === "blog" ? "博客 blog" : null,
      ...(a.blog?.by || []),
      ...(a.blog?.subjects || []),
      ...(a.blog?.recommendations || []).flatMap((r) => [r.name, r.comment]),
      a.blog?.reason,
      a.blog?.revision?.change,
      a.blog?.validity,
      a.language,
      ...(a.workshop
        ? [
            "高手博客 工作流",
            ...a.workshop.tags,
            ...a.workshop.tools,
            a.workshop.input,
            a.workshop.output,
            ...a.workshop.prompts.flatMap((p) => [p.title, p.text]),
            ...a.workshop.checks,
          ]
        : []),
      a.skill,
      a.exercise,
      a.goal,
      ...a.steps.flatMap((s) => [s.title, s.text]),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    operations.push(
      sql
        .prepare(
          "INSERT INTO articles(id,day,payload,lookup) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,lookup=excluded.lookup",
        )
        .bind(id, id.slice(0, 10), JSON.stringify(a), lookup),
    );
    written.add(id);
  }
  await sql.batch(operations);
  return result({
    day,
    updated,
    written: [...written],
    total: new Set([...byId.keys(), ...written].filter((k) => k.startsWith(day + ":"))).size,
  });
}
