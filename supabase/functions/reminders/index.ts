// Daily job (07:00 Lagos, scheduled in the database with pg_cron):
//  1. emails gift cards whose send date has arrived
//  2. emails reminders to signed-in customers whose people have a date coming up (one email per customer, catch-up included: see _shared/due.ts)
// Safe to call at any time: every email is recorded so nothing is sent twice.
// POST {} for the normal run, { preview: "you@example.com" } to send one sample reminder to that address only,
// or { test: true } from the app (signed in) to send the customer a test reminder for their next date.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { sendMail, sendGiftCardEmail, layout, p, esc, lagosToday, SITE_URL, TEAM } from "../_shared/mail.ts";
import { type Due, dueToday, whenText, dayPath, summary, caller, claimTest } from "../_shared/due.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** One email for everything due today: a single date gets its own note, several are listed together. */
function reminderMail(who: string, list: Due[], likes?: string) {
  if (list.length === 1) {
    const x = list[0];
    const when = whenText(x.n);
    return {
      subject: x.n === 0 ? `Today is ${x.name}'s ${x.label}` : `${x.name}'s ${x.label} is ${when}`,
      html: layout({
        preheader: x.n === 0 ? `Send ${x.first} a little love today` : `Time to pick something lovely for ${x.first}`,
        heading: x.n === 0 ? `Today is ${esc(x.name)}'s ${esc(x.label)}` : `${esc(x.name)}'s ${esc(x.label)} is ${when}`,
        cta: { label: x.n === 0 ? `Send ${x.first} a message` : `Choose a gift for ${x.first}`, url: SITE_URL + dayPath(x) },
        body: p(`Hello ${esc(who)}, a gentle nudge from Boxed by Dweenie.`) +
          (likes ? p(`<b>What ${esc(x.first)} likes:</b> ${esc(likes)}`) : "") +
          p(x.n === 0 ? "A warm message today means a lot. You can still send a gift card by email in minutes."
            : x.n > 3 ? "Order a few days ahead so delivery is never a rush." : "Order today and we will do our best to make it in time."),
      }),
    };
  }
  const rows = list.map((x) =>
    `<tr><td style="padding:9px 0;border-bottom:1px solid #eee"><a href="${esc(SITE_URL + dayPath(x))}" style="color:#292828;text-decoration:none"><b>${esc(x.name)}</b> &middot; ${esc(x.label)}</a></td><td align="right" style="padding:9px 0;border-bottom:1px solid #eee;color:${x.n <= 3 ? "#83252C" : "#6b655b"};font-weight:bold">${whenText(x.n)}</td></tr>`).join("");
  return {
    subject: `${list.length} special days coming up: ${summary(list, 2)}`,
    html: layout({
      preheader: summary(list),
      heading: `${list.length} special days coming up`,
      cta: { label: "Open my gifting plan", url: `${SITE_URL}/app/plan` },
      body: p(`Hello ${esc(who)}, a gentle nudge from Boxed by Dweenie.`) +
        `<table width="100%" style="margin:4px 0 14px">${rows}</table>` +
        p("Tap a name to choose a gift or send a message. Ordering a few days ahead keeps delivery calm."),
    }),
  };
}

