import { useState } from "react";
import { PersonFace } from "@/components/app/PersonFace";
import type { UpcomingItem } from "@/components/app/kit";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCustomMoments, useMoments, usePeople, useScheduledGifts } from "@/hooks/use-calendar";
import { daysUntil, getUpcomingOccasions, todayIso } from "@/services/calendar";
import { useEffect } from "react";
import type { OccasionInstance } from "@/types/calendar";
import {
  C,
  Ring,
  avatarColour,
  followed,
  longDate,
  shortDate,
  status,
  upcomingItems,
  useWide,
  whenText,
} from "@/components/app/kit";
import {
  MonthGrid,
  keepFor,
  useCalendarEvents,
  type DayEvent,
  type Filter,
} from "@/components/app/MonthCalendar";

export const Route = createFileRoute("/app/calendar")({
  component: AppCalendar,
});

const FILTERS: [Filter, string, string | null][] = [
  ["all", "All", null],
  ["people", "My people", C.coral],
  ["festivals", "Festivals", C.gold],
  ["work", "Work", null],
];

function AppCalendar() {
  const today = todayIso();
  const wide = useWide();
  const people = usePeople();
  const scheduled = useScheduledGifts();
  const moments = useMoments();
  const [cursor, setCursor] = useState(() => ({
    y: Number(today.slice(0, 4)),
    m: Number(today.slice(5, 7)),
  }));
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<"month" | "list">("month");
  const [picked, setPicked] = useState<string | null>(null);
  const [festivals, setFestivals] = useState<OccasionInstance[]>([]);
  const byDate = useCalendarEvents(cursor.y);
  const custom = useCustomMoments();
  useEffect(() => {
    void getUpcomingOccasions(40).then(setFestivals);
  }, [custom]);

  const keep = keepFor(filter);
  const eventsOn = (iso: string) => (byDate.get(iso) ?? []).filter(keep);
  const monthKey = `${cursor.y}-${String(cursor.m).padStart(2, "0")}`;
  const isThisMonth = monthKey === today.slice(0, 7);
  const dates = [...byDate.keys()].sort();
  const nextOverall = dates.find((d) => d >= today && eventsOn(d).length);
  const nextInMonth =
    dates.find((d) => d.startsWith(monthKey) && d >= today && eventsOn(d).length) ??
    dates.find((d) => d.startsWith(monthKey) && eventsOn(d).length);
  const sheetDay = picked ?? (isThisMonth ? nextOverall : nextInMonth) ?? null;
  const sheetEvents = sheetDay ? eventsOn(sheetDay) : [];

  const move = (delta: number | "today") => {
    setPicked(null);
    if (delta === "today")
      return setCursor({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) });
    setCursor((c) => {
      const m = c.m + delta;
      return m < 1 ? { y: c.y - 1, m: 12 } : m > 12 ? { y: c.y + 1, m: 1 } : { y: c.y, m };
    });
  };

  const list = upcomingItems(people, scheduled, followed(festivals, moments)).filter((i) =>
    filter === "all"
      ? true
      : filter === "people"
        ? i.kind === "person"
        : filter === "festivals"
          ? i.kind === "festival"
          : i.kind === "festival" &&
            i.occasionSlug !== undefined &&
            /staff|boss|customer|employee/.test(i.occasionSlug),
  );

  const header = (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-end",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <div>
        <div className="a-eye">Gift Calendar</div>
        <h1 className="a-dsp" style={{ fontSize: 40, marginTop: 6 }}>
          {view === "list" && !wide ? (
            "Coming up"
          ) : (
            <>
              {new Date(cursor.y, cursor.m - 1, 1).toLocaleDateString("en-GB", { month: "long" })}{" "}
              <span style={{ color: C.muted }}>{cursor.y}</span>
            </>
          )}
        </h1>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {!wide && (
          <div
            role="group"
            aria-label="View"
            style={{
              display: "flex",
              background: C.line,
              borderRadius: 999,
              padding: 3,
              fontSize: 13,
            }}
          >
            {(["month", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                style={{
                  padding: "8px 12px",
                  borderRadius: 999,
                  border: 0,
                  cursor: "pointer",
                  background: view === v ? "#FFFFFF" : "transparent",
                  fontWeight: view === v ? 700 : 400,
                  color: view === v ? C.nero : C.muted,
                  fontFamily: "inherit",
                  fontSize: 13,
                }}
              >
                {v === "month" ? "Month" : "List"}
              </button>
            ))}
          </div>
        )}
        <Link to="/app/people/new" className="a-abtn a-ink" style={{ minHeight: 40 }}>
          + Add a date
        </Link>
      </div>
    </div>
  );

  const filters = (
    <div className="a-hscroll" style={{ gap: 8, marginTop: 16 }}>
      {FILTERS.map(([id, label, dot]) => {
        const on = filter === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => setFilter(id)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              minHeight: 40,
              padding: "0 14px",
              borderRadius: 999,
              border: `1.5px solid ${on ? C.nero : C.line}`,
              fontSize: 13,
              whiteSpace: "nowrap",
              background: on ? C.nero : "#FFFFFF",
              color: on ? "#FFFFFF" : C.nero,
              fontWeight: on ? 600 : 400,
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            {dot && (
              <i
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: dot,
                  display: "block",
                }}
              />
            )}
            {label}
          </button>
        );
      })}
    </div>
  );

  const dayPanel = (
    <div
      style={{
        background: "#FFFFFF",
        borderRadius: wide ? 24 : "28px 28px 0 0",
        border: wide ? `1.5px solid ${C.line}` : 0,
        boxShadow: wide ? "none" : "0 -10px 30px rgba(41,40,40,.1)",
        padding: wide ? 18 : "10px 20px 18px",
      }}
    >
      {!wide && (
        <div
          style={{
            width: 40,
            height: 4,
            borderRadius: 2,
            background: C.line,
            margin: "0 auto 14px",
          }}
        />
      )}
      {sheetDay && sheetEvents.length ? (
        <>
          <div className="a-eye">{longDate(sheetDay)}</div>
          {sheetEvents.map((e) => (
            <DayCard key={e.key} e={e} today={today} />
          ))}
        </>
      ) : (
        <>
          <div className="a-eye">{sheetDay ? longDate(sheetDay) : "This month"}</div>
          <p style={{ fontSize: 14, color: C.muted, margin: "10px 0 14px" }}>
            Nothing on this day yet.
          </p>
          <Link to="/app/people/new" className="a-abtn a-ink">
            Add a date
          </Link>
        </>
      )}
    </div>
  );

  const peopleById = new Map(people.map((p) => [p.id, p]));

  // Cards for what's on in the month being shown (from today onwards in the current month).
  const monthItems = list.filter((i) => i.date.startsWith(monthKey) && (!isThisMonth || i.date >= today)).slice(0, 12);
  const highlights =
    monthItems.length > 0 ? (
      <section style={{ marginTop: 18 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", padding: "0 2px" }}>
          <h2 className="a-dsp" style={{ fontSize: 22 }}>
            {isThisMonth ? "Still to come this month" : `In ${new Date(cursor.y, cursor.m - 1, 1).toLocaleDateString("en-GB", { month: "long" })}`}
          </h2>
          <span style={{ fontSize: 12, color: C.muted }}>{monthItems.length}</span>
        </div>
        <div className="a-hscroll cal-hl" style={{ gap: 10, marginTop: 10, scrollPaddingLeft: 16 }}>
          {monthItems.map((i) => (
            <HighlightCard key={i.key} i={i} person={i.personId ? peopleById.get(i.personId) : undefined} />
          ))}
        </div>
      </section>
    ) : null;

  const upcoming = <Timeline items={list.slice(0, wide ? 10 : 60)} peopleById={peopleById} compact={wide} />;

  if (wide) {
    return (
      <div style={{ padding: "0 40px 32px" }}>
        <div className="a-wide">
          <div className="a-dark-head a-bleed a-pat-green">{header}</div>
          {filters}
          {highlights}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0,1fr) 340px",
              gap: 22,
              marginTop: 18,
              alignItems: "start",
            }}
          >
            <MonthGrid
              large
              y={cursor.y}
              m={cursor.m}
              byDate={byDate}
              filter={filter}
              today={today}
              picked={sheetDay}
              onPick={setPicked}
              onMove={move}
            />
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
                position: "sticky",
                top: 24,
              }}
            >
              {dayPanel}
              <div className="a-eye" style={{ padding: "0 6px" }}>
                Coming up
              </div>
              {upcoming}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <div style={{ padding: "0 22px 0" }}>
        <div className="a-dark-head a-bleed a-pat-green" style={{ ["--bleed" as string]: "22px" }}>
          {header}
        </div>
        {filters}
      </div>
      {view === "month" ? (
        <>
          <div style={{ padding: "0 16px" }}>{highlights}</div>
          <div style={{ margin: "16px 14px 0" }}>
            <MonthGrid
              y={cursor.y}
              m={cursor.m}
              byDate={byDate}
              filter={filter}
              today={today}
              picked={sheetDay}
              onPick={setPicked}
              onMove={move}
            />
          </div>
          <div style={{ flex: 1, minHeight: 16 }} />
          <div style={{ marginTop: 16 }}>{dayPanel}</div>
        </>
      ) : (
        <div style={{ margin: "18px 16px 16px" }}>{upcoming}</div>
      )}
    </div>
  );
}

