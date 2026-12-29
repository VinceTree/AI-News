import { sqliteTable, text, primaryKey } from "drizzle-orm/sqlite-core";

export const issues = sqliteTable("issues", {
  day: text("day").primaryKey(),
  updated: text("updated").notNull(),
  coverage: text("coverage").notNull(),
});

export const articles = sqliteTable("articles", {
  id: text("id").primaryKey(),
  day: text("day")
    .notNull()
    .references(() => issues.day),
  payload: text("payload").notNull(),
  lookup: text("lookup").notNull(),
});

export const bookmarks = sqliteTable(
  "bookmarks",
  {
    reader: text("reader").notNull(),
    article: text("article")
      .notNull()
      .references(() => articles.id),
    saved: text("saved").notNull(),
  },
  (t) => [primaryKey({ columns: [t.reader, t.article] })],
);

// Names are stable byline IDs. A manual choice survives every editorial refresh.
export const blogAuthors = sqliteTable("blog_authors", {
  name: text("name").primaryKey(),
  profile: text("profile").notNull(),
  manual: text("manual"),
  updated: text("updated").notNull(),
});
