import { db } from "./storage";
import { type Digest, type Profile, type Grade } from "./library";
export async function profiles() {
  const result = await db()
    .prepare("SELECT name,profile,manual FROM blog_authors")
    .all<{ profile: string; manual: Grade | null; name: string }>();
  return result.results.map((r) => ({ ...(JSON.parse(r.profile) as Profile), manual: r.manual }));
}
// Only project the fields needed for ranking. Load long-form content after filtering.
export async function digests(search = false) {
  const cols = [
    "title",
    "url",
    "source",
    "topic",
    "short",
    "skill",
    "language",
    "tier",
    "original",
    "classicDate",
    "blog",
    "workshop.tags",
  ];
  const fields = cols
    .map((k) => "json_extract(payload,'$." + k + "') AS " + k.split(".").pop())
    .join(",");
  const data = await db()
    .prepare(
      "SELECT id,day," +
        fields +
        (search ? ",lookup" : "") +
        " FROM articles WHERE json_extract(payload,'$.kind')='blog'",
    )
    .all<Omit<Digest, "tags" | "blog"> & { tags: string | null; blog: string | null }>();
  return data.results.map(({ tags, blog, ...a }) => ({
    ...a,
    blog: blog ? JSON.parse(blog) : undefined,
    tags: tags ? JSON.parse(tags) : undefined,
  })) as Digest[];
}
