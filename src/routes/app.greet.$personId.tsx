import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { usePeople } from "@/hooks/use-calendar";
import { nextDateFor, todayIso } from "@/services/calendar";
import {
  BackButton,
  C,
  PAGE_BG,
  IconCheck,
  IconGift,
  avatarColour,
  celebrationLine,
  goBack,
  longDate,
  occasionTitle,
} from "@/components/app/kit";
import { planKey, setPlan, usePlans } from "@/components/app/plans";
import { CardMaker } from "@/components/app/CardMaker";

/**
 * How to mark someone's day: a gift, a message in your own words, or no gift this time.
 * Messages are sent from the phone's own share sheet (WhatsApp, SMS, email…); nothing is sent by us.
 * The choice is remembered on Home for that occasion.
 */
export const Route = createFileRoute("/app/greet/$personId")({
  validateSearch: z.object({
    mode: z.enum(["gift", "message", "card", "none"]).optional().catch(undefined),
    /** A shared day (Mother's Day, Eid…) rather than one of this person's own dates. */
    day: z.string().max(10).optional().catch(undefined),
    dayName: z.string().max(60).optional().catch(undefined),
    /** Other people still to do after this one, as ids joined by commas (several recipients). */
    queue: z.string().max(600).optional().catch(undefined),
    /** Start from the words just written for the previous person. */
    carry: z.boolean().optional().catch(undefined),
  }),
  component: GreetKeyed,
});

/** A fresh screen for each person, so nothing from the last one lingers. */
function GreetKeyed() {
  const { personId } = Route.useParams();
  return <GreetScreen key={personId} />;
}

const CARRY = "bbd-greet-carry";
const readCarry = (): { text: string; first: string } | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem(CARRY) ?? "null");
    return v && typeof v.text === "string" && typeof v.first === "string" ? v : null;
  } catch {
    return null;
  }
};

type Mode = "gift" | "message" | "card" | "none";
type Phase = "choose" | "sent" | "noted";

