"use client";
import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Search,
  SlidersHorizontal,
  BookOpen,
  CalendarDays,
  Users,
  Layers,
  History,
  Code2,
  LibraryBig,
  ChevronDown,
} from "lucide-react";
import { skills, type Article } from "../lib/daily";
import { grades, roles, panes, pub, type Catalog, type Person, type Grade } from "../lib/library";
export const blankFilters = {
  pane: "",
  who: "",
  level: "",
  lang: "",
  period: "",
  text: "",
  sort: "",
  role: "",
  rank: "",
  format: "",
};
export type Filters = typeof blankFilters;
type Query = Filters & { topic: string; id: string; day: string };
type Props = {
  data: Catalog;
  view: Query;
  open: (a: Article) => void;
  save: (a: Article) => ReactNode;
  detail: (a: Article) => ReactNode;
  more: () => void;
  refresh: () => void;
  busy: boolean;
  change: (patch: Partial<Query>, reset?: boolean) => void;
};
const palette = ["#254cbb", "#167263", "#945126", "#8147ab", "#285880", "#aa4163"];
function Avatar({ p }: { p: Person }) {
  const [broken, fail] = useState(false);
  const monogram =
    p.name.split(/\s+/).length > 1
      ? p.name
          .split(/\s+/)
          .map((n) => n[0])
          .slice(0, 2)
          .join("")
      : p.name.slice(0, 2);
  return (
    <span
      aria-hidden
      className="portrait"
      style={{
        background:
          palette[Array.from(p.name).reduce((s, c) => s + c.charCodeAt(0), 0) % palette.length],
      }}
    >
      {p.avatar && !broken ? (
        <img
          loading="lazy"
          src={p.avatar}
          referrerPolicy="no-referrer"
          onError={() => fail(true)}
          alt=""
        />
      ) : (
        monogram.toUpperCase()
      )}
    </span>
  );
}
function Ranking({ p, data, refresh }: { p: Person; data: Catalog; refresh: () => void }) {
  const [status, notice] = useState("");
  async function set(grade: Grade | null) {
    notice("保存中…");
    try {
      const r = await fetch("/api/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Library-Action": "rank" },
        body: JSON.stringify({ name: p.name, grade }),
      });
      if (!r.ok) throw Error();
      notice("");
      refresh();
    } catch {
      notice("保存失败，请检查登录状态后重试。");
    }
  }
  return (
    <div className="ranking">
      <div>
        <strong>实际等级 · {p.grade}</strong> {p.manual ? "手动指定" : "自动管理"}　AI 建议 ·{" "}
        {p.auto}
      </div>
      <p>{p.reason}</p>
      {p.reviewed && (
        <details>
          <summary>查看评分依据</summary>
          <p>
            {["原创性", "技术深度", "证据", "可复现性", "持续产出"]
              .map((x, i) => x + " " + p.rubric[i] + "/5")
              .join("　")}{" "}
            · 核查于 {p.reviewed}
          </p>
          <p>建议等级结合以上五项和最近十篇文章的质量。手动设置持续有效，恢复自动后跟随建议。</p>
        </details>
      )}
      {data.canEdit && p.reviewed ? (
        <div className="choices">
          {grades.map((g) => (
            <button
              key={g}
              disabled={status === "保存中…"}
              aria-pressed={p.manual === g}
              onClick={() => set(g)}
            >
              设为{g}
            </button>
          ))}
          <button disabled={!p.manual || status === "保存中…"} onClick={() => set(null)}>
            恢复自动
          </button>
          <span role="status">{status}</span>
        </div>
      ) : (
        !data.logged && (
          <a
            className="loginRank"
            href={"/signin-with-chatgpt?return_to=" + encodeURIComponent("/" + location.hash)}
          >
            站主登录管理等级 <ArrowUpRight />
          </a>
        )
      )}
    </div>
  );
}
function Illustration() {
  return (
    <svg aria-hidden="true" className="wavebook" viewBox="0 0 320 200" fill="none">
      <defs>
        <linearGradient id="strand">
          <stop stopColor="#91caff" />
          <stop offset=".47" stopColor="#6efae0" />
          <stop offset="1" stopColor="#89adff" />
        </linearGradient>
      </defs>
      {Array.from({ length: 24 }, (_, i) => (
        <path
          key={i}
          d={`M -12 ${78 + i * 3} C 84 ${206 - i * 5}, 104 ${-104 + i * 12}, 184 ${72 + 3 * i} S 292 ${161 - i * 6}, 338 ${34 + i * 5}`}
          stroke="url(#strand)"
          strokeWidth="1.1"
          opacity={0.95 - i * 0.022}
        />
      ))}
      {[55, 143, 228, 265].map((x, i) => (
        <g
          key={x}
          transform={"translate(" + x + " " + [46, 166, 29, 127][i] + ")"}
          stroke="#98e7ff"
        >
          <circle r="3" fill="#cefff2" />
          <circle r="8" opacity=".38" />
        </g>
      ))}
    </svg>
  );
}
const topicsOf = (p: Person) => [...new Set(p.fields)];
const modes = [BookOpen, LibraryBig, Users, Layers, History];
export function Library({
  view: v,
  data: d,
  open,
  save,
  change,
  detail,
  more,
  refresh,
  busy,
}: Props) {
  const pane = panes.find((k) => k === v.pane) || panes[0],
    directory = pane === "作者库",
    daily = pane === "每日精选",
    category = pane === "技术分类";
  const byName = new Map(d.people.map((a) => [a.name, a]));
  const person = byName.get(v.who);
  const sorted = [...d.people].sort((x, y) => x.name.localeCompare(y.name, "en"));
  function profile(name: string) {
    change({ pane: "全部文章", who: name }, true);
  }
  function author(name: string) {
    const p = byName.get(name);
    return (
      <button key={name} className="writerName" onClick={() => profile(name)}>
        {p && <Avatar p={p} />}
        {name}
      </button>
    );
  }
  function peopleOf(a: Article) {
    return <div className="writtenBy">{a.blog!.by.map(author)}</div>;
  }
  function revision(a: Article) {
    const b = a.blog!,
      r = b.revision;
    return (
      <>
        {r && (
          <p className="rev">
            <b>
              重要更新 · {r.date} · {r.kind}
            </b>
            　{r.change}{" "}
            <a href={r.proof} target="_blank" rel="noreferrer">
              查看依据 ↗
            </a>
          </p>
        )}
        {b.validity && (
          <p className="rev expired">
            <b>{b.validity}</b>　{a.note}{" "}
            {b.alternative && (
              <a href={b.alternative} target="_blank" rel="noreferrer">
                替代方案 ↗
              </a>
            )}
          </p>
        )}
      </>
    );
  }
  const first = d.items[0];
  if (v.id)
    return first ? (
      <>
        <section className="readerInfo">
          {peopleOf(first)}
          <small>
            首发 {pub(first)}
            {first.classicDate ? "　收录 " + first.day : ""}　{first.blog!.format} ·{" "}
            {first.blog!.subjects.join(" / ")}
          </small>
          {revision(first)}
          {first.short !== first.blog!.reason && <p>{first.blog!.reason}</p>}
        </section>
        {detail(first)}
      </>
    ) : (
      <div className="empty">
        没有找到这篇文章。<button onClick={() => change({}, true)}>回到技术博客</button>
      </div>
    );
  const matches = d.people.filter(
    (p) =>
      (!v.rank || v.rank === p.grade) &&
      (!v.role || p.roles.some((r) => r === v.role)) &&
      (!v.topic || p.fields.includes(v.topic)) &&
      (!v.text ||
        [p.name, ...p.aliases, p.bio, p.org, ...p.fields, ...p.projects.map((p) => p.name)]
          .join(" ")
          .toLowerCase()
          .includes(v.text.toLowerCase())),
  );
  const select = (
    key: keyof Query,
    label: string,
    options: readonly string[],
    labels?: string[],
  ) => (
    <label className="libSelect">
      <select
        aria-label={label}
        value={v[key]}
        onChange={(e) =>
          change({
            [key]: e.target.value,
            ...(key === "who" && daily ? { pane: "全部文章", day: "" } : {}),
          })
        }
      >
        <option value="">{label}</option>
        {options.map((x, i) => (
          <option key={x} value={x}>
            {labels?.[i] || x}
          </option>
        ))}
      </select>
      <ChevronDown />
    </label>
  );
  const search = (
    <form
      className="libSearch"
      onSubmit={(e) => {
        e.preventDefault();
        change({
          text: String(new FormData(e.currentTarget).get("s") || "").trim(),
          ...(daily ? { pane: "全部文章", day: "" } : {}),
        });
      }}
    >
      <Search />
      <input
        key={v.text}
        defaultValue={v.text}
        name="s"
        type="search"
        maxLength={80}
        aria-label={directory ? "搜索作者" : "检索博客"}
        placeholder={directory ? "搜索作者、方向或项目" : "搜作者、技术，或直接提问…"}
      />
      <button type="submit">搜索</button>
    </form>
  );
  const personCard = (p: Person) => (
    <button key={p.name} className="authorCard" onClick={() => profile(p.name)}>
      <div className="authorTop">
        <Avatar p={p} />
        <div>
          <strong>{p.name}</strong>
          <small>{p.roles.join(" · ")}</small>
        </div>
        <em data-grade={p.grade}>{p.grade}</em>
      </div>
      <p>{p.bio}</p>
      <span className="fields">{topicsOf(p).slice(0, 3).join("  /  ")}</span>
      <small>
        {p.count} 篇文章　{p.deep} 篇精读 {p.recent && " · " + p.recent}
        <ArrowRight />
      </small>
    </button>
  );
  const topicList = [...d.topics].sort(
    (a, b) => d.counts[b] - d.counts[a] || a.localeCompare(b, "zh"),
  );
  const suggestions = d.people
    .filter((p) => p.grade !== "观察" && p.count)
    .sort(
      (a, b) =>
        grades.indexOf(a.grade) - grades.indexOf(b.grade) ||
        b.deep - a.deep ||
        b.recent.localeCompare(a.recent),
    )
    .slice(0, 5);
  const advanced = !!(v.lang || v.level || v.rank || v.period || v.role);
  const active = advanced || !!(v.who || v.text || v.topic || v.sort);
  const hero = daily && first && !active;
  function story(a: Article, lead = false) {
    const b = a.blog!;
    return (
      <article className={lead ? "leadStory" : "libStory"} key={a.id}>
        {lead && <Illustration />}
        <div className="storyMeta">
          <strong>
            {lead ? "本期推荐 · " : ""}
            {a.topic}
          </strong>
          <span>
            {a.semanticMatch ? "语义相关 · " : ""}
            {b.format} · {a.skill} · {a.language}
            {!!b.recommendations?.length && (
              <> · {new Set(b.recommendations.map((r) => r.name)).size} 位博主推荐</>
            )}
          </span>
          {save(a)}
        </div>
        <button className="storyTitle" onClick={() => open(a)}>
          {a.title}
        </button>
        <p>{a.short}</p>
        {!lead && revision(a)}
        <div className="storyFoot">
          {peopleOf(a)}
          <time>{pub(a)}</time>
          {lead ? (
            <button onClick={() => open(a)}>
              查看解读 <ArrowRight />
            </button>
          ) : (
            <a href={a.url} target="_blank" rel="noreferrer">
              原文 <ArrowUpRight />
            </a>
          )}
        </div>
      </article>
    );
  }
  return (
    <div className="libraryPage">
      <div className="libTop">
        <div>
          <h1>AI 技术博客</h1>
          <p>
            追踪 {d.people.length} 位作者与团队　·　收录 {d.size} 篇文章　·　每天 08:00 更新
          </p>
        </div>
        {!category && search}
      </div>
      <div className="libTabs" role="group" aria-label="博客栏目">
        {panes.map((x, i) => {
          const Icon = modes[i];
          return (
            <button key={x} aria-pressed={x === pane} onClick={() => change({ pane: x }, true)}>
              <Icon />
              {x}
            </button>
          );
        })}
      </div>
      {category ? (
        <section className="topicGrid">
          {topicList.map((name, i) => (
            <button key={name} onClick={() => change({ pane: "全部文章", topic: name }, true)}>
              <span style={{ color: palette[i % palette.length] }}>
                <Code2 />
              </span>
              <strong>{name}</strong>
              <small>{d.counts[name]} 篇</small>
              <ArrowRight />
            </button>
          ))}
        </section>
      ) : (
        <>
          {person && (
            <section className="personPage">
              <div>
                <div className="authorTop">
                  <Avatar p={person} />
                  <div>
                    <h2>{person.name}</h2>
                    <small>{[person.org, ...person.roles].filter(Boolean).join(" · ")}</small>
                  </div>
                </div>
                <p>{person.bio}</p>
                <div className="projectLinks">
                  <a href={person.home} target="_blank" rel="noreferrer">
                    作者主页 <ArrowUpRight />
                  </a>
                  {person.projects.map((x) => (
                    <a key={x.url} href={x.url} target="_blank" rel="noreferrer">
                      {x.name} <ArrowUpRight />
                    </a>
                  ))}
                  {person.feed && (
                    <a href={person.feed} target="_blank" rel="noreferrer">
                      RSS <ArrowUpRight />
                    </a>
                  )}
                </div>
                <small>
                  {person.count} 篇文章 · {person.deep} 篇精读 · 最近发布或更新{" "}
                  {person.recent || "暂无"}
                  <br />
                  历史归档 · {person.progress}
                </small>
              </div>
              <Ranking p={person} data={d} refresh={refresh} />
            </section>
          )}
          <div className="libFilters">
            {daily && (
              <label className="libSelect dailyDate">
                <CalendarDays />
                <select
                  aria-label="精选日期"
                  value={v.day || d.latest}
                  onChange={(e) => change({ day: e.target.value })}
                >
                  {d.dates.map((date) => (
                    <option key={date}>{date}</option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            )}
            {!directory &&
              select(
                "who",
                "全部作者",
                sorted.map((p) => p.name),
              )}
            {directory && select("role", "全部身份", roles)}
            {select(
              "topic",
              "全部方向",
              directory ? [...new Set(d.people.flatMap((p) => p.fields))].sort() : topicList,
            )}
            {directory ? (
              select("rank", "全部等级", grades)
            ) : (
              <>
                {select("sort", "智能推荐", ["最新发布", "最近更新"])}
                {select("format", "全部类型", ["索引", "教程", "精读", "博主推荐"])}
                <details className="extras" open={advanced || undefined}>
                  <summary>
                    <SlidersHorizontal />
                    更多筛选{advanced && " · 已选"}
                  </summary>
                  <div>
                    {select("role", "全部身份", roles)}
                    {select("rank", "全部等级", grades)}
                    {select("level", "全部难度", skills)}
                    {select("lang", "全部语言", d.languages)}
                    {!daily &&
                      select(
                        "period",
                        "全部时间",
                        ["7", "30", "90", "365"],
                        ["近 7 天", "近 30 天", "近 90 天", "近一年"],
                      )}
                  </div>
                </details>
              </>
            )}
            {active && (
              <button className="clearFilters" onClick={() => change({ pane }, true)}>
                重置
              </button>
            )}
            <span className="resultSize">
              {directory
                ? matches.length + " 位作者"
                : d.total + " 篇" + (v.text ? " · " + v.text : "")}
            </span>
          </div>
          {directory ? (
            <div className="authorGrid">{matches.map(personCard)}</div>
          ) : (
            <div className={daily ? "libColumns" : ""}>
              <div>
                {hero && story(first, true)}
                <div className="storyGrid">{d.items.slice(hero ? 1 : 0).map((a) => story(a))}</div>
                {d.hasMore && (
                  <button className="more" disabled={busy} onClick={more}>
                    {busy ? "正在加载…" : "加载更多"}
                  </button>
                )}
              </div>
              {daily && (
                <aside className="libAside">
                  <div>
                    <h3>推荐作者</h3>
                    <button onClick={() => change({ pane: "作者库" }, true)}>
                      作者库 <ArrowRight />
                    </button>
                  </div>
                  {suggestions.map((p) => (
                    <button key={p.name} onClick={() => profile(p.name)}>
                      <Avatar p={p} />
                      <span>
                        <strong>{p.name}</strong>
                        <small>{p.fields.slice(0, 2).join(" · ")}</small>
                      </span>
                    </button>
                  ))}
                  <h3>热门方向</h3>
                  <div className="topicLinks">
                    {topicList.slice(0, 6).map((x) => (
                      <button key={x} onClick={() => change({ pane: "全部文章", topic: x }, true)}>
                        {x} <small>{d.counts[x]}</small>
                      </button>
                    ))}
                  </div>
                </aside>
              )}
            </div>
          )}
          {(directory ? !matches.length : !d.total) && (
            <div className="empty">
              没有符合条件的{directory ? "作者" : "文章"}。
              <button onClick={() => change({ pane: directory ? pane : "全部文章" }, true)}>
                查看全部
              </button>
            </div>
          )}
          <details className="howOrder">
            <summary>收录与推荐规则</summary>
            <p>
              我们追踪各地作者的公开技术文章，按原始发表日收录，历史资料分批核对。索引包含中文导读和原文，精读增加方法拆解与复验。请以原作的实验环境和版本为准。
            </p>
            <p>
              智能推荐结合文章质量、作者等级及方法是否适用。时效权重每隔以下天数减半，模型测评和 API
              为 7 天，工具和提示词 14 天，工程实践 30 天，训练和架构 90 天，基础理论 365
              天。核实过的重大修订重新计算时效，补录和勘误不重计。时间筛选包含重大修订，按最新发布排序只看首发。
            </p>
          </details>
        </>
      )}
    </div>
  );
}
