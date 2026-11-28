import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { usePeople } from "@/hooks/use-calendar";
import { nextDateFor } from "@/services/calendar";
import { BackButton, C, occasionTitle } from "@/components/app/kit";

/**
 * Choose how to mark an occasion: a gift, your own message, or nothing this time.
 * A message is written by the person and sent with the phone's own share options.
 */
export const Route = createFileRoute("/app/greet/$personId")({
  component: GreetScreen,
});

type Choice = "gift" | "message" | "none";

function GreetScreen() {
  const { personId } = Route.useParams();
  const navigate = useNavigate();
  const person = usePeople().find((p) => p.id === personId);
  const [choice, setChoice] = useState<Choice>("message");
  const [text, setText] = useState("");
  const next = person ? nextDateFor(person) : null;
  const first = person?.name.split(" ")[0] ?? "";
  const title = next
    ? occasionTitle(next.date.label, next.date.type, next.date.year, next.on)
    : "";

  if (!person || !next) {
    return (
      <section style={{ padding: "64px 22px 0", textAlign: "center" }}>
        <h1 className="a-dsp" style={{ fontSize: 30 }}>Choose who it&rsquo;s for</h1>
        <Link to="/app/people" style={{ display: "inline-block", marginTop: 16, fontWeight: 600, color: C.plum }}>
          Go to your people
        </Link>
      </section>
    );
  }

  const share = async () => {
    const msg = text.trim();
    if (!msg) return;
    try {
      if (navigator.share) {
        await navigator.share({ text: msg, title: `For ${first}` });
        return;
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(msg);
      toast.success("Copied. Paste it into WhatsApp, SMS or email.");
    } catch {
      toast.error("Could not copy. Select the text and copy it.");
    }
  };

  const OPTIONS: { key: Choice; label: string; sub: string }[] = [
    { key: "gift", label: "Send a gift", sub: "Choose something from the shop" },
    { key: "message", label: "Send a message", sub: "Write your own, then share it from your phone" },
    { key: "none", label: "Not sending a gift", sub: "Keep the reminder, skip the gift" },
  ];

  return (
    <div style={{ padding: "0 22px 32px", background: "#FFFFFF", minHeight: "100dvh" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "calc(env(safe-area-inset-top,0px) + 14px) 0 12px",
        }}
      >
        <BackButton onClick={() => void navigate({ to: "/app/people/$personId", params: { personId } })} />
        <div className="a-eye" style={{ flex: 1 }}>{title}</div>
      </div>
      <h1 className="a-dsp" style={{ fontSize: 30, margin: "6px 0 0", color: C.plum }}>
        For <span className="a-name" style={{ color: C.goldText }}>{first}</span>
      </h1>
      <p style={{ margin: "6px 0 0", fontSize: 14, color: C.muted }}>How would you like to mark it?</p>

      <div role="radiogroup" aria-label="How to mark the occasion" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 18 }}>
        {OPTIONS.map((o) => {
          const on = choice === o.key;
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setChoice(o.key)}
              style={{
                textAlign: "left",
                background: on ? C.plum : "#FFFFFF",
                color: on ? "#FFFFFF" : C.nero,
                border: `1.5px solid ${on ? C.plum : C.line}`,
                borderRadius: 20,
                padding: "16px 18px",
                cursor: "pointer",
                font: "inherit",
              }}
            >
              <strong style={{ display: "block", fontSize: 16 }}>{o.label}</strong>
              <span style={{ fontSize: 13, color: on ? "rgba(255,255,255,.8)" : C.muted }}>{o.sub}</span>
            </button>
          );
        })}
      </div>

      {choice === "gift" && (
        <button
          type="button"
          className="a-abtn a-lg"
          onClick={() => void navigate({ to: "/app/send/$personId", params: { personId } })}
          style={{ marginTop: 22, width: "100%", background: C.gold, color: C.nero }}
        >
          Choose a gift for {first}
        </button>
      )}

      {choice === "message" && (
        <div style={{ marginTop: 22 }}>
          <label htmlFor="greet-text" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
            Your message to {first}
          </label>
          <textarea
            id="greet-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder={`Write your message to ${first}…`}
            style={{
              width: "100%",
              boxSizing: "border-box",
              border: `1.5px solid ${C.line}`,
              borderRadius: 18,
              padding: 14,
              fontSize: 16,
              fontFamily: "inherit",
              resize: "vertical",
              background: "#FFFFFF",
            }}
          />
          <button
            type="button"
            className="a-abtn a-lg"
            disabled={!text.trim()}
            onClick={() => void share()}
            style={{
              marginTop: 14,
              width: "100%",
              background: text.trim() ? C.plum : C.line,
              color: text.trim() ? "#FFFFFF" : C.muted,
            }}
          >
            Share message
          </button>
          <p style={{ margin: "10px 0 0", fontSize: 12, color: C.muted, textAlign: "center" }}>
            Opens your phone&rsquo;s share options: WhatsApp, SMS, email and more.
          </p>
        </div>
      )}

      {choice === "none" && (
        <div style={{ marginTop: 22 }}>
          <p style={{ margin: 0, fontSize: 14, color: C.muted, lineHeight: 1.6 }}>
            No gift this time. Your reminders for {first} stay on, so you still get a nudge before {title}.
          </p>
          <Link
            to="/app"
            className="a-abtn a-lg"
            style={{ marginTop: 18, width: "100%", background: C.plum, color: "#FFFFFF" }}
          >
            Done
          </Link>
        </div>
      )}
    </div>
  );
}
