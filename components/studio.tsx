"use client";
import { useId, useState, useEffect, useRef, type ReactNode } from "react";
import {
  BookOpen,
  Check,
  Clipboard,
  Printer,
  Folders,
  PenLine,
  Clapperboard,
  Layers,
  PencilRuler,
  Terminal,
  BookMarked,
  Workflow,
  Microscope,
  BookmarkCheck,
} from "lucide-react";
import { subjects, type Article } from "../lib/daily";
import { creators, writers } from "../lib/catalog";

const palette = [
  ["#163764", "#5b7eee", "#ffd156", Clapperboard],
  ["#004742", "#159876", "#d8fa74", Layers],
  ["#813509", "#f98543", "#ffebae", PenLine],
  ["#232654", "#505ed2", "#98eaff", Terminal],
  ["#502883", "#9473ed", "#fdd9ff", BookMarked],
  ["#064065", "#108cb1", "#93ffe2", Workflow],
  ["#882445", "#ec6675", "#ffe1b6", PencilRuler],
  ["#2d422f", "#92b46f", "#eaffd0", Microscope],
] as const;
function Poster({ a }: { a: Article }) {
  const id = useId().replace(/:/g, "");
  const [ink, light, accent, Symbol] = palette[Math.max(0, subjects.indexOf(a.workshop!.tags[0]))];
  const cinema = a.workshop!.tags[0] === "影音创作";
  return (
    <svg className="poster" aria-hidden viewBox="0 0 560 310" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id + "bg"} x2=".85" y2="1">
          <stop stopColor={ink} />
          <stop offset="1" stopColor={light} />
        </linearGradient>
        <linearGradient id={id + "sky"} x2=".25" y2="1">
          <stop stopColor="#457bf9" />
          <stop offset=".62" stopColor="#9de4ff" />
          <stop offset="1" stopColor="#ffdc96" />
        </linearGradient>
        <pattern id={id + "grid"} width="27" height="27" patternUnits="userSpaceOnUse">
          <path d="M27 0H0V27" stroke="white" opacity=".18" fill="none" />
        </pattern>
        <pattern id={id + "film"} width="23" height="12" patternUnits="userSpaceOnUse">
          <rect x="3" y="2" width="12" height="7" rx="2" fill="#bccfff" />
        </pattern>
      </defs>
      <rect width="560" height="310" fill={"url(#" + id + "bg)"} />
      <rect width="560" height="310" fill={"url(#" + id + "grid)"} />
      {cinema ? (
        <g>
          <path fill={"url(#" + id + "sky)"} d="M0 0H560V310H0Z" />
          <circle cx="408" cy="125" r="84" fill="#ffedb2" />
          <g fill="white" opacity=".7">
            <path d="M-10 104h215L70 100Q46 63 27 92Q6 82-10 104M365 152h220v-36q-20-18-50 4q-56-45-80 23Z" />
          </g>
          <path
            d="M0 186L85 138 109 153 150 127 239 176 285 159 352 191 439 146 472 162 560 94V310H0Z"
            fill="#6190cc"
          />
          <path
            d="M0 149L75 193 155 171 250 232 333 185 376 201 479 152 560 171V310H0Z"
            fill="#2754aa"
          />
          <g transform="rotate(-7 280 235)">
            <rect x="-25" y="202" width="640" height="130" fill="#132448" />
            <rect x="-25" y="204" width="620" height="12" fill={"url(#" + id + "film)"} />
            <rect x="-25" y="297" width="620" height="12" fill={"url(#" + id + "film)"} />
            {["#458ffe", "#90ddff", "#8884ff", "#82e2d3", "#4380f5"].map((color, i) => (
              <g key={i} transform={"translate(" + (i * 136 - 30) + " 220)"}>
                <rect width="130" height="35" rx="5" fill={color} />
                <path d="M14 11h48M14 20h83" stroke={ink} strokeWidth="4" opacity=".44" />
              </g>
            ))}
            {Array.from({ length: 114 }, (_, i) => (
              <path
                key={i}
                d={
                  "M" +
                  i * 5 +
                  " 276v" +
                  Math.sin(i ** 2) * 13 +
                  "M" +
                  i * 5 +
                  " 276v" +
                  -Math.sin(i ** 2) * 13
                }
                stroke="#73eed4"
                strokeWidth="3"
              />
            ))}
            <path d="M351 190h20v10l-10 11-10-11Z" fill="#ff7744" />
            <path d="M361 200v116" stroke="#ff7744" strokeWidth="3" />
          </g>
          <path
            d="M-14 161C85 180 158 151 139 120S88 146 140 159Q187 168 228 142"
            fill="none"
            stroke="white"
            strokeWidth="3"
            strokeDasharray="6 6"
          />
          <path d="M114 83L410 36 231 143 114 83" fill="#fff1b0" />
          <path d="M231 143L410 36 222 109Z" fill="#bd4e17" />
          <path d="M114 83L410 36 222 109Z" fill="#ffbb20" />
          <path d="M231 143L289 137 410 36Z" fill="#f78115" />
          <path d="M246 115L410 36 323 182Z" fill="#ffbf19" />
          <path d="M323 182L410 36 271 130Z" fill="#ffda45" />
        </g>
      ) : (
        <g>
          {[75, 117, 168, 225].map((r) => (
            <circle cx="280" cy="155" key={r} r={r} fill="none" stroke="white" opacity=".19" />
          ))}
          <g transform="translate(280 155) rotate(-9)">
            <rect
              x="-119"
              y="-61"
              width="184"
              height="153"
              rx="21"
              fill={light}
              stroke={accent}
              strokeWidth="2"
            />
            <rect
              x="-93"
              y="-77"
              width="184"
              height="153"
              rx="21"
              fill={ink}
              stroke={accent}
              strokeWidth="2"
            />
            <rect x="-66" y="-94" width="184" height="153" rx="21" fill={accent} />
            <Symbol
              x="-16"
              y="-61"
              width="84"
              height="84"
              style={{ width: 84, height: 84 }}
              stroke={ink}
              strokeWidth={1.5}
            />
          </g>
          <path
            fill="white"
            d="M103 53l5 15 15 5-15 5-5 15-5-15-15-5 15-5ZM460 205l4 12 12 4-12 4-4 12-4-12-12-4 12-4Z"
          />
        </g>
      )}
    </svg>
  );
}
type Props = {
  books: Article[];
  open: (a: Article) => void;
  save: (a: Article) => ReactNode;
  filter: string;
  change: (v: string) => void;
  authors: () => void;
};
export function Studio({ books, open, save, filter, change, authors }: Props) {
  const pick = books.filter((a) => !filter || a.workshop?.tags.some((t) => t === filter));
  const head = pick[0];
  const fresh = pick.filter((a) => !a.classicDate);
  const classics = pick.filter((a) => a.classicDate);
  function story(a: Article, featured = false) {
    const w = a.workshop!;
    return (
      <article key={a.id} className={"studioCard" + (featured ? " featured" : "")}>
        <button className="posterBtn" aria-label={"阅读" + a.title} onClick={() => open(a)}>
          <Poster a={a} />
        </button>
        <div className="studioInfo">
          <div className="studioBy">
            <b>{a.source}</b>
            <time>
              {featured && a.classicDate ? "往期 · " : ""}
              {(a.classicDate || a.day).replaceAll("-", ".")}
            </time>
            {save(a)}
          </div>
          <h2>
            <button onClick={() => open(a)}>{a.title}</button>
          </h2>
          <p>{a.short}</p>
          <div className="studioMeta">
            <span>{w.tags[0]}</span>
            {a.steps.length} 步 · {w.prompts.length} 个模板
          </div>
          {featured && (
            <button className="readCase" onClick={() => open(a)}>
              <BookOpen />
              查看完整流程
            </button>
          )}
        </div>
      </article>
    );
  }
  return (
    <section className="studio">
      <div className="studioTop">
        <div>
          <h1>AI 高手博客</h1>
          <p>每天 08:00 更新 · 创作者的真实项目、取舍和返工记录</p>
        </div>
        <button onClick={authors}>
          <Folders />
          作者目录
        </button>
      </div>
      <div className="subjects" role="group" aria-label="按主题浏览">
        {["", ...subjects.filter((t) => books.some((a) => a.workshop?.tags.includes(t)))].map(
          (t) => (
            <button key={t} aria-pressed={filter === t} onClick={() => change(t)}>
              {t || "全部"}
            </button>
          ),
        )}
      </div>
      {head ? (
        <>
          {story(head, true)}
          {[fresh, classics].map((arr, i) => {
            const rest = arr.filter((a) => a !== head);
            return (
              rest.length > 0 && (
                <section key={i} className="caseGroup">
                  <h2>{i ? "往期精选" : "近期分享"}</h2>
                  <div className="studioGrid">{rest.map((a) => story(a))}</div>
                </section>
              )
            );
          })}
        </>
      ) : (
        <div className="empty">
          暂无已核实的工作流。{filter && <button onClick={() => change("")}>查看全部</button>}
        </div>
      )}
    </section>
  );
}
export function StudioDirectory({ books }: { books: Article[] }) {
  const list = [...creators, ...writers];
  const seen = new Set(list.map((row) => row[0]));
  for (const a of books)
    if (!seen.has(a.source)) {
      list.push([a.source, a.url]);
      seen.add(a.source);
    }
  return (
    <>
      <p>
        每天巡查作者主页、订阅与公开文章，再补搜中英文案例。只选有完整过程、实际结果和局限的分享。
      </p>
      <div className="sourcegrid">
        {list.map(([name, url]) => (
          <a key={name} href={url} target="_blank" rel="noreferrer">
            {name}
          </a>
        ))}
      </div>
    </>
  );
}
function CopyBlock({ title, text }: { title: string; text: string }) {
  const [status, setStatus] = useState("");
  const ref = useRef<HTMLParagraphElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("已复制");
    } catch {
      const r = document.createRange();
      r.selectNodeContents(ref.current!);
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(r);
      setStatus("已选中，请手动复制");
    }
  }
  return (
    <div className="promptBox">
      <div>
        <strong>{title}</strong>
        <button onClick={copy} aria-live="polite">
          {status === "已复制" ? <Check /> : <Clipboard />}
          {status || "复制提示词"}
        </button>
      </div>
      <p ref={ref}>{text}</p>
    </div>
  );
}
export function StudioDetail({ a, meta }: { a: Article; meta: ReactNode }) {
  const w = a.workshop!;
  const storageKey = "zhixin:workshop:" + a.id;
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(v)) setDone(w.checks.filter((c) => v.includes(c)));
    } catch {}
  }, [storageKey, w.checks]);
  function tick(c: string) {
    const next = done.includes(c) ? done.filter((t) => t !== c) : [...done, c];
    setDone(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }
  return (
    <article className="detail caseDetail">
      {meta}
      <h2>{a.title}</h2>
      <div className="caseLinks">
        <a href={a.url} target="_blank" rel="noreferrer">
          原文《{a.original}》
        </a>
        <button onClick={() => window.print()}>
          <Printer />
          打印
        </button>
      </div>
      <p className="intro">{a.summary}</p>
      <div className="caseBrief">
        {[
          ["准备", w.input],
          ["工具", w.tools.join(" · ")],
          ["产出", w.output],
        ].map(([k, v]) => (
          <p key={k}>
            <b>{k}</b>
            {v}
          </p>
        ))}
      </div>
      <h3>
        <Layers />
        工作流拆解
      </h3>
      <ol>
        {a.steps.map((s) => (
          <li key={s.title}>
            <strong>{s.title}</strong>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
      <section className="note">
        <h3>容易踩的坑</h3>
        <p>{a.note}</p>
      </section>
      <h3>
        <PenLine />
        可复用提示词
      </h3>
      <p className="templateCredit">知新 AI 根据案例另写的模板，使用前替换方括号里的内容。</p>
      {w.prompts.map((p) => (
        <CopyBlock key={p.title} {...p} />
      ))}
      <section className="practice">
        <h3>
          <BookmarkCheck />
          动手试试
        </h3>
        <p>{a.exercise}</p>
        <h4>
          验收清单{" "}
          <span>
            {done.length} / {w.checks.length}
          </span>
        </h4>
        {w.checks.map((c) => (
          <label key={c}>
            <input type="checkbox" checked={done.includes(c)} onChange={() => tick(c)} />
            {c}
          </label>
        ))}
        <p>
          <b>达标结果　</b>
          {a.goal}
        </p>
      </section>
      <div className="links">
        <a href={a.url} target="_blank" rel="noreferrer">
          阅读作者原文
        </a>
        {a.links.map((x) => (
          <a key={x.url} href={x.url} target="_blank" rel="noreferrer">
            {x.name}
          </a>
        ))}
      </div>
      <div className="basis">日期依据 · {a.basis}</div>
    </article>
  );
}
