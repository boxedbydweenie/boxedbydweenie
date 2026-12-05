import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ChevronLeft, ChevronRight, Heart, ShoppingBag, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { SiteShell } from "@/components/site/SiteShell";
import { Button, EmptyState } from "@/components/site/Brand";
import { Photo } from "@/components/home/Photo";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CATEGORIES, OCCASIONS, PRICE_BANDS, RECIPIENTS, SORTS } from "@/config/shop";
import { filterProducts, getProducts, labelFor } from "@/services/products";
import { addToCart } from "@/services/cart";
import { toggleWishlist } from "@/services/account";
import { openCart, useWishlist } from "@/hooks/use-shop";
import { formatNaira } from "@/lib/format";
import type { ImageKey } from "@/data/images";
import type { ShopFilters, ShopProduct, SortKey } from "@/types/shop";

const searchSchema = z.object({
  occasion: z.string().optional().catch(undefined),
  recipient: z.string().optional().catch(undefined),
  type: z.string().optional().catch(undefined),
  budget: z.string().optional().catch(undefined),
  collection: z.string().optional().catch(undefined),
  sameday: z.boolean().optional().catch(undefined),
  sort: z.enum(["featured", "price-asc", "price-desc", "newest"]).optional().catch(undefined),
  q: z.string().optional().catch(undefined),
});
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/shop/")({
  validateSearch: (s) => searchSchema.parse(s),
  loader: () => getProducts(),
  head: () => ({ meta: [
    { title: "Gift Shop — Boxed by Dweenie" },
    { name: "description", content: "Shop luxury gift boxes, hampers, experiences and gift cards, beautifully packaged and delivered across Nigeria." },
    { property: "og:title", content: "Gift Shop — Boxed by Dweenie" },
    { property: "og:description", content: "Luxury gift boxes, hampers and experiences for every occasion." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  pendingComponent: ShopSkeleton,
  component: ShopPage,
});

type FilterKey = "occasion" | "recipient" | "type" | "budget";
const GROUPS: { key: FilterKey; title: string; options: { slug: string; name: string }[] }[] = [
  { key: "occasion", title: "Occasion", options: OCCASIONS },
  { key: "recipient", title: "Recipient", options: RECIPIENTS },
  { key: "type", title: "Type", options: CATEGORIES },
  { key: "budget", title: "Price", options: PRICE_BANDS },
];

/** Hero slides: one per collection, each on a full-bleed photo with the collection's best box floating beside it. */
const SLIDES: { collection: string; photo: ImageKey; eyebrow: string; title: [string, string]; line: string; accent: string }[] = [
  { collection: "The Festive Collection", photo: "lookbook-2", eyebrow: "Christmas 2026", title: ["Christmas,", "beautifully boxed."], line: "Hampers for the whole table, wrapped by hand and delivered across Lagos.", accent: "#E7B93B" },
  { collection: "The Milestone Collection", photo: "occ-anniversary", eyebrow: "Birthdays & anniversaries", title: ["Every first,", "every forever."], line: "Pretty, personal boxes for the days that matter most.", accent: "#F2C6B4" },
  { collection: "The Leadership Collection", photo: "hero", eyebrow: "For the boardroom", title: ["For the ones", "who lead."], line: "Our most generous boxes, for chairmen, partners and VIPs.", accent: "#E7B93B" },
  { collection: "The Team Collection", photo: "corporate-band", eyebrow: "Corporate gifting", title: ["Thank your team", "in style."], line: "Generous year-end boxes, packed and delivered for you.", accent: "#C9D8CF" },
];

const OCCASION_PHOTO: Record<string, ImageKey> = {
  birthday: "occ-birthday", anniversary: "occ-anniversary", wedding: "occ-wedding", christmas: "occ-christmas",
  "thank-you": "occ-thank-you", "new-baby": "occ-new-baby", congratulations: "occ-congratulations", "get-well": "occ-get-well",
};

const COLLECTION_LOOK: Record<string, { tint: string; ink: string; pattern: string }> = {
  "The Festive Collection": { tint: "#E3EEE7", ink: "#263D35", pattern: "/brand/pattern-green.svg" },
  "The Leadership Collection": { tint: "#F4E8C6", ink: "#292828", pattern: "/brand/pattern-black.png" },
  "The Milestone Collection": { tint: "#F9E1D9", ink: "#83252C", pattern: "/brand/pattern-oxblood.svg" },
  "The Team Collection": { tint: "#E1E5F0", ink: "#192850", pattern: "/brand/pattern-navy.svg" },
};

const BUDGETS = [
  { cls: "brand-pattern-green text-on-dark", note: "Thoughtful & sweet" },
  { cls: "brand-pattern-plum text-on-dark", note: "Our most loved" },
  { cls: "brand-pattern-oxblood text-on-dark", note: "Truly generous" },
  { cls: "brand-pattern-black text-gold", note: "The grand gesture" },
];

const TICKER = ["Hand-packed in Lagos", "Same-day Lagos delivery", "5,000+ boxes delivered", "450+ corporate clients", "Delivered across Nigeria", "Gift message on every box"];

function ShopSkeleton() {
  return <SiteShell><main className="bg-paper"><Skeleton className="h-[78svh] w-full rounded-none" /><div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-5 py-10 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i}><Skeleton className="aspect-[4/5] w-full" /><Skeleton className="mt-4 h-4 w-3/4" /><Skeleton className="mt-2 h-4 w-1/2" /></div>)}</div></main></SiteShell>;
}

