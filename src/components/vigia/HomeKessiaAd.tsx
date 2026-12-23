import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useLiveStores } from "./LiveStores";
import { money } from "@/lib/marketplace";
import { ArrowRight } from "lucide-react";

/** Botão de entrada do destaque, igual em lojas e anúncios. */
const enter =
  "mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-input px-5 text-sm font-bold transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground";

const KESSIA = "kessia-digital-store";

type Card = {
  key: string;
  name: string;
  img: string;
  price: string;
  old?: string;
  off: number;
  note?: string;
  href: string;
};

/** Vitrine de reserva enquanto os produtos reais não chegam do banco. */
const fallbackCards: Card[] = (
  [
    ["vestido-floresta", "Vestido Midi Floresta", 15990, 18990],
    ["cropped-bordado", "Cropped Bordado à Mão", 8990, 10990],
    ["bolsa-palha", "Bolsa de Palha", 13990, 0],
    ["colar-sementes", "Colar de Sementes", 4990, 0],
  ] as const
).map(([ref, name, price, old]) => ({
  key: ref,
  name,
  img: `/loja/kessia/${ref}.webp`,
  price: money(price),
  old: old ? money(old) : undefined,
  off: old ? Math.round((1 - price / old) * 100) : 0,
  href: `/loja?loja=${KESSIA}`,
}));

type Ctx = { cards: Card[]; tick: number };

