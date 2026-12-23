import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const statusEnum = z.enum(["todo", "doing", "done", "dropped"]);
const itemOut = z.object({
  id: z.number(), year: z.number(), title: z.string(), category: z.string(),
  status: statusEnum, month: z.number().nullable(), note: z.string(), rating: z.number().nullable(),
});
const reviewOut = z.object({
  year: z.number(), keyword: z.string(), score: z.number().nullable(),
  highlights: z.string(), lessons: z.string(), gratitude: z.string(), nextPlan: z.string(),
});
const ok = z.object({ ok: z.literal(true) });

export const Actions = {
  getState: defineAction({
    description: "读取某一年份的 100 件事清单与年终复盘，以及已有年份列表。",
    request: z.object({ year: z.number().int().min(2000).max(2100) }),
    response: z.object({ items: z.array(itemOut), review: reviewOut, years: z.array(z.number()), nextYearCount: z.number() }),
    async handler(ctx, args): Promise<{ items: z.infer<typeof itemOut>[]; review: z.infer<typeof reviewOut>; years: number[]; nextYearCount: number }> {
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.items).orderBy(asc(schema.items.id));
      const revs = await db.select().from(schema.reviews);
      const years = [...new Set([...all.map((i) => i.year), ...revs.map((r) => r.year), args.year])].sort((a, b) => b - a);
      const rev = revs.find((r) => r.year === args.year);
      return {
        items: all.filter((i) => i.year === args.year).map((i) => ({
          id: i.id, year: i.year, title: i.title, category: i.category, status: i.status,
          month: i.month, note: i.note, rating: i.rating,
        })),
        review: rev
          ? { year: rev.year, keyword: rev.keyword, score: rev.score, highlights: rev.highlights, lessons: rev.lessons, gratitude: rev.gratitude, nextPlan: rev.nextPlan }
          : { year: args.year, keyword: "", score: null, highlights: "", lessons: "", gratitude: "", nextPlan: "" },
        years,
        nextYearCount: all.filter((i) => i.year === args.year + 1).length,
      };
    },
  }),

  addItem: defineAction({
    description: "往某一年清单里添加一件事。",
    request: z.object({
      year: z.number().int().min(2000).max(2100),
      title: z.string().trim().min(1, "先写下这件事").max(80),
      category: z.string().trim().min(1).max(12).default("生活"),
      status: statusEnum.default("todo"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.items).values({ year: args.year, title: args.title, category: args.category, status: args.status }).returning();
      if (!row) throw new Error("添加失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateItem: defineAction({
    description: "更新一件事的状态、分类、完成月份、心得或评分。",
    request: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1, "标题不能为空").max(80).optional(),
      category: z.string().trim().min(1).max(12).optional(),
      status: statusEnum.optional(),
      month: z.number().int().min(1).max(12).nullable().optional(),
      note: z.string().max(500).optional(),
      rating: z.number().int().min(1).max(5).nullable().optional(),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const { id, ...patch } = args;
      await db.update(schema.items).set({ ...patch, updatedAt: new Date() }).where(eq(schema.items.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteItem: defineAction({
    description: "删除清单里的一件事。",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.items).where(eq(schema.items.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveReview: defineAction({
    description: "保存某一年份的年终复盘：年度关键词、打分、高光、教训、感恩与明年计划。",
    request: z.object({
      year: z.number().int().min(2000).max(2100),
      keyword: z.string().max(30),
      score: z.number().int().min(1).max(10).nullable(),
      highlights: z.string().max(2000),
      lessons: z.string().max(2000),
      gratitude: z.string().max(2000),
      nextPlan: z.string().max(2000),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.reviews).where(eq(schema.reviews.year, args.year));
      if (existing) {
        await db.update(schema.reviews).set({ ...args, updatedAt: new Date() }).where(eq(schema.reviews.id, existing.id));
      } else {
        await db.insert(schema.reviews).values(args);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  carryOver: defineAction({
    description: "把某一年未完成的事一键带到下一年清单（已存在的同名项跳过）。",
    request: z.object({ year: z.number().int().min(2000).max(2100) }),
    response: z.object({ carried: z.number(), skipped: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.items);
      const nextTitles = new Set(all.filter((i) => i.year === args.year + 1).map((i) => i.title));
      const pending = all.filter((i) => i.year === args.year && (i.status === "todo" || i.status === "doing"));
      let carried = 0; let skipped = 0;
      for (const p of pending) {
        if (nextTitles.has(p.title)) { skipped++; continue; }
        await db.insert(schema.items).values({ year: args.year + 1, title: p.title, category: p.category, status: "todo", note: p.note });
        carried++;
      }
      ctx.invalidateQueries();
      return { carried, skipped };
    },
  }),
} satisfies ActionsModule;
