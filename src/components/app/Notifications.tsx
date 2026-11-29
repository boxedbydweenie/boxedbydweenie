import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { createStore } from "@/lib/store";
import { C, shortDate, type UpcomingItem } from "@/components/app/kit";

/**
 * In-app notifications: the bell in the Home header and the sheet it opens.
 * A reminder is logged once per date at each stage (two weeks, one week, tomorrow, today),
 * so "Earlier" shows what came up while you were away and "Coming up" shows what's next.
 * Stored on this phone only.
 */

export interface AppNotice {
  id: string;
  title: string;
  /** Days to go when the reminder was logged. */
  days: number;
  date: string;
  at: number;
  read: boolean;
  personId?: string | undefined;
  occasionSlug?: string | undefined;
}

export const noticesStore = createStore<AppNotice[]>("bbd-notices-v2", []);

export const useNotices = () =>
  useSyncExternalStore(noticesStore.subscribe, noticesStore.get, noticesStore.server);
export const useUnreadCount = () => useNotices().filter((n) => !n.read).length;

const first = (n: string) => n.trim().split(/\s+/)[0] ?? "";
const titleOf = (i: UpcomingItem) => (i.kind === "person" ? `${first(i.name)}'s ${i.title}` : i.name);
const stageOf = (d: number) => (d === 0 ? "today" : d === 1 ? "tomorrow" : d <= 7 ? "week" : "fortnight");
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function syncNotices(items: UpcomingItem[]) {
  const current = noticesStore.get();
  const have = new Set(current.map((n) => n.id));
  const fresh: AppNotice[] = [];
  for (const i of items) {
    if (i.tbc || i.days > 14) continue;
    const id = `${i.key}:${i.date}:${stageOf(i.days)}`;
    if (have.has(id)) continue;
    have.add(id);
    fresh.push({
      id,
      title: titleOf(i),
      days: i.days,
      date: i.date,
      at: Date.now(),
      read: false,
      personId: i.personId,
      occasionSlug: i.occasionSlug,
    });
  }
  if (fresh.length) noticesStore.set([...fresh.sort((a, b) => a.days - b.days), ...current].slice(0, 60));
}

function markAllRead() {
  const cur = noticesStore.get();
  if (cur.some((n) => !n.read)) noticesStore.set(cur.map((n) => ({ ...n, read: true })));
}

const sentence = (n: AppNotice) =>
  n.days === 0 ? `${n.title} is today` : n.days === 1 ? `${n.title} is tomorrow` : `${n.title} is in ${n.days} days`;
