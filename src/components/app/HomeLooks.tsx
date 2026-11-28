import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { OCCASIONS } from "@/data/occasions";
import { PRODUCTS } from "@/data/products";
import { giftIdeas, todayIso } from "@/services/calendar";
import { createStore } from "@/lib/store";
import { formatNaira } from "@/lib/format";
import type { Person } from "@/types/calendar";
import type { ShopProduct } from "@/types/shop";
import {
  C,
  IconBell,
  IconCheck,
  IconPlus,
  InstallHelp,
  PAGE_BG,
  Ring,
  canInstall,
  promptInstall,
  usePlatform,
  greeting,
  celebrationLine,
  longDate,
  shortDate,
  status,
  whenText,
  type UpcomingItem,
} from "@/components/app/kit";
import { NoticePanel, syncNotices, useUnreadCount } from "@/components/app/Notifications";
import { useMoments } from "@/hooks/use-calendar";

/**
 * Two alternative Home designs, for choosing between.
 * A, "Countdown": ivory, editorial, one big number and a quiet timeline.
 */

interface LookProps {
  name: string;
  items: UpcomingItem[];
  people: Person[];
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shopOcc = (slug?: string) =>
  slug ? OCCASIONS.find((o) => o.slug === slug)?.shop.occasion : undefined;
const first = (n: string) => n.trim().split(/\s+/)[0] ?? "";
const initialsOf = (n: string) =>
  n
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
const titleOf = (i: UpcomingItem) =>
  i.kind === "person" ? `${first(i.name)}'s ${i.title}` : i.name;
/** The day itself: "Happy 2nd birthday, Ayomikun" or "Happy Christmas Day". */
const happyOf = (i: UpcomingItem) =>
  i.kind === "person" ? `${celebrationLine(i.title)}, ${first(i.name)}` : celebrationLine(i.name);
const detailOf = (i: UpcomingItem) => {
  if (i.tbc) return "Date to be confirmed";
  if (status(i).label === "Order today") return "Order today";
  if (i.orderBy && i.orderBy >= todayIso()) return `Order by ${shortDate(i.orderBy)}`;
  if (i.publicHoliday) return "Public holiday";
  return whenText(i.days);
};

function ItemLink({
  i,
  style,
  children,
}: {
  i: UpcomingItem;
  style: CSSProperties;
  children: ReactNode;
}) {
  if (i.kind === "person" && i.personId)
    return (
      <Link to="/app/people/$personId" params={{ personId: i.personId }} style={style}>
        {children}
      </Link>
    );
  return (
    <Link to="/app/occasion/$slug" params={{ slug: i.occasionSlug ?? "" }} style={style}>
      {children}
    </Link>
  );
}

function GiftButtons({ i, dark }: { i: UpcomingItem; dark?: boolean }) {
  const occ = shopOcc(i.occasionSlug);
  return (
    <>
      <Link
        to="/app/shop"
        search={i.personId ? { for: i.personId } : occ ? { occasion: occ } : {}}
        className="a-abtn"
        style={{
          background: dark ? C.gold : C.plum,
          color: dark ? C.nero : "#FFFFFF",
          flex: 1,
        }}
      >
        {i.kind === "person" ? "Choose a gift" : "See gift ideas"}
      </Link>
      <Link
        to="/app/vouchers"
        search={i.personId ? { for: i.personId } : {}}
        className="a-abtn"
        style={{
          flex: 1,
          background: "transparent",
          color: dark ? "#FFFFFF" : C.plum,
          border: `1.5px solid ${dark ? "rgba(255,255,255,.28)" : C.line}`,
        }}
      >
        Send a voucher
      </Link>
    </>
  );
}

/** Counts from 0 up to the target when the screen loads (skipped when reduced motion is on). */
function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setV(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Group upcoming items: your people, events you follow, and everything else. */
function groupsOf(items: UpcomingItem[], moments: string[]): [string, UpcomingItem[]][] {
  const isFollowed = (i: UpcomingItem) =>
    i.publicHoliday ||
    !moments.length ||
    (i.occasionSlug !== undefined && (i.occasionSlug.startsWith("mine-") || moments.includes(i.occasionSlug)));
  const mine = items.filter((i) => i.kind === "person");
  const follow = items.filter((i) => i.kind !== "person" && isFollowed(i));
  const other = items.filter((i) => i.kind !== "person" && !isFollowed(i));
  return [
    ["Your people", mine],
    ["Events you follow", follow],
    ["Other events", other],
  ].filter(([, rows]) => (rows as UpcomingItem[]).length > 0) as [string, UpcomingItem[]][];
}

/** Brand box colours: people in plum, public holidays in forest, other occasions in oxblood. */
const tone = (i: UpcomingItem) =>
  i.kind === "person" ? C.plum : i.publicHoliday ? C.forest : C.oxblood;
const AVATAR = [C.plum, C.forest, C.oxblood, C.navy, C.gold];

/* ================= A. Countdown ================= */
export function LookCountdown({ name, items, people }: LookProps) {
  const hero = items.find((i) => i.kind === "person") ?? items[0];
  const after = items.filter((i) => i !== hero).slice(0, 12);
  const moments = useMoments();
  const shownDays = useCountUp(hero?.days ?? 0);
  const peopleRow = people
    .map((p) => ({ p, next: items.find((i) => i.personId === p.id) }))
    .sort((a, b) => (a.next?.date ?? "9999").localeCompare(b.next?.date ?? "9999"))
    .slice(0, 8);
  const heroPerson = hero?.personId ? people.find((p) => p.id === hero.personId) : undefined;
  const general = PRODUCTS.filter((x) => x.inStock && x.category !== "gift-cards");
  const personal = heroPerson ? giftIdeas(heroPerson, 12) : [];
  const ideas = [...personal, ...general.filter((x) => !personal.includes(x))].slice(0, 12);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const unread = useUnreadCount();
  const itemsSig = items.map((i) => `${i.key}:${i.days}`).join("|");
  useEffect(() => {
    syncNotices(items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsSig]);
  return (
    <div style={{ padding: "0 22px 32px", background: PAGE_BG, minHeight: "100dvh" }}>
      <div
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          margin: "0 -22px",
          padding: "calc(env(safe-area-inset-top,0px) + 12px) 22px 12px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          background: PAGE_BG,
          borderBottom: `1px solid ${C.line}`,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, color: C.muted }}>
            {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
          </div>
          <p style={{ margin: "2px 0 0", fontSize: 16, color: C.nero, whiteSpace: "nowrap" }}>
            {greeting()},{" "}
            <span className="a-name" style={{ color: C.goldText, fontSize: 22, verticalAlign: "-2px" }}>
              {first(name)}
            </span>
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
            onClick={() => setNoticesOpen(true)}
            style={{
              width: 42,
              height: 42,
              borderRadius: "50%",
              background: "#FFFFFF",
              border: `1.5px solid ${C.line}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: C.plum,
              position: "relative",
              cursor: "pointer",
              padding: 0,
            }}
          >
            <IconBell style={{ width: 20, height: 20 }} />
            {unread > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: -3,
                  right: -3,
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
                  border: `2px solid ${PAGE_BG}`,
                }}
              >
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
          <Link
            to="/app/account"
            aria-label="Profile"
            style={{
              width: 42,
              height: 42,
              borderRadius: "50%",
              background: C.plum,
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            {initialsOf(name) || "B"}
          </Link>
        </div>
      </div>


      {hero ? (
        <section style={{ textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 18 }}>
            <Ring size={220} days={hero.days}>
              <span
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  background: C.plum,
                  borderRadius: "50%",
                  boxShadow: "0 0 0 5px #FFFFFF",
                }}
              >
                {hero.days === 0 ? (
                  <span
                    className="a-name"
                    style={{ fontSize: 54, lineHeight: 1, color: C.gold, marginTop: 6 }}
                  >
                    Today
                  </span>
                ) : (
                  <span
                    className="a-dsp"
                    style={{ fontSize: hero.days > 99 ? 72 : 96, lineHeight: 0.9, color: C.gold }}
                  >
                    {shownDays}
                  </span>
                )}
                <span
                  style={{
                    fontSize: 12,
                    letterSpacing: ".24em",
                    color: C.ivory,
                    marginTop: 8,
                    fontWeight: 600,
                  }}
                >
                  {hero.days === 0 ? "IT'S THE DAY" : hero.days === 1 ? "DAY" : "DAYS"}
                </span>
              </span>
            </Ring>
          </div>
          <div style={{ fontSize: 12, letterSpacing: ".24em", color: C.muted, marginTop: 22 }}>
            {hero.days === 0 ? "CELEBRATE" : "UNTIL"}
          </div>
          <h1
            className="a-dsp"
            style={{ fontSize: 34, color: C.plum, marginTop: 6, lineHeight: 1.08 }}
          >
            {hero.days === 0 ? happyOf(hero) : titleOf(hero)}
          </h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: C.muted }}>
            {longDate(hero.date)}
            {hero.orderBy && !hero.sorted && hero.orderBy >= todayIso()
              ? ` · order by ${shortDate(hero.orderBy)}`
              : ""}
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
            <GiftButtons i={hero} />
          </div>
          {hero.personId && (
            <Link
              to="/app/greet/$personId"
              params={{ personId: hero.personId }}
              style={{ display: "inline-block", marginTop: 14, fontSize: 14, fontWeight: 600, color: C.plum, textDecoration: "underline" }}
            >
              Send a message, or no gift
            </Link>
          )}
        </section>
      ) : (
        <EmptyNote />
      )}

      {after.length > 0 && (
        <section style={{ marginTop: 40 }}>
          <div className="a-eye" style={{ textAlign: "center" }}>
            After that
          </div>
          <div style={{ position: "relative", marginTop: 18, paddingLeft: 26 }}>
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 6,
                top: 8,
                bottom: 8,
                width: 1.5,
                background: C.line,
              }}
            />
            {groupsOf(after, moments).map(([label, rows]) => (
            <div key={label}>
              {label && (
                <div className="a-eye" style={{ margin: "14px 0 2px 0", paddingLeft: 0 }}>
                  {label}
                </div>
              )}
              {rows.map((i) => (
              <ItemLink
                key={i.key}
                i={i}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 14,
                  padding: "12px 0",
                  position: "relative",
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: -25,
                    top: 19,
                    width: 11,
                    height: 11,
                    borderRadius: "50%",
                    background: tone(i),
                    boxShadow: `0 0 0 3px ${C.ivory}`,
                  }}
                />
                <span
                  style={{
                    flexShrink: 0,
                    fontSize: 11,
                    letterSpacing: ".12em",
                    color: "#FFFFFF",
                    background: tone(i),
                    borderRadius: 999,
                    padding: "4px 9px",
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    width: 74,
                    boxSizing: "border-box",
                    textAlign: "center",
                  }}
                >
                  {Number(i.date.slice(8, 10))} {MON[Number(i.date.slice(5, 7)) - 1]!.toUpperCase()}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span
                    className="a-dsp"
                    style={{ display: "block", fontSize: 21, color: C.plum, lineHeight: 1.15 }}
                  >
                    {titleOf(i)}
                  </span>
                  <span style={{ fontSize: 13, color: C.muted }}>{detailOf(i)}</span>
                </span>
              </ItemLink>
              ))}
            </div>
            ))}
          </div>
          <div style={{ textAlign: "center", marginTop: 8 }}>
            <Link to="/app/calendar" style={{ fontSize: 14, fontWeight: 600, color: C.plum }}>
              See the full calendar
            </Link>
          </div>
        </section>
      )}

      {peopleRow.length > 0 && (
        <section style={{ marginTop: 40, textAlign: "center" }}>
          <div className="a-eye">Your people</div>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              flexWrap: "wrap",
              gap: 10,
              marginTop: 16,
            }}
          >
            {peopleRow.map(({ p }, n) => (
              <Link
                key={p.id}
                to="/app/people/$personId"
                params={{ personId: p.id }}
                aria-label={p.name}
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  background: AVATAR[n % AVATAR.length],
                  color: AVATAR[n % AVATAR.length] === C.gold ? C.nero : "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: "'EB Garamond',Georgia,serif",
                  fontSize: 20,
                  overflow: "hidden",
                }}
              >
                {p.photo ? (
                  <img
                    src={p.photo}
                    alt=""
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  p.name.slice(0, 1).toUpperCase()
                )}
              </Link>
            ))}
            <Link
              to="/app/people/new"
              aria-label="Add someone"
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                border: `1.5px dashed ${C.muted}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: C.plum,
              }}
            >
              <IconPlus style={{ width: 18, height: 18 }} />
            </Link>
          </div>
        </section>
      )}

      <GiftCarousel first={heroPerson ? first(heroPerson.name) : ""} ideas={ideas} personId={heroPerson?.id} />

      <ToDoCard />

      <NoticePanel open={noticesOpen} onClose={() => setNoticesOpen(false)} upcoming={items} />
    </div>
  );
}

