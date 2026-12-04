import { useEffect, useMemo, useState } from "react";
import { PersonFace } from "@/components/app/PersonFace";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { usePeople, useScheduledGifts } from "@/hooks/use-calendar";
import { C, shortDate, upcomingItems, type UpcomingItem } from "@/components/app/kit";
import type { Person } from "@/types/calendar";

export const Route = createFileRoute("/app/people/")({
  validateSearch: z.object({ add: z.boolean().optional().catch(undefined) }),
  component: AppPeople,
});

const GROUPS: { key: string; label: string; match: (r: string) => boolean }[] = [
  { key: "all", label: "Everyone", match: () => true },
  { key: "family", label: "Family", match: (r) => ["parent", "sibling", "child", "partner", "family"].includes(r) },
  { key: "friends", label: "Friends", match: (r) => r === "friend" },
  { key: "work", label: "Work", match: (r) => ["colleague", "client"].includes(r) },
];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** How close a date is, as colours: this week, this month, later. */
const urgency = (days: number) =>
  days <= 7
    ? { bg: C.oxblood, fg: "#FFFFFF" }
    : days <= 30
      ? { bg: C.gold, fg: C.nero }
      : { bg: "#F1EBDF", fg: C.nero };

const daysLabel = (d: number) => (d === 0 ? "Today" : d === 1 ? "Tomorrow" : `${d} days`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;

function AppPeople() {
  const people = usePeople();
  const scheduled = useScheduledGifts();
  const { add } = Route.useSearch();
  const navigate = useNavigate();
  const [group, setGroup] = useState("all");
  useEffect(() => {
    if (add) void navigate({ to: "/app/people/new", replace: true });
  }, [add, navigate]);

  // Each person's next date, soonest first.
  const nextFor = useMemo(() => {
    const m = new Map<string, UpcomingItem>();
    for (const i of upcomingItems(people, scheduled, [])) if (i.personId && !m.has(i.personId)) m.set(i.personId, i);
    return m;
  }, [people, scheduled]);

  const sorted = useMemo(
    () => [...people].sort((a, b) => (nextFor.get(a.id)?.date ?? "9999").localeCompare(nextFor.get(b.id)?.date ?? "9999")),
    [people, nextFor],
  );
  const soon = sorted.filter((p) => (nextFor.get(p.id)?.days ?? 999) <= 45).slice(0, 6);
  const thisMonth = sorted.filter((p) => (nextFor.get(p.id)?.days ?? 999) <= 30).length;
  const sortedGifts = sorted.filter((p) => nextFor.get(p.id)?.sorted).length;

  const g = GROUPS.find((x) => x.key === group) ?? GROUPS[0]!;
  const shown = sorted.filter((p) => g.match(String(p.relationship).toLowerCase()));

  // Sections by the month of each person's next date.
  const sections = useMemo(() => {
    const out: { title: string; people: Person[] }[] = [];
    for (const p of shown) {
      const i = nextFor.get(p.id);
      const title = i ? MONTHS[Number(i.date.slice(5, 7)) - 1]! + (i.date.slice(0, 4) !== String(new Date().getFullYear()) ? ` ${i.date.slice(0, 4)}` : "") : "No date yet";
      const last = out[out.length - 1];
      if (last && last.title === title) last.people.push(p);
      else out.push({ title, people: [p] });
    }
    return out;
  }, [shown, nextFor]);

  return (
    <div className="bbd-people" style={{ padding: "0 16px 24px" }}>
      <style>{PEOPLE_CSS}</style>
      <div className="a-dark-head a-bleed a-pat-oxblood">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div className="a-eye">People</div>
            <h1 className="a-dsp" style={{ fontSize: 36, marginTop: 6 }}>
              Everyone <span style={{ color: C.gold }}>you remember.</span>
            </h1>
          </div>
          <Link to="/app/people/new" aria-label="Add a person" className="pp-add">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </Link>
        </div>
        {people.length > 0 && (
          <div className="pp-stats">
            <span><strong>{people.length}</strong> {people.length === 1 ? "person" : "people"}</span>
            <span><strong>{thisMonth}</strong> in the next 30 days</span>
            {sortedGifts > 0 && <span><strong>{sortedGifts}</strong> gift{sortedGifts === 1 ? "" : "s"} sorted</span>}
          </div>
        )}
      </div>

      {people.length === 0 ? (
        <div className="pp-empty">
          <img src="/brand/bow-gold.svg" alt="" style={{ width: 70, height: "auto" }} />
          <p className="a-dsp" style={{ fontSize: 24, marginTop: 10 }}>No one here yet.</p>
          <p style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>
            Add the first birthday or anniversary and we'll remind you in good time.
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
            <Link to="/app/people/new" className="a-abtn a-ink" style={{ flex: 1 }}>Add a person</Link>
            <Link to="/app/welcome" search={{ step: "import", from: "people" }} className="a-abtn a-line" style={{ flex: 1 }}>Import a list</Link>
          </div>
        </div>
      ) : (
        <>
          {soon.length > 0 && (
            <section style={{ marginTop: 22 }}>
              <h2 className="a-dsp pp-h2">Coming up</h2>
              <div className="a-hscroll pp-soon">
                {soon.map((p) => (
                  <SoonCard key={p.id} p={p} i={nextFor.get(p.id)!} />
                ))}
              </div>
            </section>
          )}

          <Link to="/app/share" className="pp-ask">
            <span className="pp-ask-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="a-ico" style={{ width: 20, height: 20 }}>
                <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
                <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
              </svg>
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: "block", fontSize: 14 }}>Ask for their dates</strong>
              <span style={{ fontSize: 12, color: C.muted }}>One link. They add their own birthdays.</span>
            </span>
            <span className="pp-ask-go">Share</span>
          </Link>

          <div className="a-hscroll" style={{ gap: 8, marginTop: 22 }}>
            {GROUPS.map((x) => {
              const n = sorted.filter((p) => x.match(String(p.relationship).toLowerCase())).length;
              if (x.key !== "all" && n === 0) return null;
              return (
                <button key={x.key} type="button" aria-pressed={group === x.key} onClick={() => setGroup(x.key)} className={`pp-chip${group === x.key ? " on" : ""}`}>
                  {x.label} <span>{n}</span>
                </button>
              );
            })}
            <Link to="/app/welcome" search={{ step: "import", from: "people" }} className="pp-chip">
              Import a list
            </Link>
          </div>

          {sections.map((s) => (
            <section key={s.title} style={{ marginTop: 22 }}>
              <div className="pp-month">
                <span>{s.title}</span>
                <i aria-hidden="true" />
                <em>{s.people.length}</em>
              </div>
              <div className="pp-grid">
                {s.people.map((p) => (
                  <PersonCard key={p.id} p={p} i={nextFor.get(p.id)} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

/** Big card for someone whose day is close: face in a countdown ring, and the two things to do. */
function SoonCard({ p, i }: { p: Person; i: UpcomingItem }) {
  const size = 84;
  const r = size / 2 + 6;
  const circ = 2 * Math.PI * r;
  const frac = Math.max(0.05, Math.min(1, 1 - i.days / 45));
  const first = firstName(p.name);
  return (
    <div className="pp-soon-card a-pat-plum">
      <Link to="/app/people/$personId" params={{ personId: p.id }} className="pp-soon-top">
        <span style={{ position: "relative", width: size + 16, height: size + 16, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width={size + 16} height={size + 16} viewBox={`0 0 ${size + 16} ${size + 16}`} aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
            <circle cx={size / 2 + 8} cy={size / 2 + 8} r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="3" />
            <circle cx={size / 2 + 8} cy={size / 2 + 8} r={r} fill="none" stroke={C.gold} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${circ * frac} ${circ}`} transform={`rotate(-90 ${size / 2 + 8} ${size / 2 + 8})`} />
          </svg>
          <PersonFace person={p} size={size} />
        </span>
        <span className="pp-soon-days">
          <strong>{i.days === 0 ? "Today" : i.days}</strong>
          {i.days > 0 && <span>{i.days === 1 ? "day" : "days"}</span>}
        </span>
      </Link>
      <strong className="a-dsp pp-soon-name">{p.name}</strong>
      <span className="pp-soon-what">{cap(i.title)} · {shortDate(i.date)}</span>
      {i.sorted ? (
        <span className="pp-soon-sorted">Gift sorted ✓</span>
      ) : (
        <div className="pp-soon-acts">
          <Link to="/app/send/$personId" params={{ personId: p.id }} className="pp-btn gold">Gift</Link>
          <Link to="/app/greet/$personId" params={{ personId: p.id }} className="pp-btn">Message</Link>
        </div>
      )}
      <span className="sr-only">{first}</span>
    </div>
  );
}

function PersonCard({ p, i }: { p: Person; i: UpcomingItem | undefined }) {
  const u = i ? urgency(i.days) : null;
  return (
    <Link to="/app/people/$personId" params={{ personId: p.id }} className="pp-card">
      {u && i && (
        <span className="pp-pill" style={{ background: u.bg, color: u.fg }}>
          {daysLabel(i.days)}
        </span>
      )}
      <PersonFace person={p} size={64} />
      <strong className="pp-card-name">{p.name}</strong>
      <span className="pp-card-what">{i ? `${cap(i.title)}` : cap(String(p.relationship))}</span>
      {i && <span className="pp-card-date">{shortDate(i.date)}</span>}
      {i?.sorted && <span className="pp-card-tick" aria-label="Gift sorted">✓</span>}
    </Link>
  );
}

const PEOPLE_CSS = `
.bbd-people .pp-add{width:46px;height:46px;border-radius:50%;background:${C.gold};color:${C.nero};display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 10px 20px -10px rgba(0,0,0,.6)}
.bbd-people .pp-stats{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}
.bbd-people .pp-stats span{font-size:12px;color:rgba(255,255,255,.82);background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:5px 11px}
.bbd-people .pp-stats strong{color:${C.gold};font-weight:600;margin-right:2px}
.bbd-people .pp-h2{font-size:24px;margin-bottom:12px}
.bbd-people .pp-empty{margin-top:18px;background:#FFFFFF;border-radius:22px;border:1px solid ${C.line};padding:24px 18px;text-align:center}

.bbd-people .a-hscroll{scroll-padding-left:16px}
.bbd-people .pp-soon{gap:12px}
.bbd-people .pp-soon-card{flex:0 0 72%;max-width:280px;border-radius:24px;padding:18px 16px 16px;color:#FFFFFF;display:flex;flex-direction:column;align-items:center;text-align:center;box-sizing:border-box;box-shadow:0 20px 32px -24px rgba(57,36,63,.9)}
.bbd-people .pp-soon-top{display:flex;align-items:center;gap:14px;color:inherit}
.bbd-people .pp-soon-days{display:flex;flex-direction:column;align-items:flex-start;line-height:1}
.bbd-people .pp-soon-days strong{font-family:'EB Garamond',Georgia,serif;font-weight:500;font-size:52px;color:${C.gold};font-variant-numeric:tabular-nums}
.bbd-people .pp-soon-days span{font-size:11px;letter-spacing:.2em;text-transform:uppercase;margin-top:4px;color:rgba(255,255,255,.75)}
.bbd-people .pp-soon-name{font-size:24px;margin-top:12px;line-height:1.1}
.bbd-people .pp-soon-what{font-size:12.5px;color:rgba(255,255,255,.75);margin-top:4px}
.bbd-people .pp-soon-acts{display:flex;gap:8px;margin-top:14px;width:100%}
.bbd-people .pp-btn{flex:1;height:40px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;color:#FFFFFF;border:1px solid rgba(255,255,255,.35)}
.bbd-people .pp-btn.gold{background:${C.gold};color:${C.nero};border-color:${C.gold}}
.bbd-people .pp-soon-sorted{margin-top:14px;font-size:13px;color:${C.gold};font-weight:600}

.bbd-people .pp-ask{display:flex;align-items:center;gap:12px;margin-top:16px;background:#FFFFFF;border:1px solid ${C.line};border-radius:18px;padding:12px 14px;color:${C.nero}}
.bbd-people .pp-ask-ico{width:38px;height:38px;border-radius:50%;background:#F6EBCB;color:${C.plum};display:flex;align-items:center;justify-content:center;flex-shrink:0}
.bbd-people .pp-ask-go{font-size:12.5px;font-weight:600;color:${C.plum};background:#F6EBCB;border-radius:999px;padding:6px 12px}

.bbd-people .pp-chip{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 14px;border-radius:999px;border:1px solid ${C.line};background:#FFFFFF;color:${C.nero};font:400 13px inherit;font-family:inherit;white-space:nowrap;cursor:pointer;flex-shrink:0}
.bbd-people .pp-chip span{font-size:11px;color:${C.muted}}
.bbd-people .pp-chip.on{background:${C.nero};border-color:${C.nero};color:#FFFFFF}
.bbd-people .pp-chip.on span{color:${C.gold}}

.bbd-people .pp-month{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.bbd-people .pp-month span{font-family:'EB Garamond',Georgia,serif;font-size:20px;color:${C.plum}}
.bbd-people .pp-month i{flex:1;height:1px;background:${C.line}}
.bbd-people .pp-month em{font-style:normal;font-size:12px;color:${C.muted}}

.bbd-people .pp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.bbd-people .pp-card{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px;background:#FFFFFF;border:1px solid ${C.line};border-radius:20px;padding:22px 10px 14px;color:${C.nero};min-width:0}
.bbd-people .pp-pill{position:absolute;top:10px;right:10px;font-size:10.5px;font-weight:600;border-radius:999px;padding:3px 8px}
.bbd-people .pp-card-name{margin-top:10px;font-size:15px;font-weight:600;line-height:1.2;overflow-wrap:anywhere}
.bbd-people .pp-card-what{font-size:12px;color:${C.muted}}
.bbd-people .pp-card-date{font-size:12px;color:${C.goldText};font-weight:500}
.bbd-people .pp-card-tick{position:absolute;top:10px;left:10px;width:22px;height:22px;border-radius:50%;background:${C.sage};color:${C.nero};font-size:12px;display:flex;align-items:center;justify-content:center}
.bbd-people .sr-only{position:absolute;left:-9999px}
@media (min-width:640px){.bbd-people .pp-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.bbd-people .pp-soon-card{flex-basis:260px}}
@media (min-width:1024px){.bbd-people .pp-grid{grid-template-columns:repeat(5,minmax(0,1fr))}}
`;
