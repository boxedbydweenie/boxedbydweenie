import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { enablePush } from "@/services/push";
import { Link } from "@tanstack/react-router";
import { OCCASIONS } from "@/data/occasions";
import { PRODUCTS } from "@/data/products";
import { todayIso } from "@/services/calendar";
import { formatNaira } from "@/lib/format";
import { useMe, useMoments } from "@/hooks/use-calendar";
import type { Person } from "@/types/calendar";
import type { ShopProduct } from "@/types/shop";
import {
  C,
  IconBell,
  IconCheck,
  IconGift,
  IconPlus,
  InstallHelp,
  PAGE_BG,
  canInstall,
  celebrationLine,
  greeting,
  longDate,
  promptInstall,
  shortDate,
  status,
  usePlatform,
  type UpcomingItem,
} from "@/components/app/kit";
import { PersonFace } from "@/components/app/PersonFace";
import { NoticePanel, syncNotices, useUnreadCount } from "@/components/app/Notifications";
import { hideSetup, markTodoDone, planKey, setPlan, usePlans, useSetup } from "@/components/app/plans";

/**
 * Gift Calendar home on phones.
 * One white page, top to bottom: greeting, the next occasion as a countdown with clear next steps,
 * what's coming up (grouped: your people, events you follow, other events), your people,
 * gift ideas that respect the person's budget, and a short set-up checklist.
 */

interface LookProps {
  name: string;
  items: UpcomingItem[];
  people: Person[];
}

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const first = (n: string) => n.trim().split(/\s+/)[0] ?? "";
const initialsOf = (n: string) =>
  n
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
const occasionOf = (slug?: string) => (slug ? OCCASIONS.find((o) => o.slug === slug) : undefined);
const titleOf = (i: UpcomingItem) =>
  i.kind === "person" ? `${first(i.name)}'s ${i.title}` : i.name;
const happyOf = (i: UpcomingItem) =>
  i.kind === "person" ? `${celebrationLine(i.title)}, ${first(i.name)}` : celebrationLine(i.name);
