import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  ShoppingCart,
  Zap,
} from "lucide-react";
import { HomeFold } from "./HomeFold";
import { StoreLed } from "./store/StoreLed";
import {
  cart,
  categories,
  money,
  PIX_DISCOUNT,
  products,
  useCart,
  vendors,
  type Product,
  type StoreCategory,
} from "@/lib/store";
import { segmentLabel } from "@/lib/marketplace";
import { useLiveStores } from "./LiveStores";
import { openProduct } from "./StoreViews";
import { CartDrawer, Checkout } from "./StorePage";
import { CampaignTeaser, useTicker } from "./store/StorePromos";
import { countdownParts, currentCampaign } from "@/lib/store-promos";
import { PilotNotice } from "./store/PilotNotice";

type Filter = StoreCategory | "todos" | "promocoes";

const pixPrice = (cents: number) => Math.round(cents * (1 - PIX_DISCOUNT));
const offOf = (price: number, old?: number | null) =>
  old ? Math.round((1 - price / old) * 100) : 0;

const bestSellers = [
  "whey-900",
  "conjunto-fem-1",
  "oleo-copaiba",
  "multivitaminico",
  "camiseta-regata",
  "guarana-po",
  "pre-treino",
  "halteres",
  "conjunto-fem-2",
  "tapete",
  "vitamina-d",
];

function ProductTile({ p, qty, onAdd }: { p: Product; qty: number; onAdd: (p: Product) => void }) {
  const off = offOf(p.priceCents, p.oldPriceCents);
  const step =
    "grid size-10 place-items-center rounded-xl transition-colors hover:bg-primary/15 disabled:opacity-40";
  return (
    <article className="group flex w-[10rem] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/50 sm:w-[12.5rem]">
      <button
        type="button"
        onClick={() => openProduct(p.id)}
        aria-label={`Ver detalhes de ${p.name}`}
        className="block overflow-hidden rounded-none bg-[#eceef0]"
      >
        <img
          src={p.img}
          alt={p.name}
          width={360}
          height={360}
          loading="lazy"
          decoding="async"
          className="aspect-square w-full object-cover transition-transform duration-500 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:scale-[1.04]"
        />
      </button>
      <div className="flex flex-1 flex-col p-3">
        <h3 className="line-clamp-2 min-h-[2.5em] text-[13px] font-semibold leading-tight">
          {p.name}
        </h3>
        <p className="mt-2 flex items-baseline gap-1.5 whitespace-nowrap tabular-nums">
          <strong className="text-base font-extrabold">{money(p.priceCents)}</strong>
          {off > 0 && <span className="text-xs font-bold text-primary">-{off}%</span>}
        </p>
        <p className="mb-2.5 text-xs text-muted-foreground tabular-nums">
          {money(pixPrice(p.priceCents))} no Pix
        </p>
        {qty > 0 ? (
          <div className="mt-auto flex h-10 items-center justify-between rounded-xl bg-primary/10 text-foreground ring-1 ring-primary/40">
            <button
              type="button"
              onClick={() => cart.setQty(p.id, qty - 1)}
              aria-label={
                qty === 1 ? `Remover ${p.name} do carrinho` : `Diminuir quantidade de ${p.name}`
              }
              className={step}
            >
              <Minus size={15} aria-hidden="true" />
            </button>
            <span key={qty} className="nv-bump text-sm font-bold tabular-nums">
              {qty}
            </span>
            <button
              type="button"
              onClick={() => cart.setQty(p.id, qty + 1)}
              disabled={qty >= 20}
              aria-label={`Aumentar quantidade de ${p.name}`}
              className={step}
            >
              <Plus size={15} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAdd(p)}
            className="mt-auto inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-input text-[13px] font-bold transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
          >
            <ShoppingCart size={15} aria-hidden="true" /> Adicionar
          </button>
        )}
      </div>
    </article>
  );
}

function Rail({
  label,
  children,
  railKey,
}: {
  label: string;
  children: ReactNode;
  railKey?: string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const go = (dir: number) => {
    const el = rail.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduce ? "auto" : "smooth" });
  };
  return (
    <div className="relative">
      <div
        ref={rail}
        key={railKey}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="nv-fade-in flex snap-x snap-mandatory gap-2.5 overflow-x-auto [scrollbar-width:none] sm:gap-3 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      <button
        type="button"
        onClick={() => go(-1)}
        aria-label="Ver produtos anteriores"
        className="absolute left-2 top-[4.75rem] hidden size-10 place-items-center rounded-xl border border-border bg-card/95 text-foreground shadow-card transition-colors hover:border-primary/60 lg:grid"
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => go(1)}
        aria-label="Ver mais produtos"
        className="absolute right-2 top-[4.75rem] hidden size-10 place-items-center rounded-xl border border-border bg-card/95 text-foreground shadow-card transition-colors hover:border-primary/60 lg:grid"
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

