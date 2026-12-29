"use client";
import { Recommendations } from "./recommendations";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Check, Clipboard, Printer, Layers, PenLine, BookmarkCheck } from "lucide-react";
import type { Article } from "../lib/daily";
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
      <Recommendations a={a} />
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
