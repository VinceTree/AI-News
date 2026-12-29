import { z } from "zod";

const safe = z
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
  }, "需要 HTTPS 原文链接");
const label = z.string().trim().min(1).max(120);
const detail = z.string().trim().min(1).max(1500);
export const daySchema = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d$/)
  .refine((x) => {
    const d = new Date(x + "T00:00Z");
    return !isNaN(+d) && d.toISOString().slice(0, 10) === x;
  });
export const dayAt = (ts: number) => new Date(ts + 8 * 3600000).toISOString().slice(0, 10);
export const yesterday = () => dayAt(Date.now() - 86400000);
export const tiers = ["必读", "关注", "动态"] as const;
export const platforms = ["X", "Reddit", "Facebook", "YouTube"] as const;
export const skills = ["入门", "进阶", "深入"] as const;
export const subjects = [
  "影音创作",
  "Skills 攻略",
  "Prompt 分享",
  "编程开发",
  "知识管理",
  "办公自动化",
  "设计绘图",
  "科研学习",
] as const;
const workshop = z
  .object({
    tags: z.array(z.enum(subjects)).min(1).max(4),
    tools: z.array(label).min(1).max(8),
    input: detail,
    output: detail,
    prompts: z
      .array(z.object({ title: label, text: detail }))
      .min(1)
      .max(5),
    checks: z.array(label).min(2).max(8),
  })
  .strict();
const hostOf = (u: URL) => u.hostname.replace(/^(www|m|mobile|old)\./, "");
export function platform(link: string) {
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = hostOf(u),
    path = u.pathname;
  if (
    ["x.com", "twitter.com"].includes(host) &&
    /^\/(?:\w+|i\/web)\/status\/\d+(?:\/|$)/.test(path)
  )
    return "X";
  if (host === "reddit.com" && /^\/(?:r\/[\w-]+\/)?comments\/[a-z0-9]+(?:\/|$)/i.test(path))
    return "Reddit";
  if (
    host === "facebook.com" &&
    (/^\/(?:[\w.-]+|groups\/[\w.-]+)\/(?:posts|videos|permalink)\/[\w.-]+/.test(path) ||
      /^\/reel\/\d+/.test(path) ||
      (["/permalink.php", "/story.php"].includes(path) &&
        u.searchParams.get("story_fbid") &&
        u.searchParams.get("id")))
  )
    return "Facebook";
  if (
    (host === "youtu.be" && /^\/[\w-]{11}\/?$/.test(path)) ||
    (host === "youtube.com" &&
      ((path === "/watch" && /^[\w-]{11}$/.test(u.searchParams.get("v") || "")) ||
        /^\/(?:shorts|live)\/[\w-]{11}(?:\/|$)/.test(path)))
  )
    return "YouTube";
  return null;
}
const excluded = [
  "ithome.com",
  "news.cn",
  "xinhuanet.com",
  "36kr.com",
  "qbitai.com",
  "jiqizhixin.com",
  "douyin.com",
  "toutiao.com",
  "tiktok.com",
];
export function archived(url: string) {
  const host = new URL(url).hostname;
  return excluded.some((x) => host === x || host.endsWith("." + x));
}
export const channels = ["重大发布", "更新与性能", "社区与开源", "行业动态"] as const;
export const evidenceTypes = [
  "正式发布",
  "版本记录",
  "独立实测",
  "原始文件",
  "研究论文",
  "原创报道",
  "作者演示",
  "社区讨论",
] as const;
const publications = [
  "the-decoder.com",
  "thedecoder.com",
  "techcrunch.com",
  "arstechnica.com",
  "siliconangle.com",
  "technologyreview.com",
  "reuters.com",
  "bloomberg.com",
  "apnews.com",
  "theverge.com",
  "ifanr.com",
  "venturebeat.com",
  "therobotdaily.com",
  "thereelstack.com",
  "ft.com",
  "theinformation.com",
];
export function press(link: string) {
  const h = new URL(link).hostname;
  return publications.some((d) => h === d || h.endsWith("." + d));
}
export function sourceLabel(a: Entry) {
  return (
    platform(a.url) ||
    (archived(a.url)
      ? "历史转载"
      : press(a.url) || a.evidence === "原创报道"
        ? "专业媒体"
        : "一手资料")
  );
}
export const decay = { api: 7, tools: 14, engineering: 30, training: 90, theory: 365 } as const;
const revision = z.object({
  date: daySchema,
  kind: z.enum(["新实验", "模型适配", "代码变更", "结论修订"]),
  change: z.string().trim().min(8).max(450),
  proof: safe,
});
const recommendation = z
  .object({
    name: label,
    url: safe,
    date: daySchema.refine((d) => d <= dayAt(Date.now()), "推荐日期不能晚于今天"),
    comment: z.string().trim().min(8).max(500),
  })
  .strict();
