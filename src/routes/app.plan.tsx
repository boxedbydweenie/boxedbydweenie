import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMoments, usePeople, useScheduledGifts, useCustomMoments } from "@/hooks/use-calendar";
import { getUpcomingOccasions, todayIso } from "@/services/calendar";
import { getProductById } from "@/services/products";
import { CATEGORIES } from "@/config/shop";
import { formatNaira } from "@/lib/format";
import { planKey, usePlans } from "@/components/app/plans";
import { C, PAGE_BG, followed, shortDate, upcomingItems, type UpcomingItem } from "@/components/app/kit";
import type { OccasionInstance, Person, PersonalDateType, ScheduledGift } from "@/types/calendar";
import { useTrackOnce } from "@/lib/appAnalytics";

export const Route = createFileRoute("/app/plan")({
  component: GiftingPlan,
});

/**
 * "My gifting plan": every celebration coming up in the next 12 months on one page,
 * grouped by month (each month folds open and closed), with what is planned for each
 * date and a one-tap way to change it. Light on purpose: no images, no extra data calls.
 */

type Filter = "all" | "birthday" | "anniversary" | "custom" | "todo" | "festivals";
const FILTERS: [Filter, string][] = [
  ["all", "All my people"],
  ["todo", "Need a gift"],
  ["birthday", "Birthdays"],
  ["anniversary", "Anniversaries"],
  ["custom", "Other"],
  ["festivals", "Holidays & events"],
];

interface Row {
  item: UpcomingItem;
  type: PersonalDateType | "festival";
  gift: { tone: "done" | "soft" | "todo" | "none"; text: string; sub?: string };
}

/** First name, but keep a title with its name: "Mr Okafor", "Dr Bisi", "Chief Ade". */
const TITLES = /^(mr|mrs|ms|miss|dr|prof|chief|engr|alhaji|alhaja|hajia|pastor|rev|sir|lady|aunty|auntie|uncle|mama|papa|baba|iya)\.?$/i;
const first = (n: string) => {
  const w = n.trim().split(/\s+/);
  return w.length > 1 && TITLES.test(w[0]!) ? `${w[0]} ${w[1]}` : (w[0] ?? "");
};
const categoryName = (slug: string) => CATEGORIES.find((c) => c.slug === slug)?.name ?? "Gift";
const TYPE_LABEL: Record<Row["type"], string> = {
  birthday: "Birthday",
  anniversary: "Anniversary",
  custom: "Occasion",
  festival: "Holiday",
};

function giftFor(item: UpcomingItem, person: Person | undefined, scheduled: ScheduledGift[], plan: string | undefined, today: string): Row["gift"] {
  if (item.kind !== "person") return { tone: "none", text: item.tbc ? "Date to be confirmed" : "Holiday or event" };
  const g = scheduled.find((s) => s.personId === item.personId && s.deliveryDate <= item.date && s.deliveryDate >= today);
  if (g) {
    const p = getProductById(g.productId);
    return {
      tone: "done",
      text: p ? `${categoryName(p.category)} · ${p.name}` : "Gift booked",
      sub: `Arrives ${shortDate(g.deliveryDate)}`,
    };
  }
  if (plan === "message") return { tone: "soft", text: "Message only" };
  if (plan === "none") return { tone: "soft", text: "No gift this time" };
  const budget = person?.notes?.budget ? ` · budget ${formatNaira(person.notes.budget)}` : "";
  if (item.orderBy && item.orderBy <= today) return { tone: "todo", text: "No gift yet", sub: `Order today${budget}` };
  return { tone: "todo", text: "No gift yet", sub: item.orderBy ? `Order by ${shortDate(item.orderBy)}${budget}` : budget.slice(3) };
}

