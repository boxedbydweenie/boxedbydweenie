// Which saved dates need a reminder today. Shared by the email job (reminders) and the phone job (push-reminders).
//
// How it decides:
//  - Each date has its own reminder days (daysBefore), or falls back to the person's list.
//  - Catch-up: we send for the closest reminder day that has already been reached, not only on the exact day.
//    So someone added 10 days before a birthday with a "2 weeks before" reminder is told straight away,
//    and a missed morning run is made up the next day. Each reminder day is sent once per occurrence.
//  - Phone notifications also arrive on the day itself (lead 0).

export const DAY = 86400_000;

type Dt = { id?: string; day?: number; month?: number; label?: string; type?: string; daysBefore?: unknown };
type Pn = { id?: string; name?: string; dates?: Dt[]; reminder?: { channels?: string[]; daysBefore?: unknown } };

export type Due = {
  personId: string;
  dateId: string;
  name: string;
  first: string;
  label: string;
  /** Days until the date (0 = today). */
  n: number;
  /** The reminder day this send counts as. */
  lead: number;
  /** Occurrence date, YYYY-MM-DD. */
  on: string;
  /** Unique per person, date, occurrence and reminder day: written to reminder_log so nothing is sent twice. */
  key: string;
};

/** Days from today (YYYY-MM-DD, Lagos) to the next time day/month comes round, and that date. */
export function nextOccurrence(day: number, month: number, today: string) {
  const t = Date.parse(today + "T00:00:00Z");
  const y = new Date(t).getUTCFullYear();
  let d = Date.UTC(y, month - 1, day);
  if (d < t) d = Date.UTC(y + 1, month - 1, day);
  return { n: Math.round((d - t) / DAY), on: new Date(d).toISOString().slice(0, 10) };
}

const nums = (v: unknown) =>
  Array.isArray(v) ? v.map(Number).filter((x) => Number.isFinite(x) && x >= 0 && x <= 366) : [];

/** The smallest reminder day that is on or after today's distance, or null if none has been reached. */
export function dueLead(n: number, leads: number[]): number | null {
  const reached = leads.filter((l) => n <= l);
  return reached.length ? Math.min(...reached) : null;
}

export function dueToday(people: unknown, today: string, channel: "email" | "push"): Due[] {
  const out: Due[] = [];
  for (const person of (Array.isArray(people) ? people : []) as Pn[]) {
    if (!person?.id || !person.name) continue;
    if (channel === "email" && !person.reminder?.channels?.includes("email")) continue;
    for (const d of Array.isArray(person.dates) ? person.dates : []) {
      if (!d?.day || !d?.month) continue;
      const { n, on } = nextOccurrence(Number(d.day), Number(d.month), today);
      const own = nums(d.daysBefore);
      const leads = own.length ? own : nums(person.reminder?.daysBefore);
      if (channel === "push") leads.push(0);
      const lead = dueLead(n, leads);
      if (lead === null) continue;
      const name = String(person.name).trim();
      out.push({
        personId: person.id,
        dateId: String(d.id ?? ""),
        name,
        first: name.split(/\s+/)[0] || name,
        label: d.label || (d.type === "anniversary" ? "anniversary" : d.type === "birthday" ? "birthday" : "special day"),
        n,
        lead,
        on,
        key: `${person.id}:${d.id}:${on}:${lead}${channel === "push" ? ":push" : ""}`,
      });
    }
  }
  return out.sort((a, b) => a.n - b.n);
}

export const whenText = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** Link that opens the app on that person's day (gift or message). */
export const dayPath = (x: Due) => `/app/day/${x.personId}${x.dateId ? `?date=${encodeURIComponent(x.dateId)}` : ""}`;

/** The newest dates first, by how close they are, for a one-line summary. */
export const summary = (list: Due[], max = 3) => {
  const parts = list.slice(0, max).map((x) => `${x.first}'s ${x.label} ${whenText(x.n)}`);
  return parts.join(", ") + (list.length > max ? ` and ${list.length - max} more` : "");
};

/** The signed-in customer behind a request, from its Authorization header, or null. */
// deno-lint-ignore no-explicit-any
export async function caller(db: any, req: Request): Promise<{ id: string; email: string | null; first: string } | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  const u = data?.user;
  if (!u) return null;
  const m = u.user_metadata ?? {};
  return { id: u.id, email: u.email ?? null, first: String(m.first_name || m.name || "there").split(" ")[0] };
}

/** At most `max` test reminders per person per day (each channel counts separately). */
// deno-lint-ignore no-explicit-any
export async function claimTest(db: any, userId: string, today: string, channel: string, max = 5) {
  for (let i = 1; i <= max; i++) {
    const { error } = await db.from("reminder_log").insert({ user_id: userId, key: `test:${channel}:${today}:${i}` });
    if (!error) return true;
  }
  return false;
}
