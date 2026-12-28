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
export const entry = z
  .object({
    key: z.string().regex(/^[a-z0-9][a-z0-9-]{1,89}$/),
    kind: z.enum(["news", "paper"]),
    tier: z.enum(tiers),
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
export const issue = z.object({ day: daySchema, coverage, articles: z.array(entry).max(70) });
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
    b.day.localeCompare(a.day) ||
    tiers.indexOf(a.tier) - tiers.indexOf(b.tier) ||
    (b.time || "").localeCompare(a.time || "") ||
    a.id.localeCompare(b.id)
  );
}
export function canonical(input: string) {
  const u = new URL(input);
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
