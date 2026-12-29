import type { Article } from "../lib/daily";
import { ArrowUpRight } from "lucide-react";

export function Recommendations({ a }: { a: Article }) {
  const comments = a.blog?.recommendations;
  if (!comments?.length) return null;
  return (
    <section className="recommendations" aria-label="博主推荐">
      <h3>
        博主怎么读 <small>推荐者观点 · AI 中文概括</small>
      </h3>
      {comments.map((r) => (
        <div key={r.url} className="recItem">
          <div>
            <a href={r.url} target="_blank" rel="noreferrer">
              {r.name} <ArrowUpRight size={15} />
            </a>
            <time dateTime={r.date}>{r.date}</time>
          </div>
          <p>{r.comment}</p>
        </div>
      ))}
    </section>
  );
}
