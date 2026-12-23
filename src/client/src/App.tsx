import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
type Item = ApiResponse<typeof api, "getState">["items"][number];
type Status = Item["status"];

const CATEGORIES = ["健康", "工作", "学习", "财务", "旅行", "家人朋友", "兴趣", "生活"];
const CAT_COLORS: Record<string, string> = {
  健康: "#3d9970", 工作: "#3a6ea5", 学习: "#7c5cbf", 财务: "#d9a441",
  旅行: "#2aa5a0", 家人朋友: "#e07a9a", 兴趣: "#e07b39", 生活: "#c73e2e",
};
const STATUS_LABEL: Record<Status, string> = { todo: "待做", doing: "进行中", done: "已完成", dropped: "已放弃" };
const NEXT_STATUS: Record<Status, Status> = { todo: "doing", doing: "done", done: "todo", dropped: "todo" };
const IDEAS: { cat: string; text: string }[] = [
  { cat: "健康", text: "跑完一次 10 公里" }, { cat: "健康", text: "坚持早睡一个月" },
  { cat: "学习", text: "读完 12 本书" }, { cat: "学习", text: "学会一门新技能并做出作品" },
  { cat: "旅行", text: "去一个没去过的城市" }, { cat: "旅行", text: "看一次日出" },
  { cat: "财务", text: "存下一笔应急基金" }, { cat: "家人朋友", text: "陪父母做一次体检" },
  { cat: "兴趣", text: "完成一个拖了很久的爱好项目" }, { cat: "工作", text: "做一次年度作品集整理" },
  { cat: "生活", text: "给家里做一次大扫除断舍离" }, { cat: "生活", text: "写一封信给明年的自己" },
];