const relDays = (d: number) => (d === 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`);
const reduceMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** Colour of an event's date tile: people plum, public holidays forest, work oxblood, the rest navy. */
function toneOf(i: UpcomingItem) {
  if (i.kind === "person") return C.plum;
  if (i.publicHoliday) return C.forest;
  if (occasionOf(i.occasionSlug)?.category === "workplace") return C.oxblood;
  return C.navy;
}
/** Small label that says what kind of event it is, so work and personal never blur. */
function tagOf(i: UpcomingItem) {
  if (i.occasionSlug?.startsWith("mine-")) return "Your moment";
  if (i.publicHoliday) return "Public holiday";
  const cat = occasionOf(i.occasionSlug)?.category;
  return cat === "workplace" ? "Work" : cat === "faith" ? "Faith" : cat === "national" ? "National" : "";
}
function detailOf(i: UpcomingItem) {
  if (i.tbc) return "Date to be confirmed";
  if (i.sorted) return "Gift sorted";
  if (status(i).label === "Order today") return "Order today";
  if (i.orderBy && i.orderBy > todayIso()) return `Order by ${shortDate(i.orderBy)}`;
  return relDays(i.days);
}

/* ---------- small icons used only here ---------- */
const IconMessage = (p: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={p.size ?? 18} height={p.size ?? 18} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 5.5h16v10H9l-5 4z" />
  </svg>
);
const IconChevron = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke={C.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

/* ================= Home ================= */
export function LookCountdown({ name, items, people }: LookProps) {
  const hero = items.find((i) => i.kind === "person") ?? items[0];
  const rest = items.filter((i) => i !== hero);
  const heroPerson = hero?.personId ? people.find((p) => p.id === hero.personId) : undefined;
  const [noticesOpen, setNoticesOpen] = useState(false);
  const unread = useUnreadCount();
  const me = useMe();
  const [scrolled, setScrolled] = useState(false);

  const sig = items.map((i) => `${i.key}:${i.days}`).join("|");
  useEffect(() => {
    syncNotices(items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 6);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <div style={{ background: PAGE_BG, minHeight: "100dvh", padding: "0 20px 28px" }}>
      <header
        className="a-headfull"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          margin: "0 -20px",
          padding: "calc(env(safe-area-inset-top,0px) + 12px) 20px 12px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          background: PAGE_BG,
          borderBottom: `1px solid ${scrolled ? C.line : "transparent"}`,
          transition: "border-color .2s ease",
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, color: C.muted, letterSpacing: ".02em" }}>
            {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
          </div>
          <h1 style={{ margin: "1px 0 0", fontFamily: "inherit", fontSize: 17, fontWeight: 500, color: C.nero, lineHeight: 1.25 }}>
            {greeting()}, {first(name)}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setNoticesOpen(true)}
          aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
          style={roundBtn("#FFFFFF", C.plum, true)}
        >
          <IconBell style={{ width: 20, height: 20 }} />
          {unread > 0 && (
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                top: -2,
                right: -2,
                minWidth: 18,
                height: 18,
                borderRadius: 9,
                background: C.coral,
                color: C.nero,
                fontSize: 10,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "0 4px",
                boxSizing: "border-box",
                border: "2px solid #FFFFFF",
              }}
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
        <Link to="/app/account" aria-label="Your account" style={roundBtn(C.plum, "#FFFFFF")}>
          {me.photo || me.avatar ? (
            <PersonFace person={{ id: "me", name, photo: me.photo, avatar: me.avatar }} size={44} />
          ) : (
            <span style={{ fontWeight: 700, fontSize: 13 }}>{initialsOf(name) || "B"}</span>
          )}
        </Link>
      </header>

      {hero ? <Hero item={hero} /> : <FirstDate />}

      {items.length > 0 && <PlanCard items={items} />}

      {rest.length > 0 && <ComingUp items={rest} people={people} />}

      {people.length > 0 && <PeopleRow people={people} items={items} />}

      <GiftIdeas person={heroPerson} hero={hero} />

      <SetupCard />

      <NoticePanel open={noticesOpen} onClose={() => setNoticesOpen(false)} upcoming={items} />
    </div>
  );
}

const roundBtn = (bg: string, fg: string, bordered = false): CSSProperties => ({
  width: 44,
  height: 44,
  flexShrink: 0,
  borderRadius: "50%",
  background: bg,
  color: fg,
  border: bordered ? `1.5px solid ${C.line}` : "none",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  position: "relative",
  cursor: "pointer",
  padding: 0,
});

/* ---------- Hero: the next occasion ---------- */
function Hero({ item }: { item: UpcomingItem }) {
  const plans = usePlans();
  const isPerson = item.kind === "person" && Boolean(item.personId);
  const key = isPerson ? planKey(item.personId!, item.date) : "";
  const plan = key ? plans[key] : undefined;
  const s = status(item);
  const who = first(item.name);
  const occ = occasionOf(item.occasionSlug)?.shop.occasion;
  const today = item.days === 0;

  return (
    <section aria-labelledby="next-up" style={{ textAlign: "center", paddingTop: 14 }}>
      <div className="a-eye" style={{ fontSize: 11 }}>
        {today ? "Today" : "Next up"}
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
        <CountdownRing days={item.days} date={item.date} />
      </div>
      <h2
        id="next-up"
        className="a-dsp"
        style={{ fontSize: 33, color: C.plum, marginTop: 16, lineHeight: 1.08 }}
      >
        {isPerson ? (
          <Link to="/app/day/$personId" params={{ personId: item.personId! }} style={{ color: "inherit" }}>
            {today ? happyOf(item) : titleOf(item)}
          </Link>
        ) : today ? (
          happyOf(item)
        ) : (
          titleOf(item)
        )}
      </h2>
      <p style={{ margin: "8px 0 0", fontSize: 14, color: C.muted }}>
        {longDate(item.date)}
        {!plan && !item.sorted && !today && s.label === "Order today" ? (
          <strong style={{ color: C.oxblood, fontWeight: 700 }}> · Order today for delivery</strong>
        ) : null}
      </p>

      <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12, minHeight: 26, flexWrap: "wrap" }}>
        {plan === "message" && (
          <span className="a-pill" style={{ background: "#E3F0E9", color: C.forest }}>
            <IconCheck style={{ width: 14, height: 14, strokeWidth: 2.4, marginRight: 4 }} /> Message sent
          </span>
        )}
        {plan === "none" && (
          <span className="a-pill" style={{ background: "#F3EEE4", color: C.nero }}>
            No gift this time
            <button
              type="button"
              onClick={() => setPlan(key, null)}
              style={{ marginLeft: 8, border: 0, background: "none", font: "inherit", fontWeight: 700, color: C.plum, textDecoration: "underline", cursor: "pointer", padding: 0 }}
            >
              Undo
            </button>
          </span>
        )}
        {!plan && item.sorted && (
          <span className="a-pill" style={{ background: "#E3F0E9", color: C.forest }}>
            Gift sorted
          </span>
        )}
      </div>

      <div style={{ marginTop: 18, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
        {isPerson ? (
          today ? (
            <>
              <Link
                to="/app/greet/$personId"
                params={{ personId: item.personId! }}
                search={{ mode: "message" }}
                className="a-abtn"
                style={heroBtn}
              >
                <IconMessage /> Write {who} a message
              </Link>
              <Link to="/app/shop" search={{ for: item.personId! }} style={softLink}>
                Send a same-day gift instead
              </Link>
            </>
          ) : (
            <>
              <Link to="/app/shop" search={{ for: item.personId! }} className="a-abtn" style={heroBtn}>
                Choose a gift for {who}
              </Link>
              <Link
                to="/app/greet/$personId"
                params={{ personId: item.personId! }}
                search={{ mode: "message" }}
                style={softLink}
              >
                Write a message instead
              </Link>
            </>
          )
        ) : (
          <>
            <Link to="/app/shop" search={occ ? { occasion: occ } : {}} className="a-abtn" style={heroBtn}>
              See gift ideas
            </Link>
            <Link to="/app/vouchers" style={softLink}>
              Send a voucher instead
            </Link>
          </>
        )}
      </div>
    </section>
  );
}

const primaryBtn: CSSProperties = {
  width: "100%",
  background: C.plum,
  color: "#FFFFFF",
  borderRadius: 14,
  minHeight: 54,
  fontSize: 15,
  boxShadow: "0 12px 24px -14px rgba(57,36,63,.75)",
};
const heroBtn: CSSProperties = {
  display: "inline-flex",
  width: "auto",
  background: C.plum,
  color: "#FFFFFF",
  borderRadius: 999,
  minHeight: 44,
  padding: "0 26px",
  fontSize: 14.5,
  boxShadow: "0 10px 20px -14px rgba(57,36,63,.8)",
};
const softLink: CSSProperties = {
  fontSize: 13.5,
  color: C.muted,
  padding: "8px 12px",
  textDecoration: "underline",
  textUnderlineOffset: 3,
};

/** Time left until 00:00 Lagos time on the day (YYYY-MM-DD), ticking every second. Null once the day has begun. */
function useTimeLeft(date: string) {
  const target = Date.parse(`${date.slice(0, 10)}T00:00:00+01:00`);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const ms = target - now;
  if (!Number.isFinite(target) || ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

const two = (n: number) => String(n).padStart(2, "0");

/**
 * The countdown: the gold ring sweeps round and the number ticks down to the real count
 * each time Home opens, then a live hours : minutes : seconds clock runs underneath.
 * Under a day to go, the big number becomes hours. Reduced-motion settings get the final state straight away.
 */
function CountdownRing({ days: calDays, date }: { days: number; date: string }) {
  const left = useTimeLeft(date);
  const underADay = calDays > 0 && left !== null && left.d === 0;
  const underAnHour = underADay && left.h === 0;
  const days = calDays === 0 || !left ? calDays : underAnHour ? left.m : underADay ? left.h : left.d;
  const size = 184;
  const stroke = 6;
  const r = size / 2 - stroke;
  const circ = 2 * Math.PI * r;
  const target = Math.max(0.06, Math.min(1, 1 - days / 60));
  const start = days + Math.min(40, Math.max(9, Math.round(days * 0.6)));
  const [shown, setShown] = useState(days);
  const [frac, setFrac] = useState(target);
  const [settled, setSettled] = useState(true);

  useEffect(() => {
    if (reduceMotion()) {
      setShown(days);
      setFrac(target);
      setSettled(true);
      return;
    }
    setShown(start);
    setFrac(0);
    setSettled(false);
    const ms = 1150;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(start - (start - days) * e));
      setFrac(target * e);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setSettled(true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [days, start, target]);

  const label = calDays === 0 ? "It's today" : left ? `${left.d} days, ${left.h} hours, ${left.m} minutes to go` : `${days} days to go`;
  const unit = underAnHour ? (days === 1 ? "MINUTE TO GO" : "MINUTES TO GO") : underADay ? (days === 1 ? "HOUR TO GO" : "HOURS TO GO") : days === 1 ? "DAY TO GO" : "DAYS TO GO";
  const clock = left && calDays > 0
    ? underAnHour ? [[left.s, "SEC"]] : underADay ? [[left.m, "MIN"], [left.s, "SEC"]] : [[left.h, "HRS"], [left.m, "MIN"], [left.s, "SEC"]]
    : null;
  return (
    <div role="img" aria-label={label} style={{ position: "relative", width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="home-ring" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#D4A42F" />
            <stop offset=".5" stopColor="#F0CD67" />
            <stop offset="1" stopColor="#C9971F" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EFE8DA" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#home-ring)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circ * frac} ${circ}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <svg className="a-orbit" viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#FFFFFF" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${circ * 0.09} ${circ}`} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F0CD67" strokeWidth={stroke - 2} strokeLinecap="round" strokeDasharray={`${circ * 0.24} ${circ}`} strokeDashoffset={circ * 0.09} opacity=".5" />
      </svg>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: stroke + 7,
          borderRadius: "50%",
          background: C.plum,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: settled ? "0 18px 34px -18px rgba(57,36,63,.9)" : "none",
          transition: "box-shadow .5s ease",
        }}
      >
        {calDays === 0 ? (
          <span className="a-name" style={{ fontSize: 46, color: C.gold, lineHeight: 1 }}>
            Today
          </span>
        ) : (
          <span
            className="a-dsp"
            style={{
              fontSize: shown > 99 ? 52 : clock ? 64 : 78,
              lineHeight: 0.9,
              color: C.gold,
              fontVariantNumeric: "tabular-nums",
              transform: settled ? "scale(1)" : "scale(.97)",
              transition: "transform .35s cubic-bezier(.3,1.6,.5,1)",
            }}
          >
            {shown}
          </span>
        )}
        <span style={{ fontSize: 10, letterSpacing: ".24em", color: "#F4EFE5", marginTop: 6, fontWeight: 600 }}>
          {calDays === 0 ? "CELEBRATE" : unit}
        </span>
        {clock && (
          <span
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 4,
              marginTop: 10,
              paddingTop: 9,
              borderTop: "1px solid rgba(231,185,59,.35)",
              opacity: settled ? 1 : 0,
              transition: "opacity .4s ease",
            }}
          >
            {clock.map(([n, u], i) => (
              <span key={u} style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
                {i > 0 && <span style={{ color: "rgba(244,239,229,.45)", fontSize: 15, lineHeight: "18px" }}>:</span>}
                <span style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 24 }}>
                  <span style={{ fontSize: 16, lineHeight: "18px", color: "#F4EFE5", fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>
                    {two(n as number)}
                  </span>
                  <span style={{ fontSize: 7.5, letterSpacing: ".16em", color: C.gold, marginTop: 2 }}>{u}</span>
                </span>
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

/* ---------- Coming up: grouped ---------- */
function ComingUp({ items, people }: { items: UpcomingItem[]; people: Person[] }) {
  const moments = useMoments();
  const isFollowed = (i: UpcomingItem) =>
    Boolean(i.occasionSlug && (i.occasionSlug.startsWith("mine-") || moments.includes(i.occasionSlug)));

  // Your people: one row per person, with each of their upcoming dates.
  const byPerson = new Map<string, UpcomingItem[]>();
  for (const i of items) {
    if (i.kind !== "person" || !i.personId) continue;
    byPerson.set(i.personId, [...(byPerson.get(i.personId) ?? []), i]);
  }
  const personRows = [...byPerson.entries()]
    .map(([id, list]) => ({ person: people.find((p) => p.id === id), list }))
    .filter((r): r is { person: Person; list: UpcomingItem[] } => Boolean(r.person))
    .sort((a, b) => a.list[0]!.date.localeCompare(b.list[0]!.date));

  const festivals = items.filter((i) => i.kind !== "person");
  const follow = festivals.filter(isFollowed);
  const other = festivals.filter((i) => !isFollowed(i));
  const otherLabel = follow.length ? "Other events" : "Events and holidays";

  return (
    <section style={{ marginTop: 24 }}>
      {personRows.length > 0 && (
        <Group label="People" count={personRows.length} more={personRows.length - 4}>
          {personRows.slice(0, 4).map(({ person, list }) => (
            <PersonRow key={person.id} person={person} list={list} />
          ))}
        </Group>
      )}
      {follow.length > 0 && (
        <Group label="Events you follow" count={follow.length} more={follow.length - 3}>
          {follow.slice(0, 3).map((i) => (
            <EventRow key={i.key} i={i} />
          ))}
        </Group>
      )}
      {other.length > 0 && (
        <Group label={otherLabel} count={other.length} more={other.length - 3}>
          {other.slice(0, 3).map((i) => (
            <EventRow key={i.key} i={i} />
          ))}
        </Group>
      )}
    </section>
  );
}

function Group({ label, count, more, children }: { label: string; count: number; more: number; children: ReactNode }) {
  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 2px" }}>
        <span className="a-eye" style={{ fontSize: 11 }}>
          {label}
        </span>
        <span style={{ fontSize: 11, fontWeight: 700, color: C.muted, background: "#F3EEE4", borderRadius: 999, padding: "1px 7px" }}>
          {count}
        </span>
      </div>
      <div
        style={{
          marginTop: 8,
          background: "#FFFFFF",
          border: `1.5px solid ${C.line}`,
          borderRadius: 20,
          overflow: "hidden",
        }}
      >
        {children}
        {more > 0 && (
          <Link
            to="/app/calendar"
            style={{ display: "block", padding: "12px 16px", fontSize: 13, fontWeight: 600, color: C.plum, borderTop: `1px solid ${C.line}` }}
          >
            {more} more in your calendar
          </Link>
        )}
      </div>
    </div>
  );
}

const rowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 14,
  padding: "13px 14px 13px 14px",
  borderTop: `1px solid ${C.line}`,
  marginTop: -1,
  color: C.nero,
};

function PersonRow({ person, list }: { person: Person; list: UpcomingItem[] }) {
  const soon = list[0]!;
  const s = status(soon);
  return (
    <Link to="/app/day/$personId" params={{ personId: person.id }} style={rowStyle}>
      <Avatar person={person} size={44} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block", fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" }}>{person.name}</strong>
        {list.slice(0, 2).map((i) => (
          <span key={i.key} style={{ display: "block", fontSize: 13, color: C.muted, marginTop: 2 }}>
            {i.title.charAt(0).toUpperCase() + i.title.slice(1)} · <span style={{ whiteSpace: "nowrap" }}>{shortDate(i.date)}</span>
          </span>
        ))}
      </span>
      <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flexShrink: 0 }}>
        {s.label === "Order today" && !soon.sorted ? (
          <span className="a-pill" style={{ background: C.oxblood, color: "#FFFFFF", minHeight: 22, fontSize: 11 }}>
            Order today
          </span>
        ) : (
          <span style={{ fontSize: 12, fontWeight: 600, color: soon.days <= 7 ? C.oxblood : C.muted }}>{relDays(soon.days)}</span>
        )}
      </span>
      <IconChevron />
    </Link>
  );
}

