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
  if (["x.com", "twitter.com"].includes(host) && /^\/(?:\w+|i\/web)\/status\/\d+(?:\/|$)/.test(path))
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
  "theverge.com",
  "techcrunch.com",
  "arstechnica.com",
  "technologyreview.com",
];
export function archived(url: string) {
  const host = new URL(url).hostname;
  return excluded.some((x) => host === x || host.endsWith("." + x));
}
export const entry = z
  .object({
    key: z.string().regex(/^[a-z0-9][a-z0-9-]{1,89}$/),
    kind: z.enum(["news", "paper", "blog"]),
    tier: z.enum(tiers),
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
      .array(z.object({ name: label, url: safe }))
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
      a.kind === "blog" &&
      (!a.skill ||
        !a.language ||
        !a.exercise ||
        !a.goal ||
        a.steps.length < 2 ||
        platform(a.url) ||
        new URL(a.url).pathname === "/")
    )
      c.addIssue({ code: "custom", message: "博客须有文章直链、难度、语种、至少两步、练习及验收标准" });
    if (a.kind !== "blog" && a.classicDate)
      c.addIssue({ code: "custom", message: "仅博客可标记常读条目" });
    if (
      a.kind === "paper" &&
      (!a.original || !a.authors || (!a.figure && !a.fallback) || (a.figure && !a.steps.length))
    )
      c.addIssue({ code: "custom", message: "论文需附原题、作者、图源和解读；缺图时填写 fallback" });
  });
export const coverage = z.object({
  checked: z.array(label).max(160),
  failed: z.array(label).max(160),
  web: z.boolean(),
  note: z.string().max(700),
  partial: z.boolean(),
});
export const issue = z
  .object({ day: daySchema, coverage, articles: z.array(entry).max(70) })
  .refine(
    (i) => i.articles.every((a) => !a.classicDate || a.classicDate < i.day),
    "常读文章的原始日期需早于收录日",
  );
export type Entry = z.infer<typeof entry>;
export type Coverage = z.infer<typeof coverage>;
export type Article = Entry & { day: string; id: string };
export type Edition = {
  day: string;
  dates: string[];
  items: Article[];
  favorites: string[];
  updated: string | null;
  coverage: Coverage | null;
  target: string;
  hasMore: boolean;
};
export function order(a: Article, b: Article) {
  return (
    Number(!!a.classicDate) - Number(!!b.classicDate) ||
    (b.classicDate || b.day).localeCompare(a.classicDate || a.day) ||
    Number(a.kind === "news" && !platform(a.url)) - Number(b.kind === "news" && !platform(b.url)) ||
    tiers.indexOf(a.tier) - tiers.indexOf(b.tier) ||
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
      (u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.split("/").filter(Boolean).at(-1))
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
  if (u.hostname === "arxiv.org")
    return u.pathname.replace(/^\/(abs|html|pdf)\//, "arxiv:").replace(/(v\d+)?(\.pdf)?$/, "");
  return u.toString().replace(/\/$/, "");
}
export function identifier(day: string, a: Entry) {
  const id = canonical(a.url);
  return day + ":" + (id.startsWith("arxiv:") ? id.replace(/[^a-z0-9]/gi, "-") : a.key);
}
