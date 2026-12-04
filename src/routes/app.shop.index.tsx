import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { useCart } from "@/hooks/use-shop";
import { usePeople } from "@/hooks/use-calendar";
import { cartCount } from "@/services/cart";
import { filterProducts, getProducts } from "@/services/products";
import { giftIdeas } from "@/services/calendar";
import { OCCASIONS, PRICE_BANDS, RECIPIENTS, SORTS } from "@/config/shop";
import { formatNaira } from "@/lib/format";
import type { ShopProduct, SortKey } from "@/types/shop";
import { C, IconBag, IconSearch } from "@/components/app/kit";

export const Route = createFileRoute("/app/shop/")({
  validateSearch: z.object({
    for: z.string().optional().catch(undefined),
    occasion: z.string().optional().catch(undefined),
    q: z.string().optional().catch(undefined),
  }),
  component: AppShop,
});

type Chip = { key: string; label: string; kind: "occasion" | "recipient" | "budget" | "sameday" | "collection" };
const CHIPS: Chip[] = [
  ...OCCASIONS.map((o) => ({ key: o.slug, label: o.name, kind: "occasion" as const })),
  ...RECIPIENTS.map((r) => ({ key: r.slug, label: r.name, kind: "recipient" as const })),
  ...PRICE_BANDS.map((b) => ({ key: b.slug, label: b.name, kind: "budget" as const })),
  { key: "sameday", label: "Same-day Lagos", kind: "sameday" },
];

/** The hero slides: one per collection. Photos sit on light tints so their white backgrounds melt away. */
const SLIDES = [
  {
    collection: "The Festive Collection",
    eyebrow: "Christmas 2026",
    title: ["Christmas,", "beautifully boxed."],
    line: "Hampers for the whole table, delivered across Lagos.",
    img: "/products/p13.jpg",
    tint: "#E3EEE7",
    ink: C.forest,
    pattern: "/brand/pattern-green.svg",
  },
  {
    collection: "The Leadership Collection",
    eyebrow: "For the boardroom",
    title: ["For the ones", "who lead."],
    line: "Our most generous boxes, for chairmen, partners and VIPs.",
    img: "/products/p12.jpg",
    tint: "#F4E8C6",
    ink: C.nero,
    pattern: "/brand/pattern-black.png",
  },
  {
    collection: "The Milestone Collection",
    eyebrow: "Birthdays & anniversaries",
    title: ["Every first,", "every forever."],
    line: "Pretty, personal boxes for the days that matter most.",
    img: "/products/p17.jpg",
    tint: "#F9E1D9",
    ink: C.oxblood,
    pattern: "/brand/pattern-oxblood.svg",
  },
  {
    collection: "The Team Collection",
    eyebrow: "Corporate gifting",
    title: ["Thank your team", "in style."],
    line: "Generous year-end boxes, packed and delivered for you.",
    img: "/products/p02.jpg",
    tint: "#E1E5F0",
    ink: C.navy,
    pattern: "/brand/pattern-navy.svg",
  },
] as const;

const OCCASION_PICS: Record<string, { img: string; tint: string }> = {
  birthday: { img: "/products/p20.jpg", tint: "#F9E1D9" },
  christmas: { img: "/products/p14.jpg", tint: "#E3EEE7" },
  anniversary: { img: "/products/p18.jpg", tint: "#EFE3F1" },
  "thank-you": { img: "/products/p03.jpg", tint: "#F4E8C6" },
  wedding: { img: "/products/p17.jpg", tint: "#F7E9E1" },
  "new-baby": { img: "/products/p19.jpg", tint: "#E1EEF0" },
  congratulations: { img: "/products/p09.jpg", tint: "#F1EADB" },
  "get-well": { img: "/products/p06.jpg", tint: "#E7EFE2" },
};

const BUDGET_LOOK = [
  { bg: C.forest, fg: "#FFFFFF", short: "Under ₦250k", note: "Thoughtful & sweet" },
  { bg: C.plum, fg: "#FFFFFF", short: "₦250k – ₦500k", note: "Our most loved" },
  { bg: C.oxblood, fg: "#FFFFFF", short: "₦500k – ₦1m", note: "Truly generous" },
  { bg: C.nero, fg: C.gold, short: "₦1m and above", note: "The grand gesture" },
];

