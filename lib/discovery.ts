import { canonical, dayAt } from "./daily";
import {
  globalWriters,
  creators,
  projects,
  editorialSources,
  modelTeams,
  writers,
  socialSources,
  sources,
} from "./catalog";
import { candidates } from "./feeds";

export type Lead = {
  source: string;
  title: string;
  url: string;
  snippet: string;
  sourceDate: string;
  dateBasis: string;
  section: string;
  review: boolean;
};
type SourceResult = {
  source: string;
  seen: number;
  matches: Lead[];
  error?: string;
  fallback?: string;
};
const gap = (name: string, error: unknown): SourceResult => ({
  source: name,
  seen: 0,
  matches: [],
  error: error instanceof Error ? error.message.slice(0, 100) : "来源不可用",
});
const clean = (v: unknown, n = 250) =>
  String(v || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
const loaders = [
  "releases",
  "models",
  "papers",
  "press",
  "social",
  "blog",
  "global",
  "studio",
  "labs",
  "arxiv",
] as const;
export const discovery = {
  lanes: loaders,
  request:
    "GET /api/edition?lane=名称&day=YYYY-MM-DD，next 非空时附 offset。当前组翻完后，nextGroup 非空则传 group=nextGroup，offset 重置为 0。按组选择不同来源，核对原文，再补充 searches。",
  review:
    "review 为 true 只是更新时间、上榜、跨日或待核线索。不能充当首发日期。各来源 error 要补搜，seen 为零应检查来源。",
  policy: "优先核对带模型版本、实测条件、对照或原始记录的线索。排名不构成事实或入选依据。",
};
export type Lane = (typeof loaders)[number];
export function isLane(s: string): s is Lane {
  return loaders.some((k) => k === s);
}
export function subject(text: string, fallback = "重大发布") {
  if (
    /benchmark|replicat|evaluation|latency|throughput|bench\b|tokens?\/s|quantiz|性能|评测|复现|实测|推理速度|量化/i.test(
      text,
    )
  )
    return "更新与性能";
  if (
    /regulat|polic[yie]|revenue|funding|billion|court|lawsuit|acqui[rs]|investment|financing|antitrust|监管|投资|融资|收购|营收|政策|判决/i.test(
      text,
    )
  )
    return "行业动态";
  if (/open.source|gguf|github|cli\b|开源|开源社区/i.test(text)) return "社区与开源";
  if (/released?|unveil|launch|announc|preview|introduc|available|发布|推出|开放/i.test(text))
    return "重大发布";
  return fallback;
}
export function priority(a: Lead) {
  const s = a.title + " " + a.snippet;
  const signals = [
    /benchmark|ablat|baselines?|compar|replicat|vs\.?\s|evaluat|对照|基线|消融|复现|评测/i,
    /\d+(?:\.\d+)?\s*(?:%|ms|gb|tb|tokens?\/s|[bm]\b|百分点|亿元)|\bv?\d+\.\d+\.\d+/i,
    /weights|release|launch|research|available|filing|interview|exclusive|study|开源|权重|首发|实测|官方|发布|独家/i,
    /limitations?|trade.off|fails?|slower|regression|caveat|代价|失败|下降|局限|反例/i,
  ];
  const creator = a.section === "高手博客";
  const practical = creator
    ? [
        /我用|我是如何|我的|实战|how I|my workflow|复盘|全流程|工作流/i,
        /prompt|提示词|skill|codex|claude|分镜|自动化|Agent/i,
        /返工|失误|失败|踩坑|局限|原型|验收|比较|对比|实测|修复|还原|样片|教程|模板/,
      ].filter((r) => r.test(s)).length *
        3 -
      (/趋势洞察|周报|快讯|发布会|榜单|融资/.test(a.title) ? 12 : 0)
    : 0;
  return (
    practical +
    signals.filter((r) => r.test(s)).length * 2 -
    Number(a.review) * 3 -
    (/round.?up|daily digest|top \d+|sponsored|what do you|how do i|日报|合集|盘点|求助/i.test(
      a.title,
    )
      ? 6
      : 0)
  );
}
// Round-robin across publishers after relevance sorting. Keep the full tail pageable.
export function choose(leads: Lead[]) {
  const unique = new Map<string, Lead>();
  for (const lead of [...leads].sort(
    (a, b) => priority(b) - priority(a) || a.url.localeCompare(b.url),
  )) {
    const k = canonical(lead.url);
    if (!unique.has(k)) unique.set(k, lead);
  }
  const counts = new Map<string, number>();
  const sorted = Array.from(unique.values(), (a) => {
    const n = counts.get(a.source) || 0;
    counts.set(a.source, n + 1);
    return { a, n };
  });
  return sorted
    .sort(
      (x, y) =>
        Number(x.a.review) - Number(y.a.review) || x.n - y.n || priority(y.a) - priority(x.a),
    )
    .map((x) => x.a);
}
export function papers(rows: any[], day: string): Lead[] {
  return rows.flatMap((x) => {
    const p = x?.paper,
      id = p?.id,
      date = p?.publishedAt || x?.publishedAt;
    if (
      !/^\d{4}\.\d{4,5}(?:v\d+)?$/.test(id || "") ||
      !p?.title ||
      !Number.isFinite(Date.parse(date))
    )
      return [];
    const review = dayAt(Date.parse(date)) !== day;
    return [
      {
        source: "HF Papers",
        section: "论文与研究",
        title: clean(p.title),
        url: "https://arxiv.org/abs/" + id,
        sourceDate: date,
        dateBasis: review ? "此前发表，本日上榜；核查新增实验或代码" : "需核对 arXiv v1",
        review,
        snippet: clean(p.summary, 320),
      },
    ];
  });
}
export function models(rows: any[], day: string): Lead[] {
  return rows.flatMap((x) => {
    if (!/^[\w.-]+\/[\w.-]+$/.test(x?.id || "")) return [];
    const date = [x.createdAt, x.lastModified].find(
      (t) => Number.isFinite(Date.parse(t)) && dayAt(Date.parse(t)) === day,
    );
    if (!date) return [];
    return [
      {
        source: "HF · " + x.id.split("/")[0],
        section: "重大发布",
        title: x.id,
        url: "https://huggingface.co/" + x.id,
        sourceDate: date,
        dateBasis: "建库或更新，不代表公开；查发布页、权重与许可",
        review: true,
        snippet: clean([x.pipeline_tag, ...(x.tags || []).slice(0, 12)].filter(Boolean).join(" ")),
      },
    ];
  });
}
export function releases(rows: any[], day: string, project: string): Lead[] {
  return rows.flatMap((x) => {
    const date = x?.published_at;
    if (
      x?.draft ||
      !Number.isFinite(Date.parse(date)) ||
      dayAt(Date.parse(date)) !== day ||
      !x.html_url?.startsWith("https://github.com/" + project + "/releases/tag/")
    )
      return [];
    return [
      {
        source: project,
        section: "社区与开源",
        title: clean(project + " " + x.tag_name + " " + (x.name || "")),
        url: x.html_url,
        sourceDate: date,
        dateBasis: x.prerelease ? "GitHub 预发布" : "GitHub 正式发布",
        review: false,
        snippet: clean(x.body, 320),
      },
    ];
  });
}
async function fetchText(url: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: {
      "User-Agent": "ZhixinAI-Daily/3.0",
      Accept:
        "application/json, application/atom+xml, application/rss+xml, application/xml, text/xml, */*",
    },
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  if (Number(response.headers.get("Content-Length")) > 6000000) throw Error("超出读取上限");
  const reader = response.body?.getReader();
  if (!reader) throw Error("响应为空");
  let n = 0,
    body = "";
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      n += value.byteLength;
      if (n > 6000000) {
        await reader.cancel();
        throw Error("超出读取上限");
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return body + decoder.decode();
}
async function getRows(url: string) {
  const rows = JSON.parse(await fetchText(url));
  if (!Array.isArray(rows)) throw Error("非列表响应");
  return rows;
}
function feedTask(row: string[], day: string, lane: Lane) {
  const [source, , url] = row;
  return async (): Promise<SourceResult> => {
    const xml = await fetchText(url);
    if (!/<(rss|feed|rdf:RDF)\b/i.test(xml)) throw Error("订阅格式异常");
    const { seen, records } = candidates(
      xml,
      day,
      ["blog", "studio", "global"].includes(lane) ? "author" : "daily",
    );
    return {
      source,
      seen,
      matches: records
        .filter((a) => lane !== "studio" || !a.url.includes("/translations/"))
        .map((a) => ({
          ...a,
          source,
          review: a.dateBasis.includes("仅更新"),
          section:
            lane === "studio"
              ? "高手博客"
              : lane === "blog" || lane === "global"
                ? "AI 技术博客"
                : lane === "arxiv"
                  ? "论文与研究"
                  : lane === "releases"
                    ? "社区与开源"
                    : subject(a.title, lane === "social" ? "社区与开源" : "重大发布"),
        })),
    };
  };
}
// Public author archive. A site-wide feed would mix this author's work with unrelated posts.
export function creatorPage(html: string, day: string): SourceResult {
  const source = creators[0][0];
  const cards = html.split(/<div\b[^>]*class=['"]post--card\s[^>]*>/i).slice(1);
  const matches: Lead[] = [];
  let parsed = 0;
  for (const card of cards) {
    const headline = card.match(/<h2\b[^>]*post--card__title[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || "";
    const url = headline.match(
      /href=['"](https:\/\/www\.woshipm\.com\/[\w-]+\/\d+\.html)['"]/i,
    )?.[1];
    const sourceDate = card.match(/<time\b[^>]*>\s*(\d{4}-\d\d-\d\d)/i)?.[1];
    const title = clean(headline);
    if (!url || !title || !sourceDate) continue;
    parsed++;
    if (sourceDate !== day) continue;
    matches.push({
      source,
      title,
      url,
      sourceDate,
      snippet: "",
      dateBasis: "作者发布页日期，回查正文",
      review: true,
      section: "高手博客",
    });
  }
  if (!parsed || parsed < cards.length)
    return {
      source,
      seen: parsed,
      matches,
      error: "作者页结构变化或部分条目不可读，请补搜署名原文",
    };
  return { source, seen: parsed, matches };
}
type Job = [string, () => Promise<SourceResult>];
function tasks(lane: Lane, day: string): Job[] {
  if (lane === "studio")
    return creators.map((row) => [
      row[0],
      row[2] ? feedTask(row, day, lane) : async () => creatorPage(await fetchText(row[1]), day),
    ]);
  if (lane === "releases")
    return projects.map((p) => [
      p,
      async () => {
        try {
          const rows = await getRows("https://api.github.com/repos/" + p + "/releases?per_page=30");
          return { source: p, seen: rows.length, matches: releases(rows, day, p) };
        } catch (e) {
          const alt = await feedTask(
            [p, "", "https://github.com/" + p + "/releases.atom"],
            day,
            lane,
          )();
          return {
            ...alt,
            fallback: "GitHub API " + (e as Error).message + "，已切换 Atom 并检查跨日更新",
          };
        }
      },
    ]);
  if (lane === "papers")
    return [
      [
        "HF Papers",
        async () => {
          const rows = await getRows("https://huggingface.co/api/daily_papers?date=" + day);
          return { source: "HF Papers", seen: rows.length, matches: papers(rows, day) };
        },
      ],
    ];
  if (lane === "models")
    return [...modelTeams, "trending"].map((name) => [
      name,
      async () => {
        const query =
          name === "trending"
            ? "sort=trendingScore&limit=100&expand[]=lastModified&expand[]=createdAt&expand[]=pipeline_tag"
            : "author=" + name + "&sort=lastModified&direction=-1&limit=25";
        const rows = await getRows("https://huggingface.co/api/models?" + query);
        return { source: "HF · " + name, seen: rows.length, matches: models(rows, day) };
      },
    ]);
  const lists = {
    global: globalWriters,
    press: editorialSources,
    social: socialSources,
    blog: writers,
    studio: creators,
  };
  const feeds =
    lane === "arxiv"
      ? sources.filter((r) => r[0].startsWith("arXiv "))
      : lane === "labs"
        ? sources.filter(
            (r) =>
              !projects.includes(r[0]) &&
              !r[0].startsWith("arXiv ") &&
              !Object.values(lists).flat().includes(r),
          )
        : lists[lane];
  return feeds.filter((r) => r[2]).map((r) => [r[0], feedTask(r, day, lane)]);
}
export const archives = [...writers, ...globalWriters, ...creators].filter((r) => r[2]);
export async function backlog(i: number, offset: number) {
  const [name, home, feed] = archives[i];
  try {
    const xml = await fetchText(feed);
    if (!/<(rss|feed|rdf:RDF)\b/i.test(xml)) throw Error("订阅格式异常");
    const { seen, records } = candidates(xml, "", "archive");
    records.sort((a, b) => Date.parse(b.sourceDate) - Date.parse(a.sourceDate));
    return {
      name,
      home,
      seen,
      total: records.length,
      records: records.slice(offset, offset + 20),
      next: offset + 20 < records.length ? offset + 20 : null,
      note: "订阅通常只有近期文章，需继续核对作者归档与分页。",
    };
  } catch (err) {
    return gap(name, err);
  }
}
export async function scan(lane: Lane, day: string, offset: number, group = 0) {
  const all = tasks(lane, day);
  const batch = ["global", "blog", "studio"].includes(lane) ? 5 : Math.max(all.length, 1);
  const queue = all.slice(group * batch, (group + 1) * batch),
    results: SourceResult[] = [];
  for (let i = 0; i < queue.length; i += 5) {
    const part = await Promise.all(
      queue.slice(i, i + 5).map(async ([name, run]) => {
        try {
          return await run();
        } catch (e) {
          return gap(name, e);
        }
      }),
    );
    results.push(...part);
  }
  const leads = choose(results.flatMap((r) => r.matches));
  return {
    day,
    lane,
    group,
    nextGroup: (group + 1) * batch < all.length ? group + 1 : null,
    sources: results.map(({ matches, ...rest }) => ({ ...rest, found: matches.length })),
    total: leads.length,
    leads: leads.slice(offset, offset + 30),
    next: offset + 30 < leads.length ? offset + 30 : null,
  };
}
