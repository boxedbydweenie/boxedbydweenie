/**
 * Gift Calendar app analytics (app only: nothing here runs on the website).
 *
 * Three destinations for every event:
 * 1. Our own `app_events` table in Supabase, which feeds the admin Gift Calendar page. No names, emails or dates.
 * 2. Google Tag Manager's dataLayer (GTM-W58DB7KB), where the GA4 tag picks it up.
 * 3. Microsoft Clarity (zno45569lb) as a custom event, so recordings can be filtered by it.
 *
 * Third-party scripts load only on the live site (boxedbydweenie.com) and only once someone opens /app.
 */
import { useEffect } from "react";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/api";

export const GTM_ID = "GTM-W58DB7KB";
export const CLARITY_ID = "zno45569lb";

export type AppEvent =
  | "app_open" | "page_view" | "signed_up" | "signed_in" | "person_added" | "occasion_added" | "invite_shared"
  | "greet_choice" | "gift_flow_start" | "gift_chosen" | "voucher_start" | "checkout_start" | "install_prompt"
  | "app_installed" | "push_enabled" | "plan_viewed" | "import_people";

type Props = Record<string, string | number | boolean | null | undefined>;
type W = Window & { dataLayer?: unknown[]; clarity?: ((...a: unknown[]) => void) & { q?: unknown[] } };

const LIVE_HOST = /(^|\.)boxedbydweenie\.com$/i;
const DEBUG_KEY = "bbd-analytics-debug";

const safe = <T,>(f: () => T, fallback: T): T => { try { return f(); } catch { return fallback; } };
const isBrowser = () => typeof window !== "undefined";
const inApp = () => isBrowser() && /^\/app(\/|$)/.test(window.location.pathname);
/** Live site, or a test run that switched analytics on by hand. Keeps local testing out of the real numbers. */
const enabled = () => isBrowser() && (LIVE_HOST.test(window.location.hostname) || safe(() => localStorage.getItem(DEBUG_KEY) === "1", false));
const thirdPartyAllowed = () => isBrowser() && LIVE_HOST.test(window.location.hostname);

const rid = () => safe(() => crypto.randomUUID().replace(/-/g, ""), Math.random().toString(36).slice(2) + Date.now().toString(36));
function visitorId() {
  return safe(() => {
    let v = localStorage.getItem("bbd-visitor");
    if (!v) { v = rid(); localStorage.setItem("bbd-visitor", v); }
    return v;
  }, "anon-" + rid().slice(0, 12));
}
function sessionId() {
  return safe(() => {
    let s = sessionStorage.getItem("bbd-session");
    if (!s) { s = rid(); sessionStorage.setItem("bbd-session", s); }
    return s;
  }, "s-" + rid().slice(0, 12));
}
const device = (): "phone" | "tablet" | "desktop" => {
  const w = Math.min(screen.width, screen.height);
  return w < 600 ? "phone" : w < 1000 && /Mobi|Tablet|iPad|Android/i.test(navigator.userAgent) ? "tablet" : "desktop";
};
const standalone = () => safe(() => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true, false);

/** Only short, non-personal values are kept: no free text that could hold a name or a message. */
function clean(props: Props = {}) {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    out[k.slice(0, 30)] = typeof v === "string" ? v.slice(0, 60) : v;
  }
  return out;
}

let loaded = false;
/** Loads Tag Manager and Clarity once, the first time the app opens on the live site. */
export function loadAppAnalytics() {
  if (loaded || !thirdPartyAllowed() || !inApp()) return;
  loaded = true;
  const w = window as W;
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js", app: "gift-calendar" });
  const g = document.createElement("script");
  g.async = true;
  g.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(g);

  if (!w.clarity) {
    const q = function (...a: unknown[]) { (q.q = q.q || []).push(a); } as ((...a: unknown[]) => void) & { q?: unknown[] };
    w.clarity = q;
  }
  const c = document.createElement("script");
  c.async = true;
  c.src = `https://www.clarity.ms/tag/${CLARITY_ID}`;
  document.head.appendChild(c);
  w.clarity("set", "app", "gift-calendar");
}

/** Leaving the app for the website inside the same tab: stop Clarity recording website pages. */
export function pauseAppAnalytics() {
  const w = window as W;
  safe(() => w.clarity?.("stop"), undefined);
}
export function resumeAppAnalytics() {
  const w = window as W;
  if (loaded) safe(() => w.clarity?.("start"), undefined);
}

/** Tell GA/Clarity a bit about the signed-in person (never their name or email). */
export function identifyAppUser(user: { entity?: string | undefined } | null) {
  if (!isBrowser() || !thirdPartyAllowed()) return;
  const w = window as W;
  const type = user ? user.entity === "corporate" ? "corporate" : user.entity === "individual" ? "individual" : "account" : "guest";
  w.dataLayer?.push({ event: "app_user", user_type: type, signed_in: Boolean(user) });
  safe(() => w.clarity?.("set", "user_type", type), undefined);
}

let queue: Record<string, unknown>[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
/** The signed-in customer's token, read straight from storage so it also works while the page is closing. */
function customerToken(): string | null {
  return safe(() => {
    const raw = localStorage.getItem("bbd-customer-auth");
    if (!raw) return null;
    const s = JSON.parse(raw) as { access_token?: string; expires_at?: number };
    return s.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now() + 30_000) ? s.access_token : null;
  }, null);
}
/** Sends queued events. keepalive lets the request finish even if the page is closing or reloading. */
function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  const rows = queue; queue = [];
  if (!rows.length) return;
  const token = customerToken();
  safe(() => {
    void fetch(`${SUPABASE_URL}/rest/v1/app_events`, {
      method: "POST", keepalive: true,
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token ?? SUPABASE_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(rows),
    }).catch(() => undefined);
  }, undefined);
}

/** Record one moment in the app. Safe to call anywhere: it never throws and never blocks the screen. */
export function track(name: AppEvent, props?: Props, path?: string) {
  if (!isBrowser() || !inApp()) return;
  const p = clean(props);
  const w = window as W;
  if (thirdPartyAllowed()) {
    w.dataLayer = w.dataLayer || [];
    if (name === "page_view") w.dataLayer.push({ event: "app_page_view", page_path: window.location.pathname, page_location: window.location.href, page_title: document.title, app_screen: path });
    else w.dataLayer.push({ event: name, ...p });
    if (name !== "page_view") safe(() => w.clarity?.("event", name), undefined);
  }
  if (!enabled()) return;
  queue.push({
    visitor: visitorId(), session: sessionId(), name, path: (path ?? window.location.pathname).slice(0, 120),
    props: p, device: device(), standalone: standalone(),
  });
  if (name === "checkout_start") flush(); // the page is about to leave for Paystack
  else if (!timer) timer = setTimeout(flush, 1500);
}

if (isBrowser()) {
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  window.addEventListener("appinstalled", () => track("app_installed"));
}

/** Record a moment once, when a screen first opens. */
export function useTrackOnce(name: AppEvent, props?: Props) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => track(name, props), []);
}