const loggedOn = (at: number) => {
  const d = new Date(at);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? "Today"
    : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

export function NoticePanel({ open, onClose, upcoming }: { open: boolean; onClose: () => void; upcoming: UpcomingItem[] }) {
  const notices = useNotices();
  const [tab, setTab] = useState<"next" | "earlier">("next");
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Unread state as it was when the sheet opened, so new items stay highlighted while you read.
  const [unreadIds, setUnreadIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setUnreadIds(new Set(noticesStore.get().filter((n) => !n.read).map((n) => n.id)));
    markAllRead();
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  const coming = upcoming.filter((i) => !i.tbc && i.days <= 30).slice(0, 10);
  const earlier = [...notices].sort((a, b) => b.at - a.at || a.days - b.days);

  return createPortal(
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(41,40,40,.38)", display: "flex", alignItems: "flex-end", animation: "a-fade .2s ease both" }}
    >
      <style>{`@keyframes a-fade{from{opacity:0}}@keyframes a-up{from{transform:translateY(24px);opacity:.4}}`}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="notices-title"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 560,
          margin: "0 auto",
          maxHeight: "88dvh",
          display: "flex",
          flexDirection: "column",
          background: "#FFFFFF",
          borderRadius: "28px 28px 0 0",
          boxShadow: "0 -20px 44px -20px rgba(41,40,40,.5)",
          animation: "a-up .28s cubic-bezier(.2,.9,.3,1) both",
          fontFamily: "'Parkinsans','Segoe UI',system-ui,sans-serif",
          color: C.nero,
        }}
      >
        <div style={{ padding: "12px 20px 0" }}>
          <div aria-hidden="true" style={{ width: 44, height: 5, borderRadius: 3, background: C.line, margin: "0 auto 14px" }} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h2 id="notices-title" className="a-dsp" style={{ fontSize: 30, color: C.plum }}>
              Notifications
            </h2>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="a-abtn"
              style={{ minHeight: 40, padding: "0 18px", background: C.plum, color: "#FFFFFF", borderRadius: 999 }}
            >
              Done
            </button>
          </div>
          <div role="tablist" aria-label="Notifications" style={{ display: "flex", gap: 6, marginTop: 14, background: "#F3EEE4", padding: 4, borderRadius: 999 }}>
            {(
              [
                ["next", `Coming up${coming.length ? ` · ${coming.length}` : ""}`],
                ["earlier", `Earlier${notices.length ? ` · ${notices.length}` : ""}`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                style={{
                  flex: 1,
                  minHeight: 38,
                  borderRadius: 999,
                  border: 0,
                  font: "inherit",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  background: tab === k ? "#FFFFFF" : "transparent",
                  color: tab === k ? C.plum : C.muted,
                  boxShadow: tab === k ? "0 2px 8px -4px rgba(41,40,40,.35)" : "none",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ overflowY: "auto", padding: "14px 20px calc(env(safe-area-inset-bottom,0px) + 24px)" }}>
          {tab === "next" ? (
            coming.length ? (
              <List>
                {coming.map((i) => (
                  <Row key={i.key} personId={i.personId} slug={i.occasionSlug} onClose={onClose} lead={<Tile iso={i.date} person={i.kind === "person"} />}>
                    <strong style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{titleOf(i)}</strong>
                    <span style={{ fontSize: 13, color: i.days <= 2 ? C.oxblood : C.muted, fontWeight: i.days <= 2 ? 600 : 400 }}>
                      {i.days === 0 ? "Today" : i.days === 1 ? "Tomorrow" : `In ${i.days} days`}
                      {i.orderBy && !i.sorted && i.days > 1 ? ` · order by ${shortDate(i.orderBy)}` : ""}
                    </span>
                  </Row>
                ))}
              </List>
            ) : (
              <Empty title="Nothing in the next 30 days" body="Add a birthday or anniversary and it will show here." link />
            )
          ) : notices.length ? (
            <List>
              {earlier.map((n) => (
                <Row
                  key={n.id}
                  personId={n.personId}
                  slug={n.occasionSlug}
                  onClose={onClose}
                  highlight={unreadIds.has(n.id)}
                  lead={
                    <span
                      aria-hidden="true"
                      style={{ width: 36, height: 36, borderRadius: "50%", background: unreadIds.has(n.id) ? C.gold : "#F3EEE4", color: C.nero, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
                    >
                      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
                        <path d="M10 20a2 2 0 0 0 4 0" />
                      </svg>
                    </span>
                  }
                >
                  <strong style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{sentence(n)}</strong>
                  <span style={{ fontSize: 13, color: C.muted }}>
                    Reminder · {loggedOn(n.at)}
                    {unreadIds.has(n.id) ? " · New" : ""}
                  </span>
                </Row>
              ))}
            </List>
          ) : (
            <Empty title="No reminders yet" body="When a date is two weeks away, a reminder lands here, then again a week before, the day before and on the day." />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function List({ children }: { children: ReactNode }) {
  return <div style={{ border: `1.5px solid ${C.line}`, borderRadius: 20, overflow: "hidden" }}>{children}</div>;
}

function Tile({ iso, person }: { iso: string; person: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: 42, height: 46, borderRadius: 11, background: person ? C.plum : C.forest, color: "#FFFFFF", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flexShrink: 0, lineHeight: 1 }}
    >
      <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: ".12em", opacity: 0.85 }}>{MON[Number(iso.slice(5, 7)) - 1]}</span>
      <span className="a-dsp" style={{ fontSize: 20, marginTop: 2 }}>
        {Number(iso.slice(8, 10))}
      </span>
    </span>
  );
}

function Empty({ title, body, link }: { title: string; body: string; link?: boolean }) {
  return (
    <div style={{ textAlign: "center", padding: "28px 12px" }}>
      <strong className="a-dsp" style={{ display: "block", fontSize: 22, color: C.plum }}>
        {title}
      </strong>
      <p style={{ margin: "8px 0 0", fontSize: 14, color: C.muted, lineHeight: 1.55 }}>{body}</p>
      {link && (
        <Link to="/app/people/new" className="a-abtn" style={{ marginTop: 16, display: "inline-flex", background: C.plum, color: "#FFFFFF", borderRadius: 999 }}>
          Add a date
        </Link>
      )}
    </div>
  );
}

function Row({
  lead,
  children,
  personId,
  slug,
  onClose,
  highlight,
}: {
  lead: ReactNode;
  children: ReactNode;
  personId?: string | undefined;
  slug?: string | undefined;
  onClose: () => void;
  highlight?: boolean;
}) {
  const style = {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "12px 14px",
    borderTop: `1px solid ${C.line}`,
    marginTop: -1,
    background: highlight ? "#FBF5E4" : "#FFFFFF",
    color: C.nero,
  } as const;
  const body = (
    <>
      {lead}
      <span style={{ flex: 1, minWidth: 0 }}>{children}</span>
    </>
  );
  if (personId)
    return (
      <Link to="/app/people/$personId" params={{ personId }} onClick={onClose} style={style}>
        {body}
      </Link>
    );
  if (slug)
    return (
      <Link to="/app/occasion/$slug" params={{ slug }} onClick={onClose} style={style}>
        {body}
      </Link>
    );
  return <div style={style}>{body}</div>;
}
