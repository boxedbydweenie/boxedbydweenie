// Gift Calendar push notifications.
//  POST { key: true }  -> the public key the app needs to subscribe a phone (keys are created on first use)
//  POST {}             -> the daily run (07:05 Lagos): sends a push on the same days as the email reminders
// Every push is recorded in reminder_log, so a reminder is never sent twice. Dead subscriptions are removed.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const DAY = 86400_000;
/** Lagos is UTC+1 all year. */
const lagosToday = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const CONTACT = Deno.env.get("NOTIFY_EMAIL")?.split(",")[0]?.trim() || "hello@boxedbydweenie.com";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function keys() {
  const { data } = await db.from("push_config").select("public_key,private_key").eq("id", 1).maybeSingle();
  if (data) return { publicKey: data.public_key as string, privateKey: data.private_key as string };
  const k = webpush.generateVAPIDKeys();
  await db.from("push_config").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
  const { data: again } = await db.from("push_config").select("public_key,private_key").eq("id", 1).single();
  return { publicKey: again!.public_key as string, privateKey: again!.private_key as string };
}

function daysUntil(day: number, month: number, today: string) {
  const t = Date.parse(today + "T00:00:00Z");
  const y = new Date(t).getUTCFullYear();
  let d = Date.UTC(y, month - 1, day);
  if (d < t) d = Date.UTC(y + 1, month - 1, day);
  return Math.round((d - t) / DAY);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    const k = await keys();
    if (b.key) return json({ publicKey: k.publicKey });
    webpush.setVapidDetails(`mailto:${CONTACT}`, k.publicKey, k.privateKey);

    const today = lagosToday();
    const { data: subs } = await db.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").limit(5000);
    const byUser = new Map<string, { endpoint: string; p256dh: string; auth: string }[]>();
    for (const s of subs ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
    if (!byUser.size) return json({ today, sent: 0, subscribers: 0 });

    let sent = 0;
    const { data: rows } = await db.from("user_data").select("user_id,value").eq("key", "people").in("user_id", [...byUser.keys()]).limit(2000);
    for (const r of rows ?? []) {
      const people = Array.isArray(r.value) ? r.value : [];
      for (const person of people) {
        const rem = person?.reminder;
        for (const d of Array.isArray(person.dates) ? person.dates : []) {
          if (!d?.day || !d?.month) continue;
          const n = daysUntil(Number(d.day), Number(d.month), today);
          const leads = Array.isArray(d.daysBefore) && d.daysBefore.length ? d.daysBefore : Array.isArray(rem?.daysBefore) ? rem.daysBefore : [];
          if (!leads.map(Number).includes(n)) continue;
          const key = `${person.id}:${d.id}:${today.slice(0, 4)}:${n}:push`;
          const { error } = await db.from("reminder_log").insert({ user_id: r.user_id, key });
          if (error) continue; // already sent
          const label = d.label || (d.type === "anniversary" ? "anniversary" : "special day");
          const when = n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
          const payload = JSON.stringify({
            title: `${person.name}'s ${label} is ${when}`,
            body: n <= 3 ? "Order today and we'll do our best to make it in time." : "Tap to choose a gift or write a message.",
            url: `/app/day/${person.id}`,
            tag: key,
          });
          let delivered = 0;
          for (const s of byUser.get(r.user_id) ?? []) {
            try {
              await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
              delivered++;
            } catch (e) {
              const code = (e as { statusCode?: number }).statusCode;
              if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
            }
          }
          if (delivered) sent++; else await db.from("reminder_log").delete().eq("user_id", r.user_id).eq("key", key);
        }
      }
    }
    return json({ today, sent, subscribers: byUser.size });
  } catch (e) {
    console.error(e);
    return json({ error: "failed" }, 500);
  }
});