function DayCard({ e, today }: { e: DayEvent; today: string }) {
  const days = daysUntil(e.date, today);
  const past = days < 0;
  const isPerson = e.kind === "person" && e.personId;
  const av = e.personId ? avatarColour(e.personId) : { background: C.gold, color: C.nero };
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <Ring size={58} days={Math.max(0, days)}>
          <span
            style={{
              width: "100%",
              height: "100%",
              borderRadius: "50%",
              ...av,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "'EB Garamond',Georgia,serif",
              fontWeight: 500,
              fontSize: 22,
            }}
          >
            {e.name.trim().slice(0, 1).toUpperCase()}
          </span>
        </Ring>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="a-dsp" style={{ fontSize: 24 }}>
            {isPerson ? `${e.name.split(" ")[0]}'s ${e.title}` : e.name}
          </div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>
            {past ? "Passed" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`}
            {!past && e.orderBy && e.orderBy >= today ? ` · order by ${shortDate(e.orderBy)}` : ""}
            {e.tbc ? " · date to be confirmed" : ""}
          </div>
          {e.publicHoliday && (
            <span
              className="a-pill"
              style={{
                background: C.forest,
                color: "#FFFFFF",
                marginTop: 8,
                minHeight: 22,
                fontSize: 11,
              }}
            >
              Public holiday
            </span>
          )}
        </div>
      </div>
      {!past && (
        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          {isPerson ? (
            <>
              <Link
                to="/app/shop"
                search={{ for: e.personId! }}
                className="a-abtn a-ink"
                style={{ flex: 1 }}
              >
                Choose a gift
              </Link>
              <Link
                to="/app/people/$personId"
                params={{ personId: e.personId! }}
                className="a-abtn a-line"
                style={{ flex: 1 }}
              >
                View {e.name.split(" ")[0]}
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/app/shop"
                search={e.shopOccasion ? { occasion: e.shopOccasion } : {}}
                className="a-abtn a-ink"
                style={{ flex: 1 }}
              >
                Shop gifts
              </Link>
              <Link
                to="/app/occasion/$slug"
                params={{ slug: e.occasionSlug ?? "" }}
                className="a-abtn a-line"
                style={{ flex: 1 }}
              >
                What is it?
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Colour of a date: people plum, holidays forest, other festivals and work days navy or gold. */
function toneFor(i: UpcomingItem) {
  if (i.kind === "person") return { bg: C.plum, fg: "#FFFFFF", accent: C.gold, pat: "a-pat-plum" };
  if (i.publicHoliday) return { bg: C.forest, fg: "#FFFFFF", accent: C.gold, pat: "a-pat-green" };
  if (i.occasionSlug && /staff|boss|customer|employee/.test(i.occasionSlug)) return { bg: C.navy, fg: "#FFFFFF", accent: C.gold, pat: "a-pat-navy" };
  return { bg: "#F6EBCB", fg: C.nero, accent: C.goldText, pat: "" };
}

const cardTitle = (i: UpcomingItem) => (i.kind === "person" ? `${i.name.split(" ")[0]}'s ${i.title}` : i.name);
const when = (d: number) => (d === 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`);

function ItemLink({ i, className, style, children }: { i: UpcomingItem; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return i.personId ? (
    <Link to="/app/people/$personId" params={{ personId: i.personId }} className={className} style={style}>
      {children}
    </Link>
  ) : (
    <Link to="/app/occasion/$slug" params={{ slug: i.occasionSlug ?? "" }} className={className} style={style}>
      {children}
    </Link>
  );
}

/** A tall card for the highlights strip: big date, face or initial, name and countdown. */
function HighlightCard({ i, person }: { i: UpcomingItem; person: Parameters<typeof PersonFace>[0]["person"] | undefined }) {
  const t = toneFor(i);
  const d = new Date(`${i.date}T12:00:00`);
  return (
    <ItemLink
      i={i}
      className={t.pat}
      style={{
        flex: "0 0 150px",
        minHeight: 196,
        borderRadius: 22,
        padding: 14,
        background: t.pat ? undefined : t.bg,
        color: t.fg,
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        boxShadow: "0 16px 26px -22px rgba(41,40,40,.8)",
      }}
    >
      <span style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
        <span style={{ lineHeight: 1 }}>
          <span style={{ display: "block", fontSize: 10, letterSpacing: ".18em", color: t.accent, fontWeight: 600 }}>{MON[d.getMonth()]}</span>
          <span style={{ display: "block", fontFamily: "'EB Garamond',Georgia,serif", fontSize: 40, fontWeight: 500, marginTop: 2 }}>{d.getDate()}</span>
        </span>
        {person ? (
          <PersonFace person={person} size={40} />
        ) : (
          <span style={{ width: 40, height: 40, borderRadius: "50%", background: t.fg === "#FFFFFF" ? "rgba(255,255,255,.14)" : "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <img src="/brand/bow-gold.svg" alt="" style={{ width: 24, height: "auto" }} />
          </span>
        )}
      </span>
      <strong style={{ marginTop: "auto", fontFamily: "'EB Garamond',Georgia,serif", fontWeight: 500, fontSize: 19, lineHeight: 1.1 }}>{cardTitle(i)}</strong>
      <span style={{ marginTop: 8, alignSelf: "flex-start", fontSize: 11, fontWeight: 600, borderRadius: 999, padding: "4px 9px", background: t.fg === "#FFFFFF" ? "rgba(255,255,255,.16)" : "#FFFFFF", color: i.days <= 7 && t.fg !== "#FFFFFF" ? C.oxblood : t.fg }}>
        {when(i.days)}
      </span>
    </ItemLink>
  );
}

/** List view as a timeline: a heading per month, a date tile per day, a gold line joining them. */
function Timeline({ items, peopleById, compact }: { items: UpcomingItem[]; peopleById: Map<string, Parameters<typeof PersonFace>[0]["person"]>; compact?: boolean }) {
  if (!items.length)
    return (
      <div style={{ background: "#FFFFFF", borderRadius: 20, border: `1px solid ${C.line}`, padding: 18, fontSize: 14, color: C.muted }}>
        Nothing coming up for this filter.
      </div>
    );
  const groups: { key: string; title: string; items: UpcomingItem[] }[] = [];
  for (const i of items) {
    const key = i.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(i);
    else {
      const y = key.slice(0, 4);
      groups.push({ key, title: MONTH_NAMES[Number(key.slice(5, 7)) - 1]! + (y !== todayIso().slice(0, 4) ? ` ${y}` : ""), items: [i] });
    }
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: compact ? 14 : 22 }}>
      {groups.map((g) => (
        <section key={g.key}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10 }}>
            <h3 className="a-dsp" style={{ fontSize: compact ? 18 : 24, color: C.plum }}>{g.title}</h3>
            <span style={{ flex: 1, height: 1, background: C.line, alignSelf: "center" }} />
            <span style={{ fontSize: 12, color: C.muted }}>{g.items.length}</span>
          </div>
          <div style={{ position: "relative", paddingLeft: 0 }}>
            <span aria-hidden="true" style={{ position: "absolute", left: 27, top: 12, bottom: 12, width: 2, borderRadius: 2, background: "linear-gradient(#E7B93B,#F1E3BC)" }} />
            {g.items.map((i) => {
              const t = toneFor(i);
              const d = new Date(`${i.date}T12:00:00`);
              const person = i.personId ? peopleById.get(i.personId) : undefined;
              const s = status(i);
              return (
                <ItemLink key={i.key} i={i} style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, marginTop: 8 }}>
                  <span style={{ position: "relative", zIndex: 1, width: 56, height: 60, borderRadius: 16, background: t.bg, color: t.fg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: "0 0 0 4px #FDF9F0" }}>
                    <span style={{ fontSize: 9.5, letterSpacing: ".14em", color: t.accent, fontWeight: 600 }}>{WEEKDAY[d.getDay()]!.toUpperCase()}</span>
                    <span style={{ fontFamily: "'EB Garamond',Georgia,serif", fontSize: 26, lineHeight: 1, marginTop: 1 }}>{d.getDate()}</span>
                  </span>
                  <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10, background: "#FFFFFF", border: `1px solid ${C.line}`, borderRadius: 18, padding: "10px 12px" }}>
                    {person && <PersonFace person={person} size={36} />}
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ display: "block", fontSize: 14.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cardTitle(i)}</strong>
                      <span style={{ fontSize: 12, color: C.muted }}>
                        {i.publicHoliday ? "Public holiday · " : ""}
                        {i.tbc ? "Date to be confirmed" : when(i.days)}
                      </span>
                    </span>
                    {i.sorted ? (
                      <span className="a-pill" style={{ background: s.bg, color: s.fg, minHeight: 22, fontSize: 11 }}>Sorted</span>
                    ) : i.days <= 7 ? (
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: C.oxblood, flexShrink: 0 }} aria-label="This week" />
                    ) : null}
                  </span>
                </ItemLink>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