/** Everything due today for one customer, claimed in reminder_log first so a second run sends nothing. */
// deno-lint-ignore no-explicit-any
async function claim(userId: string, list: Due[]) {
  const mine: Due[] = [];
  for (const x of list) {
    const { error } = await db.from("reminder_log").insert({ user_id: userId, key: x.key });
    if (!error) mine.push(x);
  }
  return mine;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    const today = lagosToday();
    const sample: Due = { personId: "x", dateId: "", name: "Mum", first: "Mum", label: "birthday", n: 7, lead: 7, on: today, key: "" };
    if (typeof b.preview === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.preview)) {
      const m = reminderMail("there", [sample], "Scented candles, fresh flowers");
      return json(await sendMail({ to: [b.preview], replyTo: TEAM[0], ...m }));
    }

    // "Send me a test reminder" in the app: a real-looking reminder for the customer's next date, to their own email only.
    if (b.test) {
      const me = await caller(db, req);
      if (!me?.email) return json({ ok: false, error: "Please sign in again." }, 401);
      if (!(await claimTest(db, me.id, today, "email"))) return json({ ok: false, error: "That's enough tests for today. Try again tomorrow." }, 429);
      const { data: row } = await db.from("user_data").select("value").eq("user_id", me.id).eq("key", "people").maybeSingle();
      // Every date, as if each had a reminder today, then take the closest one.
      const all = dueToday(((row?.value ?? []) as Record<string, unknown>[]).map((pp) => ({ ...pp, reminder: { channels: ["email"], daysBefore: [366] }, dates: ((pp.dates ?? []) as Record<string, unknown>[]).map((d) => ({ ...d, daysBefore: [366] })) })), today, "email");
      const next = all[0] ?? sample;
      const m = reminderMail(me.first, [next]);
      const res = await sendMail({ to: [me.email], replyTo: TEAM[0], subject: `Test: ${m.subject}`, html: m.html });
      return json({ ok: res.ok, to: me.email });
    }

    // Someone added their dates through a customer's "Add your dates" link: tell the customer once.
    if (typeof b.shared === "string" && /^[0-9a-f-]{36}$/.test(b.shared)) {
      const { data: row } = await db.from("shared_dates").update({ notified_at: new Date().toISOString() })
        .eq("id", b.shared).is("notified_at", null).select("owner,from_name,relationship,dates").maybeSingle();
      if (!row) return json({ ok: true, skipped: true });
      const { data: u } = await db.auth.admin.getUserById(row.owner);
      const email = u?.user?.email;
      if (!email) return json({ ok: false });
      const meta = u?.user?.user_metadata ?? {};
      const who = String(meta.first_name || meta.name || "there").split(" ")[0];
      const from = String(row.from_name).trim();
      const first = from.split(/\s+/)[0];
      const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
      const list = (Array.isArray(row.dates) ? row.dates : []).map((d: { label?: string; day: number; month: number }) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${esc(d.label || "Special day")}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #eee;font-weight:bold">${d.day} ${MONTHS[(d.month || 1) - 1]}</td></tr>`).join("");
      const res = await sendMail({
        to: [email], replyTo: TEAM[0],
        subject: `${first} added their special days to your Gift Calendar`,
        html: layout({ preheader: `${from} used your link. Reminders are set.`, heading: `${esc(first)} added their dates`,
          cta: { label: "See them in your calendar", url: `${SITE_URL}/app/people` },
          body: p(`Hello ${esc(who)}, <b>${esc(from)}</b>${row.relationship ? ` (${esc(String(row.relationship).toLowerCase())})` : ""} just used your link.`) +
            `<table width="100%" style="margin:6px 0 14px">${list}</table>` +
            p("They'll appear in your People list next time you open the app, with a reminder before each date.") }),
      });
      if (!res.ok) await db.from("shared_dates").update({ notified_at: null }).eq("id", b.shared);
      return json(res);
    }

    let cards = 0, reminders = 0;
    const { data: due } = await db.from("gift_cards").select("*").eq("status", "active").is("sent_at", null).not("send_on", "is", null).lte("send_on", today).limit(200);
    for (const c of due ?? []) {
      const { data: o } = await db.from("orders").select("customer").eq("ref", c.order_ref).maybeSingle();
      await sendGiftCardEmail(db, c, o?.customer?.name ?? "Someone", o?.customer?.email ?? ""); cards++;
    }

    const { data: rows } = await db.from("user_data").select("user_id,value").eq("key", "people").limit(5000);
    for (const r of rows ?? []) {
      const due = dueToday(r.value, today, "email");
      if (!due.length) continue;
      const mine = await claim(r.user_id, due);
      if (!mine.length) continue; // already sent
      const { data: u } = await db.auth.admin.getUserById(r.user_id);
      const email = u?.user?.email;
      const meta = u?.user?.user_metadata ?? {};
      if (!email) continue;
      const people = (Array.isArray(r.value) ? r.value : []) as { id?: string; notes?: { likes?: string } }[];
      const likes = mine.length === 1 ? people.find((pp) => pp.id === mine[0].personId)?.notes?.likes : undefined;
      const res = await sendMail({ to: [email], replyTo: TEAM[0], ...reminderMail(String(meta.first_name || meta.name || "there").split(" ")[0], mine, likes) });
      if (res.ok) reminders += mine.length;
      else for (const x of mine) await db.from("reminder_log").delete().eq("user_id", r.user_id).eq("key", x.key);
    }
    return json({ today, cards, reminders });
  } catch (e) {
    console.error(e);
    return json({ error: "failed" }, 500);
  }
});