function GreetScreen() {
  const { personId } = Route.useParams();
  const { mode: initial, day, dayName, queue, carry } = Route.useSearch();
  const rest = (queue ?? "").split(",").filter(Boolean);
  const navigate = useNavigate();
  const router = useRouter();
  const people = usePeople();
  const person = people.find((p) => p.id === personId);
  const plans = usePlans();
  const own = person ? nextDateFor(person) : null;
  const next =
    person && dayName
      ? {
          on: day ?? todayIso(),
          date: { id: "day", personId: person.id, type: "custom" as const, label: dayName, day: 1, month: 1 },
        }
      : own;
  const key = next ? planKey(personId, next.on) : "";
  const [mode, setMode] = useState<Mode>(initial ?? "message");
  const [phase, setPhase] = useState<Phase>(() =>
    key && plans[key] === "none" && initial === "none" ? "noted" : "choose",
  );
  const [text, setText] = useState("");
  const carried = useRef(false);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  const back = () => goBack(router.history, () => void navigate({ to: "/app" }));

  if (!person || !next) {
    return (
      <Shell onBack={back} eyebrow="">
        <div style={{ textAlign: "center", paddingTop: 40 }}>
          <h1 className="a-dsp" style={{ fontSize: 30, color: C.plum }}>
            We couldn&rsquo;t find that person
          </h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: C.muted }}>They may have been removed from your people.</p>
          <Link to="/app/people" className="a-abtn a-lg" style={{ ...primary, marginTop: 22 }}>
            Go to your people
          </Link>
        </div>
      </Shell>
    );
  }

  const first = person.name.trim().split(/\s+/)[0] ?? "";
  if (carry && !carried.current) {
    carried.current = true;
    const c = readCarry();
    if (c && !text) setText(c.first ? c.text.split(c.first).join(first) : c.text);
  }
  const nextPerson = people.find((p) => p.id === rest[0]);
  const title = occasionTitle(next.date.label, next.date.type, next.date.year, next.on);
  const happy = `${celebrationLine(title)}, ${first}`;
  const starters = [
    `${happy}! Wishing you a year full of joy, good health and everything you're hoping for.`,
    `${happy}. Thank you for being exactly who you are. Have the most wonderful day.`,
    `Thinking of you today, ${first}. ${celebrationLine(title)}! Can't wait to celebrate you properly.`,
  ];
  const msg = text.trim();

  const markSent = () => {
    try {
      sessionStorage.setItem(CARRY, JSON.stringify({ text, first }));
    } catch {
      /* private mode: the next person simply starts empty */
    }
    setPlan(key, "message");
    setPhase("sent");
  };
  const share = async () => {
    if (!msg) return;
    try {
      await navigator.share({ text: msg });
      markSent();
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) await copy();
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(msg);
      setCopied(true);
    } catch {
      boxRef.current?.select();
      setCopied(true);
    }
  };

  if (phase !== "choose") {
    const sent = phase === "sent";
    return (
      <Shell onBack={back} eyebrow={title}>
        <div style={{ textAlign: "center", paddingTop: 36 }}>
          <span
            aria-hidden="true"
            style={{
              width: 84,
              height: 84,
              borderRadius: "50%",
              margin: "0 auto",
              background: sent ? C.forest : C.plum,
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              animation: "g-pop .45s cubic-bezier(.3,1.6,.5,1) both",
            }}
          >
            <IconCheck style={{ width: 40, height: 40, strokeWidth: 2.4 }} />
          </span>
          <style>{`@keyframes g-pop{from{transform:scale(.5);opacity:0}}`}</style>
          <h1 role="status" className="a-dsp" style={{ fontSize: 32, color: C.plum, marginTop: 22 }}>
            {sent ? "Message shared" : "Noted: no gift this time"}
          </h1>
          <p style={{ margin: "10px auto 0", fontSize: 15, color: C.muted, lineHeight: 1.6, maxWidth: 330 }}>
            {sent
              ? `We've marked ${first}'s ${title} as done with a message. Your reminders stay on.`
              : `Your reminders for ${first} stay on, so the day won't slip past. You can change your mind any time.`}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 28 }}>
            {sent && nextPerson && (
              <Link
                to="/app/greet/$personId"
                params={{ personId: nextPerson.id }}
                search={{
                  mode: mode === "card" ? "card" : "message",
                  carry: true,
                  ...(day ? { day } : {}),
                  ...(dayName ? { dayName } : {}),
                  ...(rest.length > 1 ? { queue: rest.slice(1).join(",") } : {}),
                }}
                replace
                className="a-abtn a-lg"
                style={primary}
              >
                Next: {nextPerson.name.split(" ")[0]}
                {rest.length > 1 ? ` (${rest.length} left)` : ""}
              </Link>
            )}
            <Link to="/app" className="a-abtn a-lg" style={sent && nextPerson ? quiet : primary}>
              {sent && nextPerson ? "Stop here" : "Back to Home"}
            </Link>
            {sent ? (
              <Link to="/app/shop" search={{ for: personId }} className="a-abtn a-lg" style={quiet}>
                <IconGift style={{ width: 18, height: 18 }} /> Add a gift too
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  className="a-abtn a-lg"
                  style={quiet}
                  onClick={() => {
                    setMode("message");
                    setPhase("choose");
                  }}
                >
                  Write {first} a message instead
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlan(key, null);
                    setPhase("choose");
                  }}
                  style={{ border: 0, background: "none", font: "inherit", fontSize: 14, color: C.muted, textDecoration: "underline", cursor: "pointer", padding: 8 }}
                >
                  Undo
                </button>
              </>
            )}
          </div>
        </div>
      </Shell>
    );
  }

  const OPTIONS: { key: Mode; label: string; sub: string; icon: ReactNode }[] = [
    { key: "gift", label: "Send a gift", sub: "Pick something from the shop", icon: <IconGift style={{ width: 22, height: 22 }} /> },
    {
      key: "message",
      label: "Write a message",
      sub: "In your own words, sent from your phone",
      icon: (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 5.5h16v10H9l-5 4z" />
        </svg>
      ),
    },
    {
      key: "card",
      label: "Make a card",
      sub: "Pick a design, add your words, share it",
      icon: (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="3.5" width="14" height="17" rx="2" />
          <path d="M12 9.5c-1.2-1.8-3.6-.8-3.1 1 .4 1.4 3.1 3 3.1 3s2.7-1.6 3.1-3c.5-1.8-1.9-2.8-3.1-1z" />
        </svg>
      ),
    },
    {
      key: "none",
      label: "No gift this time",
      sub: "Keep the reminders, skip the gift",
      icon: (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="8" />
          <path d="M7 17 17 7" />
        </svg>
      ),
    },
  ];

  return (
    <Shell onBack={back} eyebrow={title}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 6 }}>
        <span
          aria-hidden="true"
          style={{
            width: 56,
            height: 56,
            borderRadius: "50%",
            ...avatarColour(person.id),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "'EB Garamond',Georgia,serif",
            fontSize: 26,
            overflow: "hidden",
            flexShrink: 0,
          }}
        >
          {person.photo ? <img src={person.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : first.slice(0, 1).toUpperCase()}
        </span>
        <div style={{ minWidth: 0 }}>
          <h1 className="a-dsp" style={{ fontSize: 30, color: C.plum }}>
            For <span className="a-name" style={{ color: C.goldText }}>{first}</span>
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 14, color: C.muted }}>{longDate(next.on)}</p>
        </div>
      </div>

      <p style={{ margin: "22px 0 10px", fontSize: 14, fontWeight: 600 }}>How would you like to mark it?</p>
      <div role="radiogroup" aria-label="How to mark the day" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {OPTIONS.map((o) => {
          const on = mode === o.key;
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setMode(o.key)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                textAlign: "left",
                background: on ? C.plum : "#FFFFFF",
                color: on ? "#FFFFFF" : C.nero,
                border: `1.5px solid ${on ? C.plum : C.line}`,
                borderRadius: 18,
                padding: "14px 16px",
                cursor: "pointer",
                font: "inherit",
                transition: "background .15s ease, border-color .15s ease",
              }}
            >
              <span
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  flexShrink: 0,
                  background: on ? "rgba(255,255,255,.12)" : "#F6F2EA",
                  color: on ? C.gold : C.plum,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {o.icon}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: "block", fontSize: 16 }}>{o.label}</strong>
                <span style={{ fontSize: 13, color: on ? "rgba(255,255,255,.78)" : C.muted }}>{o.sub}</span>
              </span>
              <span
                aria-hidden="true"
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  border: `2px solid ${on ? C.gold : C.line}`,
                  boxShadow: on ? `inset 0 0 0 4px ${C.plum}` : "none",
                  background: on ? C.gold : "transparent",
                  flexShrink: 0,
                }}
              />
            </button>
          );
        })}
      </div>

      {mode === "gift" && (
        <div style={{ marginTop: 22 }}>
          <Link to="/app/shop" search={{ for: personId }} className="a-abtn a-lg" style={primary}>
            Choose a gift for {first}
          </Link>
          <Link to="/app/vouchers" search={{ for: personId }} className="a-abtn a-lg" style={{ ...quiet, marginTop: 10 }}>
            Or send a voucher
          </Link>
        </div>
      )}

      {mode === "message" && (
        <div style={{ marginTop: 22 }}>
          <label htmlFor="greet-text" style={{ display: "block", fontSize: 14, fontWeight: 600 }}>
            Your message to {first}
          </label>
          <p id="greet-help" style={{ margin: "4px 0 8px", fontSize: 13, color: C.muted }}>
            Write it your way. Nothing is sent until you pick an app.
          </p>
          <textarea
            ref={boxRef}
            id="greet-text"
            aria-describedby="greet-help"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setCopied(false);
            }}
            rows={6}
            placeholder={`Dear ${first},`}
            style={{
              width: "100%",
              boxSizing: "border-box",
              border: `1.5px solid ${C.line}`,
              borderRadius: 18,
              padding: 14,
              fontSize: 16,
              lineHeight: 1.5,
              fontFamily: "inherit",
              resize: "vertical",
              background: "#FFFFFF",
              color: C.nero,
            }}
          />
          {!msg && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: C.muted, marginBottom: 8 }}>Need a start? Tap one, then make it yours.</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {starters.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setText(s);
                      requestAnimationFrame(() => boxRef.current?.focus());
                    }}
                    style={{
                      textAlign: "left",
                      border: `1.5px dashed ${C.line}`,
                      background: "#FFFFFF",
                      borderRadius: 14,
                      padding: "10px 12px",
                      font: "inherit",
                      fontSize: 13,
                      lineHeight: 1.45,
                      color: C.nero,
                      cursor: "pointer",
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
            {canShare ? (
              <button type="button" className="a-abtn a-lg" disabled={!msg} onClick={() => void share()} style={msg ? primary : disabledBtn}>
                Share message
              </button>
            ) : null}
            <a
              href={msg ? `https://wa.me/?text=${encodeURIComponent(msg)}` : undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!msg}
              onClick={(e) => {
                if (!msg) return e.preventDefault();
                setTimeout(markSent, 400);
              }}
              className="a-abtn a-lg"
              style={msg ? (canShare ? quiet : primary) : disabledBtn}
            >
              Send on WhatsApp
            </a>
            <button type="button" className="a-abtn" disabled={!msg} onClick={() => void copy()} style={{ ...(msg ? quiet : disabledBtn), minHeight: 46 }}>
              {copied ? "Copied" : "Copy text"}
            </button>
          </div>
          {copied && (
            <div role="status" style={{ marginTop: 12, padding: 14, borderRadius: 14, background: "#F6F2EA", fontSize: 13, lineHeight: 1.5 }}>
              Copied. Paste it into SMS, email or any app, then come back and{" "}
              <button
                type="button"
                onClick={markSent}
                style={{ border: 0, background: "none", font: "inherit", fontWeight: 700, color: C.plum, textDecoration: "underline", padding: 0, cursor: "pointer" }}
              >
                mark it as sent
              </button>
              .
            </div>
          )}
        </div>
      )}

      {mode === "card" && (
        <div style={{ marginTop: 22 }}>
          <label htmlFor="card-text" style={{ display: "block", fontSize: 14, fontWeight: 600 }}>
            Words for {first}&rsquo;s card
          </label>
          <textarea
            id="card-text"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 220))}
            rows={3}
            placeholder={`Dear ${first}, …`}
            style={{ width: "100%", boxSizing: "border-box", border: `1.5px solid ${C.line}`, borderRadius: 18, padding: 14, fontSize: 16, lineHeight: 1.5, fontFamily: "inherit", resize: "vertical", background: "#FFFFFF", color: C.nero, margin: "8px 0 16px" }}
          />
          <CardMaker headline={happy} text={text} first={first} onShared={markSent} />
        </div>
      )}

      {mode === "none" && (
        <div style={{ marginTop: 22 }}>
          <p style={{ margin: 0, fontSize: 14, color: C.muted, lineHeight: 1.6 }}>
            We&rsquo;ll stop nudging you to buy for this one. Your reminders for {first} stay on, so the day itself won&rsquo;t slip past.
          </p>
          <button
            type="button"
            className="a-abtn a-lg"
            style={{ ...primary, marginTop: 16 }}
            onClick={() => {
              setPlan(key, "none");
              setPhase("noted");
            }}
          >
            Confirm: no gift this time
          </button>
        </div>
      )}
    </Shell>
  );
}