function ProductPages({ cards, tick }: Ctx) {
  const pages: Card[][] = [];
  for (let i = 0; i < cards.length; i += 4) pages.push(cards.slice(i, i + 4));
  const page = pages.length ? Math.floor(tick / 2) % pages.length : 0;
  const tile = (p: Card, on: boolean) => (
    <a
      href={p.href}
      tabIndex={on ? 0 : -1}
      className="group block overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-primary/50"
    >
      <span className="block aspect-square overflow-hidden">
        <img
          src={p.img}
          alt=""
          loading="lazy"
          className="size-full object-cover transition-transform duration-500 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:scale-[1.04]"
        />
      </span>
      <span className="block p-2.5">
        <span className="block truncate text-[13px]">{p.name}</span>
        <span className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
          <strong className="text-sm font-bold tabular-nums">{p.price}</strong>
          {p.off > 0 && <span className="text-xs font-bold text-primary">-{p.off}%</span>}
        </span>
        {p.note && <span className="block text-xs text-muted-foreground">{p.note}</span>}
      </span>
    </a>
  );
  return (
    <>
      <ul className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden">
        {cards.map((p) => (
          <li key={p.key} className="w-[8.5rem] shrink-0 snap-start">
            {tile(p, true)}
          </li>
        ))}
      </ul>
      <div className="grid max-sm:hidden">
        {pages.map((pg, k) => (
          <ul
            key={k}
            aria-hidden={k !== page}
            className={`col-start-1 row-start-1 grid grid-cols-4 items-start gap-2.5 transition-opacity duration-500 ${k === page ? "opacity-100" : "pointer-events-none opacity-0"}`}
          >
            {pg.map((p) => (
              <li key={p.key} className="min-w-0">
                {tile(p, k === page)}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </>
  );
}

type Slide = {
  id: string;
  render: (line: string, ctx: Ctx) => ReactNode;
  /** Frases do destaque (lojas em destaque). */
  lines?: string[];
  /** Produtos do destaque. */
  cards?: Card[];
};

type AdRow = {
  id: string;
  title: string;
  subtitle: string | null;
  cta_label: string | null;
  link_url: string | null;
  image_url: string | null;
  starts_on: string | null;
  ends_on: string | null;
  active: boolean;
};

const safeHref = (u: string | null) =>
  u && (/^https?:\/\//i.test(u) || (u.startsWith("/") && !u.startsWith("//"))) ? u : "/loja";

/** Anúncio cadastrado pelo administrador (care_ads, local "inicio") como destaque patrocinado. */
function adSlide(a: AdRow): Slide {
  return {
    id: `ad-${a.id}`,
    render: () => (
      <div className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-8">
        <div className="min-w-0">
          <p className="text-[13px] text-muted-foreground">Patrocinado</p>
          <h2 className="mt-1 text-balance font-display text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">
            {a.title}
          </h2>
          {a.subtitle && <p className="mt-2 text-[15px] text-muted-foreground">{a.subtitle}</p>}
          <a href={safeHref(a.link_url)} rel="sponsored noopener" className={enter}>
            {a.cta_label || "Saiba mais"} <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
        <img
          src={a.image_url || "/images/hero-alimentacao.webp"}
          alt=""
          loading="lazy"
          className="h-44 w-full rounded-xl object-cover sm:h-56"
        />
      </div>
    ),
  };
}

type StoreSlideInput = {
  id: string;
  name: string;
  logo: string;
  href: string;
  place: string;
};

/** Slide de loja em destaque: vitrine com os produtos reais e frases que alternam. */
function storeSlide(st: StoreSlideInput, cards: Card[], lines: string[]): Slide {
  return {
    id: st.id,
    lines,
    cards,
    render: (line, ctx) => (
      <div className="grid items-center gap-4 md:grid-cols-[minmax(0,.8fr)_minmax(0,1.6fr)] md:gap-8">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            {st.logo && (
              <img
                src={st.logo}
                alt=""
                className="size-12 shrink-0 rounded-xl object-cover sm:size-14"
              />
            )}
            <div className="min-w-0">
              <h2 className="text-balance font-display text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">
                {st.name}
              </h2>
              <p className="text-[13px] text-muted-foreground">Loja em destaque, {st.place}</p>
            </div>
          </div>
          <p
            key={line}
            className="nv-fade-in mt-3 min-h-[1.5rem] text-[15px] leading-snug sm:min-h-[2.75rem]"
          >
            {line}
          </p>
          <a href={st.href} className={`${enter} max-md:hidden`}>
            Entrar na loja <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
        <ProductPages {...ctx} />
        <a href={st.href} className={`${enter} !mt-0 md:hidden`}>
          Entrar na loja <ArrowRight size={15} aria-hidden="true" />
        </a>
      </div>
    ),
  };
}

type LiveList = ReturnType<typeof useLiveStores>;

/** Monta a vitrine e as frases de uma loja a partir dos produtos reais (preços, promoções, estoque). */
function buildStore(
  slug: string,
  live: LiveList["products"],
  vendors: LiveList["vendors"],
): { cards: Card[]; lines: string[] } {
  const mine = live.filter((p) => p.vendor.slug === slug && p.stock > 0);
  if (!mine.length) {
    return {
      cards: slug === KESSIA ? fallbackCards : [],
      lines: [
        "Moda feminina com a cara do Acre",
        "Bijuterias artesanais feitas em Feijó",
        "5% de desconto pagando no Pix",
        "Retire na loja ou receba em casa",
      ],
    };
  }
  const offOf = (p: (typeof mine)[number]) =>
    p.old_price_cents && p.old_price_cents > p.price_cents
      ? Math.round((1 - p.price_cents / p.old_price_cents) * 100)
      : 0;
  const sorted = [...mine].sort((a, b) => offOf(b) - offOf(a));
  const cards: Card[] = sorted.slice(0, 12).map((p) => ({
    key: p.id,
    name: p.name,
    img: p.image_url || "/loja/kessia/mark-v2.svg",
    price: money(p.price_cents),
    old: offOf(p) ? money(p.old_price_cents as number) : undefined,
    off: offOf(p),
    note: p.stock <= 3 ? `Últimas ${p.stock}` : undefined,
    href: p.share_code ? `/p/${p.share_code}` : `/loja?loja=${slug}`,
  }));
  const best = sorted[0];
  const open = vendors.find((v) => v.slug === slug)?.is_open;
  const lines = [
    `${mine.length} produtos na vitrine online`,
    offOf(best)
      ? `Até ${offOf(best)}% off: ${best.name}`
      : `${best.name} por ${money(best.price_cents)}`,
    "5% de desconto pagando no Pix",
    open ? "Loja aberta agora" : "Retire na loja ou receba em casa",
  ];
  return { cards, lines };
}

/** Destaque da home: lojas em destaque e anúncios patrocinados, em rodízio. A Kessia abre a sequência. */
export function HomeKessiaAd() {
  const [i, setI] = useState(0);
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ads, setAds] = useState<AdRow[]>([]);
  const { products: live, vendors } = useLiveStores();
  // Lojas com o plano Destaque (banner e divulgação na home) entram no rodízio. A Kessia abre a sequência.
  const storeSlides = useMemo(() => {
    const order = [...vendors]
      .filter((v) => v.slug === KESSIA || v.plan === "destaque")
      .sort((a, b) => (a.slug === KESSIA ? -1 : b.slug === KESSIA ? 1 : 0));
    const out: Slide[] = [];
    order.forEach((v, idx) => {
      const { cards, lines } = buildStore(v.slug, live, vendors);
      if (!cards.length && v.slug !== KESSIA) return;
      const isKessia = v.slug === KESSIA;
      out.push(
        storeSlide(
          {
            id: isKessia ? "kessia" : `loja-${v.slug}`,
            name: isKessia ? "Kessia' Digital Store" : v.name,
            logo: isKessia ? "/loja/kessia/mark-v2.svg" : (v.logo_url ?? ""),
            href: `/loja?loja=${v.slug}`,
            place: isKessia ? "Feijó, Acre" : `${(v.city ?? "Feijó").replace(", AC", "")}, Acre`,
          },
          cards,
          lines,
        ),
      );
    });
    return out;
  }, [live, vendors]);
  useEffect(() => {
    let alive = true;
    const today = new Date().toISOString().slice(0, 10);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      void (supabase as any)
        .from("care_ads")
        .select("id,title,subtitle,cta_label,link_url,image_url,starts_on,ends_on,active")
        .eq("placement", "inicio")
        .order("priority", { ascending: false })
        .limit(5)
        .then(
          (r: { data: AdRow[] | null }) => {
            if (!alive) return;
            setAds(
              (r?.data ?? []).filter(
                (a) =>
                  a.active !== false &&
                  (!a.starts_on || a.starts_on <= today) &&
                  (!a.ends_on || a.ends_on >= today),
              ),
            );
          },
          () => undefined,
        );
    } catch {
      /* sem cliente de dados */
    }
    return () => {
      alive = false;
    };
  }, []);
  const all = [...storeSlides, ...ads.map(adSlide)];
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 3200);
    return () => window.clearInterval(t);
  }, [paused]);
  // A cada 6 trocas de frase passa para o próximo destaque.
  useEffect(() => {
    if (all.length && tick > 0 && tick % 6 === 0) setI((n) => (n + 1) % all.length);
  }, [tick, all.length]);
  if (!all.length) return null;
  const slide = all[i % all.length];
  const set = slide.lines ?? [""];
  const line = set[tick % set.length];
  return (
    <section
      aria-roledescription="carrossel"
      aria-label="Destaques das lojas parceiras"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card p-4 sm:p-6"
    >
      {/* Todos os destaques ocupam a mesma célula: a altura é a do maior e nunca muda na troca. */}
      <div className="grid grid-cols-[minmax(0,1fr)]">
        {all.map((s, k) => {
          const on = k === i % all.length;
          const sl = s.lines ?? [""];
          return (
            <div
              key={s.id}
              aria-hidden={!on}
              inert={!on}
              className={`col-start-1 row-start-1 min-w-0 transition-opacity duration-300 ${on ? "opacity-100" : "pointer-events-none opacity-0"}`}
            >
              {s.render(on ? line : sl[0], { cards: s.cards ?? [], tick })}
            </div>
          );
        })}
      </div>
      {all.length > 1 && (
        <div className="mt-3 flex" role="group" aria-label="Escolher destaque">
          {all.map((s, k) => {
            const on = k === i % all.length;
            return (
              <button
                key={s.id}
                type="button"
                aria-current={on ? "true" : undefined}
                aria-label={`Destaque ${k + 1}`}
                onClick={() => {
                  setI(k);
                  setTick(0);
                }}
                className="grid h-8 w-10 place-items-center"
              >
                <span
                  className={`block h-1 w-8 rounded-full transition-colors ${on ? "bg-primary" : "bg-input"}`}
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