/* ----- Gift ideas: small, zoomed-out cards that scroll sideways ----- */
function GiftCarousel({
  first: who,
  ideas,
  personId,
}: {
  first: string;
  ideas: ShopProduct[];
  personId?: string | undefined;
}) {
  if (ideas.length === 0) return null;
  return (
    <section style={{ marginTop: 40, textAlign: "center" }}>
      <div className="a-eye">{who ? `Gift ideas for ${who}` : "Gift ideas"}</div>
      <div
        style={{
          display: "flex",
          gap: 10,
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          scrollPadding: "0 22px",
          scrollbarWidth: "none",
          margin: "16px -22px 0",
          padding: "4px 22px 10px",
          textAlign: "left",
        }}
      >
        {ideas.map((p) => (
          <Link
            key={p.id}
            to="/app/shop/$slug"
            params={{ slug: p.slug }}
            search={personId ? { for: personId } : {}}
            style={{
              flex: "0 0 96px",
              width: 96,
              scrollSnapAlign: "start",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div
              style={{
                height: 96,
                borderRadius: 16,
                background: "#FFFFFF",
                border: `1px solid ${C.line}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 8,
                boxSizing: "border-box",
                overflow: "hidden",
              }}
            >
              {p.images[0] && (
                <img
                  src={p.images[0]}
                  alt={p.name}
                  loading="lazy"
                  style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block" }}
                />
              )}
            </div>
            <span
              className="a-dsp"
              style={{
                fontSize: 13,
                lineHeight: 1.15,
                color: C.plum,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {p.name}
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, color: C.muted, fontVariantNumeric: "tabular-nums" }}>
              {formatNaira(p.price)}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ----- To-do: three small steps to get the most from the app ----- */
const TODO_DONE = createStore<string[]>("bbd-todo-done", []);
const markDone = (id: string) => {
  const cur = TODO_DONE.get();
  if (!cur.includes(id)) TODO_DONE.set([...cur, id]);
};

function ToDoCard() {
  const platform = usePlatform();
  const done = useSyncExternalStore(TODO_DONE.subscribe, TODO_DONE.get, TODO_DONE.server);
  const [helpOpen, setHelpOpen] = useState(false);
  const [canNotify, setCanNotify] = useState(false);
  const [permission, setPermission] = useState<string>("default");
  useEffect(() => {
    if (typeof Notification !== "undefined") {
      setCanNotify(true);
      setPermission(Notification.permission);
    }
  }, []);
  const installed = platform === "installed";
  const notifyOn = permission === "granted" || done.includes("notify");
  const installOn = installed || done.includes("install");
  const inviteOn = done.includes("invite");

  const askNotify = () => {
    if (!canNotify) {
      setHelpOpen((o) => !o);
      return;
    }
    if (permission === "default") {
      void Notification.requestPermission().then((r) => {
        setPermission(r);
        if (r === "granted") markDone("notify");
      });
    }
  };
  const askInstall = () => {
    if (canInstall()) void promptInstall();
    else setHelpOpen((o) => !o);
  };

  const rows = [
    {
      id: "notify",
      title: "Turn on notifications",
      sub: notifyOn
        ? "On. Reminders can reach this phone."
        : !canNotify
          ? "Add the app to your home screen first"
          : permission === "denied"
            ? "Blocked in your browser settings"
            : "Get reminders on this phone",
      on: notifyOn,
      action: askNotify,
    },
    {
      id: "install",
      title: "Install the app",
      sub: installed ? "Installed. One tap from your home screen." : "Opens like an app, one tap away",
      on: installOn,
      action: askInstall,
    },
  ];
  const count = [notifyOn, installOn, inviteOn].filter(Boolean).length;

  return (
    <section
      style={{
        marginTop: 36,
        background: "#FFFFFF",
        border: `1.5px solid ${C.line}`,
        borderRadius: 24,
        padding: "18px 18px 8px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="a-eye">Your to-do</div>
        <span className="a-pill" style={{ background: C.gold, color: C.nero }}>
          {count} of 3 done
        </span>
      </div>
      <div style={{ marginTop: 6 }}>
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={r.action}
            style={todoRow}
          >
            <Tick on={r.on} />
            <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
              <strong style={{ display: "block", fontSize: 15, color: r.on ? C.muted : C.nero }}>
                {r.title}
              </strong>
              <span style={{ fontSize: 13, color: C.muted }}>{r.sub}</span>
            </span>
            <span aria-hidden="true" style={{ color: C.muted, fontSize: 20 }}>›</span>
          </button>
        ))}
        {helpOpen && !installed && (
          <div style={{ padding: "4px 0 10px" }}>
            <InstallHelp />
          </div>
        )}
        <Link
          to="/app/invite"
          onClick={() => markDone("invite")}
          style={{ ...todoRow, textDecoration: "none" }}
        >
          <Tick on={inviteOn} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: "block", fontSize: 15, color: inviteOn ? C.muted : C.nero }}>
              Invite your friends
            </strong>
            <span style={{ fontSize: 13, color: C.muted }}>Share your link so they can remember too</span>
          </span>
          <span aria-hidden="true" style={{ color: C.muted, fontSize: 20 }}>›</span>
        </Link>
      </div>
    </section>
  );
}

const todoRow: CSSProperties = {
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
  cursor: "pointer",
  font: "inherit",
};

function Tick({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: 28,
        height: 28,
        borderRadius: "50%",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: on ? C.gold : "transparent",
        border: on ? "none" : `1.5px solid ${C.muted}`,
        color: C.nero,
      }}
    >
      {on && <IconCheck style={{ width: 16, height: 16, strokeWidth: 2.4 }} />}
    </span>
  );
}

function EmptyNote({ dark }: { dark?: boolean }) {
  return (
    <div style={{ textAlign: "center", padding: "32px 8px" }}>
      <p className="a-dsp" style={{ fontSize: 26, margin: 0, color: dark ? "#FFFFFF" : C.plum }}>
        Add your first date
      </p>
      <Link
        to="/app/people/new"
        className="a-abtn"
        style={{ marginTop: 16, background: C.gold, color: C.nero, display: "inline-flex" }}
      >
        Add a birthday
      </Link>
    </div>
  );
}