function EventRow({ i }: { i: UpcomingItem }) {
  const tag = tagOf(i);
  return (
    <Link to="/app/occasion/$slug" params={{ slug: i.occasionSlug ?? "" }} style={rowStyle}>
      <DateTile iso={i.date} tone={toneOf(i)} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block", fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" }}>{i.name}</strong>
        <span style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
          {tag && (
            <span style={{ fontSize: 11, fontWeight: 600, color: toneOf(i), background: "#F6F2EA", borderRadius: 6, padding: "1px 6px" }}>
              {tag}
            </span>
          )}
          <span style={{ fontSize: 13, color: detailOf(i) === "Order today" ? C.oxblood : C.muted, fontWeight: detailOf(i) === "Order today" ? 600 : 400 }}>
            {detailOf(i)}
          </span>
        </span>
      </span>
      <IconChevron />
    </Link>
  );
}

function DateTile({ iso, tone }: { iso: string; tone: string }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: 46,
        height: 50,
        flexShrink: 0,
        borderRadius: 12,
        background: tone,
        color: "#FFFFFF",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        lineHeight: 1,
      }}
    >
      <span style={{ fontSize: 10, letterSpacing: ".12em", fontWeight: 700, opacity: 0.85 }}>{MON[Number(iso.slice(5, 7)) - 1]}</span>
      <span className="a-dsp" style={{ fontSize: 22, marginTop: 3 }}>
        {Number(iso.slice(8, 10))}
      </span>
    </span>
  );
}

