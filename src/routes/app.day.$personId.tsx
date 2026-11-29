import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { usePeople } from "@/hooks/use-calendar";
import { daysUntil, nextDateFor, nextOccurrence, todayIso } from "@/services/calendar";
import { BackButton, C, PAGE_BG, avatarColour, goBack, longDate, occasionTitle } from "@/components/app/kit";
import { DayActions } from "@/components/app/DayActions";
import { planKey, setPlan, usePlans } from "@/components/app/plans";

/** One person's day: everything you can do for it, in one place. */
export const Route = createFileRoute("/app/day/$personId")({
  validateSearch: z.object({
    /** Which of their dates, by id. Falls back to their next one. */
    date: z.string().max(80).optional().catch(undefined),
  }),
  component: DayScreen,
});

function DayScreen() {
  const { personId } = Route.useParams();
  const { date: dateId } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const person = usePeople().find((p) => p.id === personId);
  const plans = usePlans();
  const back = () => goBack(router.history, () => void navigate({ to: "/app" }));

  const chosen = person?.dates.find((d) => d.id === dateId);
  const next = person
    ? chosen
      ? { date: chosen, on: nextOccurrence(chosen) }
      : nextDateFor(person)
    : null;

  if (!person || !next) {
    return (
      <div style={{ background: PAGE_BG, minHeight: "100dvh", padding: "calc(env(safe-area-inset-top,0px) + 20px) 22px", textAlign: "center" }}>
        <h1 className="a-dsp" style={{ fontSize: 30, color: C.plum, marginTop: 60 }}>
          We couldn&rsquo;t find that day
        </h1>
        <Link to="/app" className="a-abtn a-lg a-ink" style={{ marginTop: 22 }}>
          Back to Home
        </Link>
      </div>
    );
  }

  const first = person.name.trim().split(/\s+/)[0] ?? person.name;
  const title = occasionTitle(next.date.label, next.date.type, next.date.year, next.on);
  const days = daysUntil(next.on, todayIso());
  const key = planKey(person.id, next.on);
  const plan = plans[key];

  return (
    <div style={{ background: PAGE_BG, minHeight: "100dvh", padding: "0 20px calc(env(safe-area-inset-bottom,0px) + 36px)" }}>
      <div style={{ maxWidth: 480, margin: "0 auto" }}>
        <div style={{ position: "sticky", top: 0, zIndex: 10, background: PAGE_BG, display: "flex", alignItems: "center", gap: 12, margin: "0 -20px", padding: "calc(env(safe-area-inset-top,0px) + 12px) 20px 10px" }}>
          <BackButton onClick={back} />
        </div>

        <section style={{ textAlign: "center", paddingTop: 8 }}>
          <span
            aria-hidden="true"
            style={{ width: 84, height: 84, borderRadius: "50%", margin: "0 auto", ...avatarColour(person.id), display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'EB Garamond',Georgia,serif", fontSize: 38, overflow: "hidden" }}
          >
            {person.photo ? <img src={person.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : first.slice(0, 1).toUpperCase()}
          </span>
          <div className="a-eye" style={{ fontSize: 11, marginTop: 16 }}>
            {days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`}
          </div>
          <h1 className="a-dsp" style={{ fontSize: 34, color: C.plum, marginTop: 6, lineHeight: 1.08 }}>
            {person.name}&rsquo;s {title.replace(new RegExp(`^${first}'?s?\\s*`, "i"), "")}
          </h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: C.muted }}>{longDate(next.on)}</p>
          {plan === "message" && (
            <span className="a-pill" style={{ background: "#E3F0E9", color: C.forest, marginTop: 12 }}>
              Message sent
            </span>
          )}
        </section>

        <div style={{ marginTop: 26 }}>
          <div className="a-eye" style={{ fontSize: 11, marginBottom: 10 }}>
            How would you like to mark it?
          </div>
          <DayActions personId={person.id} first={first} plan={plan === "none" ? "none" : undefined} onUndoPlan={() => setPlan(key, null)} />
        </div>

        <Link to="/app/people/$personId" params={{ personId: person.id }} style={{ display: "block", textAlign: "center", marginTop: 14, fontSize: 13.5, fontWeight: 600, color: C.plum }}>
          See {first}&rsquo;s profile
        </Link>
      </div>
    </div>
  );
}