export const blogInfo = z
  .object({
    by: z.array(label).min(1).max(20),
    type: z.enum(["api", "tools", "engineering", "training", "theory"]),
    subjects: z.array(label).min(1).max(8),
    quality: z.number().int().min(0).max(100),
    reason: label,
    format: z.enum(["索引", "教程", "精读"]),
    classic: z.boolean().optional(),
    validity: z.enum(["部分过时", "已被替代"]).optional(),
    alternative: safe.optional(),
    revision: revision.optional(),
    recommendations: z.array(recommendation).max(60).optional(),
  })
  .strict();
export type BlogInfo = z.infer<typeof blogInfo>;
export const entry = z
  .object({
    key: z.string().regex(/^[a-z0-9][a-z0-9-]{1,89}$/),
    kind: z.enum(["news", "paper", "blog"]),
    tier: z.enum(tiers),
    section: z.enum(channels).optional(),
    evidence: z.enum(evidenceTypes).optional(),
    eventId: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]{1,94}$/)
      .optional(),
    impact: detail.optional(),
    priorDay: daySchema.optional(),
    relatedTo: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]{1,89}$/)
      .optional(),
    blog: blogInfo.optional(),
    workshop: workshop.optional(),
    skill: z.enum(skills).optional(),
    language: label.optional(),
    exercise: detail.optional(),
    goal: detail.optional(),
    classicDate: daySchema.optional(),
    title: label,
    topic: label,
    source: label,
    url: safe,
    short: label,
    summary: detail,
    note: detail.optional(),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    basis: label,
    cover: z.string().max(34).optional(),
    links: z
      .array(z.object({ name: label, url: safe, contribution: label.optional() }))
      .max(12)
      .default([]),
    original: z.string().max(420).optional(),
    authors: z.string().max(550).optional(),
    figure: z
      .object({ url: safe, label, credit: z.string().max(400), license: safe.optional() })
      .optional(),
    steps: z
      .array(z.object({ title: label, text: detail }))
      .max(10)
      .default([]),
    fallback: z.string().max(340).optional(),
  })
  .superRefine((a, c) => {
    if (!safe.safeParse(a.url).success) return;
    if (a.kind === "news") {
      const fail = (message: string) => c.addIssue({ code: "custom", message });
      if (
        press(a.url) &&
        (!a.evidence ||
          !a.section ||
          !a.eventId ||
          !a.impact ||
          !a.links.some(
            (l) =>
              l.contribution &&
              safe.safeParse(l.url).success &&
              !press(l.url) &&
              !archived(l.url) &&
              new URL(l.url).pathname !== "/" &&
              canonical(l.url) !== canonical(a.url),
          ))
      )
        fail("专业报道需注明事件、影响及可追溯的外部原始材料");
      if ((press(a.url) || a.eventId) && new URL(a.url).pathname === "/")
        fail("请链接到具体事件，不能使用站点首页");
      if (a.evidence && (!a.section || !a.eventId || !a.impact || !a.note))
        fail("补充事件编号、栏目、影响和证据边界");
      if ((a.evidence === "社区讨论" || a.evidence === "作者演示") && a.tier === "必读")
        fail("未经验证的讨论或演示不能标为必读");
    }
    if (archived(a.url))
      c.addIssue({ code: "custom", message: "请改用原帖、作者原文、技术团队或论文链接" });
    if (
      a.kind === "news" &&
      ["x.com", "twitter.com", "reddit.com", "youtube.com", "youtu.be", "facebook.com"].includes(
        hostOf(new URL(a.url, "https://invalid.local")),
      ) &&
      !platform(a.url)
    )
      c.addIssue({ code: "custom", message: "社交平台须给具体帖子或视频链接" });
    if (
      a.blog &&
      (a.kind !== "blog" ||
        !a.language ||
        !a.original ||
        !a.skill ||
        a.blog.recommendations?.some((r) => {
          try {
            return (
              canonical(r.url) === canonical(a.url) ||
              a.blog!.by.some((n) => n.toLowerCase() === r.name.toLowerCase())
            );
          } catch {
            return true;
          }
        }) ||
        (a.blog.validity && !a.note) ||
        (a.blog.validity === "已被替代" && !a.blog.alternative) ||
        (a.blog.format === "精读" && (!a.note || a.steps.length < 3)) ||
        (a.blog.format === "索引" && (a.blog.classic || a.workshop)) ||
        platform(a.url) ||
        new URL(a.url).pathname === "/")
    )
      c.addIssue({
        code: "custom",
        message:
          "博客需有署名、原题、难度、语种和原文。精读须有三步解读与限制，过时须注明依据与替代来源",
      });
    if (
      a.kind === "blog" &&
      a.blog?.format !== "索引" &&
      (!a.skill ||
        !a.language ||
        !a.exercise ||
        !a.goal ||
        a.steps.length < 2 ||
        platform(a.url) ||
        new URL(a.url).pathname === "/")
    )
      c.addIssue({
        code: "custom",
        message: "博客须有文章直链、难度、语种、至少两步、练习及验收标准",
      });
    if (
      a.workshop &&
      (a.kind !== "blog" ||
        a.skill === "入门" ||
        !a.note ||
        a.steps.length < 3 ||
        !a.original?.trim())
    )
      c.addIssue({
        code: "custom",
        message: "高手博客须有作者原题、进阶或深入难度、至少三步实践和具体局限",
      });
    if (a.kind !== "blog" && a.classicDate)
      c.addIssue({ code: "custom", message: "仅博客可标记常读条目" });
    if (
      a.kind === "paper" &&
      (!a.original || !a.authors || (!a.figure && !a.fallback) || (a.figure && !a.steps.length))
    )
      c.addIssue({
        code: "custom",
        message: "论文需附原题、作者、图源和解读；缺图时填写 fallback",
      });
  });