function Shell({ onBack, eyebrow, children }: { onBack: () => void; eyebrow: string; children: ReactNode }) {
  return (
    <div style={{ background: PAGE_BG, minHeight: "100dvh", padding: "0 20px calc(env(safe-area-inset-bottom,0px) + 32px)" }}>
      <div
        style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          background: PAGE_BG,
          display: "flex",
          alignItems: "center",
          gap: 12,
          margin: "0 -20px",
          padding: "calc(env(safe-area-inset-top,0px) + 12px) 20px 10px",
        }}
      >
        <BackButton onClick={onBack} />
        <span className="a-eye" style={{ fontSize: 11 }}>
          {eyebrow}
        </span>
      </div>
      <div style={{ maxWidth: 480, margin: "0 auto" }}>{children}</div>
    </div>
  );
}

const primary: CSSProperties = {
  width: "100%",
  background: C.plum,
  color: "#FFFFFF",
  borderRadius: 14,
  minHeight: 54,
  fontSize: 15,
  boxShadow: "0 12px 24px -14px rgba(57,36,63,.75)",
};
const quiet: CSSProperties = {
  width: "100%",
  background: "#FFFFFF",
  color: C.plum,
  border: `1.5px solid ${C.line}`,
  borderRadius: 14,
  minHeight: 50,
  fontSize: 14,
};
const disabledBtn: CSSProperties = {
  width: "100%",
  background: "#F3EEE4",
  color: "#9A948C",
  borderRadius: 14,
  minHeight: 50,
  fontSize: 14,
  cursor: "not-allowed",
};