const STOP = new Set(["de", "da", "do", "das", "dos", "e", "&"]);
const initialsOf = (name: string) => {
  const w = name
    .replace(/[^\p{L}\p{N}\s&]/gu, "")
    .split(/\s+/)
    .filter((x) => x && !STOP.has(x.toLowerCase()));
  const two = w.length > 1 ? w[0][0] + w[1][0] : (w[0] ?? "?").slice(0, 2);
  return two.toUpperCase();
};

type StoreCard = {
  key: string;
  name: string;
  slug: string;
  logo?: string | null;
  meta: string;
  open?: boolean;
  verified?: boolean;
  count: number;
  thumbs: string[];
};

/** Lojas parceiras: logomarca, situação e prévia dos produtos em cartões que deslizam. */
function PartnerStores() {
  const { vendors: live, products: liveProducts } = useLiveStores();
  const hasLive = live.length > 0;
  const stores: StoreCard[] = hasLive
    ? live.map((v) => {
        const mine = liveProducts.filter((p) => p.vendor.id === v.id);
        return {
          key: v.id,
          name: v.name,
          slug: v.slug,
          logo: v.logo_url,
          meta: `${segmentLabel(v.segment)}, ${v.city.replace(", AC", "")}`,
          open: !!v.is_open,
          verified: !!v.verified,
          count: mine.length,
          thumbs: mine
            .map((p) => p.image_url)
            .filter((x): x is string => !!x)
            .slice(0, 3),
        };
      })
    : vendors.slice(0, 8).map((v) => ({
        key: v.id,
        name: v.name,
        slug: v.id,
        meta: `${v.sector}, ${v.city.replace(", AC", "")}`,
        count: 0,
        thumbs: products
          .filter((p) => p.vendorId === v.id)
          .slice(0, 3)
          .map((p) => p.img),
      }));
  return (
    <HomeFold
      id="lojas"
      title="Lojas parceiras"
      sub={
        hasLive
          ? "Abra a vitrine e compre direto da loja."
          : "Exemplos de como as lojas aparecem na plataforma."
      }
      action={
        <Link
          to="/nossos-parceiros"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-[13px] font-semibold transition-colors hover:border-primary/60 max-sm:hidden"
        >
          Ver todas <ArrowRight size={14} aria-hidden="true" />
        </Link>
      }
    >
      <ul className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto [scrollbar-width:none] sm:gap-3 [&::-webkit-scrollbar]:hidden">
        {stores.map((s) => (
          <li key={s.key} className="w-[15.5rem] shrink-0 snap-start sm:w-[17rem]">
            <Link
              to="/loja"
              search={{ loja: s.slug } as never}
              aria-label={`Visitar a loja ${s.name}`}
              className="group flex h-full flex-col gap-3 rounded-2xl border border-border bg-card p-3 transition-colors hover:border-primary/50"
            >
              <span className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted text-sm font-bold">
                  {s.logo ? (
                    <img
                      src={s.logo}
                      alt=""
                      loading="lazy"
                      onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                      className="size-full bg-white object-contain p-0.5"
                    />
                  ) : (
                    initialsOf(s.name)
                  )}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <strong className="flex items-center gap-1 text-[15px] font-bold">
                    <span className="truncate">{s.name}</span>
                    {s.verified && (
                      <BadgeCheck
                        size={15}
                        className="shrink-0 text-primary"
                        aria-label="Loja verificada"
                      />
                    )}
                  </strong>
                  <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                    {s.meta}
                  </span>
                </span>
              </span>
              {s.thumbs.length > 0 && (
                <span className="grid grid-cols-3 gap-1.5">
                  {s.thumbs.map((t, k) => (
                    <img
                      key={k}
                      src={t}
                      alt=""
                      loading="lazy"
                      className="aspect-square w-full rounded-xl bg-[#e9ebee] object-cover"
                    />
                  ))}
                </span>
              )}
              <span className="mt-auto flex items-center gap-1.5 text-[13px] text-muted-foreground">
                {s.open !== undefined && (
                  <>
                    <StoreLed open={s.open} />
                    {s.open ? "Aberta" : "Fechada"}
                  </>
                )}
                {s.count > 0 && (
                  <span className={s.open !== undefined ? "border-l border-border pl-1.5" : ""}>
                    {s.count} {s.count === 1 ? "produto" : "produtos"}
                  </span>
                )}
                <ArrowRight
                  size={16}
                  aria-hidden="true"
                  className="ml-auto shrink-0 text-primary transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeFold>
  );
}

/** Campanha em andamento, com a data real de término. Tocar mostra só os produtos em promoção. */
function CampaignNote({ onOpen }: { onOpen: () => void }) {
  const campaign = useMemo(() => currentCampaign(), []);
  const now = useTicker(60_000);
  const c = countdownParts(campaign.until - now);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex min-w-0 items-center gap-1.5 text-left text-[13px] text-muted-foreground transition-colors hover:text-foreground"
    >
      <Zap size={14} aria-hidden="true" className="shrink-0 text-primary" />
      <span className="truncate">
        <strong className="font-semibold text-foreground">{campaign.name}</strong>,{" "}
        {campaign.untilLabel.toLowerCase()}{" "}
        <span className="tabular-nums" suppressHydrationWarning>
          {c.d > 0 ? `${c.d}d ` : ""}
          {c.h}h {c.m}min
        </span>
      </span>
    </button>
  );
}

/** Vitrine completa da home: produtos com filtro, ferramentas e lojas parceiras. */
export function HomeMarketplace({ middle }: { middle?: ReactNode }) {
  const [filter, setFilter] = useState<Filter>("todos");
  const [announcement, setAnnouncement] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState(false);
  // O link antigo das ofertas relâmpago (#relampago) abre a loja já nas promoções.
  useEffect(() => {
    const on = () => window.location.hash === "#relampago" && setFilter("promocoes");
    on();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const { lines, count } = useCart();
  const qtyOf = (id: string) => lines.find((l) => l.id === id)?.qty ?? 0;
  const shown = useMemo(() => {
    if (filter === "promocoes")
      return products
        .filter((p) => p.oldPriceCents)
        .sort(
          (a, b) => offOf(b.priceCents, b.oldPriceCents) - offOf(a.priceCents, a.oldPriceCents),
        );
    if (filter !== "todos") return products.filter((p) => p.category === filter);
    const top = bestSellers.flatMap((id) => products.filter((p) => p.id === id));
    return [...top, ...products.filter((p) => !bestSellers.includes(p.id))];
  }, [filter]);
  const filters: { key: Filter; label: string }[] = [
    { key: "todos", label: "Destaques" },
    { key: "promocoes", label: "Promoções" },
    ...categories.filter((c) => c.key !== "todos" && products.some((p) => p.category === c.key)),
  ];
  const add = (p: Product) => {
    cart.add(p.id);
    setAnnouncement(`${p.name} adicionado ao carrinho.`);
  };

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <HomeFold
        id="ofertas"
        anchors={["ofertas", "relampago"]}
        openOnMobile
        title="Ofertas da loja"
        sub="5% de desconto no Pix, até 3x no cartão, entrega ou retirada."
        action={
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={
              count > 0
                ? `Abrir o carrinho: ${count} ${count === 1 ? "item" : "itens"}`
                : "Abrir o carrinho"
            }
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-semibold transition-colors hover:border-primary/60 max-sm:hidden"
          >
            <ShoppingCart size={16} aria-hidden="true" /> Carrinho
            {count > 0 && (
              <span key={count} className="nv-bump font-bold text-primary tabular-nums">
                {count}
              </span>
            )}
          </button>
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div
            role="group"
            aria-label="Filtrar produtos por categoria"
            className="flex min-w-0 gap-1 overflow-x-auto rounded-2xl border border-border bg-surface p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {filters.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={filter === c.key}
                onClick={() => setFilter(c.key)}
                className={`h-9 shrink-0 rounded-xl px-3.5 text-[13px] font-semibold transition-colors ${filter === c.key ? "bg-primary/15 text-foreground ring-1 ring-primary/40" : "text-muted-foreground hover:text-foreground"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <CampaignNote onOpen={() => setFilter("promocoes")} />
        </div>
        <Rail label="Produtos da loja" railKey={filter}>
          {shown.map((p) => (
            <ProductTile key={p.id} p={p} qty={qtyOf(p.id)} onAdd={add} />
          ))}
        </Rail>
        <div className="mt-3">
          <PilotNotice />
        </div>
      </HomeFold>

      {middle}

      <PartnerStores />

      <CampaignTeaser />

      {count > 0 && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          aria-label={`Abrir carrinho, ${count} ${count === 1 ? "item" : "itens"}`}
          className="nv-fab fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-3 z-[90] inline-flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xl sm:hidden"
        >
          <ShoppingCart size={20} />
          <span
            key={count}
            className="nv-bump absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-foreground text-[11px] font-extrabold text-background"
          >
            {count}
          </span>
        </button>
      )}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onCheckout={() => {
          setCartOpen(false);
          setCheckout(true);
        }}
      />
      {checkout && <Checkout onClose={() => setCheckout(false)} />}
    </>
  );
}