export const coverage = z.object({
  checked: z.array(label).max(160),
  failed: z.array(label).max(160),
  web: z.boolean(),
  note: z.string().max(700),
  partial: z.boolean(),
  overview: z.string().trim().min(5).max(320).optional(),
});
export const issue = z
  .object({ day: daySchema, coverage, articles: z.array(entry).max(70) })
  .refine(
    (i) =>
      i.articles.every(
        (a) =>
          !a.blog?.revision ||
          (a.blog.revision.date > (a.classicDate || i.day) &&
            a.blog.revision.date <= dayAt(Date.now())),
      ),
    "重大修订必须发生在首发后且不晚于今天",
  )
  .refine(
    (i) =>
      i.articles.every(
        (a) =>
          !a.classicDate ||
          a.blog?.recommendations?.every((r) => r.date >= a.classicDate!) !== false,
      ),
    "推荐日期不能早于原作",
  )
  .refine(
    (i) => i.articles.every((a) => !a.priorDay || a.priorDay < i.day),
    "前次公开日期应早于本期",
  )
  .refine(
    (i) => i.articles.every((a) => !a.classicDate || a.classicDate < i.day),
    "常读文章的原始日期需早于收录日",
  );
// Early features can go online independently of tomorrow's scheduled brief.
export function allowedEdition(i: z.infer<typeof issue>, standalone: boolean, now = Date.now()) {
  if (standalone)
    return (
      i.day <= dayAt(now) &&
      i.articles.length > 0 &&
      i.articles.every((a) => a.kind === "blog" && a.workshop)
    );
  return i.day <= dayAt(now - 86_400_000);
}
export type Entry = z.infer<typeof entry>;
export type Coverage = z.infer<typeof coverage>;
export type Article = Entry & { semanticMatch?: boolean; day: string; id: string };
export type Edition = {
  semantic?: { indexed: number; backup: boolean };
  day: string;
  dates: string[];
  items: Article[];
  favorites: string[];
  updated: string | null;
  coverage: Coverage | null;
  target: string;
  hasMore: boolean;
};
export function evidenceRank(a: Article) {
  if (a.kind === "blog") return 0;
  if (a.evidence === "社区讨论") return 6;
  if (a.evidence === "作者演示") return 5;
  if (!a.evidence) return platform(a.url) ? 4 : 3;
  if (a.evidence === "原创报道") return 2;
  return a.links.some((l) => l.contribution) ? 0 : 1;
}
export function order(a: Article, b: Article) {
  return (
    Number(!!a.classicDate) - Number(!!b.classicDate) ||
    (b.classicDate || b.day).localeCompare(a.classicDate || a.day) ||
    tiers.indexOf(a.tier) - tiers.indexOf(b.tier) ||
    evidenceRank(a) - evidenceRank(b) ||
    Number(!!a.priorDay) - Number(!!b.priorDay) ||
    (b.time || "").localeCompare(a.time || "") ||
    a.id.localeCompare(b.id)
  );
}
export function canonical(input: string) {
  const u = new URL(input);
  const site = platform(input);
  if (site === "X") return "x:" + u.pathname.split("/status/")[1].split("/")[0];
  if (site === "Reddit")
    return (
      "reddit:" +
      u.pathname
        .split(/\/comments\//i)[1]
        .split("/")[0]
        .toLowerCase()
    );
  if (site === "YouTube")
    return (
      "yt:" +
      (u.pathname === "/watch"
        ? u.searchParams.get("v")
        : u.pathname.split("/").filter(Boolean).at(-1))
    );
  if (site === "Facebook") {
    u.hostname = "facebook.com";
    for (const k of [...u.searchParams.keys()])
      if (!["id", "story_fbid"].includes(k)) u.searchParams.delete(k);
  }
  u.hash = "";
  [...u.searchParams.keys()].forEach((k) => {
    if (/^(utm_|ref$|fbclid$)/i.test(k)) u.searchParams.delete(k);
  });
  if (u.hostname === "huggingface.co" && /^\/papers\/\d{4}\.\d+(v\d+)?\/?$/.test(u.pathname))
    return "arxiv:" + u.pathname.split("/")[2].replace(/v\d+$/, "");
  if (u.hostname === "arxiv.org")
    return u.pathname.replace(/^\/(abs|html|pdf)\//, "arxiv:").replace(/(v\d+)?(\.pdf)?$/, "");
  u.pathname = u.pathname.replace(/\/index\.html?$/i, "/");
  return u.toString().replace(/\/$/, "");
}
export function distinctStories(items: Article[]) {
  const references = new Map(
    items
      .filter((a) => !a.relatedTo)
      .map((a) => [a.day + ":" + a.key, new Set(a.links.map((l) => canonical(l.url)))]),
  );
  // Suppress only if the primary story actually includes this source. Its old URL
  // remains usable through search, bookmarks and history.
  return items.filter(
    (a) => !a.relatedTo || !references.get(a.day + ":" + a.relatedTo)?.has(canonical(a.url)),
  );
}
export function mergeEntry(previous: Entry | undefined, incoming: Entry): Entry {
  if (
    incoming.blog &&
    (previous?.blog?.recommendations?.length || incoming.blog.recommendations?.length)
  ) {
    const refs = new Map<string, z.infer<typeof recommendation>>();
    for (const rec of [
      ...(previous?.blog?.recommendations || []),
      ...(incoming.blog.recommendations || []),
    ]) {
      if (incoming.blog.by.some((name) => name.toLowerCase() === rec.name.toLowerCase())) continue;
      refs.set(canonical(rec.url), rec);
    }
    const recommendations = [...refs.values()].sort((a, b) => b.date.localeCompare(a.date));
    incoming = { ...incoming, blog: { ...incoming.blog, recommendations } };
  }
  if (!previous) return incoming;
  if (previous.kind === "blog" && incoming.kind === "blog") {
    const blog = incoming.blog || previous.blog;
    const revised = previous.blog?.revision;
    const keepRevision = revised && (!blog?.revision || revised.date > blog.revision.date);
    const keepBody =
      (previous.workshop && !incoming.workshop) ||
      (previous.blog?.format === "精读" && incoming.blog?.format !== "精读") ||
      (previous.blog?.format !== "索引" && incoming.blog?.format === "索引");
    if (!incoming.blog && (keepBody || previous.blog)) return previous;
    if (revised && blog?.revision && revised.date > blog.revision.date)
      return previous.blog && blog.recommendations
        ? { ...previous, blog: { ...previous.blog, recommendations: blog.recommendations } }
        : previous;
    if (blog) {
      const format = keepBody
        ? previous.blog?.format || (previous.workshop ? "精读" : "教程")
        : blog.format;
      incoming = {
        ...(keepBody ? previous : incoming),
        note: incoming.note || previous.note,
        blog: {
          ...blog,
          ...(keepBody && previous.blog
            ? {
                by: previous.blog.by,
                quality: previous.blog.quality,
                reason: previous.blog.reason,
                subjects: previous.blog.subjects,
                type: previous.blog.type,
              }
            : {}),
          format,
          classic: blog.classic ?? previous.blog?.classic,
          ...(keepRevision ? { revision: revised } : {}),
        },
      };
    }
  }
  const duplicate = canonical(previous.url) === canonical(incoming.url);
  const primary = duplicate ? incoming : previous;
  const references = [...incoming.links, ...previous.links];
  if (!duplicate)
    references.unshift({ name: incoming.source, url: incoming.url, contribution: incoming.short });
  const links = new Map<string, Entry["links"][number]>();
  for (const link of references) {
    const id = canonical(link.url);
    if (id !== canonical(primary.url) && !links.has(id)) links.set(id, link);
  }
  return { ...primary, key: previous.key, links: [...links.values()].slice(0, 12) };
}
export function identifier(day: string, a: Entry) {
  const id = canonical(a.url);
  return day + ":" + (id.startsWith("arxiv:") ? id.replace(/[^a-z0-9]/gi, "-") : a.key);
}
