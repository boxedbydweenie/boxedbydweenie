import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { createStore } from "@/lib/store";
import { C, PAGE_BG, whenText, type UpcomingItem } from "@/components/app/kit";

/**
 * In-app notifications: the bell in the top bar and the panel it opens.
 * Reminders are logged the first time the app sees a date come close, so the panel
 * shows what happened while you were away (past) and what is coming (future).
 */

export interface AppNotice {
  id: string;
  title: string;
  when: string;
  at: number;
  read: boolean;
  personId?: string | undefined;
}

export const noticesStore = createStore<AppNotice[]>("bbd-notices", []);

export const useNotices = () =>
  useSyncExternalStore(noticesStore.subscribe, noticesStore.get, noticesStore.server);

export const useUnreadCount = () => useNotices().filter((n) => !n.read).length;

const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? "";
const titleOf = (i: UpcomingItem) =>
  i.kind === "person" ? `${firstName(i.name)}'s ${i.title}` : i.name;

const bucketOf = (days: number) =>
  days === 0 ? "today" : days === 1 ? "tomorrow" : days <= 7 ? "week" : "fortnight";

/** Log a reminder once per date and stage (fortnight, week, tomorrow, today). */
export function syncNotices(items: UpcomingItem[]) {
  const current = noticesStore.get();
  const have = new Set(current.map((n) => n.id));
  const fresh: AppNotice[] = [];
  for (const i of items) {
    if (i.tbc || i.days > 14) continue;
    const id = `${i.key}:${i.date}:${bucketOf(i.days)}`;
    if (have.has(id)) continue;
    have.add(id);
    fresh.push({
      id,
      title: titleOf(i),
      when: i.days === 0 ? "Today" : i.days === 1 ? "Tomorrow" : `In ${i.days} days`,
      at: Date.now(),
      read: false,
      personId: i.personId,
    });
  }
  if (fresh.length) noticesStore.set([...fresh, ...current].slice(0, 80));
}

export function markAllRead() {
  const current = noticesStore.get();
  if (current.some((n) => !n.read)) {
    noticesStore.set(current.map((n) => ({ ...n, read: true })));
  }
}

export function NoticePanel({
  open,
  onClose,
  upcoming,
}: {
  open: boolean;
  onClose: () => void;
  upcoming: UpcomingItem[];
}) {
  const notices = useNotices();
  useEffect(() => {
    if (open) markAllRead();
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  const coming = upcoming.filter((i) => !i.tbc && i.days <= 30).slice(0, 8);
  const recent = notices.slice(0, 40);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background: "rgba(41,40,40,.36)",
        display: "flex",
        alignItems: "flex-end",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxHeight: "86dvh",
          overflowY: "auto",
          background: PAGE_BG,
          borderRadius: "28px 28px 0 0",
          padding: "18px 20px calc(env(safe-area-inset-bottom,0px) + 28px)",
          boxSizing: "border-box",
          boxShadow: "0 -18px 40px -18px rgba(41,40,40,.45)",
        }}
      >
        <div
          aria-hidden="true"
          style={{ width: 44, height: 5, borderRadius: 3, background: C.line, margin: "0 auto 14px" }}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="a-dsp" style={{ fontSize: 30, margin: 0, color: C.plum }}>
            Notifications
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="a-abtn"
            style={{ minHeight: 40, padding: "0 16px", background: C.plum, color: "#FFFFFF" }}
          >
            Done
          </button>
        </div>

        <Section label="Coming up">
          {coming.length === 0 && <Empty>Nothing in the next 30 days.</Empty>}
          {coming.map((i) => (
            <Row
              key={i.key}
              personId={i.personId}
              onClose={onClose}
              lead={
                <span
                  style={{
                    flexShrink: 0,
                    width: 54,
                    fontSize: 11,
                    letterSpacing: ".08em",
                    fontWeight: 700,
                    color: "#FFFFFF",
                    background: i.kind === "person" ? C.plum : C.oxblood,
                    borderRadius: 999,
                    padding: "5px 0",
                    textAlign: "center",
                  }}
                >
                  {dayChip(i.date)}
                </span>
              }
              title={titleOf(i)}
              sub={whenText(i.days)}
            />
          ))}
        </Section>

        <Section label="Reminders">
          {recent.length === 0 && (
            <Empty>Reminders appear here as your dates come close, so you never miss one.</Empty>
          )}
          {recent.map((n) => (
            <Row
              key={n.id}
              personId={n.personId}
              onClose={onClose}
              unread={!n.read}
              lead={
                <span
                  aria-hidden="true"
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: n.read ? "transparent" : C.gold,
                    border: n.read ? `1.5px solid ${C.line}` : "none",
                    flexShrink: 0,
                  }}
                />
              }
              title={n.title}
              sub={`${n.when} · ${new Date(n.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
            />
          ))}
        </Section>
      </div>
    </div>,
    document.body,
  );
}

const MON3 = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
const dayChip = (iso: string) => `${Number(iso.slice(8, 10))} ${MON3[Number(iso.slice(5, 7)) - 1]}`;

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 22 }}>
      <div className="a-eye">{label}</div>
      <div
        style={{
          marginTop: 10,
          background: "#FFFFFF",
          border: `1.5px solid ${C.line}`,
          borderRadius: 22,
          overflow: "hidden",
        }}
      >
        {children}
      </div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p style={{ margin: 0, padding: 18, fontSize: 14, color: C.muted, lineHeight: 1.5 }}>{children}</p>;
}

function Row({
  lead,
  title,
  sub,
  personId,
  onClose,
  unread,
}: {
  lead: ReactNode;
  title: string;
  sub: string;
  personId?: string | undefined;
  onClose: () => void;
  unread?: boolean;
}) {
  const style = {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "13px 16px",
    borderTop: `1px solid ${C.line}`,
    background: unread ? "rgba(231,185,59,.10)" : "transparent",
    color: C.nero,
  } as const;
  const body = (
    <>
      {lead}
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{title}</strong>
        <span style={{ fontSize: 13, color: C.muted }}>{sub}</span>
      </span>
    </>
  );
  return personId ? (
    <Link to="/app/people/$personId" params={{ personId }} onClick={onClose} style={style}>
      {body}
    </Link>
  ) : (
    <Link to="/app/calendar" onClick={onClose} style={style}>
      {body}
    </Link>
  );
}
