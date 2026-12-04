import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/api";
import { customerClient } from "@/lib/supabase";
import { track } from "@/lib/appAnalytics";

/** Push reminders: the phone subscribes once, and our server sends on the same days as the email reminders. */
export const pushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

const b64ToBytes = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const bytesToB64 = (buf: ArrayBuffer | null) =>
  buf ? btoa(String.fromCharCode(...new Uint8Array(buf))) : "";

async function serverKey(): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/push-reminders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
    body: JSON.stringify({ key: true }),
  });
  const data = (await res.json().catch(() => ({}))) as { publicKey?: string };
  if (!res.ok || !data.publicKey) throw new Error("no key");
  return data.publicKey;
}

/**
 * Ask permission, subscribe this phone and save it to the account.
 * Returns "granted", "denied" or "error". A permission of "granted" without a saved subscription still counts as an error,
 * so the app never tells someone reminders are on when they are not.
 */
export async function enablePush(): Promise<"granted" | "denied" | "error"> {
  if (!pushSupported()) return "error";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "error";
  try {
    const reg = await navigator.serviceWorker.ready;
    const key = await serverKey();
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
    const { data: auth } = await customerClient().auth.getUser();
    const uid = auth.user?.id;
    if (!uid) return "error";
    const { error } = await customerClient()
      .from("push_subscriptions")
      .upsert(
        { endpoint: sub.endpoint, user_id: uid, p256dh: bytesToB64(sub.getKey("p256dh")), auth: bytesToB64(sub.getKey("auth")) },
        { onConflict: "endpoint" },
      );
    if (error) return "error";
    track("push_enabled");
    void reg.showNotification("Reminders are on", {
      body: "We'll nudge you before every birthday and special day.",
      icon: "/app/icon-192.png",
    });
    return "granted";
  } catch {
    return "error";
  }
}

/** Is this phone switched on for reminders? "unsupported" on iPhone until the app is added to the home screen. */
export async function pushStatus(): Promise<"on" | "off" | "blocked" | "unsupported"> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  try {
    const reg = await navigator.serviceWorker.ready;
    return (await reg.pushManager.getSubscription()) ? "on" : "off";
  } catch {
    return "off";
  }
}

/** Stop reminders on this phone only (other phones and email stay as they are). */
export async function disablePush(): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return true;
    await customerClient().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
    return true;
  } catch {
    return false;
  }
}

type Reply = { ok?: boolean; error?: string; to?: string; devices?: number };

async function callAsMe(fn: string, body: unknown) {
  const { data } = await customerClient().auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, error: "Please sign in again." } as Reply;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }).catch(() => null);
  return ((await res?.json().catch(() => null)) ?? { ok: false }) as Reply;
}

/** "Send me a test reminder": one email to the signed-in customer and a notification to each phone they switched on. */
export async function sendTestReminder() {
  const [mail, push] = await Promise.all([callAsMe("reminders", { test: true }), callAsMe("push-reminders", { test: true })]);
  return {
    email: mail.ok === true ? String(mail.to ?? "") : null,
    devices: Number(push.devices ?? 0),
    error: (mail.ok ? null : mail.error) ?? (push.ok || push.devices === 0 ? null : push.error) ?? null,
  };
}
