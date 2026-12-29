"use client";

import { Recommendations } from "../components/recommendations";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock3,
  Database,
  FlaskConical,
  Maximize2,
  Newspaper,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  distinctStories,
  channels,
  sourceLabel,
  platform,
  platforms,
  archived,
  tiers,
  type Article,
  type Edition,
} from "../lib/daily";
import { StudioDetail } from "../components/studio";
import { Library, blankFilters, type Filters } from "../components/library";
import type { Catalog } from "../lib/library";
import { sources } from "../lib/catalog";
type Tab = "home" | "blog" | "news" | "paper" | "saved" | "search";
type View = Filters & {
  tab: Tab;
  day: string;
  tier: string;
  q: string;
  id: string;
  topic: string;
  filter: string;
};
const empty: View = {
  ...blankFilters,
  tab: "home",
  day: "",
  tier: "",
  q: "",
  id: "",
  topic: "",
  filter: "",
};
const nav = {
  home: "日报总览",
  news: "大模型动态",
  blog: "AI 技术博客",

  paper: "前沿科研",
  saved: "我的收藏",
  search: "检索结果",
};
const anchor = (a: Article) => a.cover || a.source;
const dayString = (day: string) => day.replace(/-/g, ".");
const cnDate = (day: string) =>
  new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "Asia/Shanghai",
  }).format(new Date(day + "T12:00:00+08:00"));
const updated = (stamp: string) =>
  new Date(stamp).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const dateSort = (a: string, b: string) => b.localeCompare(a);

function Cover({ a }: { a: Article }) {
  const uid = useId().replace(/:/g, "");
  return (
    <div className="cover">
      <svg viewBox="0 0 560 184" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={uid + "s"} x1="0" y1="1" x2="1" y2="0">
            <stop stopColor="#0b215a" />
            <stop offset=".5" stopColor="#173eb5" />
            <stop offset="1" stopColor="#628aff" />
          </linearGradient>
          <linearGradient id={uid + "w"}>
            <stop stopColor="#669bf6" stopOpacity=".05" />
            <stop offset=".45" stopColor="#96d8ff" stopOpacity=".6" />
            <stop offset=".8" stopColor="#ccf6ff" />
            <stop offset="1" stopColor="#adbdff" />
          </linearGradient>
        </defs>
        <rect width="560" height="184" fill={"url(#" + uid + "s)"} />
        {Array.from({ length: 62 }, (_, i) => (
          <path
            key={i}
            d={`M-5 ${170 + i * 1.1} C 95 ${35 + i * 3.7} 157 ${290 - i * 0.6} 299 ${132 + i * 0.9} S 467 ${-90 + i * 3.8} 575 ${30 + i * 2.35}`}
            fill="none"
            stroke={"url(#" + uid + "w)"}
            strokeWidth="1.05"
            opacity={1 - i * 0.009}
          />
        ))}
      </svg>
      <div>
        <span>
          {a.topic}　/　{a.source}
        </span>
        <b className={anchor(a).length > 15 ? "long" : ""}>{anchor(a)}</b>
      </div>
    </div>
  );
}

function Art({ a }: { a: Article }) {
  const [bad, setBad] = useState(false);
  if (!a.figure || bad)
    return (
      <div className="fallback">
        <b>{a.steps.length ? "AI 简化示意" : "图源待核实"}</b>
        {a.steps.length > 0 && (
          <div>
            {a.steps.map((s, i) => (
              <span key={i}>{s.title}</span>
            ))}
          </div>
        )}
        <small>{a.fallback || "原图暂时无法载入，可从论文链接查看。"}</small>
      </div>
    );
  return (
    <img
      className="original"
      src={a.figure.url}
      referrerPolicy="no-referrer"
      alt={a.figure.label}
      onError={() => setBad(true)}
    />
  );
}

