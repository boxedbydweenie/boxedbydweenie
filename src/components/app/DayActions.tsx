import { Fragment, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { C, IconGift } from "./kit";

const IconChevron = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6, flexShrink: 0 }}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

type Day = { iso: string; name: string };
type Props = {
  /** Who it is for. Without one, gifts and vouchers still work; messages and cards ask to pick someone first. */
  personId?: string | undefined;
  first?: string | undefined;
  /** Everyone chosen, in order. With more than one, messages and cards go one after another and gifts wait for a single pick. */
  everyone?: string[] | undefined;
  /** Shop occasion filter, when the day is a shared one like Mother's Day. */
  shopOccasion?: string | undefined;
  /** Set for a shared day, so the message says "Happy Mother's Day" and not the person's birthday. */
  day?: Day | undefined;
  plan?: "message" | "none" | undefined;
  onUndoPlan?: (() => void) | undefined;
};

const ic = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

/** Every way to mark a day, in one list. The gift is first and highlighted; the rest are equal. */
export function DayActions({ personId: single, first, everyone, shopOccasion, day, plan, onUndoPlan }: Props) {
  const many = (everyone?.length ?? 0) > 1;
  const personId = many ? everyone![0] : single;
  const queue = many ? { queue: everyone!.slice(1).join(",") } : {};
  const dayBits = day ? { day: day.iso, dayName: day.name } : {};
  const who = first ?? "them";
  const need = !personId;

  const rows: { key: string; title: string; sub: string; icon: ReactNode; link: ((body: ReactNode, cls: string) => ReactNode) | null; hero?: boolean }[] = [
    {
      key: "gift",
      title: many ? "Choose a gift" : first ? `Choose a gift for ${first}` : "Choose a gift",
      sub: many ? "Gifts go to one person at a time" : "Boxes and hampers, delivered in time",
      icon: <IconGift style={{ width: 22, height: 22 }} />,
      hero: true,
      link: many ? null : (body, cls) => (
        <Link to="/app/shop" search={{ ...(personId ? { for: personId } : {}), ...(shopOccasion ? { occasion: shopOccasion } : {}) }} className={cls}>
          {body}
        </Link>
      ),
    },
    {
      key: "message",
      title: "Write a message",
      sub: "In your own words, sent from your phone",
      icon: ic(<path d="M4 5.5h16v10H9l-5 4z" />),
      link: personId
        ? (body, cls) => (
            <Link to="/app/greet/$personId" params={{ personId }} search={{ mode: "message", ...dayBits, ...queue }} className={cls}>
              {body}
            </Link>
          )
        : null,
    },
    {
      key: "card",
      title: "Make a card",
      sub: "Pick a design, add your words, share it",
      icon: ic(
        <>
          <rect x="5" y="3.5" width="14" height="17" rx="2" />
          <path d="M12 9.5c-1.2-1.8-3.6-.8-3.1 1 .4 1.4 3.1 3 3.1 3s2.7-1.6 3.1-3c.5-1.8-1.9-2.8-3.1-1z" />
        </>,
      ),
      link: personId
        ? (body, cls) => (
            <Link to="/app/greet/$personId" params={{ personId }} search={{ mode: "card", ...dayBits, ...queue }} className={cls}>
              {body}
            </Link>
          )
        : null,
    },
    {
      key: "voucher",
      title: "Send a voucher",
      sub: many ? "One person at a time" : `Let ${who} choose`,
      icon: ic(
        <>
          <rect x="3.5" y="7" width="17" height="11" rx="2" />
          <path d="M3.5 12h17M9 7v11" />
        </>,
      ),
      link: many ? null : (body, cls) => (
        <Link to="/app/vouchers" search={personId ? { for: personId } : {}} className={cls}>
          {body}
        </Link>
      ),
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {rows.map((r) => {
        const body = (
          <>
            <span className="a-day-ic" style={r.hero ? { background: "rgba(255,255,255,.14)", color: C.gold } : undefined}>
              {r.icon}
            </span>
            <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
              <strong style={{ display: "block", fontSize: 15.5 }}>{r.title}</strong>
              <span style={{ fontSize: 13, opacity: r.hero ? 0.8 : 1, color: r.hero ? "inherit" : C.muted }}>{r.sub}</span>
            </span>
            <IconChevron />
          </>
        );
        const cls = `a-day ${r.hero ? "a-day-hero" : ""}`;
        return r.link ? (
          <Fragment key={r.key}>{r.link(body, cls)}</Fragment>
        ) : (
          <div key={r.key} className={`${cls} a-day-off`} aria-disabled="true">
            {body}
          </div>
        );
      })}
      {need && (
        <p style={{ margin: "2px 4px 0", fontSize: 13, color: C.muted }}>Choose who it is for to write a message or make a card.</p>
      )}
      {many && (
        <p style={{ margin: "2px 4px 0", fontSize: 13, color: C.muted }}>
          You&rsquo;ll write once and we&rsquo;ll go through each person, swapping in their name. To send a gift, pick just one person.
        </p>
      )}
      {plan === "none" ? (
        <p style={{ textAlign: "center", fontSize: 13.5, color: C.muted, margin: "6px 0 0" }}>
          Marked as no gift this time.{" "}
          <button type="button" onClick={onUndoPlan} style={{ border: 0, background: "none", font: "inherit", fontWeight: 700, color: C.plum, textDecoration: "underline", cursor: "pointer", padding: 0 }}>
            Undo
          </button>
        </p>
      ) : personId ? (
        <Link
          to="/app/greet/$personId"
          params={{ personId }}
          search={{ mode: "none", ...dayBits }}
          style={{ textAlign: "center", fontSize: 13.5, color: C.muted, padding: "10px 0", textDecoration: "underline", textUnderlineOffset: 3 }}
        >
          Not sending anything this time
        </Link>
      ) : null}
    </div>
  );
}
