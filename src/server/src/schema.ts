import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const items = sqliteTable("items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  year: integer("year").notNull(),
  title: text("title").notNull(),
  category: text("category").notNull().default("生活"),
  status: text("status", { enum: ["todo", "doing", "done", "dropped"] }).notNull().default("todo"),
  month: integer("month"),
  note: text("note").notNull().default(""),
  rating: integer("rating"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const reviews = sqliteTable("reviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  year: integer("year").notNull().unique(),
  keyword: text("keyword").notNull().default(""),
  score: integer("score"),
  highlights: text("highlights").notNull().default(""),
  lessons: text("lessons").notNull().default(""),
  gratitude: text("gratitude").notNull().default(""),
  nextPlan: text("next_plan").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
