import { fuse } from "./fuse";
import { z } from "zod";
import { type BlogInfo, type Article, dayAt, daySchema, decay } from "./daily";
export const grades = ["核心", "优质", "观察"] as const;
export const roles = ["科研人员", "工程师", "独立开发者", "AI 应用高手", "创意工作者"] as const;
export const panes = ["每日精选", "全部文章", "作者库", "技术分类", "经典精读"] as const;
export type Grade = (typeof grades)[number];
const title = z.string().trim().min(1).max(120);
const web = z
  .string()
  .url()
  .max(1500)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "https:" && !u.username && !u.password;
    } catch {
      return false;
    }
  });
const point = z.number().int().min(0).max(5);
export const profile = z
  .object({
    name: title,
    aliases: z.array(title).max(10).default([]),
    roles: z.array(z.enum(roles)).min(1).max(5),
    home: web,
    feed: web.optional(),
    archive: web.optional(),
    avatar: web.optional(),
    org: title.optional(),
    bio: z.string().trim().min(4).max(400),
    fields: z.array(title).min(1).max(10),
    projects: z
      .array(z.object({ name: title, url: web }))
      .max(6)
      .default([]),
    rubric: z.tuple([point, point, point, point, point]),
    reason: z.string().trim().min(6).max(360),
    reviewed: daySchema,
    progress: z.enum(["待补录", "补录中", "已核完", "受限"]).default("待补录"),
    cursor: z.string().max(400).optional(),
  })
  .strict();
export type Profile = z.infer<typeof profile>;
export type Person = Profile & {
  manual: Grade | null;
  auto: Grade;
  grade: Grade;
  count: number;
  recent: string;
  deep: number;
};
export type Catalog = {
  items: Article[];
  people: Person[];
  topics: string[];
  languages: string[];
  dates: string[];
  size: number;
  counts: Record<string, number>;
  total: number;
  hasMore: boolean;
  canEdit: boolean;
  logged: boolean;
  latest: string;
};
export const manualChoice = z.object({ name: title, grade: z.enum(grades).nullable() }).strict();
export type Digest = Pick<
  Article,
  | "id"
  | "day"
  | "source"
  | "title"
  | "short"
  | "url"
  | "skill"
  | "language"
  | "topic"
  | "original"
  | "classicDate"
  | "tier"
  | "blog"