function GiftingPlan() {
  const today = todayIso();
  useTrackOnce("plan_viewed");
  const people = usePeople();
  const scheduled = useScheduledGifts();
  const moments = useMoments();
  const custom = useCustomMoments();
  const plans = usePlans();
  const [festivals, setFestivals] = useState<OccasionInstance[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  useEffect(() => {
    void getUpcomingOccasions(40).then(setFestivals);
  }, [custom]);

  const rows: Row[] = useMemo(() => {
    const items = upcomingItems(people, scheduled, followed(festivals, moments), today).filter((i) => i.days <= 366);
    return items.map((item) => {
      const person = item.personId ? people.find((p) => p.id === item.personId) : undefined;
      const date = person?.dates.find((d) => `${person.id}-${d.id}` === item.key);
      const plan = item.personId ? plans[planKey(item.personId, item.date)] : undefined;
      return { item, type: item.kind === "person" ? (date?.type ?? "custom") : "festival", gift: giftFor(item, person, scheduled, plan, today) };
    });
  }, [people, scheduled, festivals, moments, plans, today]);

  const mine = rows.filter((r) => r.type !== "festival");
  const counts = {
    total: mine.length,
    sorted: mine.filter((r) => r.gift.tone === "done" || r.gift.tone === "soft").length,
    todo: mine.filter((r) => r.gift.tone === "todo").length,
    soon: mine.filter((r) => r.gift.tone === "todo" && r.item.days <= 30).length,
  };

  const shown = rows.filter((r) =>
    filter === "all" ? r.type !== "festival"
    : filter === "festivals" ? r.type === "festival"
    : filter === "todo" ? r.gift.tone === "todo"
    : r.type === filter,
  );

  // Group by month, in date order.
  const months = new Map<string, Row[]>();
  for (const r of shown) {
    const k = r.item.date.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), r]);
  }
  const monthKeys = [...months.keys()];

  return (
    <div style={{ background: PAGE_BG, minHeight: "100dvh", paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 120px)" }}>
      <style>{CSS}</style>
      <header className="pl-head">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Link to="/app" aria-label="Back to Home" className="pl-round">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 5-7 7 7 7" />
            </svg>
          </Link>
          <Link to="/app/people/new" className="pl-add">+ Add a date</Link>
        </div>
        <div className="a-eye" style={{ color: C.gold, marginTop: 18 }}>Your year at a glance</div>
        <h1 className="a-dsp" style={{ fontSize: 36, color: "#FFFFFF", marginTop: 6, lineHeight: 1.05 }}>
          My gifting <span style={{ color: C.gold }}>plan</span>
        </h1>
        <div className="pl-stats" role="group" aria-label="Summary">
          <button type="button" onClick={() => setFilter("all")} aria-pressed={filter === "all"}>
            <strong>{counts.total}</strong>
            <span>dates ahead</span>
          </button>
          <button type="button" onClick={() => setFilter("all")} aria-pressed={false}>
            <strong>{counts.sorted}</strong>
            <span>sorted</span>
          </button>
          <button type="button" className="pl-hot" onClick={() => setFilter("todo")} aria-pressed={filter === "todo"}>
            <strong>{counts.todo}</strong>
            <span>{counts.soon ? `need a gift · ${counts.soon} soon` : "need a gift"}</span>
          </button>
        </div>
      </header>

      <div className="pl-chips" role="group" aria-label="Show">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>

      <div style={{ padding: "4px 16px 0" }}>
        {monthKeys.length === 0 && <Empty filter={filter} hasPeople={people.length > 0} />}
        {monthKeys.map((k, n) => (
          <Month key={`${filter}-${k}`} monthKey={k} rows={months.get(k)!} startOpen={n < 2} />
        ))}
      </div>
    </div>
  );
}

function Month({ monthKey, rows, startOpen }: { monthKey: string; rows: Row[]; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const d = new Date(`${monthKey}-01T00:00:00`);
  const name = d.toLocaleDateString("en-GB", { month: "long" });
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  const todo = rows.filter((r) => r.gift.tone === "todo").length;
  return (
    <details className="pl-month" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        <span className="pl-mname">
          {name}
          <span style={{ color: C.muted, fontWeight: 400 }}>{year}</span>
        </span>
        <span className="pl-count">{rows.length}</span>
        {todo > 0 && <span className="pl-flag">{todo} to plan</span>}
        <svg className="pl-chev" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <ul className="pl-list">
        {rows.map((r) => (
          <RowCard key={r.item.key} r={r} />
        ))}
      </ul>
    </details>
  );
}

function RowCard({ r }: { r: Row }) {
  const { item, gift } = r;
  const d = new Date(`${item.date}T00:00:00`);
  const isPerson = item.kind === "person" && item.personId;
  const tone = isPerson ? C.plum : C.forest;
  const title = isPerson ? `${first(item.name)}'s ${item.title}` : item.name;
  const when = item.days === 0 ? "Today" : item.days === 1 ? "Tomorrow" : `in ${item.days} days`;
  const giftStyle: CSSProperties =
    gift.tone === "done" ? { background: "#E3F0E9", color: C.forest }
    : gift.tone === "soft" ? { background: "#F3EEE4", color: C.nero }
    : gift.tone === "todo" ? { background: "#FBE7E3", color: C.oxblood }
    : { background: "transparent", color: C.muted, padding: 0 };

  return (
    <li className="pl-row">
      <div className="pl-tile" style={{ background: tone }} aria-hidden="true">
        <span>{d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
        <strong>{d.getDate()}</strong>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "baseline", flexWrap: "wrap" }}>
          <strong className="pl-title">{title}</strong>
        </div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
          {TYPE_LABEL[r.type]} · {when}
        </div>
        <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="pl-gift" style={giftStyle}>{gift.text}</span>
          {gift.sub && <span style={{ fontSize: 12, color: gift.tone === "todo" ? C.oxblood : C.muted }}>{gift.sub}</span>}
        </div>
      </div>
      <div className="pl-acts">
        {isPerson ? (
          <>
            <Link to="/app/people/$personId" params={{ personId: item.personId! }} className="pl-edit" aria-label={`Change ${title}`}>
              Edit
            </Link>
            {gift.tone === "todo" && (
              <Link to="/app/shop" search={{ for: item.personId! }} className="pl-go">
                Choose gift
              </Link>
            )}
          </>
        ) : (
          <Link to="/app/occasion/$slug" params={{ slug: item.occasionSlug ?? "" }} className="pl-edit">
            View
          </Link>
        )}
      </div>
    </li>
  );
}