function ShopPage() {
  const all = Route.useLoaderData() as ShopProduct[];
  const f = Route.useSearch();
  const navigate = useNavigate({ from: "/shop/" });
  const gridRef = useRef<HTMLDivElement>(null);
  const toGrid = () => requestAnimationFrame(() => gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  const set = (p: Partial<Search>, jump = false) => { void navigate({ search: (prev) => ({ ...prev, ...p }), replace: true, resetScroll: false }); if (jump) toGrid(); };
  const clear = () => navigate({ search: {}, replace: true, resetScroll: false });

  const shoppable = useMemo(() => all.filter((p) => p.category !== "packaging"), [all]);
  const results = useMemo(() => filterProducts(f.collection ? shoppable.filter((p) => p.collection === f.collection) : [...shoppable], f as ShopFilters), [shoppable, f]);
  const boxes = useMemo(() => shoppable.filter((p) => p.category !== "gift-cards"), [shoppable]);
  const bestsellers = useMemo(() => [...boxes].sort((a, b) => a.featured - b.featured).slice(0, 10), [boxes]);
  const byCollection = (c: string) => boxes.filter((p) => p.collection === c).sort((a, b) => a.featured - b.featured);

  const chips = [
    ...GROUPS.filter((g) => f[g.key]).map((g) => ({ key: g.key, label: labelFor[g.key](f[g.key]!) })),
    ...(f.collection ? [{ key: "collection" as const, label: f.collection.replace(/^The /, "") }] : []),
    ...(f.sameday ? [{ key: "sameday" as const, label: "Same-day Lagos" }] : []),
    ...(f.q ? [{ key: "q" as const, label: `“${f.q}”` }] : []),
  ];
  const browsing = chips.length === 0;
  const title = f.collection ?? (f.occasion ? `${labelFor.occasion(f.occasion)} gifts` : f.q ? "Search results" : chips[0]?.label ?? "All gifts");

  return <SiteShell><main className="bg-paper">
    {browsing ? <>
      <HeroSlider byCollection={byCollection} onShop={(c) => set({ collection: c }, true)} />
      <Ways />
      <Ticker />
      <Occasions onPick={(o) => set({ occasion: o }, true)} />
      <Rail title="Most loved" eyebrow="Bestsellers" products={bestsellers} action={<button type="button" onClick={() => set({ sort: "featured" }, true)} className="group inline-flex min-h-11 items-center gap-2 text-sm font-semibold">See all gifts <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></button>} />
      <Collections byCollection={byCollection} onPick={(c) => set({ collection: c }, true)} />
      <Budgets onPick={(b) => set({ budget: b }, true)} />
    </> : <FilteredHeader title={title} count={results.length} />}

    <div ref={gridRef} id="all-gifts" className="scroll-mt-16">
      <div className="sticky top-14 z-30 border-y border-border bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-5 py-3">
          <div className="hidden min-w-0 lg:block"><p className="font-heading text-2xl leading-none">{browsing ? "All gifts" : title}</p></div>
          <div className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 [scrollbar-width:none] lg:justify-end [&::-webkit-scrollbar]:hidden">
            <QuickChip on={browsing} onClick={() => clear()}>All</QuickChip>
            {OCCASIONS.slice(0, 6).map((o) => <QuickChip key={o.slug} on={f.occasion === o.slug} onClick={() => set({ occasion: f.occasion === o.slug ? undefined : o.slug })}>{o.name}</QuickChip>)}
            <QuickChip on={!!f.sameday} onClick={() => set({ sameday: f.sameday ? undefined : true })}>Same-day</QuickChip>
          </div>
          <Sheet><SheetTrigger asChild><Button variant="outline" className="shrink-0 rounded-full lg:hidden" aria-label="Filter and sort"><SlidersHorizontal />{chips.length ? <span className="ml-1 rounded-full bg-gold px-1.5 text-[11px] text-nero">{chips.length}</span> : null}</Button></SheetTrigger>
            <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl bg-paper">
              <SheetTitle>Filter and sort</SheetTitle><SheetDescription className="sr-only">Narrow down gifts</SheetDescription>
              <div className="mt-6"><p className="eyebrow text-nero">Sort</p><div className="mt-3"><SortSelect value={f.sort ?? "featured"} onChange={(sort) => set({ sort })} /></div></div>
              <div className="mt-8"><FilterPanel f={f} set={set} all={shoppable} /></div>
              <div className="sticky bottom-0 mt-8 grid grid-cols-2 gap-3 bg-paper py-4"><Button variant="outline" onClick={clear}>Clear all</Button><SheetClose asChild><Button>Show {results.length}</Button></SheetClose></div>
            </SheetContent>
          </Sheet>
          <div className="hidden shrink-0 lg:block"><SortSelect value={f.sort ?? "featured"} onChange={(sort) => set({ sort })} /></div>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-10 lg:grid-cols-[230px_1fr]">
        <aside className="hidden lg:block" aria-label="Filters"><div className="sticky top-32"><FilterPanel f={f} set={set} all={shoppable} /></div></aside>
        <section aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-2 text-sm text-muted-foreground">{results.length} {results.length === 1 ? "gift" : "gifts"}</p>
            {chips.map((c) => <button key={c.key} type="button" onClick={() => set({ [c.key]: undefined })} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-nero bg-paper px-3.5 text-sm hover:bg-ivory" aria-label={`Remove filter ${c.label}`}>{c.label}<X className="size-3.5" /></button>)}
            {chips.length > 1 && <Button variant="link" onClick={clear}>Clear all</Button>}
          </div>
          {results.length === 0
            ? <div className="mt-8"><EmptyState line="No gifts match those filters yet." action={<div className="flex flex-wrap justify-center gap-3"><Button onClick={clear}>Clear filters</Button><Button asChild variant="outline"><Link to="/dispenser">Try the Gift Dispenser</Link></Button></div>} /></div>
            : <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 xl:grid-cols-4 lg:gap-x-6">{results.map((p) => <StoreCard key={p.id} p={p} />)}</div>}
        </section>
      </div>
    </div>

    <section className="brand-pattern-plum py-20 text-on-dark"><div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-2 lg:items-center">
      <div><p className="eyebrow text-gold">Not sure what to pick?</p><div aria-hidden className="mt-4 h-px w-14 bg-gold" /><h2 className="mt-6 text-4xl md:text-5xl">Gift in <span className="text-gold">60 seconds</span></h2><p className="mt-4 max-w-md text-on-dark-muted">Answer three quick questions and our Gift Dispenser picks the right box.</p></div>
      <div className="flex flex-col gap-3 sm:flex-row lg:justify-end"><Link to="/dispenser" className="inline-flex min-h-14 items-center justify-center rounded-full bg-gold px-9 text-[15px] font-semibold text-nero transition hover:brightness-105">Try the Gift Dispenser</Link><Link to="/corporate/quote" className="inline-flex min-h-14 items-center justify-center rounded-full border border-on-dark/70 px-9 text-[15px] font-semibold transition hover:border-gold hover:bg-gold hover:text-nero">Gifting for a team?</Link></div>
    </div></section>
  </main></SiteShell>;
}

/* ───────────────────────── Hero slider ───────────────────────── */

const SLIDE_MS = 6500;

function HeroSlider({ byCollection, onShop }: { byCollection: (c: string) => ShopProduct[]; onShop: (c: string) => void }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  const touch = useRef<number | null>(null);
  useEffect(() => { setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  useEffect(() => {
    if (paused || still) return;
    const id = window.setTimeout(() => setI((n) => (n + 1) % SLIDES.length), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [i, paused, still]);
  const go = (n: number) => setI((n + SLIDES.length) % SLIDES.length);

  return <section
    aria-roledescription="carousel" aria-label="Featured collections"
    className="relative isolate h-[86svh] min-h-[560px] max-h-[860px] overflow-hidden bg-nero text-on-dark"
    onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
    onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; setPaused(true); }}
    onTouchEnd={(e) => { const x = e.changedTouches[0]?.clientX; if (touch.current !== null && x !== undefined && Math.abs(x - touch.current) > 40) go(i + (x < touch.current ? 1 : -1)); touch.current = null; setPaused(false); }}
  >
    {SLIDES.map((s, n) => {
      const on = n === i;
      const pick = byCollection(s.collection)[0];
      const from = Math.min(...byCollection(s.collection).map((p) => p.price));
      return <div key={s.collection} role="group" aria-roledescription="slide" aria-label={`${n + 1} of ${SLIDES.length}: ${s.collection}`} aria-hidden={!on}
        className={`absolute inset-0 transition-opacity duration-[1200ms] ease-out ${on ? "z-10 opacity-100" : "z-0 opacity-0"}`}>
        <div className={`absolute inset-0 ${on && !still ? "shop-kenburns" : ""}`} style={{ animationDuration: `${SLIDE_MS + 1500}ms` }}>
          <Photo name={s.photo} className="absolute inset-0 h-full w-full" imgClassName="h-full w-full object-cover" priority={n === 0} sizes="100vw" decorative />
        </div>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 lg:bg-gradient-to-r lg:from-black/85 lg:via-black/45 lg:to-transparent" />
        <div className="relative mx-auto flex h-full max-w-7xl flex-col justify-end px-5 pb-28 lg:justify-center lg:pb-16">
          <div className={`max-w-xl transition-all duration-1000 ${on ? "translate-y-0 opacity-100 delay-300" : "translate-y-6 opacity-0"}`}>
            <p className="eyebrow" style={{ color: s.accent }}>{s.eyebrow}</p>
            <div aria-hidden className="mt-4 h-px w-14" style={{ background: s.accent }} />
            <h2 className="mt-5 text-[2.9rem] leading-[0.98] sm:text-6xl lg:text-[5.4rem]">{s.title[0]}<br /><em className="italic" style={{ color: s.accent }}>{s.title[1]}</em></h2>
            <p className="mt-5 max-w-md text-base text-on-dark/80 lg:text-lg">{s.line}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button type="button" tabIndex={on ? 0 : -1} onClick={() => onShop(s.collection)} className="inline-flex min-h-13 items-center gap-2 rounded-full bg-gold px-7 py-3.5 text-[15px] font-semibold text-nero shadow-[0_14px_30px_-14px_rgba(231,185,59,.8)] transition hover:brightness-105">Shop the collection <ArrowRight className="size-4" /></button>
              {Number.isFinite(from) && <span className="text-sm text-on-dark/75">From <strong className="text-on-dark">{formatNaira(from)}</strong></span>}
            </div>
          </div>
        </div>
        {pick && <Link to="/shop/$slug" params={{ slug: pick.slug }} tabIndex={on ? 0 : -1}
          className={`absolute right-[max(1.25rem,calc((100vw-80rem)/2+1.25rem))] top-1/2 hidden w-[300px] -translate-y-1/2 rounded-3xl border border-white/15 bg-white/10 p-4 backdrop-blur-xl transition-all duration-1000 lg:block ${on ? "translate-x-0 opacity-100 delay-500" : "translate-x-8 opacity-0"}`}>
          <span className="eyebrow text-[10px] text-gold">Featured box</span>
          <div className="mt-3 aspect-square overflow-hidden rounded-2xl bg-[#F5EFE3]">{pick.images[0] && <img src={pick.images[0]} alt={pick.name} className="h-full w-full object-cover mix-blend-multiply" />}</div>
          <div className="mt-4 flex items-end justify-between gap-3"><div><p className="font-heading text-xl leading-tight">{pick.name}</p><p className="mt-1 text-sm text-on-dark/75">{formatNaira(pick.price)}</p></div><span className="flex size-10 items-center justify-center rounded-full bg-gold text-nero"><ArrowRight className="size-4" /></span></div>
        </Link>}
      </div>;
    })}

    {/* Controls: progress tabs with collection names (desktop), bars (phone), arrows. */}
    <div className="absolute inset-x-0 bottom-0 z-20">
      <div className="mx-auto flex max-w-7xl items-end gap-4 px-5 pb-7 lg:pb-9">
        <div className="grid flex-1 grid-cols-4 gap-2 lg:gap-6">
          {SLIDES.map((s, n) => <button key={s.collection} type="button" onClick={() => go(n)} aria-label={`Show ${s.collection}`} aria-current={n === i} className="group text-left">
            <span className="block h-[3px] overflow-hidden rounded-full bg-white/25"><span key={`${i}-${paused}`} className={`block h-full origin-left bg-gold ${n < i ? "scale-x-100" : n === i ? (still ? "scale-x-100" : paused ? "scale-x-50" : "shop-progress") : "scale-x-0"}`} style={{ animationDuration: `${SLIDE_MS}ms` }} /></span>
            <span className={`mt-3 hidden text-xs tracking-wide transition-colors lg:block ${n === i ? "text-on-dark" : "text-on-dark/50 group-hover:text-on-dark/80"}`}><span className="mr-2 tabular-nums text-gold">0{n + 1}</span>{s.collection.replace(/^The /, "")}</span>
          </button>)}
        </div>
        <div className="hidden gap-2 lg:flex">
          <button type="button" onClick={() => go(i - 1)} aria-label="Previous slide" className="flex size-11 items-center justify-center rounded-full border border-white/30 text-on-dark transition hover:border-gold hover:bg-gold hover:text-nero"><ChevronLeft className="size-5" /></button>
          <button type="button" onClick={() => go(i + 1)} aria-label="Next slide" className="flex size-11 items-center justify-center rounded-full border border-white/30 text-on-dark transition hover:border-gold hover:bg-gold hover:text-nero"><ChevronRight className="size-5" /></button>
        </div>
      </div>
    </div>
    <style>{`
      @keyframes shop-kb{from{transform:scale(1.1) translate3d(-1%,1%,0)}to{transform:scale(1) translate3d(0,0,0)}}
      .shop-kenburns{animation:shop-kb ease-out forwards}
      @keyframes shop-prog{from{transform:scaleX(0)}to{transform:scaleX(1)}}
      .shop-progress{animation:shop-prog linear forwards}
      @keyframes shop-tick{from{transform:translateX(0)}to{transform:translateX(-50%)}}
      .shop-ticker{animation:shop-tick 38s linear infinite}
      @media (prefers-reduced-motion: reduce){.shop-ticker,.shop-kenburns,.shop-progress{animation:none}}
    `}</style>
  </section>;
}

/* ───────────────────── Sub-hero: other ways to give ───────────────────── */

function Ways() {
  return <section className="mx-auto max-w-7xl px-5 pt-8 lg:pt-12">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-12 lg:gap-5">
      {/* Gift Planner (Moments) */}
      <Link to="/calendar" className="group relative col-span-2 flex min-h-[240px] overflow-hidden rounded-3xl brand-pattern-plum p-6 text-on-dark lg:col-span-5 lg:row-span-2 lg:min-h-[420px] lg:p-9">
        <div className="relative z-10 flex max-w-[54%] flex-col lg:max-w-[50%]">
          <p className="eyebrow text-gold">Plan ahead</p>
          <h3 className="mt-3 text-3xl leading-tight lg:text-5xl">Gift <em className="italic text-gold">Planner</em></h3>
          <p className="mt-3 text-sm text-on-dark/75 lg:text-base">Save every birthday and anniversary. We remind you in good time, by email and on your phone.</p>
          <span className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-semibold text-gold">Start planning <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
        </div>
        <MiniCountdown />
      </Link>

      {/* Gift vouchers */}
      <Link to="/gift-cards" className="group relative col-span-2 flex min-h-[200px] overflow-hidden rounded-3xl bg-nero p-6 text-on-dark lg:col-span-4 lg:row-span-2 lg:min-h-[420px] lg:flex-col lg:p-9">
        <div className="relative z-10 flex max-w-[60%] flex-col lg:max-w-[80%]">
          <p className="eyebrow text-gold">Let them choose</p>
          <h3 className="mt-3 text-3xl leading-tight lg:text-5xl">Gift <em className="italic text-gold">Vouchers</em></h3>
          <p className="mt-3 text-sm text-on-dark/75 lg:text-base">From ₦50,000. Sent by email in minutes, spent on anything in the shop.</p>
          <span className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-semibold text-gold lg:mt-5">Send a voucher <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
        </div>
        <VoucherCard />
      </Link>

      {/* Gift Dispenser */}
      <Link to="/dispenser" className="group relative col-span-1 min-h-[200px] overflow-hidden rounded-3xl text-on-dark lg:col-span-3 lg:min-h-0">
        <Photo name="dispenser-box" className="absolute inset-0" imgClassName="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" sizes="(min-width:1024px) 25vw, 50vw" decorative />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5"><p className="eyebrow text-[10px] text-gold">Not sure?</p><h3 className="mt-1 text-xl leading-tight lg:text-2xl">Gift in 60 seconds</h3></div>
      </Link>

      {/* Corporate */}
      <Link to="/corporate/quote" className="group relative col-span-1 min-h-[200px] overflow-hidden rounded-3xl text-on-dark lg:col-span-3 lg:min-h-0">
        <Photo name="door-corporate" className="absolute inset-0" imgClassName="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" sizes="(min-width:1024px) 25vw, 50vw" decorative />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5"><p className="eyebrow text-[10px] text-gold">For companies</p><h3 className="mt-1 text-xl leading-tight lg:text-2xl">Get an instant quote</h3></div>
      </Link>
    </div>
  </section>;
}

/** The Moments countdown, in miniature, ticking. */
function MiniCountdown() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const target = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 7); d.setHours(0, 0, 0, 0); return d.getTime(); }, []);
  const s = now === null ? 7 * 86400 : Math.max(0, Math.floor((target - now) / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return <div aria-hidden className="absolute -right-8 top-1/2 flex size-[160px] -translate-y-1/2 items-center justify-center sm:size-[200px] lg:-right-6 lg:size-[250px]">
    <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90"><circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="3" /><circle cx="60" cy="60" r="54" fill="none" stroke="#E7B93B" strokeWidth="3" strokeLinecap="round" strokeDasharray="339" strokeDashoffset="95" className="transition-all duration-700 group-hover:[stroke-dashoffset:60]" /></svg>
    <div className="flex size-[78%] flex-col items-center justify-center rounded-full bg-[#2b1a30] shadow-[inset_0_0_30px_rgba(0,0,0,.4)]">
      <span className="font-heading text-5xl leading-none text-gold lg:text-7xl">{d}</span>
      <span className="mt-1 text-[9px] tracking-[.24em] text-on-dark lg:text-[11px]">DAYS TO GO</span>
      <span className="mt-2 border-t border-gold/35 pt-2 text-xs tabular-nums text-on-dark/90 lg:text-sm">{two(h)} : {two(m)} : {two(sec)}</span>
    </div>
    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-3 py-1 text-[11px] font-semibold text-nero lg:bottom-2">Tolu's birthday</span>
  </div>;
}

function VoucherCard() {
  return <div aria-hidden className="absolute -bottom-3 -right-6 w-[170px] rotate-[-8deg] transition-transform duration-700 group-hover:rotate-[-4deg] group-hover:-translate-y-2 sm:w-[220px] lg:-bottom-14 lg:-right-6 lg:w-[260px]">
    <div className="relative aspect-[1.6] overflow-hidden rounded-2xl bg-gradient-to-br from-[#F3D27A] via-[#E7B93B] to-[#B8891A] p-5 text-nero shadow-[0_30px_50px_-20px_rgba(0,0,0,.8)]">
      <span className="absolute inset-0 opacity-[.12]" style={{ background: "url(/brand/pattern-black.png) repeat", backgroundSize: "120px" }} />
      <div className="relative flex h-full flex-col"><span className="text-[9px] font-semibold tracking-[.28em]">BOXED BY DWEENIE</span><span className="mt-auto font-heading text-2xl sm:text-3xl lg:text-4xl">₦100,000</span><span className="mt-1 font-mono text-[10px] tracking-[.18em] opacity-70">BBD-GIFT-2026</span></div>
      <img src="/brand/bow-gold.svg" alt="" className="absolute right-3 top-3 w-9 opacity-90 mix-blend-multiply lg:w-12" />
    </div>
  </div>;
}

/* ───────────────────────── Ticker ───────────────────────── */

function Ticker() {
  const row = [...TICKER, ...TICKER];
  return <div className="mt-10 overflow-hidden border-y border-border bg-ivory py-4" aria-label="Why Boxed by Dweenie">
    <div className="shop-ticker flex w-max gap-10">{row.map((t, n) => <span key={n} aria-hidden={n >= TICKER.length} className="flex items-center gap-10 whitespace-nowrap font-heading text-xl text-nero">{t}<img src="/brand/bow-gold.svg" alt="" className="h-4 w-auto" /></span>)}</div>
  </div>;
}

/* ───────────────────────── Occasions ───────────────────────── */

function Occasions({ onPick }: { onPick: (slug: string) => void }) {
  return <section className="mx-auto max-w-7xl px-5 pt-16 lg:pt-24">
    <SectionHead eyebrow="Shop by occasion" title={<>A box for <em className="italic text-[#8E6A10]">every</em> moment</>} />
    <div className="-mx-5 mt-8 flex snap-x gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-8 lg:gap-4 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
      {OCCASIONS.map((o) => <button key={o.slug} type="button" onClick={() => onPick(o.slug)} className="group relative aspect-[3/4] w-[42vw] max-w-[200px] shrink-0 snap-start overflow-hidden rounded-2xl text-left lg:w-auto lg:max-w-none">
        {OCCASION_PHOTO[o.slug] && <Photo name={OCCASION_PHOTO[o.slug]!} className="absolute inset-0" imgClassName="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" sizes="(min-width:1024px) 12vw, 42vw" decorative />}
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
        <span className="absolute inset-x-0 bottom-0 p-4 font-heading text-xl leading-tight text-on-dark">{o.name}<span className="mt-1 block h-px w-0 bg-gold transition-all duration-500 group-hover:w-10" /></span>
      </button>)}
    </div>
  </section>;
}

/* ───────────────────────── Rails & cards ───────────────────────── */

function Rail({ title, eyebrow, products, action }: { title: string; eyebrow: string; products: ShopProduct[]; action?: React.ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const nudge = (d: number) => track.current?.scrollBy({ left: d * track.current.clientWidth * 0.8, behavior: "smooth" });
  return <section className="mx-auto max-w-7xl px-5 pt-16 lg:pt-24">
    <div className="flex items-end justify-between gap-4">
      <SectionHead eyebrow={eyebrow} title={title} />
      <div className="flex items-center gap-2">{action}<div className="ml-2 hidden gap-2 lg:flex"><button type="button" onClick={() => nudge(-1)} aria-label="Scroll left" className="flex size-11 items-center justify-center rounded-full border border-nero/25 hover:border-gold hover:bg-gold"><ChevronLeft className="size-5" /></button><button type="button" onClick={() => nudge(1)} aria-label="Scroll right" className="flex size-11 items-center justify-center rounded-full border border-nero/25 hover:border-gold hover:bg-gold"><ChevronRight className="size-5" /></button></div></div>
    </div>
    <div ref={track} className="-mx-5 mt-8 flex snap-x gap-4 overflow-x-auto px-5 pb-4 [scrollbar-width:none] lg:gap-6 [&::-webkit-scrollbar]:hidden">
      {products.map((p, n) => <div key={p.id} className="w-[64vw] max-w-[300px] shrink-0 snap-start sm:w-[40vw] lg:w-[calc((100%-4.5rem)/4)] lg:max-w-none"><StoreCard p={p} rank={n < 3 ? n + 1 : undefined} /></div>)}
    </div>
  </section>;
}

function StoreCard({ p, rank }: { p: ShopProduct; rank?: number | undefined }) {
  const wishlist = useWishlist();
  const liked = wishlist.includes(p.id);
  const [adding, setAdding] = useState(false);
  const add = async () => {
    setAdding(true);
    await addToCart({ kind: "product", productId: p.id, slug: p.slug, name: p.name, price: p.price, quantity: 1, packaging: "signature-black" });
    setAdding(false);
    openCart();
  };
  const badge = p.badges.includes("Bestseller") ? "Bestseller" : p.badges[0];
  return <article className="group relative">
    <div className="relative overflow-hidden rounded-2xl bg-[#F5EFE3]">
      <Link to="/shop/$slug" params={{ slug: p.slug }} aria-label={p.name} tabIndex={-1} className="block aspect-[4/5]">
        {p.images[0] && <img src={p.images[0]} alt="" loading="lazy" className="h-full w-full object-cover mix-blend-multiply transition-all duration-700 group-hover:scale-[1.04]" />}
        {p.images[1] && <img src={p.images[1]} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-0 mix-blend-multiply transition-opacity duration-500 group-hover:opacity-100" />}
      </Link>
      {rank ? <span className="absolute left-3 top-3 flex size-9 items-center justify-center rounded-full bg-plum font-heading text-base text-gold">{rank}</span>
        : badge ? <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${badge === "Bestseller" ? "bg-gold text-nero" : "bg-nero text-on-dark"}`}>{badge}</span> : null}
      <button type="button" onClick={() => toggleWishlist(p.id)} aria-pressed={liked} aria-label={liked ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`} className="absolute right-2.5 top-2.5 flex size-10 items-center justify-center rounded-full bg-paper/90 text-nero backdrop-blur transition hover:bg-paper"><Heart className={`size-4 ${liked ? "fill-oxblood text-oxblood" : ""}`} /></button>
      {p.sameDay && <span className="absolute bottom-3 left-3 rounded-full bg-paper/90 px-2.5 py-1 text-[10.5px] font-semibold text-forest backdrop-blur">Same-day Lagos</span>}
      {p.inStock
        ? <button type="button" onClick={add} disabled={adding} aria-label={`Add ${p.name} to bag`} className="absolute bottom-3 right-3 flex h-10 items-center gap-2 rounded-full bg-nero px-3 text-xs font-semibold text-on-dark shadow-lg transition-all duration-300 hover:bg-gold hover:text-nero lg:translate-y-3 lg:opacity-0 lg:group-hover:translate-y-0 lg:group-hover:opacity-100 lg:focus:translate-y-0 lg:focus:opacity-100"><ShoppingBag className="size-4" /><span className="hidden lg:inline">{adding ? "Adding…" : "Add to bag"}</span></button>
        : <span className="absolute bottom-3 right-3 rounded-full bg-nero px-3 py-1.5 text-xs text-on-dark">Sold out</span>}
    </div>
    <div className="mt-4">
      {p.collection && <p className="text-[10px] uppercase tracking-[.16em] text-[#8E6A10]">{p.collection.replace(/^The /, "")}</p>}
      <h3 className="mt-1 font-heading text-xl leading-tight"><Link to="/shop/$slug" params={{ slug: p.slug }} className="hover:text-[#8E6A10]">{p.name}</Link></h3>
      <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{p.line}</p>
      <p className="mt-2 font-semibold tabular-nums">{formatNaira(p.price)}</p>
    </div>
  </article>;
}

/* ───────────────────────── Collections ───────────────────────── */

function Collections({ byCollection, onPick }: { byCollection: (c: string) => ShopProduct[]; onPick: (c: string) => void }) {
  const list = Object.keys(COLLECTION_LOOK).map((c) => ({ c, items: byCollection(c) })).filter((x) => x.items.length);
  if (!list.length) return null;
  return <section className="mx-auto max-w-7xl px-5 pt-16 lg:pt-24">
    <SectionHead eyebrow="The collections" title={<>Curated for <em className="italic text-[#8E6A10]">who</em> they are</>} />
    <div className="mt-8 grid gap-4 md:grid-cols-2 lg:gap-6">
      {list.map(({ c, items }) => {
        const look = COLLECTION_LOOK[c]!;
        const hero = items[0]!;
        const from = Math.min(...items.map((p) => p.price));
        return <button key={c} type="button" onClick={() => onPick(c)} className="group relative flex min-h-[260px] overflow-hidden rounded-3xl p-6 text-left lg:min-h-[340px] lg:p-9" style={{ background: look.tint, color: look.ink }}>
          <span aria-hidden className="absolute inset-0 opacity-[.07]" style={{ background: `url(${look.pattern}) repeat`, backgroundSize: "300px" }} />
          <div className="relative z-10 flex max-w-[52%] flex-col">
            <p className="eyebrow text-[10px] opacity-70">{items.length} {items.length === 1 ? "box" : "boxes"}</p>
            <h3 className="mt-3 font-heading text-3xl leading-[1.05] lg:text-[2.6rem]">{c.replace(/^The /, "")}</h3>
            <p className="mt-2 text-sm opacity-75">From {formatNaira(from)}</p>
            <span className="mt-auto inline-flex items-center gap-2 pt-6 text-sm font-semibold">Explore <span className="flex size-9 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:translate-x-1" style={{ background: look.ink }}><ArrowRight className="size-4" /></span></span>
          </div>
          {hero.images[0] && <img src={hero.images[0]} alt="" loading="lazy" className="absolute -bottom-4 -right-4 w-[56%] max-w-[340px] mix-blend-multiply transition-transform duration-700 group-hover:-translate-y-2 group-hover:scale-[1.03]" style={{ WebkitMaskImage: "radial-gradient(ellipse 64% 64% at 50% 52%,#000 60%,transparent 100%)", maskImage: "radial-gradient(ellipse 64% 64% at 50% 52%,#000 60%,transparent 100%)" }} />}
        </button>;
      })}
    </div>
  </section>;
}

/* ───────────────────────── Budgets ───────────────────────── */

function Budgets({ onPick }: { onPick: (slug: string) => void }) {
  return <section className="mx-auto max-w-7xl px-5 pb-16 pt-16 lg:pb-24 lg:pt-24">
    <SectionHead eyebrow="Shop by budget" title="Something lovely at every price" />
    <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
      {PRICE_BANDS.map((b, n) => <button key={b.slug} type="button" onClick={() => onPick(b.slug)} className={`group relative flex min-h-[130px] flex-col overflow-hidden rounded-3xl p-5 text-left lg:min-h-[180px] lg:p-7 ${BUDGETS[n]?.cls ?? BUDGETS[0]!.cls}`}>
        <span className="text-xs opacity-75">{BUDGETS[n]?.note}</span>
        <span className="mt-auto font-heading text-2xl leading-tight lg:text-[2rem]">{b.name}</span>
        <ArrowRight className="absolute right-5 top-5 size-5 opacity-70 transition-transform duration-300 group-hover:translate-x-1" />
      </button>)}
    </div>
  </section>;
}

/* ───────────────────────── Shared bits ───────────────────────── */

function SectionHead({ eyebrow, title }: { eyebrow: string; title: React.ReactNode }) {
  return <div><p className="eyebrow text-[#8E6A10]">{eyebrow}</p><div aria-hidden className="mt-3 h-px w-12 bg-gold" /><h2 className="mt-4 text-3xl leading-tight md:text-5xl">{title}</h2></div>;
}

function FilteredHeader({ title, count }: { title: string; count: number }) {
  return <div className="brand-pattern-black text-on-dark">
    <div className="mx-auto max-w-7xl px-5 py-10 md:py-14">
      <Breadcrumb><BreadcrumbList className="text-on-dark-muted [&_a:hover]:text-gold [&_[aria-current]]:text-on-dark"><BreadcrumbItem><BreadcrumbLink asChild><Link to="/">Home</Link></BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink asChild><Link to="/shop">Shop</Link></BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>{title}</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
      <h1 className="mt-6 text-4xl leading-tight md:text-6xl">{title}</h1>
      <p className="mt-3 text-on-dark-muted">{count} {count === 1 ? "gift" : "gifts"}, wrapped by hand and delivered across Nigeria</p>
    </div>
  </div>;
}

function QuickChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={`inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm transition ${on ? "border-nero bg-nero text-on-dark" : "border-border bg-paper hover:border-nero"}`}>{children}</button>;
}

function FilterPanel({ f, set, all }: { f: Search; set: (p: Partial<Search>) => void; all: ShopProduct[] }) {
  // only offer options that match at least one gift
  const groups = GROUPS.map((g) => ({ ...g, options: g.options.filter((o) => filterProducts([...all], { [g.key]: o.slug } as ShopFilters).length > 0) })).filter((g) => g.options.length > 0);
  return <div className="space-y-8">
    {groups.map((g) => <fieldset key={g.key}>
      <legend className="eyebrow text-nero">{g.title}</legend>
      <div className="mt-3 space-y-1">{g.options.map((o) => {
        const active = f[g.key] === o.slug;
        return <label key={o.slug} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
          <input type="radio" name={g.key} checked={active} onChange={() => set({ [g.key]: o.slug })} onClick={() => active && set({ [g.key]: undefined })} className="size-4 accent-[var(--color-nero)]" />
          {o.name}
        </label>;
      })}</div>
    </fieldset>)}
    <fieldset><legend className="eyebrow text-nero">Delivery</legend>
      <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">Same-day Lagos<Switch checked={!!f.sameday} onCheckedChange={(v) => set({ sameday: v || undefined })} /></label>
    </fieldset>
  </div>;
}

function SortSelect({ value, onChange }: { value: SortKey; onChange: (v: SortKey) => void }) {
  return <Select value={value} onValueChange={(v) => onChange(v as SortKey)}><SelectTrigger className="min-h-10 w-full rounded-full bg-paper sm:w-48" aria-label="Sort"><SelectValue /></SelectTrigger><SelectContent>{SORTS.map((s) => <SelectItem key={s.slug} value={s.slug}>{s.name}</SelectItem>)}</SelectContent></Select>;
}