> & { tags?: string[]; lookup?: string };
export function blogOf(a: Digest): BlogInfo {
  if (a.blog) return a.blog;
  const tags = a.tags || ("workshop" in a ? (a as Article).workshop?.tags : undefined);
  const type = /原理|理论/.test(a.topic)
    ? "theory"
    : /模型训练/.test(a.topic)
      ? "training"
      : /智能体|Agent|RAG|检索|工程/.test(a.topic)
        ? "engineering"
        : /API|测评/.test(a.topic)
          ? "api"
          : "tools";
  return {
    by: a.source.split("、"),
    type,
    subjects: [...new Set([a.topic, ...(tags || [])])],
    quality: a.tier === "必读" ? 88 : 76,
    format: tags ? "精读" : "教程",
    reason: a.short,
    classic: !!a.classicDate,
  };
}
export const pub = (a: Digest) => a.classicDate || a.day;
export const fresh = (a: Digest) => blogOf(a).revision?.date || pub(a);
export function rating(r: Profile["rubric"], scores: number[], manual: Grade | null) {
  // Originality, technical depth, evidence, repeatability, sustained output.
  const recent = scores.slice(0, 10);
  const editorial = r.reduce((v, x) => v + 4 * x, 0);
  const score = recent.length
    ? editorial * 0.65 + (recent.reduce((v, x) => v + x, 0) / recent.length) * 0.35
    : editorial;
  const auto: Grade =
    score >= 86 && r[0] >= 4 && r[2] >= 4 && r[4] >= 3
      ? "核心"
      : score >= 70 && r[0] >= 3
        ? "优质"
        : "观察";
  return { auto, manual, grade: manual || auto };
}
export function weight(a: Digest, grade: Grade, now: number) {
  const b = blogOf(a);
  const age = Math.max(0, (Date.parse(dayAt(now)) - Date.parse(fresh(a))) / 86400000);
  const valid = b.validity === "已被替代" ? 0.02 : b.validity === "部分过时" ? 0.33 : 1;
  const quality = 0.86 * b.quality + [14, 10, 5][grades.indexOf(grade)];
  return valid * quality * Math.pow(0.5, age / decay[b.type]);
}
export function buildIndex(rows: Digest[], authors: (Profile & { manual: Grade | null })[]) {
  const names = new Map<string, string>();
  for (const a of authors)
    for (const n of [...a.aliases, a.name]) names.set(n.trim().toLowerCase(), a.name);
  const grouped = new Map<string, Digest[]>(),
    topics = new Set<string>(),
    languages = new Set<string>();
  for (const a of rows) {
    const b = blogOf(a);
    a.blog = {
      ...b,
      by: [...new Set(b.by.map((n) => names.get(n.trim().toLowerCase()) || n.trim()))],
    };
    for (const n of a.blog.by) {
      if (!grouped.has(n)) grouped.set(n, []);
      grouped.get(n)!.push(a);
    }
    for (const topic of b.subjects) topics.add(topic);
    if (a.language) languages.add(a.language);
  }
  const profiles = new Map(authors.map((a) => [a.name, a]));
  for (const [name, works] of grouped) {
    if (!profiles.has(name))
      profiles.set(name, {
        name,
        aliases: [],
        home: works[0].url,
        roles: [],
        bio: "已收录作者，个人资料待核对。",
        reason: "等待核对更多公开作品",
        manual: null,
        rubric: [0, 0, 0, 0, 0],
        fields: [...new Set(works.map((x) => x.topic))],
        projects: [],
        reviewed: "",
        progress: "待补录",
      });
  }
  const people = Array.from(profiles.values(), (p) => {
    const works = (grouped.get(p.name) || []).sort((a, b) => fresh(b).localeCompare(fresh(a)));
    return {
      ...p,
      ...rating(
        p.rubric,
        works.map((a) => a.blog!.quality),
        p.manual,
      ),
      count: works.length,
      deep: works.filter((a) => a.blog?.format === "精读").length,
      recent: works.length ? fresh(works[0]) : "",
    };
  }).sort(
    (a, b) =>
      grades.indexOf(a.grade) - grades.indexOf(b.grade) ||
      b.recent.localeCompare(a.recent) ||
      b.count - a.count ||
      a.name.localeCompare(b.name),
  );
  return { people, topics: [...topics].sort(), languages: [...languages].sort(), grouped };
}
export function selectBooks(
  rows: Digest[],
  params: URLSearchParams,
  profiles: (Profile & { manual: Grade | null })[],
  now = Date.now(),
  semantic = new Map<string, number>(),
) {
  const { people, topics, languages } = buildIndex(rows, profiles);
  const peopleMap = new Map(people.map((p) => [p.name, p]));
  const get = (k: string) => params.get(k) || "";
  const id = get("id"),
    author = get("who"),
    section = get("pane") || panes[0],
    topic = get("topic"),
    grade = get("rank"),
    role = get("role"),
    skill = get("level"),
    q = get("text").trim().toLowerCase(),
    language = get("lang"),
    sort = get("sort");
  const days = Number(get("period")) || 0;
  const dates = [
    ...new Set(
      rows
        .filter(
          (a) =>
            a.blog!.quality >= 70 &&
            a.blog?.validity !== "已被替代" &&
            (!a.classicDate || a.blog?.revision),
        )
        .map(fresh),
    ),
  ]
    .sort()
    .reverse();
  const latest = dates.find((d) => d < dayAt(now)) || dates[0] || "";
  const counts: Record<string, number> = Object.create(null);
  for (const a of rows) for (const t of new Set(a.blog!.subjects)) counts[t] = (counts[t] || 0) + 1;
  const offset = Math.max(0, Number.parseInt(get("offset")) || 0);
  const daily = section === "每日精选" && !author;
  const day = get("day") || latest;
  if (q && semantic.size) semantic = fuse(q, rows, semantic);
  const extra = new Set<string>();
  const filtered = rows.filter((a) => {
    if (id) return id === a.id;
    const b = a.blog!;
    if (
      daily &&
      ((a.classicDate && !b.revision) ||
        fresh(a) !== day ||
        b.validity === "已被替代" ||
        b.quality < 70)
    )
      return false;
    if (section === "经典精读" && (!b.classic || b.format !== "精读" || b.validity === "已被替代"))
      return false;
    if (topic && !b.subjects.includes(topic)) return false;
    if (
      (language && a.language !== language) ||
      (skill && a.skill !== skill) ||
      (get("format") === "博主推荐"
        ? !b.recommendations?.length
        : get("format") && b.format !== get("format"))
    )
      return false;
    if (days && fresh(a) < dayAt(now - (days - 1) * 86400000)) return false;
    if (
      q &&
      ![
        a.lookup,
        a.title,
        a.original,
        a.short,
        a.source,
        ...b.by,
        ...(b.recommendations || []).flatMap((r) => [r.name, r.comment]),
        ...b.by.flatMap((n) => peopleMap.get(n)?.aliases || []),
        ...b.subjects,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    ) {
      if (!semantic.has(a.id)) return false;
      extra.add(a.id);
    }
    return b.by.some((n) => {
      const p = peopleMap.get(n);
      return (
        (!author || n === author) &&
        (!grade || p?.grade === grade) &&
        (!role || p?.roles.some((r) => r === role))
      );
    });
  });
  const ranked = filtered
    .map((a) => {
      const best =
        grades.find((g) => a.blog!.by.some((n) => peopleMap.get(n)?.grade === g)) || "观察";
      return { a, score: weight(a, best, now) };
    })
    .sort(
      (x, y) =>
        (sort === "最新发布"
          ? pub(y.a).localeCompare(pub(x.a))
          : sort === "最近更新"
            ? fresh(y.a).localeCompare(fresh(x.a))
            : Number(extra.has(x.a.id)) - Number(extra.has(y.a.id)) ||
              (q ? (semantic.get(y.a.id) || 0) - (semantic.get(x.a.id) || 0) : 0) ||
              y.score - x.score) ||
        pub(y.a).localeCompare(pub(x.a)) ||
        x.a.id.localeCompare(y.a.id),
    );
  const start = id ? 0 : offset;
  return {
    people,
    topics,
    languages,
    latest,
    counts,
    dates,
    size: rows.length,
    total: ranked.length,
    semanticIds: ranked
      .slice(start, start + 18)
      .filter((x) => extra.has(x.a.id))
      .map((x) => x.a.id),
    hasMore: start + 18 < ranked.length,
    selected: ranked.slice(start, start + 18).map((x) => x.a),
  };
}
export function ownerAccess(req: Request, expected?: string) {
  const u = new URL(req.url);
  if (!expected) return ["localhost", "127.0.0.1"].includes(u.hostname);
  const h = req.headers;
  return Boolean(
    h.get("oai-authenticated-user-id") &&
      h.get("oai-authenticated-user-email")?.trim().toLowerCase() === expected.trim().toLowerCase(),
  );
}
export function ownerWrite(req: Request, expected?: string) {
  return (
    ownerAccess(req, expected) &&
    req.headers.get("origin") === new URL(req.url).origin &&
    req.headers.get("content-type")?.includes("application/json") &&
    req.headers.get("x-library-action") === "rank" &&
    req.headers.get("sec-fetch-site") !== "cross-site"
  );
}