function Figure({ a }: { a: Article }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(1);
  return (
    <>
      <figure>
        <button
          className="figure"
          aria-label="放大论文方法图"
          onClick={() => {
            setZoom(1);
            ref.current?.showModal();
          }}
        >
          <Art a={a} />
          <span>
            <Maximize2 size={18} />
          </span>
        </button>
        <figcaption>
          {a.figure ? (
            <>
              <span>
                {a.figure.label} · {a.figure.credit}
              </span>
              <span>
                {a.figure.license && (
                  <a href={a.figure.license} target="_blank" rel="noreferrer">
                    许可
                  </a>
                )}
                <a href={a.figure.url} target="_blank" rel="noreferrer">
                  原图 <ArrowUpRight />
                </a>
              </span>
            </>
          ) : (
            a.fallback
          )}
        </figcaption>
      </figure>
      <dialog
        className="viewer"
        ref={ref}
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
      >
        <div className="zoomtools">
          <strong>{a.figure?.label || "方法示意"}</strong>
          <button
            aria-label="缩小"
            onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
            disabled={zoom <= 1}
          >
            <ZoomOut />
          </button>
          <button onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button
            aria-label="放大"
            onClick={() => setZoom((z) => Math.min(4, z + 0.5))}
            disabled={zoom >= 4}
          >
            <ZoomIn />
          </button>
          <button aria-label="关闭图片" onClick={() => ref.current?.close()}>
            <X />
          </button>
        </div>
        <div className="pan">
          <div style={{ width: zoom * 100 + "%" }}>
            <Art a={a} />
          </div>
        </div>
      </dialog>
    </>
  );
}
function Level({ a }: { a: Article }) {
  return <span className={"lv lv" + tiers.indexOf(a.tier)}>{a.tier}</span>;
}
function readView(): View {
  const p = new URLSearchParams(location.hash.slice(1));
  const view = { ...empty };
  for (const k of Object.keys(empty) as (keyof View)[]) if (k !== "tab") view[k] = p.get(k) || "";
  const tab = p.get("tab");
  if (tab === "studio") {
    view.tab = "blog";
    view.pane = "全部文章";
    view.topic = view.filter || view.topic;
    view.filter = "";
  } else if (tab && Object.hasOwn(nav, tab)) view.tab = tab as Tab;
  if (view.tab === "blog" && view.who && !view.pane) view.pane = "全部文章";
  if (tab === "blog" && view.filter) {
    view.pane = view.filter === "常读精选" ? "经典精读" : "全部文章";
    if (["入门", "进阶", "深入"].includes(view.filter)) view.level = view.filter;
    view.filter = "";
  }
  if (view.day && !/^\d{4}-\d\d-\d\d$/.test(view.day)) view.day = "";
  return view;
}
function writeView(v: View) {
  const p = new URLSearchParams();
  for (const [k, x] of Object.entries(v)) if (x && x !== empty[k as keyof View]) p.set(k, x);
  return location.pathname + (p.size ? "#" + p.toString() : "");
}

