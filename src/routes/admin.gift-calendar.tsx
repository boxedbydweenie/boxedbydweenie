import { createFileRoute } from "@tanstack/react-router";
import {
  Building2, CalendarHeart, Download, Gift, HeartHandshake, Link2, MailCheck, MousePointerClick, RefreshCw, Smartphone, Sparkles, UserPlus, Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/lib/supabase";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/utils";
import { OCCASIONS } from "@/data/occasions";
import { Hero, Metric } from "@/components/admin/AdminBits";
import { Card } from "@/components/admin/EmailBits";
import { humanAgo } from "@/components/admin/AdminData";

export const Route = createFileRoute("/admin/gift-calendar")({ component: GiftCalendarAnalytics });

/* ---------- Shape of admin_gift_calendar_analytics() ---------- */
interface Day { date: string; signups: number; visitors: number; people_added: number; gifts_started: number; paid_orders: number; revenue: number; replies: number; reminders: number }
interface Signup { name: string | null; email: string; entity?: string | null; company?: string | null; role?: string | null; department?: string | null; phone?: string | null; created_at: string; last_sign_in_at?: string | null; people: number }
interface Data {
  days: number; since: string; generated_at: string; tracking_since: string | null;
  accounts: { total: number; new: number; calendar_users: number; with_people: number; corporate: number; individual: number; not_stated: number; with_phone: number; push_devices: number; push_users: number };
  activity: { dau: number; wau: number; mau: number; visitors: number; signed_in_visitors: number; sessions: number; page_views: number; installed_visitors: number; installs: number; devices: Record<string, number>; top_pages: { path: string; views: number; visitors: number }[] };
  dates: {
    people: number; dates: number; per_user: number | null; next_30: number; next_7: number; with_budget: number; avg_budget: number | null;
    types: Record<string, number>; relationships: { label: string; count: number }[]; months: { month: number; count: number }[];
    own_occasions: number; top_moments: { slug: string; users: number }[];
    invite_links: number; shared_replies: number; shared_replies_period: number; owners_with_replies: number; reminders_sent: number; reminders_total: number;
  };
  gifting: {
    funnel: { step: string; count: number }[]; greet_choices: Record<string, number>;
    orders: number; paid_orders: number; revenue: number; revenue_all_time: number; paid_all_time: number; avg_order: number | null; abandoned: number;
    vouchers: number; voucher_value: number; site_revenue: number; top_products: { name: string; qty: number; revenue: number }[];
  };
  daily: Day[]; corporate_signups: Signup[]; recent_signups: Signup[];
}

/* ---------- Brand palette (matches the app) ---------- */
const PLUM = "#39243F", GOLD = "#E7B93B", GREEN = "#263D35", OX = "#83252C", CORAL = "#EB826C", SAGE = "#86BAA3", INK = "#292828";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PERIODS = [7, 30, 90] as const;

const SCREENS: Record<string, string> = {
  "/app/": "Home", "/app": "Home", "/app/people/": "People", "/app/people/$personId": "A person", "/app/people/new": "Add a person",
  "/app/calendar": "Calendar", "/app/plan": "Gifting plan", "/app/shop/": "Shop", "/app/shop/$slug": "A product", "/app/bag": "Bag",
  "/app/checkout": "Checkout", "/app/send/$personId": "Send a gift", "/app/greet/$personId": "On the day", "/app/day/$personId": "Their day",
  "/app/vouchers": "Vouchers", "/app/share": "Ask for their dates", "/app/add/$code": "Friend adds dates", "/app/account": "Account",
  "/app/orders": "Orders", "/app/order/$id": "An order", "/app/occasion/$slug": "Occasion page", "/app/signin": "Sign in / up",
  "/app/welcome": "Welcome", "/app/invite": "Invite friends", "/app/reset": "Reset password",
};
const GREET: Record<string, string> = { gift: "Send a gift", message: "Write a message", card: "Make a card", none: "No gift this time", skip: "No gift this time" };
const TYPES: Record<string, string> = { birthday: "Birthdays", anniversary: "Anniversaries", custom: "Something else", other: "Other" };
const occasionName = (slug: string) => OCCASIONS.find((o) => o.slug === slug)?.name ?? slug.replace(/-/g, " ");
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const short = (iso: string) => new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const n = (v: number | null | undefined) => (v ?? 0).toLocaleString("en-NG");

function GiftCalendarAnalytics() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    const { data: d, error: e } = await supabase().rpc("admin_gift_calendar_analytics", { p_days: days });
    if (e) setError(e.message.includes("not allowed") ? "Your account is not on the team list for this page." : "We couldn't load the numbers. Check your connection and try again.");
    else setData(d as Data);
    setLoading(false);
  }, [days]);
  useEffect(() => { void load(); }, [load]);

  const d = data;
  return <div className="space-y-8">
    <Hero eyebrow="Gifting & Community" title="Gift Calendar" accent={GOLD}
      blurb="Who is signing up, what they are saving, and how dates turn into gifts. App only: the website is not counted here."
      aside={<div className="flex flex-col items-end gap-3">
        <div role="radiogroup" aria-label="Period" className="inline-flex rounded-full bg-white/10 p-1 backdrop-blur">
          {PERIODS.map((p) => <button key={p} type="button" role="radio" aria-checked={days === p} onClick={() => setDays(p)}
            className={cn("min-h-9 rounded-full px-4 text-sm font-semibold transition", days === p ? "bg-gold text-nero" : "text-on-dark hover:bg-white/10")}>{p} days</button>)}
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 text-xs text-on-dark-muted hover:text-on-dark">
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />{d ? `Updated ${humanAgo(d.generated_at)}` : "Loading…"}
        </button>
      </div>}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <HeroStat label="New sign-ups" value={d ? n(d.accounts.new) : "…"} sub={d ? `${n(d.accounts.total)} accounts in all` : undefined} />
        <HeroStat label="Active this week" value={d ? n(d.activity.wau) : "…"} sub={d ? `${n(d.activity.dau)} today · ${n(d.activity.mau)} this month` : undefined} />
        <HeroStat label="Dates saved" value={d ? n(d.dates.dates) : "…"} sub={d ? `for ${n(d.dates.people)} people` : undefined} />
        <HeroStat label="Paid from the app" value={d ? formatNaira(d.gifting.revenue) : "…"} sub={d ? `${n(d.gifting.paid_orders)} ${d.gifting.paid_orders === 1 ? "order" : "orders"} in ${d.days} days` : undefined} />
      </div>
    </Hero>

    {error && <p role="alert" className="rounded-2xl bg-[#FBE0DA] p-4 text-sm font-semibold text-[#83252C]">{error}</p>}
    {d && <TrackingNote d={d} />}
    {d && <>
      <Section id="users" icon={UserPlus} title="Sign-ups and users" blurb="New accounts, who they are, and who keeps coming back.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric tone="bg-[#39243F] text-[#F4EFE5]" label="Calendar users" value={n(d.accounts.calendar_users)} sub={`${n(d.accounts.with_people)} have added people`} icon={Users} />
          <Metric tone="bg-[#E7B93B] text-nero" label="Gifting for a company" value={n(d.accounts.corporate)} sub={`${n(d.accounts.individual)} for family & friends · ${n(d.accounts.not_stated)} not asked`} icon={Building2} />
          <Metric tone="bg-[#263D35] text-[#F4EFE5]" label="Installed on a phone" value={n(d.activity.installed_visitors)} sub={`${pct(d.activity.installed_visitors, d.activity.visitors)}% of visitors · ${n(d.activity.installs)} new installs`} icon={Smartphone} />
          <Metric tone="bg-white" label="Phone alerts on" value={n(d.accounts.push_users)} sub={`${n(d.accounts.push_devices)} devices · ${n(d.accounts.with_phone)} gave a phone number`} icon={MailCheck} />
        </div>
        <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Card title="Sign-ups and visitors, day by day" hint="Bars are new accounts; the line is people who opened the app." accent="from-[#39243F] to-[#E7B93B]">
            <Chart height={260}>
              <ComposedChart data={d.daily} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EFE7D8" />
                <XAxis dataKey="date" tickFormatter={short} tick={{ fontSize: 11, fill: "#7A7370" }} tickLine={false} axisLine={false} minTickGap={18} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#7A7370" }} tickLine={false} axisLine={false} />
                <Tooltip content={<Tip labels={{ signups: "Sign-ups", visitors: "Visitors" }} />} cursor={{ fill: "rgba(57,36,63,.06)" }} />
                <Bar dataKey="signups" fill={PLUM} radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Line dataKey="visitors" type="monotone" stroke={GOLD} strokeWidth={2.5} dot={false} />
              </ComposedChart>
            </Chart>
          </Card>
          <Card title="Who they are" accent="from-[#E7B93B] to-[#EB826C]">
            <Split parts={[
              { label: "Family & friends", value: d.accounts.individual, color: GOLD },
              { label: "A company", value: d.accounts.corporate, color: PLUM },
              { label: "Before we asked", value: d.accounts.not_stated, color: "#D9D2C4" },
            ]} />
            <h3 className="mt-6 text-[11px] font-bold uppercase tracking-[.16em] text-muted-foreground">Devices</h3>
            <Split parts={Object.entries(d.activity.devices).map(([k, v], i) => ({ label: k === "unknown" ? "Unknown" : k[0]!.toUpperCase() + k.slice(1), value: v, color: [GREEN, SAGE, CORAL, "#D9D2C4"][i] ?? "#D9D2C4" }))} empty="Shows once visitors are tracked." />
            <dl className="mt-6 grid grid-cols-3 gap-3 text-center">
              <Mini label="Visits" value={n(d.activity.sessions)} /><Mini label="Screens viewed" value={n(d.activity.page_views)} /><Mini label="Signed in" value={n(d.activity.signed_in_visitors)} />
            </dl>
          </Card>
        </div>
      </Section>

      <Section id="dates" icon={CalendarHeart} title="Dates and people" blurb="What people save, when it falls, and the moments to plan campaigns around.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric tone="bg-white" label="People saved" value={n(d.dates.people)} sub={`${d.dates.per_user ?? 0} per user on average`} icon={Users} />
          <Metric tone="bg-[#83252C] text-white" label="Coming up in 30 days" value={n(d.dates.next_30)} sub={`${n(d.dates.next_7)} in the next 7 days`} icon={CalendarHeart} />
          <Metric tone="bg-white" label="Budget set" value={n(d.dates.with_budget)} sub={d.dates.avg_budget ? `Average ${formatNaira(d.dates.avg_budget)} per person` : "No budgets yet"} icon={Gift} />
          <Metric tone="bg-[#E7B93B] text-nero" label="Reminder emails" value={n(d.dates.reminders_sent)} sub={`in ${d.days} days · ${n(d.dates.reminders_total)} all time`} icon={MailCheck} />
        </div>
        <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Card title="When the saved dates fall" hint="Every saved birthday and anniversary by month. Tall months are your campaign moments." accent="from-[#83252C] to-[#EB826C]">
            <Chart height={240}>
              <BarChart data={d.dates.months.map((m) => ({ ...m, label: MONTHS[m.month - 1] }))} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EFE7D8" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#7A7370" }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#7A7370" }} tickLine={false} axisLine={false} />
                <Tooltip content={<Tip labels={{ count: "Dates" }} />} cursor={{ fill: "rgba(131,37,44,.06)" }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={34}>
                  {d.dates.months.map((m) => <Cell key={m.month} fill={m.month === new Date().getMonth() + 1 ? GOLD : OX} />)}
                </Bar>
              </BarChart>
            </Chart>
          </Card>
          <Card title="What they celebrate" accent="from-[#86BAA3] to-[#263D35]">
            <Bars rows={Object.entries(d.dates.types).map(([k, v]) => ({ label: TYPES[k] ?? k, value: v }))} color={GREEN} />
            <h3 className="mt-6 text-[11px] font-bold uppercase tracking-[.16em] text-muted-foreground">Who they are to them</h3>
            <Bars rows={d.dates.relationships.map((r) => ({ label: r.label, value: r.count }))} color={SAGE} />
          </Card>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card title="Occasions people follow" hint={`Public holidays and seasons switched on in the app. ${n(d.dates.own_occasions)} private occasions added by users too.`} accent="from-[#E7B93B] to-[#39243F]">
            <Bars rows={d.dates.top_moments.map((m) => ({ label: occasionName(m.slug), value: m.users }))} color={PLUM} unit="users" empty="No occasions saved yet." />
          </Card>
          <Card title="“Ask for their dates” links" hint="Friends and family adding their own dates through a shared link." accent="from-[#EB826C] to-[#E7B93B]">
            <div className="grid grid-cols-3 gap-3">
              <BigNum icon={Link2} label="Links created" value={n(d.dates.invite_links)} />
              <BigNum icon={HeartHandshake} label="Replies" value={n(d.dates.shared_replies)} sub={`${n(d.dates.shared_replies_period)} in ${d.days} days`} />
              <BigNum icon={Users} label="Users with replies" value={n(d.dates.owners_with_replies)} sub={`${pct(d.dates.owners_with_replies, d.dates.invite_links)}% of links`} />
            </div>
            <Chart height={120} className="mt-5">
              <BarChart data={d.daily} margin={{ top: 4, right: 0, left: -30, bottom: 0 }}>
                <XAxis dataKey="date" tickFormatter={short} tick={{ fontSize: 10, fill: "#7A7370" }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis allowDecimals={false} hide />
                <Tooltip content={<Tip labels={{ replies: "Replies" }} />} cursor={{ fill: "rgba(235,130,108,.08)" }} />
                <Bar dataKey="replies" fill={CORAL} radius={[4, 4, 0, 0]} maxBarSize={14} />
              </BarChart>
            </Chart>
          </Card>
        </div>
      </Section>

      <Section id="gifting" icon={Gift} title="Gifting and revenue" blurb="From a saved date to a paid gift. Orders placed inside the app only.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric tone="bg-[#E7B93B] text-nero" label={`Revenue, last ${d.days} days`} value={formatNaira(d.gifting.revenue)} sub={`${formatNaira(d.gifting.revenue_all_time)} all time · ${pct(d.gifting.revenue, d.gifting.site_revenue)}% of all shop sales`} icon={Sparkles} />
          <Metric tone="bg-[#39243F] text-[#F4EFE5]" label="Paid orders" value={n(d.gifting.paid_orders)} sub={d.gifting.avg_order ? `Average ${formatNaira(d.gifting.avg_order)}` : `${n(d.gifting.paid_all_time)} all time`} icon={Gift} />
          <Metric tone="bg-white" label="Vouchers sold" value={n(d.gifting.vouchers)} sub={`${formatNaira(d.gifting.voucher_value)} in value`} icon={MailCheck} />
          <Metric tone="bg-white" label="Left at payment" value={n(d.gifting.abandoned)} sub="Started paying but didn’t finish" icon={MousePointerClick} warn={d.gifting.abandoned > 0} />
        </div>
        <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1.2fr]">
          <Card title="From opening the app to paying" hint={`People, not clicks, over the last ${d.days} days.`} accent="from-[#39243F] to-[#83252C]">
            <Funnel steps={d.gifting.funnel} />
          </Card>
          <Card title="Money in from the app" hint="Paid orders per day." accent="from-[#E7B93B] to-[#EB826C]">
            <Chart height={250}>
              <BarChart data={d.daily} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EFE7D8" />
                <XAxis dataKey="date" tickFormatter={short} tick={{ fontSize: 11, fill: "#7A7370" }} tickLine={false} axisLine={false} minTickGap={18} />
                <YAxis tickFormatter={(v: number) => (v >= 1e6 ? `₦${(v / 1e6).toFixed(1)}m` : v >= 1e3 ? `₦${Math.round(v / 1e3)}k` : `₦${v}`)} tick={{ fontSize: 11, fill: "#7A7370" }} tickLine={false} axisLine={false} width={52} />
                <Tooltip content={<Tip labels={{ revenue: "Revenue", paid_orders: "Paid orders" }} money={["revenue"]} />} cursor={{ fill: "rgba(231,185,59,.1)" }} />
                <Bar dataKey="revenue" fill={GOLD} radius={[6, 6, 0, 0]} maxBarSize={22} />
              </BarChart>
            </Chart>
          </Card>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card title="Best sellers in the app" accent="from-[#263D35] to-[#86BAA3]">
            {d.gifting.top_products.length === 0 ? <Quiet>No paid app orders in this period yet.</Quiet>
              : <table className="w-full text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-[.14em] text-muted-foreground"><th className="pb-2 font-semibold">Gift</th><th className="pb-2 text-right font-semibold">Sold</th><th className="pb-2 text-right font-semibold">Revenue</th></tr></thead>
                <tbody className="divide-y divide-black/5">{d.gifting.top_products.map((p) => <tr key={p.name}><td className="py-2.5 font-semibold">{p.name}</td><td className="py-2.5 text-right">{n(p.qty)}</td><td className="py-2.5 text-right">{formatNaira(p.revenue)}</td></tr>)}</tbody></table>}
          </Card>
          <Card title="On the day, people chose…" hint="What people pick on the “How would you like to mark it?” screen." accent="from-[#EB826C] to-[#83252C]">
            <Bars rows={Object.entries(d.gifting.greet_choices).map(([k, v]) => ({ label: GREET[k] ?? k, value: v }))} color={OX} empty="Shows once people reach a big day in the app." />
          </Card>
        </div>
      </Section>

      <Section id="screens" icon={MousePointerClick} title="Where people spend time" blurb="The app screens people open most.">
        <Card accent="from-[#192850] to-[#86BAA3]">
          {d.activity.top_pages.length === 0 ? <Quiet>Shows once visitors are tracked.</Quiet>
            : <Bars rows={d.activity.top_pages.map((p) => ({ label: SCREENS[p.path] ?? (p.path.replace(/^\/app\/?/, "") || "Home"), value: p.views, sub: `${n(p.visitors)} people` }))} color={PLUM} unit="views" />}
        </Card>
      </Section>

      <Section id="companies" icon={Building2} title="Companies that signed up" blurb="Corporate sign-ups from the app. Warm leads for Alice and the sales team."
        action={d.corporate_signups.length > 0 ? <button type="button" onClick={() => downloadCsv(d.corporate_signups)} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-nero px-4 text-sm font-semibold text-white"><Download className="size-4" />Download CSV</button> : undefined}>
        <Card accent="from-[#E7B93B] to-[#39243F]">
          {d.corporate_signups.length === 0 ? <Quiet>No company sign-ups yet. They appear here the moment someone picks “My company” when signing up.</Quiet>
            : <div className="-mx-2 overflow-x-auto"><table className="w-full min-w-[760px] text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-[.14em] text-muted-foreground">{["Company", "Name", "Role", "Department", "Contact", "People", "Joined"].map((h) => <th key={h} className="px-2 pb-2 font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-black/5">{d.corporate_signups.map((c) => <tr key={c.email} className="align-top">
                <td className="px-2 py-3 font-heading text-lg leading-tight">{c.company || "—"}</td><td className="px-2 py-3 font-semibold">{c.name || "—"}</td>
                <td className="px-2 py-3">{c.role || "—"}</td><td className="px-2 py-3">{c.department || "—"}</td>
                <td className="px-2 py-3"><a className="underline" href={`mailto:${c.email}`}>{c.email}</a>{c.phone && <span className="block text-xs text-muted-foreground">{c.phone}</span>}</td>
                <td className="px-2 py-3">{c.people}</td><td className="px-2 py-3 text-muted-foreground">{humanAgo(c.created_at)}</td></tr>)}</tbody></table></div>}
        </Card>
      </Section>

      <Section id="recent" icon={UserPlus} title="Newest accounts" blurb="The latest 25 sign-ups and whether they have started saving people.">
        <Card accent="from-[#86BAA3] to-[#E7B93B]">
          <ul className="divide-y divide-black/5">{d.recent_signups.map((s) => <li key={s.email} className="flex flex-wrap items-center gap-3 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#F4EFE5] font-heading text-sm">{(s.name || s.email).slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{s.name || s.email}</span><span className="block truncate text-xs text-muted-foreground">{s.email}{s.company ? ` · ${s.company}` : ""}</span></span>
            <Tag tone={s.entity === "corporate" ? "plum" : s.entity === "individual" ? "gold" : "grey"}>{s.entity === "corporate" ? "Company" : s.entity === "individual" ? "Family & friends" : "Not asked"}</Tag>
            <Tag tone={s.people > 0 ? "green" : "grey"}>{s.people > 0 ? `${s.people} people` : "No people yet"}</Tag>
            <span className="w-24 text-right text-xs text-muted-foreground">{humanAgo(s.created_at)}</span>
          </li>)}</ul>
        </Card>
      </Section>
    </>}
    {!d && !error && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-white/70" />)}</div>}
  </div>;
}

/* ---------- Pieces ---------- */
function HeroStat({ label, value, sub }: { label: string; value: ReactNode; sub?: string | undefined }) {
  return <div className="rounded-2xl bg-white/10 p-4"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-on-dark-muted">{label}</p><p className="mt-1 font-heading text-4xl leading-none text-on-dark">{value}</p>{sub && <p className="mt-2 text-xs text-on-dark-muted">{sub}</p>}</div>;
}

function Section({ id, icon: Icon, title, blurb, action, children }: { id: string; icon: typeof Gift; title: string; blurb: string; action?: ReactNode; children: ReactNode }) {
  return <section aria-labelledby={`s-${id}`} className="scroll-mt-24" id={id}>
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-nero text-gold"><Icon className="size-5" /></span>
        <div><h2 id={`s-${id}`} className="font-heading text-3xl leading-tight">{title}</h2><p className="text-sm text-muted-foreground">{blurb}</p></div></div>
      {action}
    </div>
    {children}
  </section>;
}

function TrackingNote({ d }: { d: Data }) {
  const since = d.tracking_since ? new Date(d.tracking_since) : null;
  if (since && Date.now() - +since > 1000 * 60 * 60 * 24 * d.days) return null;
  return <div className="flex gap-3 rounded-2xl bg-[#F8EBB8] p-4 text-sm text-[#6B4D00]">
    <Sparkles className="mt-0.5 size-4 shrink-0" />
    <p>{since ? <>Visitor tracking started <strong>{since.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</strong>.</> : <>Visitor tracking switches on with this update.</>}{" "}
      Sign-ups, saved dates, replies and orders count from the very beginning; visitors, screens and the gifting funnel fill in from that day on. Orders count as app orders from today.</p>
  </div>;
}

function Chart({ height, className, children }: { height: number; className?: string; children: React.ReactElement }) {
  return <div className={cn("w-full", className)} style={{ height }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>;
}

function Tip({ active, payload, label, labels, money = [] }: { active?: boolean; payload?: { dataKey: string; value: number }[]; label?: string; labels: Record<string, string>; money?: string[] }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-xl bg-nero px-3 py-2 text-xs text-white shadow-lg">
    <p className="font-semibold text-gold">{label && /^\d{4}-/.test(label) ? new Date(label + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : label}</p>
    {payload.filter((p) => labels[p.dataKey]).map((p) => <p key={p.dataKey}>{labels[p.dataKey]}: <strong>{money.includes(p.dataKey) ? formatNaira(p.value) : n(p.value)}</strong></p>)}
  </div>;
}

function Bars({ rows, color, unit, empty = "Nothing yet." }: { rows: { label: string; value: number; sub?: string }[]; color: string; unit?: string; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <Quiet>{empty}</Quiet>;
  return <ul className="mt-2 space-y-2.5">{rows.map((r) => <li key={r.label}>
    <div className="flex items-baseline justify-between gap-3 text-sm"><span className="truncate font-semibold">{r.label}</span><span className="shrink-0 text-xs text-muted-foreground">{n(r.value)}{unit ? ` ${unit}` : ""}{r.sub ? ` · ${r.sub}` : ""}</span></div>
    <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/5"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(4, (r.value / max) * 100)}%`, background: color }} /></div>
  </li>)}</ul>;
}

function Split({ parts, empty }: { parts: { label: string; value: number; color: string }[]; empty?: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (!total) return <Quiet>{empty ?? "Nothing yet."}</Quiet>;
  return <div className="mt-2">
    <div className="flex h-3.5 overflow-hidden rounded-full">{parts.filter((p) => p.value).map((p) => <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${p.value}`} />)}</div>
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">{parts.map((p) => <li key={p.label} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: p.color }} />{p.label} <strong>{n(p.value)}</strong><span className="text-muted-foreground">({pct(p.value, total)}%)</span></li>)}</ul>
  </div>;
}

function Funnel({ steps }: { steps: { step: string; count: number }[] }) {
  const top = Math.max(1, steps[0]?.count ?? 0);
  const colors = [PLUM, "#5A3B62", OX, CORAL, GOLD];
  return <ol className="space-y-3">{steps.map((s, i) => {
    const prev = i > 0 ? steps[i - 1]!.count : 0;
    return <li key={s.step}>
      <div className="flex items-baseline justify-between text-sm"><span className="font-semibold">{s.step}</span>
        <span className="text-xs text-muted-foreground"><strong className="font-heading text-lg text-nero">{n(s.count)}</strong>{i > 0 && <> · {pct(s.count, prev)}% of the step before</>}</span></div>
      <div className="mt-1 h-7 overflow-hidden rounded-lg bg-black/[.04]"><div className="flex h-full items-center rounded-lg px-2 text-[11px] font-bold text-white transition-all duration-700" style={{ width: `${Math.max(3, (s.count / top) * 100)}%`, background: colors[i] ?? INK }}>{s.count > 0 && (s.count / top) >= 0.08 ? `${pct(s.count, top)}%` : ""}</div></div>
    </li>;
  })}</ol>;
}

function BigNum({ icon: Icon, label, value, sub }: { icon: typeof Gift; label: string; value: ReactNode; sub?: string }) {
  return <div className="rounded-xl bg-[#F4EFE5] p-3"><Icon className="size-4 text-[#83252C]" /><p className="mt-2 font-heading text-3xl leading-none">{value}</p><p className="mt-1 text-xs font-semibold">{label}</p>{sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}</div>;
}
function Mini({ label, value }: { label: string; value: ReactNode }) {
  return <div className="rounded-xl bg-[#F4EFE5] p-3"><dd className="font-heading text-2xl leading-none">{value}</dd><dt className="mt-1 text-[11px] text-muted-foreground">{label}</dt></div>;
}
function Tag({ tone, children }: { tone: "plum" | "gold" | "green" | "grey"; children: ReactNode }) {
  const t = { plum: "bg-[#39243F] text-[#F4EFE5]", gold: "bg-[#F8EBB8] text-[#6B4D00]", green: "bg-[#DDF0E6] text-[#1D5A3F]", grey: "bg-black/5 text-[#4A4640]" }[tone];
  return <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", t)}>{children}</span>;
}
function Quiet({ children }: { children: ReactNode }) { return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>; }

function downloadCsv(rows: Signup[]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Company", "Name", "Role", "Department", "Email", "Phone", "People saved", "Joined"];
  const body = rows.map((r) => [r.company, r.name, r.role, r.department, r.email, r.phone, r.people, new Date(r.created_at).toLocaleString("en-GB")].map(esc).join(","));
  const blob = new Blob([[head.join(","), ...body].join("\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `gift-calendar-company-signups-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
