// Phone (push) notifications for reminders.
//  POST { key: true }  -> the public key the app needs to subscribe a phone (keys are created on first use)
//  POST {}             -> the daily run (07:05 Lagos): same reminder days as email, catch-up included, plus one on the day itself
//  POST { test: true } -> from the app (signed in): a test notification to every phone this customer has switched on
// One notification per customer per morning: a single date gets its own, several are grouped (see _shared/due.ts).
// Every push is recorded in reminder_log, so a reminder is never sent twice. Dead subscriptions are removed.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";
import { type Due, dueToday, whenText, dayPath, summary, caller, claimTest } from "../_shared/due.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
/** Lagos is UTC+1 all year. */
const lagosToday = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const CONTACT = Deno.env.get("NOTIFY_EMAIL")?.split(",")[0]?.trim() || "hello@boxedbydweenie.com";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Sub = { endpoint: string; p256dh: string; auth: string };

async function keys() {
  const { data } = await db.from("push_config").select("public_key,private_key").eq("id", 1).maybeSingle();
  if (data) return { publicKey: data.public_key as string, privateKey: data.private_key as string };
  const k = webpush.generateVAPIDKeys();
  await db.from("push_config").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
  const { data: again } = await db.from("push_config").select("public_key,private_key").eq("id", 1).single();
  return { publicKey: again!.public_key as string, privateKey: again!.private_key as string };
}

function message(list: Due[], tag: string) {
  if (list.length === 1) {
    const x = list[0];
    return {
      title: x.n === 0 ? `Today is ${x.name}'s ${x.label}` : `${x.name}'s ${x.label} is ${whenText(x.n)}`,
      body: x.n === 0 ? `Send ${x.first} a little love. Tap to write a message or send a gift.`
        : x.n <= 3 ? "Order today and we'll do our best to make it in time."
        : "Tap to choose a gift or write a message.",
      url: dayPath(x),
      tag,
    };
  }
  return { title: `${list.length} special days coming up`, body: summary(list), url: "/app/plan", tag };
}

/** Sends to every phone; returns how many took it. Phones that no longer exist are forgotten. */
async function deliver(subs: Sub[], payload: string) {
  let ok = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    }
  }
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    const k = await keys();
    if (b.key) return json({ publicKey: k.publicKey });
    webpush.setVapidDetails(`mailto:${CONTACT}`, k.publicKey, k.privateKey);
    const today = lagosToday();

    if (b.test) {
      const me = await caller(db, req);
      if (!me) return json({ ok: false, error: "Please sign in again." }, 401);
      const { data: subs } = await db.from("push_subscriptions").select("endpoint,p256dh,auth").eq("user_id", me.id);
      if (!subs?.length) return json({ ok: false, devices: 0 });
      if (!(await claimTest(db, me.id, today, "push"))) return json({ ok: false, error: "That's enough tests for today. Try again tomorrow." }, 429);
      const devices = await deliver(subs, JSON.stringify({
        title: `It works, ${me.first}!`,
        body: "This is how your reminders will arrive, a few days before each special day.",
        url: "/app",
        tag: `test:${today}`,
      }));
      return json({ ok: devices > 0, devices });
    }

    const { data: subs } = await db.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").limit(5000);
    const byUser = new Map<string, Sub[]>();
    for (const s of subs ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
    if (!byUser.size) return json({ today, sent: 0, subscribers: 0 });

    let sent = 0;
    const { data: rows } = await db.from("user_data").select("user_id,value").eq("key", "people").in("user_id", [...byUser.keys()]).limit(5000);
    for (const r of rows ?? []) {
      const due = dueToday(r.value, today, "push");
      const mine: Due[] = [];
      for (const x of due) {
        const { error } = await db.from("reminder_log").insert({ user_id: r.user_id, key: x.key });
        if (!error) mine.push(x); // otherwise already sent
      }
      if (!mine.length) continue;
      const delivered = await deliver(byUser.get(r.user_id) ?? [], JSON.stringify(message(mine, `reminders:${today}`)));
      if (delivered) sent += mine.length;
      else for (const x of mine) await db.from("reminder_log").delete().eq("user_id", r.user_id).eq("key", x.key);
    }
    return json({ today, sent, subscribers: byUser.size });
  } catch (e) {
    console.error(e);
    return json({ error: "failed" }, 500);
  }
});