export default function Home() {
  const [view, setView] = useState<View>(empty);
  const [data, setData] = useState<(Edition & Partial<Catalog>) | null>(null);
  const [loadedMode, setLoadedMode] = useState("");

  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, setPending] = useState("");
  const [searching, setSearching] = useState(false);
  const [term, setTerm] = useState("");
  const [bump, retry] = useState(0);
  const searchBox = useRef<HTMLInputElement>(null);
  const coverage = useRef<HTMLDialogElement>(null);
  const sequence = useRef(0);
  const { day, tab, tier, id, q, topic, filter } = view;
  const mode = tab === "search" || tab === "saved" || tab === "blog" ? tab : "daily";
  const bookQuery =
    tab === "blog"
      ? new URLSearchParams(Object.entries(view).filter(([k, v]) => !!v && k !== "tab")).toString()
      : "";
  const scope = mode + bookQuery + (mode === "search" ? q : "");
  const phrase = (
    !id && mode === "blog" && view.pane !== "作者库" && view.pane !== "技术分类"
      ? view.text
      : mode === "search" && !id
        ? q
        : ""
  ).trim();
  const [literal, setLiteral] = useState(false);
  const [local, setLocal] = useState({ phrase: "", vector: "" });
  const vector = !literal && phrase && local.phrase === phrase ? local.vector : "";
  useEffect(() => {
    if (!phrase || literal) return;
    let active = true;
    import("../lib/local-search")
      .then((m) => m.embed(phrase))
      .then((vector) => {
        if (active) setLocal({ phrase, vector });
      })
      .catch(() => {
        if (active) setLocal({ phrase, vector: "" });
      });
    return () => {
      active = false;
    };
  }, [phrase, literal, bump]);

  const fetchData = useCallback(
    async (offset = 0) => {
      const serial = ++sequence.current;
      const p = new URLSearchParams(bookQuery);
      p.set("offset", String(offset));
      if (day) p.set("day", day);
      if (mode === "search") p.set("q", q);
      if (vector) p.set("vec", vector);
      if (mode === "saved") p.set("saved", "1");
      setLoading(true);
      setProblem("");
      try {
        const request = () =>
          fetch((mode === "blog" ? "/api/library?" : "/api/brief?") + p, { cache: "no-store" });
        let r = await request().catch(() => undefined);
        if (!r?.ok && vector && serial === sequence.current) {
          p.delete("vec");
          r = await request();
        }
        if (!r?.ok) throw Error("加载失败");
        const next: Edition & Partial<Catalog> = await r.json();
        if (serial === sequence.current) setLoadedMode(scope);
        if (serial === sequence.current)
          setData((prev) =>
            offset && prev ? { ...next, items: [...prev.items, ...next.items] } : next,
          );
      } catch {
        if (serial === sequence.current) setProblem("内容暂时无法载入，请检查连接或刷新重试。");
      } finally {
        if (serial === sequence.current) setLoading(false);
      }
    },
    [day, mode, q, bookQuery, scope, vector],
  );
  useEffect(() => {
    const loadURL = () => {
      setView(readView());
      setSearching(false);
    };
    loadURL();
    window.addEventListener("popstate", loadURL);
    return () => window.removeEventListener("popstate", loadURL);
  }, []);
  useEffect(() => {
    void fetchData();
  }, [fetchData, bump]);
  useEffect(() => {
    if (id || day || mode !== "daily") return;
    const onFocus = () => {
      if (document.visibilityState === "visible") void fetchData();
    };
    const t = setInterval(onFocus, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [day, mode, id, fetchData, data?.items.length]);
  useEffect(() => {
    if (searching) searchBox.current?.focus();
  }, [searching]);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(""), 3600);
    return () => clearTimeout(t);
  }, [msg]);

  function go(next: View, child = false, replace = false) {
    if (replace) history.replaceState(history.state, "", writeView(next));
    else history.pushState({ child }, "", writeView(next));
    setView(next);
    setSearching(false);
    window.scrollTo(0, 0);
  }
  function back() {
    if (history.state?.child) history.back();
    else go({ ...empty, day, tab: tab === "blog" ? "blog" : "home" });
  }
  function navTo(target: Tab) {
    go(
      { ...empty, day: target === "blog" || tab === "blog" ? "" : day, tab: target },
      target !== "home",
    );
  }
  function search(e: FormEvent) {
    e.preventDefault();
    if (term.trim()) go({ ...empty, day, tab: "search", q: term.trim() }, true);
  }
  async function toggle(a: Article) {
    if (!data || pending) return;
    const saved = !data.favorites.includes(a.id);
    setPending(a.id);
    try {
      const r = await fetch("/api/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, saved }),
      });
      if (!r.ok) throw Error();
      setData((old) =>
        old
          ? {
              ...old,
              favorites: saved ? [a.id, ...old.favorites] : old.favorites.filter((x) => x !== a.id),
              items: tab === "saved" && !saved ? old.items.filter((x) => x.id !== a.id) : old.items,
            }
          : old,
      );
      setMsg(saved ? "已加入我的收藏" : "已取消收藏");
      if (tab === "saved" && id && !saved) back();
    } catch {
      setMsg("收藏未保存，请检查登录状态后重试。");
    } finally {
      setPending("");
    }
  }
  function saveBtn(a: Article) {
    const flag = data?.favorites.includes(a.id);
    return (
      <button
        className="save"
        disabled={!!pending}
        aria-pressed={!!flag}
        aria-label={(flag ? "取消收藏" : "收藏") + a.title}
        onClick={() => toggle(a)}
      >
        <Bookmark fill={flag ? "currentColor" : "none"} />
      </button>
    );
  }
  function open(a: Article) {
    if (a.kind === "blog")
      go(tab === "blog" ? { ...view, id: a.id } : { ...empty, tab: "blog", id: a.id }, true);
    else if (a.kind === "paper") go({ ...empty, day: a.day, tab: "paper", id: a.id }, true);
    else go({ ...view, day: mode === "daily" ? a.day : day, id: a.id }, true);
  }
  function header(a: Article, full = false) {
    return (
      <div className="by">
        <Level a={a} />
        {a.kind === "news" && (
          <span className="network">
            {sourceLabel(a)}
            {platform(a.url) === "X" && a.note?.includes("未能直接读取") ? " · 另核资料" : ""}
          </span>
        )}
        {a.kind === "blog" && (
          <span className="network">
            {a.semanticMatch ? "语义相关 · " : ""}
            {a.skill} · {a.language}
          </span>
        )}
        <span>{a.source}</span>
        <i>/</i>
        <span>{a.section || a.topic}</span>
        {full && a.evidence && <span className="network">{a.evidence}</span>}
        {(full || mode !== "daily") && (
          <span>
            {dayString(a.classicDate || a.day)} {a.time}
          </span>
        )}
        {saveBtn(a)}
      </div>
    );
  }
  function row(a: Article) {
    return (
      <article key={a.id} className="row">
        <button className="title" onClick={() => open(a)}>
          {a.title}
        </button>
        {header(a)}
      </article>
    );
  }
  function column(k: Article["kind"], list: Article[]) {
    const first = list[0];
    return (
      <section>
        <div className="sectiontitle">
          <h2>
            {k === "paper" ? <FlaskConical /> : <Newspaper />}
            {nav[k]}
            <span>{list.length}</span>
          </h2>
          {!!first && (
            <button onClick={() => navTo(k)}>
              查看全部
              <ChevronRight />
            </button>
          )}
        </div>
        {!first ? (
          <p className="no">本期在这一分类下暂无已核实内容。</p>
        ) : (
          <>
            <article className="lead">
              <button
                aria-label={"阅读" + first.title}
                className={"leadart " + k}
                onClick={() => open(first)}
              >
                {k === "paper" ? <Art key={first.id} a={first} /> : <Cover a={first} />}
              </button>
              {header(first)}
              <button className="title" onClick={() => open(first)}>
                {first.title}
              </button>
              <p>{first.short}</p>
            </article>
            {list.slice(1, 5).map(row)}
          </>
        )}
      </section>
    );
  }
  function detail(a: Article) {
    if (a.workshop) return <StudioDetail key={a.id} a={a} meta={header(a, true)} />;
    return (
      <article className="detail" key={a.id}>
        {header(a, true)}
        <h2>{a.title}</h2>
        {a.original && (
          <p className="en" lang="en">
            {a.original}
          </p>
        )}
        {a.authors && <div className="authors">{a.authors}</div>}
        <p className="summary">
          <b>{a.kind === "paper" ? "中文摘要" : a.kind === "blog" ? "阅读导引" : "动态摘要"}</b>
          {a.summary}
        </p>
        <Recommendations a={a} />
        {a.kind === "paper" ? <Figure a={a} /> : a.kind === "news" ? <Cover a={a} /> : null}
        {a.steps.length > 0 && (
          <section className="steps">
            <h3>
              <Sparkles />
              {a.kind === "blog" ? "方法拆解" : "AI 中文图解"}
            </h3>
            {a.steps.map((s, i) => (
              <div key={i}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                <p>
                  <b>{s.title}</b>　{s.text}
                </p>
              </div>
            ))}
          </section>
        )}
        {a.kind === "blog" && a.exercise && (
          <section className="lab">
            <h3>
              <FlaskConical />
              动手练习
            </h3>
            <p>{a.exercise}</p>
            <p>
              <b>如何验收　</b>
              {a.goal}
            </p>
          </section>
        )}
        {a.impact && (
          <section className="lab">
            <h3>为什么值得关注</h3>
            <p>{a.impact}</p>
            {a.priorDay && <p>此前公开于 {dayString(a.priorDay)}，本期收录新增信息。</p>}
          </section>
        )}
        {a.note && (
          <section className="note">
            <h3>{a.kind === "paper" ? "研究边界" : "值得留意"}</h3>
            <p>{a.note}</p>
          </section>
        )}
        {a.links.some((l) => l.contribution) && (
          <section className="evidence">
            <h3>交叉核对</h3>
            {a.links
              .filter((l) => l.contribution)
              .map((l) => (
                <div key={l.url}>
                  <a href={l.url} target="_blank" rel="noreferrer">
                    {l.name}
                  </a>
                  <p>{l.contribution}</p>
                </div>
              ))}
          </section>
        )}
        <div className="links">
          {[
            {
              name:
                a.kind === "paper"
                  ? "论文原文"
                  : a.kind === "blog"
                    ? "阅读作者原文"
                    : platform(a.url) === "YouTube"
                      ? "在 YouTube 观看"
                      : platform(a.url)
                        ? "查看原帖"
                        : "查看原文",
              url: a.url,
            },
            ...a.links.filter((l) => !l.contribution),
          ].map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
              {l.name}
              <ArrowUpRight />
            </a>
          ))}
        </div>
        <div className="basis">
          日期依据 · {a.basis}
          {a.time ? "（北京时间）" : ""}
        </div>
      </article>
    );
  }
  const shown =
    (mode === "daily" && !id ? distinctStories(data?.items || []) : data?.items || []).filter(
      (a) =>
        (tab === "search" || tab === "saved" || a.kind !== "news" || !archived(a.url)) &&
        (tab === "home" || tab === "search" || tab === "saved" || a.kind === tab),
    ) || [];
  const matches = (a: Article, f: string) =>
    !f || tab !== "news" || sourceLabel(a) === f || a.section === f;
  const ranked =
    tab === "blog"
      ? shown
      : shown.filter((a) => (!tier || a.tier === tier) && (!topic || topic === a.topic));
  const filtered = ranked.filter((a) => matches(a, filter));
  const books = filtered
    .filter((a) => a.kind === "blog" && a.blog?.validity !== "已被替代")
    .sort((a, b) => (b.blog?.quality || 0) - (a.blog?.quality || 0));
  const topics = Array.from(new Set(shown.map((a) => a.topic)));
  const selected = filtered.find((a) => a.id === id) || (tab === "paper" ? filtered[0] : null);
  const reading = tab === "paper";

  const full = !!id && !reading && !!selected;
  // Follow old article links even when the library or saved list spans several pages.
  useEffect(() => {
    if (
      id &&
      data?.hasMore &&
      !selected &&
      !loading &&
      !problem &&
      mode !== "daily" &&
      mode !== "blog"
    )
      void fetchData(data.items.length);
  }, [id, data, selected, loading, problem, mode, fetchData]);
  const cov = data?.coverage;
  const dates = [...new Set([...(data?.dates || []), ...(data?.day ? [data.day] : [])])].sort(
    dateSort,
  );
  const old = data?.day !== data?.target;
  const articlePicker = (a: Article) => go({ ...view, id: a.id }, true, true);
  const changeFilter = (t: string, cat: string) =>
    go({ ...view, tier: t, topic: cat, id: "" }, !!history.state?.child, true);
  return (
    <>
      <header className="mast">
        <div className="frame mastrow">
          <button className="brand" aria-label="知新 AI 首页" onClick={() => go(empty)}>
            <img src="/favicon.svg" alt="" />
            知新 <strong>AI</strong>
          </button>
          <nav aria-label="主要栏目">
            {(["home", "news", "paper", "blog"] as Tab[]).map((k) => (
              <button
                key={k}
                aria-current={tab === k ? "page" : undefined}
                onClick={() => navTo(k)}
              >
                {nav[k]}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              aria-label="全文搜索"
              aria-expanded={searching}
              onClick={() => {
                setTerm(q);
                setSearching(!searching);
              }}
            >
              <Search />
              <span>搜索</span>
            </button>
            <button
              aria-label="我的收藏"
              aria-pressed={tab === "saved"}
              onClick={() => navTo("saved")}
            >
              <Bookmark />
              收藏{data?.favorites.length ? " " + data.favorites.length : ""}
            </button>
            {tab !== "blog" && (
              <label className="dates">
                <CalendarDays />
                <span>{data?.day ? dayString(data.day) : "历史日报"}</span>
                <ChevronDown />
                <select
                  aria-label="历史日报"
                  value={data?.day || ""}
                  onChange={(e) => go({ ...empty, day: e.target.value })}
                >
                  {dates.map((day) => (
                    <option value={day} key={day}>
                      {dayString(day)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      </header>
      <main className="frame">
        {searching && (
          <form className="find" onSubmit={search}>
            <Search />
            <input
              type="search"
              ref={searchBox}
              maxLength={80}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="搜索文章、作者、平台、模型或练习"
              aria-label="搜索历期日报"
              onKeyDown={(e) => {
                if (e.key === "Escape") setSearching(false);
              }}
            />
            <button type="submit" className="primary">
              搜索
            </button>
            <button type="button" aria-label="收起搜索" onClick={() => setSearching(false)}>
              <X />
            </button>
          </form>
        )}
        {(full || (tab === "blog" && id) || reading || tab === "search" || tab === "saved") && (
          <button className="back" onClick={back}>
            <ArrowLeft />
            返回{history.state?.child ? "上页" : tab === "blog" ? "AI 技术博客" : "日报总览"}
          </button>
        )}
        {phrase && (
          <div className="semanticState" role="status">
            <span>
              <Sparkles size={15} />
              {literal
                ? "仅按关键词匹配"
                : local.phrase !== phrase
                  ? "正在本机匹配相关博客…"
                  : !vector
                    ? "本地模型不可用，已保留关键词结果"
                    : loading
                      ? "正在合并相关博客…"
                      : data?.semantic
                        ? "博客语义搜索" + (data.semantic.backup ? " · 备用索引" : "")
                        : "已保留关键词结果"}
            </span>
            {!literal && data?.semantic && (
              <small>{mode === "search" ? "新闻与论文按关键词匹配" : "同时保留关键词命中"}</small>
            )}
            <button type="button" onClick={() => setLiteral(!literal)}>
              {literal ? "开启语义搜索" : "只看关键词"}
            </button>
          </div>
        )}
        {problem ? (
          <div className="empty">
            <CircleAlert />
            {problem}
            <button className="primary" onClick={() => retry((n) => n + 1)}>
              重新载入
            </button>
          </div>
        ) : !data || loadedMode !== scope || (loading && !id && !data.items.length) ? (
          <div className="empty" role="status">
            {tab === "blog" ? "正在读取 AI 技术博客…" : "正在读取日报…"}
          </div>
        ) : tab === "blog" ? (
          <Library
            data={data as Edition & Catalog}
            view={view}
            open={open}
            save={saveBtn}
            detail={detail}
            more={() => fetchData(data.items.length)}
            busy={loading}
            refresh={() => retry((n) => n + 1)}
            change={(patch, clear = false) =>
              go({ ...(clear ? { ...empty, tab: "blog" as const } : view), id: "", ...patch }, true)
            }
          />
        ) : (
          <>
            {!full && (
              <div className="bar">
                <div>
                  <h1>
                    {tab === "home"
                      ? old
                        ? "AI 日报"
                        : "昨日 AI 日报"
                      : reading
                        ? "论文精读"
                        : tab === "search"
                          ? "搜索 · " + q
                          : nav[tab]}
                  </h1>
                  <div className="sub">
                    {mode === "daily" ? (
                      <>
                        <span>{cnDate(data.day)}</span>
                        <i>/</i>
                        <Clock3 />
                        每天 08:00 北京时间
                      </>
                    ) : (
                      <>跨日期 · 已载入 {shown.length} 条</>
                    )}
                  </div>
                </div>
                <div className="filters">
                  {tab !== "home" && topics.length > 1 && (
                    <label className="topic">
                      {topic || "所有领域"}
                      <ChevronDown />
                      <select
                        aria-label="选择领域"
                        value={topic}
                        onChange={(e) => changeFilter(tier, e.target.value)}
                      >
                        <option value="">所有领域</option>
                        {topics.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="tier" role="group" aria-label="重要程度">
                    {["", ...tiers].map((t) => (
                      <button
                        key={t}
                        aria-pressed={tier === t}
                        onClick={() => changeFilter(t, topic)}
                      >
                        {t || "全部"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {tab === "home" && old && !full && (
              <div className="stale">
                {day ? "历史归档" : "昨日数据还未入库，正展示最近一期"} · {data.day}
                <button onClick={() => (day ? go(empty) : retry((n) => n + 1))}>
                  {day ? "回到最新" : "刷新"}
                </button>
              </div>
            )}
            {!full && tab === "news" && (
              <>
                <div className="pickers" role="group" aria-label="按平台筛选">
                  {["", ...platforms, "一手资料", "专业媒体"].map((f) => (
                    <button
                      key={f}
                      aria-pressed={f === filter}
                      onClick={() =>
                        go({ ...view, id: "", filter: f }, !!history.state?.child, true)
                      }
                    >
                      {f || (tab === "news" ? "所有平台" : "全部文章")}
                      <span>{ranked.filter((a) => matches(a, f)).length}</span>
                    </button>
                  ))}
                </div>
                {tab === "news" && ranked.some((a) => a.section) && (
                  <div className="pickers sections" role="group" aria-label="按事件筛选">
                    {channels.map((c) => (
                      <button
                        key={c}
                        aria-pressed={filter === c}
                        onClick={() =>
                          go(
                            { ...view, id: "", filter: filter === c ? "" : c },
                            !!history.state?.child,
                            true,
                          )
                        }
                      >
                        {c}
                        <span>{ranked.filter((a) => a.section === c).length}</span>
                      </button>
                    ))}
                  </div>
                )}
                {tab === "news" && (
                  <p className="info">
                    按重要性和证据排序。平台数字按主来源统计。
                    <button onClick={() => coverage.current?.showModal()}>查看核验记录</button>
                  </p>
                )}
              </>
            )}
            {!full && tab === "home" && cov?.overview && (
              <section className="dayline">
                <strong>本期速览</strong>
                <p>{cov.overview}</p>
              </section>
            )}
            {!full && tab === "home" && (
              <section className="pick">
                <button className="library" onClick={() => navTo("blog")}>
                  <BookOpen />
                  AI 技术博客{books.length > 0 && <span>{books.length} 篇新文</span>}
                </button>
                {books.length > 0 ? (
                  <button className="pickTitle" onClick={() => open(books[0])}>
                    <strong>{books[0].title}</strong>
                    <small>
                      {books[0].source} · {books[0].skill}
                    </small>
                  </button>
                ) : (
                  <span>浏览全球作者的技术分享和经典精读</span>
                )}
                <button
                  className="see"
                  onClick={() => go({ ...empty, tab: "blog", pane: "作者库" }, true)}
                >
                  作者库
                </button>
                <button
                  className="see"
                  onClick={() => go({ ...empty, tab: "blog", pane: "全部文章" }, true)}
                >
                  全部文章
                </button>
              </section>
            )}
            {full && selected ? (
              detail(selected)
            ) : !filtered.length ? (
              <div className="empty">
                <BookOpen />
                {tab === "saved" && !shown.length
                  ? "点文章旁的书签，即可保存到这里。"
                  : filter && !filtered.length && !topic && !tier
                    ? tab === "news"
                      ? "本期没有符合该筛选的可核实内容。"
                      : "没有符合条件的文章。"
                    : !tier && !topic
                      ? tab === "search"
                        ? !literal && local.phrase !== phrase
                          ? "正在查找相关博客…"
                          : "没有找到相关内容。"
                        : "暂无已核实条目。"
                      : "当前筛选下没有条目。"}
                {(tier || topic || filter) && (
                  <button
                    onClick={() =>
                      go(
                        { ...view, filter: "", topic: "", tier: "", id: "" },
                        !!history.state?.child,
                        true,
                      )
                    }
                  >
                    清空筛选
                  </button>
                )}
              </div>
            ) : tab === "home" ? (
              <div className="cols">
                {column(
                  "news",
                  filtered.filter((a) => a.kind === "news"),
                )}
                {column(
                  "paper",
                  filtered.filter((a) => a.kind === "paper"),
                )}
              </div>
            ) : reading && selected ? (
              <div className="split">
                <aside>
                  <h3>
                    <FlaskConical />
                    研究论文 · {filtered.length} 篇
                  </h3>
                  {filtered.map((a) => (
                    <button
                      className="choice"
                      key={a.id}
                      aria-pressed={a.id === selected.id}
                      onClick={() => articlePicker(a)}
                    >
                      <strong>{a.title}</strong>
                      <span className="by">
                        <Level a={a} />
                        {a.topic}
                      </span>
                    </button>
                  ))}
                </aside>
                <select
                  className="mobilelist"
                  aria-label="选择论文"
                  value={selected.id}
                  onChange={(e) => articlePicker(filtered.find((a) => a.id === e.target.value)!)}
                >
                  {filtered.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
                {detail(selected)}
              </div>
            ) : (
              <div className="results">
                {filtered.map((a) => (
                  <div key={a.id}>
                    {row(a)}
                    <p>{a.short}</p>
                  </div>
                ))}
              </div>
            )}
            {data.hasMore && !full && (
              <button
                className="more"
                disabled={loading}
                onClick={() => fetchData(data.items.length)}
              >
                加载更多
              </button>
            )}
            {mode === "daily" && (
              <footer>
                <button onClick={() => coverage.current?.showModal()}>
                  <Database />
                  {cov?.partial ? "部分来源已核实" : "来源与核验"}
                  <ChevronRight />
                </button>
                <span>{data.updated ? "最近写入 " + updated(data.updated) : "等待首次写入"}</span>
              </footer>
            )}
            <dialog ref={coverage} className="report">
              <div className="zoomtools">
                <h2>来源与核验</h2>
                <button aria-label="关闭来源" onClick={() => coverage.current?.close()}>
                  <X />
                </button>
              </div>
              <p>
                {data.day} · {cov?.web ? "已进行补充搜索" : "未确认补充搜索"}
              </p>
              <p>{cov?.note || "暂无核查记录。"}</p>
              <h3>已检查</h3>
              <p>{cov?.checked.join("、") || "暂无记录"}</p>
              {cov?.failed.length ? (
                <>
                  <h3>未能完整读取</h3>
                  <p>{cov.failed.join("、")}</p>
                </>
              ) : null}
              <h3>固定来源目录</h3>
              <div className="sourcegrid">
                {sources.map(([source, url]) => (
                  <a key={source} href={url} target="_blank" rel="noreferrer">
                    {source}
                  </a>
                ))}
              </div>
            </dialog>
          </>
        )}
      </main>
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </>
  );
}