/** The BBD shop inside the app: same products, prices and stock as boxedbydweenie.com. */
function AppShop() {
  const search = Route.useSearch();
  const people = usePeople();
  const bag = cartCount(useCart());
  const [all, setAll] = useState<ShopProduct[] | null>(null);
  const [q, setQ] = useState(search.q ?? "");
  const [sort, setSort] = useState<SortKey>("featured");
  const [picked, setPicked] = useState<Chip | null>(() =>
    search.occasion
      ? (CHIPS.find((c) => c.kind === "occasion" && c.key === search.occasion) ?? null)
      : null,
  );
  const person = people.find((p) => p.id === search.for);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void getProducts().then(setAll);
  }, []);

  const shoppable = useMemo(
    () => (all ?? []).filter((p) => p.category !== "gift-cards" && p.category !== "packaging"),
    [all],
  );

  const list = useMemo(() => {
    if (!all) return [];
    const base =
      picked?.kind === "collection" ? shoppable.filter((p) => p.collection === picked.key) : shoppable;
    const filtered = filterProducts(base, {
      q: q || undefined,
      occasion: picked?.kind === "occasion" ? picked.key : undefined,
      recipient: picked?.kind === "recipient" ? picked.key : undefined,
      budget: picked?.kind === "budget" ? picked.key : undefined,
      sameday: picked?.kind === "sameday" ? true : undefined,
      sort,
    });
    if (!person || q || picked || sort !== "featured") return filtered;
    // Shopping for someone: their best matches first.
    const ideas = giftIdeas(person, 8).map((p) => p.id);
    return [...filtered].sort(
      (a, b) =>
        (ideas.includes(a.id) ? ideas.indexOf(a.id) : 99) -
        (ideas.includes(b.id) ? ideas.indexOf(b.id) : 99),
    );
  }, [all, shoppable, q, picked, person, sort]);

  const bestsellers = useMemo(() => [...shoppable].sort((a, b) => a.featured - b.featured).slice(0, 8), [shoppable]);
  const fromPrice = (collection: string) => {
    const prices = shoppable.filter((p) => p.collection === collection).map((p) => p.price);
    return prices.length ? Math.min(...prices) : null;
  };

  const browsing = !q && !picked;
  const pick = (c: Chip | null) => {
    setPicked(c);
    requestAnimationFrame(() => gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const first = person?.name.trim().split(/\s+/)[0];

  return (
    <div className="a-desk-pad bbd-shop" style={{ padding: "0 16px 32px" }}>
      <style>{SHOP_CSS}</style>
      <div className="a-wide">
        {/* Store header: logo, search, bag. Stays at the top while scrolling. */}
        <div className="s-top">
          <img src="/brand/logo-primary.svg" alt="Boxed by Dweenie" style={{ height: 30, width: "auto", display: "block" }} />
          <span style={{ flex: 1 }} />
          <Link to="/app/bag" aria-label={`Bag, ${bag} items`} className="s-bag">
            <IconBag />
            {bag > 0 && <span className="a-badge" style={{ top: -4, left: "auto", right: -4 }}>{bag}</span>}
          </Link>
        </div>

        <label className="s-search">
          <IconSearch style={{ width: 20, height: 20, color: C.muted }} />
          <span style={{ position: "absolute", left: -9999 }}>Search the shop</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search hampers, boxes, for him…"
            type="search"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} className="s-clear" aria-label="Clear search">
              ×
            </button>
          )}
        </label>

        {person && (
          <div className="s-for">
            <span className="s-for-dot" aria-hidden="true">{first?.charAt(0)}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="a-eye" style={{ fontSize: 10, letterSpacing: ".18em" }}>Shopping for</span>
              <strong style={{ display: "block", fontSize: 15 }}>{person.name}</strong>
            </span>
            <span style={{ fontSize: 12, color: C.muted }}>Best matches first</span>
          </div>
        )}

        {browsing && (
          <>
            <HeroSlider fromPrice={fromPrice} onPick={(c) => pick({ key: c, label: c, kind: "collection" })} />

            {/* Sub-hero: the two other ways to give. */}
            <div className="s-duo">
              <Link to="/app/plan" className="s-tile a-pat-plum">
                <span className="s-tile-ico">
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3" />
                  </svg>
                </span>
                <span className="s-tile-eye">Plan ahead</span>
                <strong className="a-dsp s-tile-title">Gift Planner</strong>
                <span className="s-tile-line">
                  {people.length ? `${people.length} ${people.length === 1 ? "person" : "people"}, every date in one plan` : "Every date, one calm plan"}
                </span>
                <span className="s-tile-go">Open plan →</span>
              </Link>
              <Link to="/app/vouchers" search={person ? { for: person.id } : {}} className="s-tile a-pat-nero">
                <img src="/brand/bow-gold.svg" alt="" className="s-tile-bow" />
                <span className="s-tile-eye">Let them choose</span>
                <strong className="a-dsp s-tile-title">Gift Vouchers</strong>
                <span className="s-tile-line">From ₦50,000, delivered by email in minutes</span>
                <span className="s-tile-go">Send a voucher →</span>
              </Link>
            </div>

            <div className="s-trust" role="list">
              {[
                ["Hand-packed", "in Lagos"],
                ["Same-day", "Lagos delivery"],
                ["5,000+", "boxes delivered"],
              ].map(([a, b]) => (
                <span key={a} role="listitem">
                  <strong>{a}</strong>
                  <span>{b}</span>
                </span>
              ))}
            </div>

            <Section title="Shop by occasion">
              <div className="a-hscroll s-occ">
                {OCCASIONS.map((o) => {
                  const look = OCCASION_PICS[o.slug] ?? { img: "/products/p01.jpg", tint: "#F4E8C6" };
                  return (
                    <button key={o.slug} type="button" onClick={() => pick({ key: o.slug, label: o.name, kind: "occasion" })}>
                      <span className="s-occ-pic" style={{ background: look.tint }}>
                        <img src={look.img} alt="" loading="lazy" />
                      </span>
                      <span className="s-occ-name">{o.name}</span>
                    </button>
                  );
                })}
              </div>
            </Section>

            {bestsellers.length > 0 && (
              <Section title="Most loved" action={{ label: "See all", onClick: () => pick(null) }}>
                <div className="a-hscroll s-rail">
                  {bestsellers.map((p, i) => (
                    <ProductCard key={p.id} p={p} forId={person?.id} rank={i < 3 ? i + 1 : undefined} />
                  ))}
                </div>
              </Section>
            )}

            <Section title="Shop by budget">
              <div className="s-budget">
                {PRICE_BANDS.map((b, i) => {
                  const look = BUDGET_LOOK[i] ?? BUDGET_LOOK[0]!;
                  return (
                    <button key={b.slug} type="button" onClick={() => pick({ key: b.slug, label: b.name, kind: "budget" })} style={{ background: look.bg, color: look.fg }}>
                      <span className="s-budget-note">{look.note}</span>
                      <strong className="a-dsp">{look.short}</strong>
                      <span aria-hidden="true" className="s-budget-arrow">→</span>
                    </button>
                  );
                })}
              </div>
            </Section>
          </>
        )}

        {/* Every gift, with filters and sorting. */}
        <div ref={gridRef} style={{ scrollMarginTop: 80 }}>
          <div className="s-head">
            <div>
              <h2 className="a-dsp" style={{ fontSize: 28 }}>
                {picked ? picked.label : q ? "Results" : person ? `For ${first}` : "All gifts"}
              </h2>
              {all && <span style={{ fontSize: 13, color: C.muted }}>{list.length} {list.length === 1 ? "gift" : "gifts"}</span>}
            </div>
            <label className="s-sort">
              <span style={{ position: "absolute", left: -9999 }}>Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                {SORTS.map((s) => (
                  <option key={s.slug} value={s.slug}>{s.name}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="a-hscroll" style={{ gap: 8, marginTop: 12 }}>
            <button type="button" aria-pressed={!picked} onClick={() => setPicked(null)} className={`s-chip${!picked ? " on" : ""}`}>
              All
            </button>
            {picked?.kind === "collection" && (
              <button type="button" aria-pressed className="s-chip on" onClick={() => setPicked(null)}>
                {picked.label} ×
              </button>
            )}
            {CHIPS.map((c) => {
              const on = picked?.key === c.key && picked.kind === c.kind;
              return (
                <button key={`${c.kind}-${c.key}`} type="button" aria-pressed={on} onClick={() => setPicked(on ? null : c)} className={`s-chip${on ? " on" : ""}`}>
                  {c.label}
                </button>
              );
            })}
          </div>

          {all === null ? (
            <div className="a-grid-products" style={{ marginTop: 18 }} aria-busy="true">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="a-skel" style={{ aspectRatio: "4/5", borderRadius: 20 }} />
              ))}
            </div>
          ) : list.length === 0 ? (
            <div style={{ textAlign: "center", padding: "48px 12px" }}>
              <img src="/brand/bow-gold.svg" alt="" style={{ width: 72, height: "auto" }} />
              <p className="a-dsp" style={{ fontSize: 24, marginTop: 10 }}>Nothing matches yet.</p>
              <button type="button" onClick={() => { setQ(""); setPicked(null); }} className="a-abtn a-line" style={{ margin: "16px auto 0" }}>
                Clear filters
              </button>
            </div>
          ) : (
            <div className="a-grid-products" style={{ marginTop: 18 }}>
              {list.map((p) => (
                <ProductCard key={p.id} p={p} forId={person?.id} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Section({ title, action, children }: { title: string; action?: { label: string; onClick: () => void }; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 30 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
        <h2 className="a-dsp" style={{ fontSize: 24 }}>{title}</h2>
        {action && (
          <button type="button" onClick={action.onClick} className="s-link">
            {action.label}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

const SLIDE_MS = 5500;

/** Swipeable, self-playing hero: story-style progress bars, pauses while touched, still for reduced motion. */
function HeroSlider({ fromPrice, onPick }: { fromPrice: (c: string) => number | null; onPick: (collection: string) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Which slide is showing, from the scroll position (so swiping and auto-play agree).
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setI(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (paused || still) return;
    const id = window.setTimeout(() => go((i + 1) % SLIDES.length), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [i, paused, still]);

  const go = (n: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div
      className="s-hero"
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
      onPointerCancel={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Featured collections"
    >
      <div className="s-hero-track" ref={track}>
        {SLIDES.map((s, n) => {
          const from = fromPrice(s.collection);
          return (
            <div
              key={s.collection}
              className={`s-slide${n === i ? " on" : ""}`}
              style={{ background: s.tint, color: s.ink }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${n + 1} of ${SLIDES.length}: ${s.collection}`}
            >
              <span className="s-slide-pat" style={{ backgroundImage: `url(${s.pattern})` }} aria-hidden="true" />
              <div className="s-slide-text">
                <span className="s-slide-eye">{s.eyebrow}</span>
                <h2 className="a-dsp s-slide-title">
                  {s.title[0]}
                  <br />
                  <em>{s.title[1]}</em>
                </h2>
                <p className="s-slide-line">{s.line}</p>
              </div>
              <img src={s.img} alt="" className="s-slide-img" loading={n === 0 ? "eager" : "lazy"} />
              <div className="s-slide-foot">
                {from && (
                  <span className="s-slide-from">
                    From <strong>{formatNaira(from)}</strong>
                  </span>
                )}
                <button type="button" className="s-slide-btn" style={{ background: s.ink }} onClick={() => onPick(s.collection)}>
                  Shop the collection
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="s-bars">
        {SLIDES.map((s, n) => (
          <button key={s.collection} type="button" aria-label={`Show ${s.collection}`} aria-current={n === i} onClick={() => go(n)}>
            <span
              key={`${i}-${paused}`}
              className={n < i ? "done" : n === i && !still ? (paused ? "hold" : "run") : n === i ? "done" : ""}
              style={{ animationDuration: `${SLIDE_MS}ms` }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function ProductCard({ p, forId, rank }: { p: ShopProduct; forId?: string | undefined; rank?: number | undefined }) {
  return (
    <Link to="/app/shop/$slug" params={{ slug: p.slug }} search={forId ? { for: forId } : {}} className="s-card">
      <div className="s-card-pic">
        {p.images[0] && <img src={p.images[0]} alt={p.name} loading="lazy" />}
        {rank ? (
          <span className="s-rank">#{rank}</span>
        ) : p.badges[0] ? (
          <span className="a-pill s-badge">{p.badges.includes("Bestseller") ? "Bestseller" : p.badges[0]}</span>
        ) : null}
        {p.sameDay && <span className="s-sameday">Same-day</span>}
        {!p.inStock && <span className="a-pill s-sold">Sold out</span>}
      </div>
      {p.collection && <span className="s-card-col">{p.collection.replace(/^The /, "")}</span>}
      <strong className="a-dsp s-card-name">{p.name}</strong>
      <span className="s-card-price">{formatNaira(p.price)}</span>
    </Link>
  );
}

const SHOP_CSS = `
.bbd-shop .s-top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:12px;margin:0 -16px;padding:calc(env(safe-area-inset-top,0px) + 12px) 16px 10px;background:rgba(253,249,240,.92);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.bbd-shop .s-bag{position:relative;width:44px;height:44px;border-radius:50%;background:${C.nero};color:${C.gold};display:flex;align-items:center;justify-content:center;flex-shrink:0}
.bbd-shop .s-search{position:relative;display:flex;align-items:center;gap:10px;margin-top:6px;background:#FFFFFF;border:1px solid ${C.line};border-radius:999px;padding:0 16px;height:48px;box-shadow:0 6px 18px -14px rgba(57,36,63,.5)}
.bbd-shop .s-search input{flex:1;min-width:0;border:0;background:transparent;outline:none;color:${C.nero};font:400 16px inherit;font-family:inherit}
.bbd-shop .s-clear{border:0;background:#F1EBDF;width:26px;height:26px;border-radius:50%;font-size:16px;line-height:1;cursor:pointer;color:${C.nero}}
.bbd-shop .s-for{display:flex;align-items:center;gap:12px;margin-top:14px;padding:12px 14px;border-radius:16px;background:#FFFFFF;border:1px solid ${C.line}}
.bbd-shop .s-for-dot{width:38px;height:38px;border-radius:50%;background:${C.plum};color:${C.gold};display:flex;align-items:center;justify-content:center;font-weight:600}

.bbd-shop .s-hero{position:relative;margin-top:16px;border-radius:26px;overflow:hidden;box-shadow:0 24px 40px -30px rgba(57,36,63,.7)}
.bbd-shop .s-hero-track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}
.bbd-shop .s-hero-track::-webkit-scrollbar{display:none}
.bbd-shop .s-slide{position:relative;flex:0 0 100%;scroll-snap-align:start;height:460px;overflow:hidden;box-sizing:border-box}
.bbd-shop .s-slide-pat{position:absolute;inset:0;background-size:320px;opacity:.07;pointer-events:none}
.bbd-shop .s-slide-text{position:relative;z-index:2;padding:30px 24px 0}
.bbd-shop .s-slide-eye{display:inline-block;font-size:10.5px;font-weight:600;letter-spacing:.2em;text-transform:uppercase;opacity:.75}
.bbd-shop .s-slide-title{font-size:36px;line-height:1.02;margin-top:10px}
.bbd-shop .s-slide-title em{font-style:italic}
.bbd-shop .s-slide-line{margin:10px 0 0;font-size:13.5px;line-height:1.45;opacity:.8;max-width:270px}
.bbd-shop .s-slide-img{position:absolute;right:-4%;bottom:-6%;width:58%;max-width:300px;height:auto;mix-blend-mode:multiply;-webkit-mask-image:radial-gradient(ellipse 62% 62% at 50% 52%,#000 62%,transparent 100%);mask-image:radial-gradient(ellipse 62% 62% at 50% 52%,#000 62%,transparent 100%);transform:translateY(16px) scale(.94);opacity:0;transition:transform 1s cubic-bezier(.2,.8,.2,1),opacity .8s ease}
.bbd-shop .s-slide.on .s-slide-img{transform:none;opacity:1}
.bbd-shop .s-slide-foot{position:absolute;left:24px;bottom:40px;z-index:2;display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.bbd-shop .s-slide-from{font-size:12px;opacity:.8}
.bbd-shop .s-slide-from strong{font-size:16px;font-variant-numeric:tabular-nums;opacity:1;margin-left:2px}
.bbd-shop .s-slide-btn{border:0;color:#FFFFFF;border-radius:999px;padding:0 20px;height:44px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;letter-spacing:.01em;box-shadow:0 10px 20px -12px rgba(0,0,0,.6)}
.bbd-shop .s-bars{position:absolute;left:24px;right:24px;bottom:14px;z-index:3;display:flex;gap:6px}
.bbd-shop .s-bars button{flex:1;height:14px;border:0;padding:5px 0;background:none;cursor:pointer}
.bbd-shop .s-bars button>span{display:block;height:3px;border-radius:3px;background:rgba(41,40,40,.16);position:relative;overflow:hidden}
.bbd-shop .s-bars button>span::after{content:"";position:absolute;inset:0;background:rgba(41,40,40,.7);transform-origin:left;transform:scaleX(0)}
.bbd-shop .s-bars .done::after{transform:scaleX(1)}
.bbd-shop .s-bars .run::after{animation:s-fill linear forwards}
.bbd-shop .s-bars .hold::after{transform:scaleX(.5)}
@keyframes s-fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}

.bbd-shop .s-duo{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}
.bbd-shop .s-tile{position:relative;display:flex;flex-direction:column;align-items:flex-start;min-height:200px;padding:16px;border-radius:22px;color:#FFFFFF;overflow:hidden;box-sizing:border-box}
.bbd-shop .s-tile-ico{width:42px;height:42px;border-radius:12px;background:${C.gold};color:${C.plum};display:flex;align-items:center;justify-content:center}
.bbd-shop .s-tile-bow{width:46px;height:auto}
.bbd-shop .s-tile-eye{margin-top:auto;font-size:10px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:${C.gold}}
.bbd-shop .s-tile-title{font-size:23px;margin-top:4px;line-height:1.05}
.bbd-shop .s-tile-line{font-size:12px;line-height:1.4;color:rgba(255,255,255,.78);margin-top:4px}
.bbd-shop .s-tile-go{margin-top:10px;font-size:12.5px;font-weight:600;color:${C.gold}}

.bbd-shop .s-trust{display:grid;grid-template-columns:repeat(3,1fr);margin-top:14px;background:#FFFFFF;border:1px solid ${C.line};border-radius:18px;padding:12px 4px}
.bbd-shop .s-trust>span{display:flex;flex-direction:column;align-items:center;text-align:center;gap:1px;padding:0 4px}
.bbd-shop .s-trust>span+span{border-left:1px solid ${C.line}}
.bbd-shop .s-trust strong{font-size:13px;color:${C.plum}}
.bbd-shop .s-trust span span{font-size:11px;color:${C.muted}}

.bbd-shop .a-hscroll{scroll-padding-left:16px}
.bbd-shop .s-occ{gap:14px}
.bbd-shop .s-occ button{display:flex;flex-direction:column;align-items:center;gap:8px;border:0;background:none;padding:0;cursor:pointer;flex-shrink:0;width:78px;font:inherit;color:${C.nero}}
.bbd-shop .s-occ-pic{width:74px;height:74px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1px rgba(41,40,40,.06)}
.bbd-shop .s-occ-pic img{width:118%;height:118%;object-fit:cover;mix-blend-mode:multiply}
.bbd-shop .s-occ-name{font-size:12px;text-align:center;line-height:1.2}

.bbd-shop .s-rail{gap:12px}
.bbd-shop .s-rail>.s-card{flex:0 0 46%;max-width:210px}
.bbd-shop .s-link{border:0;background:none;font:600 13px inherit;font-family:inherit;color:${C.plum};cursor:pointer;padding:6px 0}

.bbd-shop .s-budget{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.bbd-shop .s-budget button{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-height:96px;padding:14px;border:0;border-radius:18px;text-align:left;cursor:pointer;font:inherit;overflow:hidden}
.bbd-shop .s-budget strong{font-size:21px;line-height:1.05;margin-top:auto}
.bbd-shop .s-budget-note{font-size:11px;opacity:.75}
.bbd-shop .s-budget-arrow{position:absolute;top:12px;right:14px;opacity:.7}

.bbd-shop .s-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:34px}
.bbd-shop .s-sort select{appearance:none;-webkit-appearance:none;border:1px solid ${C.line};background:#FFFFFF url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23292828' stroke-width='2.4'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 12px center;border-radius:999px;height:38px;padding:0 32px 0 14px;font:500 13px inherit;font-family:inherit;color:${C.nero};cursor:pointer}
.bbd-shop .s-chip{display:inline-flex;align-items:center;min-height:38px;padding:0 14px;border-radius:999px;border:1px solid ${C.line};background:#FFFFFF;color:${C.nero};font:400 13px inherit;font-family:inherit;white-space:nowrap;cursor:pointer;flex-shrink:0}
.bbd-shop .s-chip.on{background:${C.nero};border-color:${C.nero};color:#FFFFFF;font-weight:500}

.bbd-shop .s-card{display:flex;flex-direction:column;min-width:0;color:${C.nero}}
.bbd-shop .s-card-pic{position:relative;aspect-ratio:4/5;border-radius:18px;overflow:hidden;background:#F5EFE3;display:flex;align-items:center;justify-content:center}
.bbd-shop .s-card-pic img{width:100%;height:100%;object-fit:cover;mix-blend-mode:multiply;transition:transform .5s cubic-bezier(.2,.8,.2,1)}
.bbd-shop .s-card:active .s-card-pic img{transform:scale(1.03)}
.bbd-shop .s-badge{position:absolute;top:8px;left:8px;background:${C.gold};font-size:10.5px;min-height:22px;padding:0 8px}
.bbd-shop .s-rank{position:absolute;top:8px;left:8px;width:30px;height:30px;border-radius:50%;background:${C.plum};color:${C.gold};display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600}
.bbd-shop .s-sameday{position:absolute;bottom:8px;left:8px;font-size:10.5px;font-weight:600;color:${C.forest};background:rgba(255,255,255,.9);border-radius:999px;padding:3px 8px}
.bbd-shop .s-sold{position:absolute;bottom:8px;right:8px;background:${C.nero};color:#FFFFFF}
.bbd-shop .s-card-col{margin-top:10px;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:${C.goldText}}
.bbd-shop .s-card-name{font-size:17px;line-height:1.15;margin-top:3px}
.bbd-shop .s-card-price{margin-top:4px;font-size:13.5px;font-weight:500;font-variant-numeric:tabular-nums;color:${C.nero}}

@media (min-width:900px){
  .bbd-shop .s-slide{height:460px}
  .bbd-shop .s-slide-text{padding:56px 56px 0;max-width:520px}
  .bbd-shop .s-slide-title{font-size:56px}
  .bbd-shop .s-slide-img{right:6%;width:38%;max-width:420px}
  .bbd-shop .s-slide-foot{left:56px;bottom:56px}
  .bbd-shop .s-bars{left:56px;right:auto;width:280px}
  .bbd-shop .s-duo{grid-template-columns:1fr 1fr}
  .bbd-shop .s-budget{grid-template-columns:repeat(4,1fr)}
  .bbd-shop .s-rail>.s-card{flex-basis:22%}
}
`;