export function App() {
  const qc = useQueryClient();
  const nowYear = new Date().getFullYear();
  const [year, setYear] = useState(nowYear);
  const [tab, setTab] = useState<"list" | "review" | "next">("list");
  const [statusFilter, setStatusFilter] = useState<"all" | Status>("all");
  const [catFilter, setCatFilter] = useState("全部");
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("生活");
  const [titleError, setTitleError] = useState("");
  const [notice, setNotice] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  const state = useQuery({ queryKey: ["state", year], queryFn: () => api.getState({ year }) });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["state"] });

  const add = useMutation({
    mutationFn: (v: { title: string; category: string }) => api.addItem({ year, title: v.title, category: v.category, status: "todo" }),
    onSuccess: (_d, v) => { setTitle(""); setNotice(`已加入「${v.title}」`); },
    onError: (e) => setNotice(`添加失败：${e instanceof Error ? e.message : "请重试"}`),
    onSettled: invalidate,
  });
  const update = useMutation({
    mutationFn: (v: Parameters<typeof api.updateItem>[0]) => api.updateItem(v),
    onError: (e) => setNotice(`保存失败：${e instanceof Error ? e.message : "请重试"}`),
    onSettled: invalidate,
  });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteItem({ id }),
    onSuccess: () => setNotice("已删除"),
    onError: (e) => setNotice(`删除失败：${e instanceof Error ? e.message : "请重试"}`),
    onSettled: invalidate,
  });
  const carry = useMutation({
    mutationFn: () => api.carryOver({ year }),
    onSuccess: (d) => setNotice(d.carried ? `已把 ${d.carried} 件未完成的事带到 ${year + 1} 年${d.skipped ? `（${d.skipped} 件已存在，跳过）` : ""}` : "没有可带过去的未完成事项"),
    onError: (e) => setNotice(`操作失败：${e instanceof Error ? e.message : "请重试"}`),
    onSettled: invalidate,
  });

  const items = state.data?.items ?? [];
  const done = items.filter((i) => i.status === "done").length;
  const doing = items.filter((i) => i.status === "doing").length;
  const dropped = items.filter((i) => i.status === "dropped").length;
  const rate = items.length ? Math.round((done / items.length) * 100) : 0;

  const filtered = useMemo(() => items.filter((i) =>
    (statusFilter === "all" || i.status === statusFilter) &&
    (catFilter === "全部" || i.category === catFilter) &&
    (!search.trim() || i.title.includes(search.trim()) || i.note.includes(search.trim())),
  ), [items, statusFilter, catFilter, search]);

  const catStats = CATEGORIES.map((c) => {
    const list = items.filter((i) => i.category === c);
    return { c, total: list.length, done: list.filter((i) => i.status === "done").length };
  }).filter((s) => s.total > 0);

  const submitAdd = () => {
    if (!title.trim()) { setTitleError("先写下这件事，再加入清单"); return; }
    setTitleError("");
    add.mutate({ title: title.trim(), category });
  };

  const copySummary = async () => {
    const r = state.data?.review;
    const lines = [
      `【${year} 年度复盘】${r?.keyword ? `关键词：${r.keyword} · ` : ""}完成 ${done}/${items.length} 件（${rate}%）`,
      ...items.filter((i) => i.status === "done").map((i) => `✓ ${i.title}${i.month ? `（${i.month}月）` : ""}`),
      r?.highlights ? `\n高光时刻：${r.highlights}` : "",
      r?.lessons ? `经验教训：${r.lessons}` : "",
      r?.nextPlan ? `${year + 1} 计划：${r.nextPlan}` : "",
    ].filter(Boolean).join("\n");
    try { await navigator.clipboard.writeText(lines); setNotice("复盘摘要已复制，去分享吧"); }
    catch { setNotice("复制失败，请长按手动复制"); }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 pb-28">
        {/* 年份切换 */}
        <div className="flex items-center justify-between pt-5">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="上一年" onClick={() => setYear(year - 1)} className="h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-lg">‹</button>
            <span className="serif px-1 text-2xl font-black">{year}</span>
            <button type="button" aria-label="下一年" onClick={() => setYear(year + 1)} className="h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-lg">›</button>
          </div>
          <span className="text-sm text-[var(--dim)]">{year === nowYear ? "今年" : year < nowYear ? "回顾" : "展望"} · 100 件事</span>
        </div>

        {/* 100 格墙 */}
        <section className="mt-4 rounded-[var(--radius)] bg-[var(--ink)] p-5 text-[#faf7f0] shadow-sm" style={{ backgroundColor: "#1e2a3a" }}>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm opacity-70">{state.data?.review.keyword ? `年度关键词 · ${state.data.review.keyword}` : "点亮这一年的每一格"}</p>
              <p className="serif mt-1 text-5xl font-black leading-none">{done}<span className="text-2xl opacity-60"> / 100</span></p>
              <p className="mt-2 text-sm opacity-80">已列 {items.length} 件 · 完成率 {rate}%{doing ? ` · 进行中 ${doing}` : ""}{dropped ? ` · 放弃 ${dropped}` : ""}</p>
            </div>
            <div className="text-right">
              <p className="serif text-4xl font-black" style={{ color: "#d9a441" }}>{rate}%</p>
              <p className="text-xs opacity-70">清单完成率</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-10 gap-1.5" aria-label="100 格进度墙">
            {Array.from({ length: 100 }, (_, idx) => {
              const item = items[idx];
              const bg = !item ? "rgba(250,247,240,0.12)"
                : item.status === "done" ? (CAT_COLORS[item.category] ?? "#c73e2e")
                : item.status === "doing" ? "#d9a441"
                : item.status === "dropped" ? "rgba(250,247,240,0.28)"
                : "rgba(250,247,240,0.45)";
              return (
                <button key={idx} type="button" disabled={!item}
                  aria-label={item ? `第 ${idx + 1} 件：${item.title}（${STATUS_LABEL[item.status]}）` : `第 ${idx + 1} 格，空`}
                  title={item?.title}
                  onClick={() => { if (item) { setTab("list"); setOpenId(item.id); setStatusFilter("all"); setCatFilter("全部"); setSearch(""); } }}
                  className="w-full rounded-[4px] p-0 transition-transform active:scale-90"
                  style={{ backgroundColor: bg, minHeight: 0, aspectRatio: "1 / 1" }} />
              );
            })}
          </div>
          <p className="mt-3 text-xs opacity-60">彩色＝已完成 · 金色＝进行中 · 浅色＝待做 · 点任意一格查看那件事</p>
        </section>

        {notice && <p role="status" className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm">{notice}</p>}
        {state.isPending && <p className="py-10 text-center text-[var(--dim)]">正在翻开这一年…</p>}
        {state.error && <p className="py-10 text-center text-[var(--accent)]">加载失败，请下拉重试</p>}

        {state.data && tab === "list" && (
          <>
            {/* 添加 */}
            <section className="mt-5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <h2 className="serif text-lg font-bold">写下今年想做的事</h2>
              <div className="mt-3 flex gap-2">
                <input {...FIELDS.addItem.title} aria-label="新事项标题" value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") submitAdd(); }}
                  placeholder="比如：带爸妈去旅行一次" className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2" />
                <select aria-label="选择分类" value={category} onChange={(e) => setCategory(e.target.value)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-2">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button type="button" onClick={submitAdd} disabled={add.isPending}
                  className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-[var(--on-accent)] disabled:opacity-50">加入</button>
              </div>
              {titleError && <p className="mt-2 text-sm text-[var(--accent)]">{titleError}</p>}
              <p className="mt-3 text-xs text-[var(--dim)]">没灵感？点一个加入清单，再改成你的版本：</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {IDEAS.filter((idea) => !items.some((i) => i.title === idea.text)).slice(0, 8).map((idea) => (
                  <button key={idea.text} type="button" onClick={() => add.mutate({ title: idea.text, category: idea.cat })}
                    className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm active:scale-95">
                    <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: CAT_COLORS[idea.cat] }} />{idea.text}
                  </button>
                ))}
              </div>
            </section>

            {/* 分类进度 */}
            {catStats.length > 0 && (
              <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {catStats.map((s) => (
                  <button key={s.c} type="button" onClick={() => setCatFilter(catFilter === s.c ? "全部" : s.c)}
                    className={`rounded-[var(--radius)] border bg-[var(--surface)] p-3 text-left ${catFilter === s.c ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
                    <p className="text-sm"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CAT_COLORS[s.c] }} />{s.c}</p>
                    <p className="serif mt-1 text-xl font-bold">{s.done}<span className="text-sm text-[var(--dim)]">/{s.total}</span></p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                      <div className="h-full rounded-full" style={{ width: `${s.total ? (s.done / s.total) * 100 : 0}%`, backgroundColor: CAT_COLORS[s.c] }} />
                    </div>
                  </button>
                ))}
              </section>
            )}

            {/* 筛选 */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {(["all", "todo", "doing", "done", "dropped"] as const).map((s) => (
                <button key={s} type="button" onClick={() => setStatusFilter(s)}
                  className={`rounded-full px-3.5 py-1.5 text-sm ${statusFilter === s ? "bg-[var(--text)] text-[var(--bg)]" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
                  {s === "all" ? `全部 ${items.length}` : `${STATUS_LABEL[s]} ${items.filter((i) => i.status === s).length}`}
                </button>
              ))}
              <input aria-label="搜索事项" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索…"
                className="min-w-24 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm" />
            </div>

            {/* 清单 */}
            <section className="mt-3 overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              {filtered.length === 0 && (
                <p className="px-4 py-10 text-center text-[var(--dim)]">
                  {items.length === 0 ? `${year} 年的清单还是空的，写下第一件事吧。` : "这个筛选下没有事项。"}
                </p>
              )}
              {filtered.map((item, idx) => (
                <ItemRow key={item.id} item={item} index={items.indexOf(item) + 1} last={idx === filtered.length - 1}
                  open={openId === item.id}
                  onToggleOpen={() => setOpenId(openId === item.id ? null : item.id)}
                  onCycle={() => update.mutate({ id: item.id, status: NEXT_STATUS[item.status], month: NEXT_STATUS[item.status] === "done" ? (item.month ?? new Date().getMonth() + 1) : item.month })}
                  onUpdate={(patch) => update.mutate({ id: item.id, ...patch })}
                  onDelete={() => del.mutate(item.id)} />
              ))}
            </section>
            <p className="mt-2 text-xs text-[var(--dim)]">点左侧圆圈切换状态：待做 → 进行中 → 已完成；点事项展开写心得、打分。</p>
          </>
        )}

        {state.data && tab === "review" && (
          <ReviewForm key={year} year={year} review={state.data.review} done={done} total={items.length}
            onSaved={() => { setNotice("复盘已保存"); invalidate(); }} onCopy={copySummary} />
        )}

        {state.data && tab === "next" && (
          <section className="mt-5 space-y-4">
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <h2 className="serif text-lg font-bold">{year + 1} 年，先想清楚三件事</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">在「年终复盘」里写下明年计划；没做完的事可以一键带过去，不必从零开始。</p>
              <p className="mt-3 text-sm">未完成 <b>{items.filter((i) => i.status === "todo" || i.status === "doing").length}</b> 件 · {year + 1} 年清单已有 <b>{state.data.nextYearCount}</b> 件</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => carry.mutate()} disabled={carry.isPending}
                  className="rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-[var(--on-accent)] disabled:opacity-50">未完成的事带到 {year + 1} 年</button>
                <button type="button" onClick={() => { setYear(year + 1); setTab("list"); }}
                  className="rounded-lg border border-[var(--border)] px-4 py-2">去写 {year + 1} 年清单 ›</button>
              </div>
            </div>
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="serif font-bold">今年没做完的</h3>
              {items.filter((i) => i.status === "todo" || i.status === "doing").length === 0
                ? <p className="mt-2 text-sm text-[var(--dim)]">全部有着落了，漂亮。</p>
                : <ul className="mt-2 space-y-1.5 text-sm">
                    {items.filter((i) => i.status === "todo" || i.status === "doing").map((i) => (
                      <li key={i.id}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: CAT_COLORS[i.category] ?? "#999" }} />{i.title}<span className="ml-2 text-[var(--dim)]">{STATUS_LABEL[i.status]}</span></li>
                    ))}
                  </ul>}
            </div>
          </section>
        )}
      </main>

      {/* 底部页签 */}
      <nav className="fixed inset-x-0 bottom-0 border-t border-[var(--border)] bg-[var(--surface)] pb-safe" aria-label="主要页签">
        <div className="mx-auto flex max-w-3xl">
          {([["list", "100 件事"], ["review", "年终复盘"], ["next", "明年计划"]] as const).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setTab(key)} aria-pressed={tab === key}
              className={`flex-1 py-3.5 text-sm ${tab === key ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"}`}>{label}</button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function ItemRow({ item, index, last, open, onToggleOpen, onCycle, onUpdate, onDelete }: {
  item: Item; index: number; last: boolean; open: boolean;
  onToggleOpen: () => void; onCycle: () => void;
  onUpdate: (patch: Partial<Item>) => void; onDelete: () => void;
}) {
  const [note, setNote] = useState(item.note);
  const [title, setTitle] = useState(item.title);
  const color = CAT_COLORS[item.category] ?? "#999";
  return (
    <div className={last ? "" : "border-b border-[var(--border)]"}>
      <div className="flex items-center gap-3 px-4 py-3">
        <button type="button" onClick={onCycle} aria-label={`${item.title}：当前${STATUS_LABEL[item.status]}，点击切换状态`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold"
          style={{
            borderColor: color,
            backgroundColor: item.status === "done" ? color : item.status === "doing" ? `${color}33` : "transparent",
            color: item.status === "done" ? "#fff" : color,
            opacity: item.status === "dropped" ? 0.4 : 1,
          }}>
          {item.status === "done" ? "✓" : item.status === "doing" ? "◐" : item.status === "dropped" ? "✕" : index}
        </button>
        <button type="button" onClick={onToggleOpen} aria-expanded={open} className="min-w-0 flex-1 text-left">
          <span className={`block truncate ${item.status === "done" ? "text-[var(--dim)] line-through" : ""} ${item.status === "dropped" ? "text-[var(--dim)] line-through opacity-60" : ""}`}>{item.title}</span>
          <span className="mt-0.5 block text-xs text-[var(--dim)]">
            {item.category}{item.month ? ` · ${item.month} 月` : ""}{item.rating ? ` · ${"★".repeat(item.rating)}` : ""}{item.note ? " · 有心得" : ""}
          </span>
        </button>
        <span className="shrink-0 text-xs text-[var(--dim)]">{STATUS_LABEL[item.status]}</span>
      </div>
      {open && (
        <div className="space-y-3 px-4 pb-4 pl-16">
          <input {...FIELDS.updateItem.title} aria-label="修改标题" value={title} onChange={(e) => setTitle(e.target.value)}
            onBlur={() => { if (title.trim() && title.trim() !== item.title) onUpdate({ title: title.trim() }); }}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2" />
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="分类" value={item.category} onChange={(e) => onUpdate({ category: e.target.value })}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select aria-label="状态" value={item.status} onChange={(e) => onUpdate({ status: e.target.value as Status })}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm">
              {(Object.keys(STATUS_LABEL) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
            <select aria-label="完成月份" value={item.month ?? ""} onChange={(e) => onUpdate({ month: e.target.value ? Number(e.target.value) : null })}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm">
              <option value="">月份</option>
              {Array.from({ length: 12 }, (_, m) => <option key={m + 1} value={m + 1}>{m + 1} 月</option>)}
            </select>
            <span className="flex items-center" role="group" aria-label="满意度评分">
              {[1, 2, 3, 4, 5].map((r) => (
                <button key={r} type="button" aria-label={`打 ${r} 星`} onClick={() => onUpdate({ rating: item.rating === r ? null : r })}
                  className="px-0.5 text-lg" style={{ color: item.rating && r <= item.rating ? "#d9a441" : "var(--border)", minHeight: 0 }}>★</button>
              ))}
            </span>
          </div>
          <textarea {...FIELDS.updateItem.note} aria-label="心得记录" value={note} onChange={(e) => setNote(e.target.value)}
            onBlur={() => { if (note !== item.note) onUpdate({ note }); }}
            placeholder="这件事做完（或没做完）的感受、经验…" rows={2}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
          <button type="button" onClick={onDelete} className="text-sm text-[var(--accent)]">删除这件事</button>
        </div>
      )}
    </div>
  );
}

function ReviewForm({ year, review, done, total, onSaved, onCopy }: {
  year: number;
  review: ApiResponse<typeof api, "getState">["review"];
  done: number; total: number; onSaved: () => void; onCopy: () => void;
}) {
  const [keyword, setKeyword] = useState(review.keyword);
  const [score, setScore] = useState<number | null>(review.score);
  const [highlights, setHighlights] = useState(review.highlights);
  const [lessons, setLessons] = useState(review.lessons);
  const [gratitude, setGratitude] = useState(review.gratitude);
  const [nextPlan, setNextPlan] = useState(review.nextPlan);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveReview({ year, keyword, score, highlights, lessons, gratitude, nextPlan }),
    onSuccess: onSaved,
    onError: (e) => setError(`保存失败：${e instanceof Error ? e.message : "请重试"}`),
  });
  const field = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm";
  return (
    <section className="mt-5 space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div>
        <h2 className="serif text-lg font-bold">{year} 年终复盘</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">完成了 {done}/{total} 件。数字之外，这一年真正留下了什么？</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="min-w-40 flex-1 text-sm">年度关键词
          <input {...FIELDS.saveReview.keyword} aria-label="年度关键词" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="比如：扎根、出发、松弛" className={`${field} mt-1`} />
        </label>
        <div className="text-sm">给今年打分
          <div className="mt-1 flex flex-wrap gap-1" role="group" aria-label="年度打分">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button key={n} type="button" aria-label={`${n} 分`} aria-pressed={score === n}
                onClick={() => setScore(score === n ? null : n)}
                className={`h-9 w-8 rounded-md text-sm ${score !== null && n <= score ? "bg-[var(--gold)] font-bold text-white" : "border border-[var(--border)]"}`}>{n}</button>
            ))}
          </div>
        </div>
      </div>
      <label className="block text-sm">✦ 高光时刻<span className="text-[var(--dim)]">（最值得记住的三件事）</span>
        <textarea {...FIELDS.saveReview.highlights} aria-label="高光时刻" value={highlights} onChange={(e) => setHighlights(e.target.value)} rows={3} className={`${field} mt-1`} /></label>
      <label className="block text-sm">✦ 经验教训<span className="text-[var(--dim)]">（明年不要再踩的坑）</span>
        <textarea {...FIELDS.saveReview.lessons} aria-label="经验教训" value={lessons} onChange={(e) => setLessons(e.target.value)} rows={3} className={`${field} mt-1`} /></label>
      <label className="block text-sm">✦ 想感谢的人和事
        <textarea {...FIELDS.saveReview.gratitude} aria-label="想感谢的人和事" value={gratitude} onChange={(e) => setGratitude(e.target.value)} rows={2} className={`${field} mt-1`} /></label>
      <label className="block text-sm">✦ {year + 1} 年计划<span className="text-[var(--dim)]">（最重要的三件事）</span>
        <textarea {...FIELDS.saveReview.nextPlan} aria-label="明年计划内容" value={nextPlan} onChange={(e) => setNextPlan(e.target.value)} rows={3} className={`${field} mt-1`} /></label>
      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => save.mutate()} disabled={save.isPending}
          className="rounded-lg bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)] disabled:opacity-50">保存复盘</button>
        <button type="button" onClick={onCopy} className="rounded-lg border border-[var(--border)] px-4 py-2">复制复盘摘要</button>
      </div>
    </section>
  );
}
