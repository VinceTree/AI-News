// Bilingual word / Han bigram overlap helps names, numbers and infrequent terminology.
// Compute inverse document frequency over the public blog catalog, before pagination.
const stop = new Set(
  "and with the for how can use using does you why my are from will into when these that this what after about which should your have 我们 如何 怎么 是不 还是 什么 为什 么样 可以 一个 模型 怎样 需要 使用 判断 进行 能够 哪些".split(
    " ",
  ),
);
function terms(input: string) {
  const chunks =
    input
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{Script=Han}]+|[a-z0-9][a-z0-9.+#-]*/gu) || [];
  const tokens = new Set<string>();
  for (const value of chunks) {
    if (/^\p{Script=Han}/u.test(value)) {
      for (let i = 0; i < value.length - 1; i++) {
        const token = value.slice(i, i + 2);
        if (!stop.has(token) && !/[了吗的在和一是把用给有能要将]/.test(token)) tokens.add(token);
      }
    } else {
      const token = value.replace(/[.-]+$/, "");
      if (!stop.has(token) && token.length > 1) tokens.add(token);
    }
  }
  return tokens;
}
type IndexText = { id: string; title: string; short: string; original?: string };
export function fuse(q: string, articles: IndexText[], semantic: Map<string, number>) {
  const query = terms(q);
  if (!query.size || !articles.length) return semantic;
  const df = new Map<string, number>();
  const overlap = articles.map((a) => {
    const words = terms([a.title, a.original, a.short].join(" "));
    const match = [...query].filter((t) => words.has(t));
    for (const w of match) df.set(w, (df.get(w) || 0) + 1);
    return { id: a.id, match };
  });
  const result = new Map(semantic);
  for (const { id, match } of overlap) {
    if (!match.length) continue;
    const score = match.reduce((s, t) => s + Math.log((1 + articles.length) / df.get(t)!), 0);
    const boost = Math.min(0.37, 0.032 * score);
    if (result.has(id)) result.set(id, result.get(id)! + boost);
    else if (score >= 4.5 && match.length >= 2) result.set(id, 0.17 + boost);
  }
  return new Map([...result].sort((a, b) => b[1] - a[1]));
}