function Avatar({ person, size }: { person: Person; size: number }) {
  return <PersonFace person={person} size={size} />;
}

/* ---------- Your people: avatars with names ---------- */
function PeopleRow({ people, items }: { people: Person[]; items: UpcomingItem[] }) {
  const rows = people
    .map((p) => ({ p, next: items.find((i) => i.personId === p.id) }))
    .sort((a, b) => (a.next?.date ?? "9999").localeCompare(b.next?.date ?? "9999"))
    .slice(0, 12);
  return (
    <section style={{ marginTop: 40 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <h2 className="a-dsp" style={{ fontSize: 26, color: C.plum }}>
          Your people
        </h2>
        <Link to="/app/people" style={{ fontSize: 13, fontWeight: 600, color: C.plum }}>
          See all
        </Link>
      </div>
      <div style={{ overflowX: "auto", scrollbarWidth: "none", margin: "14px -20px 0", padding: "4px 20px 6px" }}>
        <div style={{ display: "flex", gap: 14, width: "max-content", margin: "0 auto" }}>
          {rows.map(({ p, next }) => {
            const soon = next !== undefined && next.days <= 14;
            return (
              <Link
                key={p.id}
                to="/app/people/$personId"
                params={{ personId: p.id }}
                aria-label={next ? `${p.name}, ${next.title} ${relDays(next.days).toLowerCase()}` : p.name}
                style={{ width: 62, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}
              >
                <span style={{ position: "relative" }}>
                  <span
                    style={{
                      display: "block",
                      borderRadius: "50%",
                      padding: 2.5,
                      background: soon ? "conic-gradient(#D4A42F,#F0CD67,#D4A42F)" : "transparent",
                    }}
                  >
                    <span style={{ display: "block", borderRadius: "50%", padding: 2, background: "#FFFFFF" }}>
                      <Avatar person={p} size={50} />
                    </span>
                  </span>
                </span>
                <span style={{ fontSize: 12, fontWeight: 600, color: C.nero, maxWidth: 62, textAlign: "center", lineHeight: 1.2 }}>
                  {first(p.name)}
                </span>
              </Link>
            );
          })}
          <Link
            to="/app/people/new"
            aria-label="Add someone"
            style={{ width: 62, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}
          >
            <span
              style={{
                width: 55,
                height: 55,
                margin: 2,
                borderRadius: "50%",
                border: `1.5px dashed ${C.muted}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: C.plum,
              }}
            >
              <IconPlus style={{ width: 20, height: 20 }} />
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>Add</span>
          </Link>
        </div>
      </div>
      <p style={{ margin: "6px 0 0", fontSize: 12, color: C.muted, textAlign: "center" }}>
        A gold ring means their day is within two weeks.
      </p>
    </section>
  );
}

/* ---------- Gift ideas: small cards, honest about budget ---------- */
const RELATION_LABEL: Record<string, string> = {
  Partner: "For your partner",
  Parent: "For parents",
  Sibling: "For siblings",
  Child: "For children",
  Friend: "For friends",
  Colleague: "For colleagues",
  Client: "For clients",
};
const RELATION_TAGS: Record<string, string[]> = {
  Partner: ["her", "him", "couples"],
  Parent: ["her", "him"],
  Sibling: ["her", "him"],
  Child: ["children"],
  Friend: ["her", "him"],
  Colleague: ["colleagues"],
  Client: ["colleagues"],
};
const ALCOHOL = /wine|champagne|spirit|whisky|gin|prosecco|malt/i;

interface Idea {
  p: ShopProduct;
  reason: string;
}

function ideasFor(person: Person | undefined, hero: UpcomingItem | undefined) {
  let pool = PRODUCTS.filter((x) => x.inStock && x.category !== "gift-cards" && x.category !== "packaging");
  if (!person) {
    const occ = occasionOf(hero?.occasionSlug)?.shop.occasion;
    const fit = occ ? pool.filter((x) => x.occasions.includes(occ)) : [];
    const list = (fit.length ? fit : pool).sort((a, b) => a.featured - b.featured).slice(0, 10);
    const occName = hero && hero.kind !== "person" ? hero.name : "";
    return {
      ideas: list.map<Idea>((p) => ({
        p,
        reason: p.badges.includes("Bestseller") ? "Bestseller" : fit.length && occName ? `For ${occName}` : "",
      })),
      budget: 0,
      overBudget: false,
    };
  }
  const work = person.relationship === "Colleague" || person.relationship === "Client";
  if (!work) pool = pool.filter((x) => x.category !== "corporate-gifts");
  if (person.notes.noAlcohol) pool = pool.filter((x) => !x.inside.some((i) => ALCOHOL.test(i)) && !ALCOHOL.test(x.name));
  const likes = person.notes.likes
    .toLowerCase()
    .split(/[,\s]+/)
    .filter((w) => w.length > 2);
  const tags = RELATION_TAGS[person.relationship] ?? [];
  const likeOf = (x: ShopProduct) =>
    likes.find((l) => `${x.name} ${x.line} ${x.inside.join(" ")}`.toLowerCase().includes(l));
  const score = (x: ShopProduct) =>
    (likeOf(x) ? 3 : 0) + (x.recipients.some((r) => tags.includes(r)) ? 2 : 0) + (x.badges.includes("Bestseller") ? 1 : 0);
  const budget = person.notes.budget || 0;
  const within = budget ? pool.filter((x) => x.price <= budget) : pool;
  const overBudget = budget > 0 && within.length === 0;
  const list = overBudget
    ? [...pool].sort((a, b) => a.price - b.price)
    : [...within].sort((a, b) => score(b) - score(a) || a.featured - b.featured);
  const rel = RELATION_LABEL[person.relationship] ?? "";
  return {
    ideas: list.slice(0, 10).map<Idea>((p) => {
      const like = likeOf(p);
      return {
        p,
        reason: like
          ? `They like ${like}`
          : p.badges.includes("Bestseller")
            ? "Bestseller"
            : budget && p.price <= budget
              ? "In budget"
              : p.recipients.some((r) => tags.includes(r))
                ? rel
                : "",
      };
    }),
    budget,
    overBudget,
  };
}

function GiftIdeas({ person, hero }: { person: Person | undefined; hero: UpcomingItem | undefined }) {
  const { ideas, budget, overBudget } = useMemo(() => ideasFor(person, hero), [person, hero]);
  if (!ideas.length) return null;
  const who = person ? first(person.name) : "";
  const shopSearch = person ? { for: person.id } : {};
  return (
    <section style={{ marginTop: 40, textAlign: "center" }}>
      <h2 className="a-dsp" style={{ fontSize: 26, color: C.plum }}>
        {who ? (
          <>
            Gift ideas for <span className="a-name" style={{ color: C.goldText }}>{who}</span>
          </>
        ) : (
          "Gift ideas"
        )}
      </h2>
      <p style={{ margin: "6px auto 0", fontSize: 13, color: C.muted, maxWidth: 320, lineHeight: 1.5 }}>
        {overBudget
          ? `Nothing in the boxes fits ${formatNaira(budget)} yet. A gift card does, or see the closest boxes.`
          : budget
            ? `Within ${who}'s ${formatNaira(budget)} budget.`
            : who
              ? `Picked from what you've told us about ${who}.`
              : "From the shop."}
      </p>
      <div
        role="list"
        style={{
          display: "flex",
          gap: 12,
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          scrollPadding: "0 20px",
          scrollbarWidth: "none",
          margin: "16px -20px 0",
          padding: "2px 20px 8px",
          textAlign: "left",
        }}
      >
        {overBudget && person && (
          <Link role="listitem" to="/app/vouchers" search={{ for: person.id }} style={ideaCard}>
            <span style={{ ...ideaTile, background: C.plum, borderColor: C.plum, color: C.gold, flexDirection: "column", gap: 6 }}>
              <IconGift style={{ width: 30, height: 30 }} />
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".14em", color: "#F4EFE5" }}>GIFT CARD</span>
            </span>
            <Reason text="Fits the budget" strong />
            <span className="a-dsp" style={ideaName}>
              BBD Gift Card
            </span>
            <span style={ideaPrice}>From {formatNaira(25000)}</span>
          </Link>
        )}
        {ideas.map(({ p, reason }) => (
          <Link role="listitem" key={p.id} to="/app/shop/$slug" params={{ slug: p.slug }} search={shopSearch} style={ideaCard}>
            <span style={ideaTile}>
              {p.images[0] && (
                <img src={p.images[0]} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
              )}
            </span>
            <Reason text={reason} />
            <span className="a-dsp" style={ideaName}>
              {p.name}
            </span>
            <span style={ideaPrice}>{formatNaira(p.price)}</span>
          </Link>
        ))}
        <Link role="listitem" to="/app/shop" search={shopSearch} style={ideaCard}>
          <span style={{ ...ideaTile, borderStyle: "dashed", color: C.plum, flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 22, lineHeight: 1 }}>→</span>
            <span style={{ fontSize: 12, fontWeight: 700 }}>See all</span>
          </span>
        </Link>
      </div>
    </section>
  );
}

function Reason({ text, strong }: { text: string; strong?: boolean }) {
  return (
    <span
      style={{
        alignSelf: "flex-start",
        visibility: text ? "visible" : "hidden",
        fontSize: 10.5,
        fontWeight: 700,
        letterSpacing: ".02em",
        color: strong ? C.nero : C.goldText,
        background: strong ? C.gold : "#F7EDD0",
        borderRadius: 6,
        padding: "2px 6px",
        maxWidth: "100%",
        lineHeight: 1.4,
      }}
    >
      {text || "·"}
    </span>
  );
}

const ideaCard: CSSProperties = {
  flex: "0 0 112px",
  width: 112,
  scrollSnapAlign: "start",
  display: "flex",
  flexDirection: "column",
  gap: 6,
  color: C.nero,
};
const ideaTile: CSSProperties = {
  width: 112,
  height: 112,
  borderRadius: 18,
  background: "#FFFFFF",
  border: `1.5px solid ${C.line}`,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 12,
  boxSizing: "border-box",
  overflow: "hidden",
};
const ideaName: CSSProperties = {
  fontSize: 15,
  lineHeight: 1.1,
  color: C.plum,
  overflowWrap: "anywhere",
};
const ideaPrice: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: C.muted,
  fontVariantNumeric: "tabular-nums",
};

/* ---------- Set-up checklist: only what's left to do ---------- */
function SetupCard() {
  const platform = usePlatform();
  const setup = useSetup();
  const [help, setHelp] = useState(false);
  const [perm, setPerm] = useState<"unsupported" | NotificationPermission>("default");
  useEffect(() => {
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);

  const notifyDone = perm === "granted" || setup.done.includes("notify");
  const installDone = platform === "installed" || setup.done.includes("install");
  const inviteDone = setup.done.includes("invite");
  const doneCount = [notifyDone, installDone, inviteDone].filter(Boolean).length;
  if (setup.hidden) return null;

  if (doneCount === 3) {
    return (
      <section
        style={{
          marginTop: 36,
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "14px 16px",
          borderRadius: 18,
          background: "#F3F8F5",
          border: "1.5px solid #CFE3D8",
        }}
      >
        <span style={{ width: 30, height: 30, borderRadius: "50%", background: C.forest, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <IconCheck style={{ width: 16, height: 16, strokeWidth: 2.4 }} />
        </span>
        <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>You&rsquo;re all set up.</span>
        <button type="button" onClick={hideSetup} style={textBtn}>
          Hide
        </button>
      </section>
    );
  }

  const ask = () => {
    if (perm === "unsupported") return setHelp((h) => !h);
    if (perm === "default")
      void enablePush().then((r) => {
        setPerm(typeof Notification !== "undefined" ? Notification.permission : "denied");
        if (r === "granted") markTodoDone("notify");
        else if (r === "error") toast.error("We couldn't switch reminders on. Please try again in a moment.");
      });
  };
  const install = () => {
    if (canInstall())
      void promptInstall().then((ok) => {
        if (ok) markTodoDone("install");
      });
    else setHelp((h) => !h);
  };

  const left: { id: string; title: string; sub: string; onTap?: () => void; to?: "/app/invite" }[] = [];
  if (!notifyDone)
    left.push({
      id: "notify",
      title: "Turn on notifications",
      sub:
        perm === "unsupported"
          ? "On iPhone, add the app to your home screen first"
          : perm === "denied"
            ? "Blocked. Allow notifications in your browser settings"
            : "So reminders can reach this phone",
      ...(perm === "denied" ? {} : { onTap: ask }),
    });
  if (!installDone)
    left.push({ id: "install", title: "Install the app", sub: "Opens like an app, one tap from your home screen", onTap: install });
  if (!inviteDone)
    left.push({ id: "invite", title: "Invite your friends", sub: "So they remember your dates too", to: "/app/invite" });

  const done = [notifyDone && "Notifications", installDone && "Installed", inviteDone && "Friends invited"].filter(Boolean);

  return (
    <section
      aria-labelledby="setup-title"
      style={{ marginTop: 40, background: "#FFFFFF", border: `1.5px solid ${C.line}`, borderRadius: 22, padding: "16px 16px 6px" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div id="setup-title" role="heading" aria-level={2} className="a-eye" style={{ fontSize: 11, flex: 1 }}>
          Get set up · {doneCount} of 3
        </div>
        <button type="button" onClick={hideSetup} style={textBtn}>
          Hide
        </button>
      </div>
      <div aria-hidden="true" style={{ display: "flex", gap: 5, marginTop: 10 }}>
        {[0, 1, 2].map((n) => (
          <span key={n} style={{ flex: 1, height: 5, borderRadius: 3, background: n < doneCount ? C.gold : "#EFE8DA" }} />
        ))}
      </div>
      <div style={{ marginTop: 6 }}>
        {left.map((r) => {
          const inner = (
            <>
              <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: "50%", border: `1.5px solid ${C.muted}`, flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                <strong style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{r.title}</strong>
                <span style={{ fontSize: 13, color: C.muted }}>{r.sub}</span>
              </span>
              {(r.onTap || r.to) && <IconChevron />}
            </>
          );
          return r.to ? (
            <Link key={r.id} to={r.to} style={setupRow}>
              {inner}
            </Link>
          ) : (
            <button key={r.id} type="button" onClick={r.onTap} disabled={!r.onTap} style={{ ...setupRow, cursor: r.onTap ? "pointer" : "default" }}>
              {inner}
            </button>
          );
        })}
        {help && platform !== "installed" && (
          <div style={{ padding: "4px 0 12px" }}>
            <InstallHelp />
          </div>
        )}
        {done.length > 0 && (
          <p style={{ margin: 0, padding: "10px 0 10px", borderTop: `1px solid ${C.line}`, fontSize: 12, color: C.muted, display: "flex", alignItems: "center", gap: 6 }}>
            <IconCheck style={{ width: 14, height: 14, strokeWidth: 2.4, color: C.forest }} /> Done: {done.join(", ")}
          </p>
        )}
      </div>
    </section>
  );
}

const setupRow: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 14,
  width: "100%",
  padding: "13px 0",
  borderTop: `1px solid ${C.line}`,
  borderLeft: 0,
  borderRight: 0,
  borderBottom: 0,
  background: "none",
  color: C.nero,
  font: "inherit",
};
const textBtn: CSSProperties = {
  border: 0,
  background: "none",
  font: "inherit",
  fontSize: 13,
  fontWeight: 600,
  color: C.muted,
  cursor: "pointer",
  padding: "6px 4px",
};

/* ---------- No dates yet ---------- */
function FirstDate() {
  return (
    <section style={{ textAlign: "center", padding: "40px 8px 8px" }}>
      <img src="/brand/bow-gold.svg" alt="" style={{ width: 92, height: "auto" }} />
      <h2 className="a-dsp" style={{ fontSize: 30, color: C.plum, marginTop: 16 }}>
        Who should we never let you forget?
      </h2>
      <p style={{ margin: "8px 0 0", fontSize: 14, color: C.muted }}>Add a birthday or anniversary. We&rsquo;ll count down to it.</p>
      <Link to="/app/people/new" className="a-abtn a-lg" style={{ ...primaryBtn, marginTop: 20 }}>
        Add a date
      </Link>
      <Link to="/app/calendar" style={{ display: "inline-block", marginTop: 14, fontSize: 14, fontWeight: 600, color: C.plum }}>
        Or browse the calendar
      </Link>
    </section>
  );
}

/* ---------- Link to "My gifting plan": every date in one view ---------- */
function PlanCard({ items }: { items: UpcomingItem[] }) {
  const plans = usePlans();
  const mine = items.filter((i) => i.kind === "person");
  // Same rule as the plan page: a booked gift, "message only" or "no gift this time" all count as decided.
  const todo = mine.filter((i) => !i.sorted && !(i.personId && plans[planKey(i.personId, i.date)])).length;
  return (
    <Link
      to="/app/plan"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        marginTop: 22,
        padding: "14px 16px",
        borderRadius: 20,
        background: C.plum,
        color: "#FFFFFF",
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 42, height: 42, borderRadius: 12, background: "rgba(255,255,255,.1)", display: "flex", alignItems: "center", justifyContent: "center", color: C.gold, flexShrink: 0 }}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4M7.5 14h3M7.5 17h6" />
        </svg>
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block", fontSize: 15 }}>My gifting plan</strong>
        <span style={{ fontSize: 12.5, color: "rgba(255,255,255,.78)" }}>
          {mine.length
            ? `${mine.length} ${mine.length === 1 ? "date" : "dates"} ahead${todo ? ` · ${todo} need a gift` : " · all sorted"}`
            : "Every celebration, month by month"}
        </span>
      </span>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke={C.gold} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </Link>
  );
}