function Empty({ filter, hasPeople }: { filter: Filter; hasPeople: boolean }) {
  const text = !hasPeople
    ? "Add the people you celebrate and every date will line up here."
    : filter === "todo"
      ? "Every date ahead is sorted. Lovely."
      : "Nothing here for this choice yet.";
  return (
    <div style={{ textAlign: "center", padding: "36px 12px" }}>
      <p style={{ fontSize: 15, color: C.muted, margin: 0 }}>{text}</p>
      {!hasPeople && (
        <Link to="/app/people/new" className="a-abtn a-ink" style={{ marginTop: 16, display: "inline-flex" }}>
          Add your first date
        </Link>
      )}
    </div>
  );
}

const CSS = `
.pl-head{background:${C.plum};color:#fff;padding:calc(env(safe-area-inset-top,0px) + 14px) 20px 20px;border-radius:0 0 28px 28px}
.pl-round{width:44px;height:44px;border-radius:50%;border:1.5px solid rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;color:#fff}
.pl-add{min-height:40px;display:inline-flex;align-items:center;padding:0 16px;border-radius:999px;background:${C.gold};color:${C.nero} !important;font-weight:700;font-size:14px}
.pl-stats{display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:8px;margin-top:18px}
.pl-stats button{all:unset;cursor:pointer;background:rgba(255,255,255,.08);border:1.5px solid rgba(255,255,255,.12);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:2px}
.pl-stats button[aria-pressed=true]{border-color:${C.gold}}
.pl-stats strong{font:600 26px 'EB Garamond',Georgia,serif;color:#fff;line-height:1}
.pl-stats span{font-size:11.5px;color:rgba(255,255,255,.75);line-height:1.3}
.pl-stats .pl-hot strong{color:${C.gold}}
.pl-chips{display:flex;gap:8px;overflow-x:auto;padding:16px 16px 6px;scrollbar-width:none}
.pl-chips::-webkit-scrollbar{display:none}
.pl-chips button{flex-shrink:0;min-height:38px;padding:0 14px;border-radius:999px;border:1.5px solid ${C.line};background:#fff;color:${C.nero};font:400 13px inherit;font-family:inherit;cursor:pointer;white-space:nowrap}
.pl-chips button[aria-pressed=true]{background:${C.plum};border-color:${C.plum};color:#fff;font-weight:600}
.pl-month{background:#fff;border:1.5px solid ${C.line};border-radius:20px;margin-top:12px;overflow:hidden}
.pl-month>summary{list-style:none;display:flex;align-items:center;gap:8px;padding:0 16px;min-height:56px;cursor:pointer}
.pl-month>summary::-webkit-details-marker{display:none}
.pl-mname{font:600 20px 'EB Garamond',Georgia,serif;flex:0 1 auto}
.pl-count{font-size:11px;font-weight:700;color:${C.muted};background:#F3EEE4;border-radius:999px;padding:2px 8px}
.pl-flag{font-size:11px;font-weight:700;color:${C.oxblood};background:#FBE7E3;border-radius:999px;padding:2px 8px}
.pl-chev{margin-left:auto;color:${C.muted};transition:transform .2s ease}
.pl-month[open] .pl-chev{transform:rotate(180deg)}
.pl-list{list-style:none;margin:0;padding:0 14px 6px}
.pl-row{display:flex;gap:12px;align-items:flex-start;padding:14px 2px;border-top:1px solid ${C.line}}
.pl-tile{width:46px;flex-shrink:0;border-radius:14px;color:#fff;display:flex;flex-direction:column;align-items:center;padding:6px 0 7px}
.pl-tile span{font-size:10px;text-transform:uppercase;letter-spacing:.08em;opacity:.8}
.pl-tile strong{font:600 22px 'EB Garamond',Georgia,serif;line-height:1}
.pl-title{font-size:15px;line-height:1.3;overflow-wrap:anywhere}
.pl-gift{display:inline-block;font-size:12px;font-weight:600;border-radius:999px;padding:3px 10px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pl-acts{display:flex;flex-direction:column;gap:6px;align-items:flex-end;flex-shrink:0}
.pl-edit{min-height:36px;min-width:56px;display:inline-flex;align-items:center;justify-content:center;padding:0 12px;border-radius:999px;border:1.5px solid ${C.line};font-size:13px;font-weight:600;background:#fff}
.pl-go{min-height:36px;display:inline-flex;align-items:center;padding:0 12px;border-radius:999px;background:${C.plum};color:#fff !important;font-size:12.5px;font-weight:600;white-space:nowrap}
@media (prefers-reduced-motion: reduce){.pl-chev{transition:none}}
`;
