import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, ShoppingCart, Zap } from "lucide-react";
import {
  cart,
  categories,
  categoryLabel,
  money,
  PIX_DISCOUNT,
  products,
  useCart,
  type Product,
} from "@/lib/store";
import { flyToCart } from "@/lib/motion";
import { openProduct } from "./StoreViews";
import { CartDrawer, Checkout } from "./StorePage";
import { CampaignTeaser, useTicker } from "./store/StorePromos";
import { countdownParts, currentCampaign } from "@/lib/store-promos";
import { PilotNotice } from "./store/PilotNotice";
import { departments, SecHead } from "./site/kit";
import { MenuIcon } from "./MenuIcon";
import { onShopFilter, type ShopFilter } from "./site/shop-filter";

/** Espaços da vitrine: duas fileiras de seis no computador. */
const SLOTS = 12;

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

/** Produto na vitrine. O formato largo mostra também a descrição e ocupa dois espaços. */
function ProductTile({
  p,
  qty,
  wide,
  onAdd,
}: {
  p: Product;
  qty: number;
  wide: boolean;
  onAdd: (p: Product) => void;
}) {
  const off = offOf(p.priceCents, p.oldPriceCents);
  const step =
    "grid size-9 place-items-center rounded-[var(--radius)] transition-colors hover:bg-primary/15 disabled:opacity-40";
  return (
    <article data-wide={wide || undefined} className="nv-prod">
      <button
        type="button"
        onClick={() => openProduct(p.id)}
        aria-label={`Ver detalhes de ${p.name}`}
        className={`nv-prod-pic h-32 w-full shrink-0 ${wide ? "sm:h-auto sm:min-h-[13rem] sm:w-[46%]" : ""}`}
      >
        <img
          src={p.img}
          alt={p.name}
          width={320}
          height={320}
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      </button>
      <div className="flex min-w-0 flex-1 flex-col p-2.5">
        <p className="truncate text-xs text-muted-foreground">{categoryLabel[p.category]}</p>
        <h3
          className={`mt-0.5 line-clamp-2 min-h-[2.5em] font-semibold leading-tight ${wide ? "text-[13px] sm:text-base" : "text-[13px]"}`}
        >
          {p.name}
        </h3>
        {wide && (
          <p className="mt-1 line-clamp-3 text-[13px] leading-snug text-muted-foreground max-sm:hidden">
            {p.text}
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-1 pt-1.5">
          <p className="min-w-0 leading-tight tabular-nums">
            <span className="flex flex-wrap items-baseline gap-x-1 whitespace-nowrap">
              <strong className="text-[15px] font-extrabold">{money(p.priceCents)}</strong>
              {off > 0 && <span className="text-xs font-extrabold text-deal">-{off}%</span>}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {money(pixPrice(p.priceCents))} no Pix
            </span>
          </p>
          {qty === 0 && (
            <button
              type="button"
              onClick={(e) => {
                flyToCart(e.currentTarget);
                onAdd(p);
              }}
              aria-label={`Adicionar ${p.name} ao carrinho`}
              title="Adicionar ao carrinho"
              className="nv-btn nv-btn-buy !size-9 shrink-0 !p-0"
            >
              <Plus size={18} strokeWidth={2.6} aria-hidden="true" />
            </button>
          )}
        </div>
        {qty > 0 && (
          <div
            // Sobre a foto: adicionar um item não muda a altura da fileira.
            className={`nv-fade-in absolute inset-x-2 top-[5.25rem] z-[2] flex h-9 items-center justify-between rounded-[var(--radius)] bg-tint shadow-md ${wide ? "sm:bottom-2 sm:right-auto sm:top-auto sm:w-[calc(46%-1rem)]" : ""}`}
          >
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
        )}
      </div>
    </article>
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
      className="nv-tiny inline-flex min-w-0 items-center gap-1.5 text-left text-[13px] text-muted-foreground transition-colors hover:text-foreground"
    >
      <Zap size={14} aria-hidden="true" className="shrink-0 text-deal" />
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

/** Vitrine da home: doze espaços sempre preenchidos, com filtro por departamento e páginas. */
export function HomeMarketplace() {
  const [filter, setFilterState] = useState<ShopFilter>("todos");
  const [page, setPage] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const setFilter = (f: ShopFilter) => {
    setFilterState(f);
    setPage(0);
  };
  useEffect(() => onShopFilter(setFilter), []);
  // O link antigo das ofertas relâmpago (#relampago) abre a loja já nas promoções.
  useEffect(() => {
    const on = () => window.location.hash === "#relampago" && setFilter("promocoes");
    on();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const { lines, count } = useCart();
  const qtyOf = (id: string) => lines.find((l) => l.id === id)?.qty ?? 0;

  const { shown, wideCount, pages, matches } = useMemo(() => {
    const top = bestSellers.flatMap((id) => products.filter((p) => p.id === id));
    const all = [...top, ...products.filter((p) => !bestSellers.includes(p.id))];
    if (filter === "todos") {
      const n = Math.max(1, Math.ceil(all.length / SLOTS));
      // A última página recua o necessário para não sobrar espaço vazio.
      const start = Math.max(0, Math.min(page * SLOTS, all.length - SLOTS));
      return {
        shown: all.slice(start, start + SLOTS),
        wideCount: 0,
        pages: n,
        matches: all.length,
      };
    }
    const mine =
      filter === "promocoes"
        ? all
            .filter((p) => p.oldPriceCents)
            .sort(
              (a, b) => offOf(b.priceCents, b.oldPriceCents) - offOf(a.priceCents, a.oldPriceCents),
            )
        : all.filter((p) => p.category === filter);
    // Poucos itens ficam em formato largo; o resto da vitrine traz outras ofertas.
    const wide = mine.length <= 6 ? mine.length : 0;
    const used = mine.length + wide;
    const rest = all.filter((p) => !mine.includes(p)).slice(0, Math.max(0, SLOTS - used));
    return { shown: [...mine, ...rest], wideCount: wide, pages: 1, matches: mine.length };
  }, [filter, page]);

  const filters: { key: ShopFilter; label: string }[] = [
    { key: "todos", label: "Destaques" },
    { key: "promocoes", label: "Promoções" },
    ...categories.filter((c) => c.key !== "todos" && products.some((p) => p.category === c.key)),
  ];
  const label = filters.find((f) => f.key === filter)?.label ?? "Destaques";
  const add = (p: Product) => {
    cart.add(p.id);
    setAnnouncement(`${p.name} adicionado ao carrinho.`);
  };
  const arrow = "nv-btn nv-btn-line nv-tiny !size-9 !p-0";

  return (
    <section id="ofertas" aria-labelledby="ofertas-title" className="min-w-0 scroll-mt-3">
      <span id="relampago" aria-hidden="true" />
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <SecHead
        id="ofertas-title"
        title="Ofertas da loja"
        sub="5% de desconto no Pix, até 3x no cartão, entrega ou retirada."
      >
        <CampaignNote onOpen={() => setFilter("promocoes")} />
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          aria-label={
            count > 0
              ? `Abrir o carrinho: ${count} ${count === 1 ? "item" : "itens"}`
              : "Abrir o carrinho"
          }
          className="nv-btn nv-btn-line !h-9 !px-3 max-sm:!hidden"
        >
          <ShoppingCart size={16} aria-hidden="true" /> Carrinho
          {count > 0 && (
            <span key={count} className="nv-bump font-extrabold text-deal tabular-nums">
              {count}
            </span>
          )}
        </button>
      </SecHead>

      <div className="mb-2.5 flex items-center gap-2">
        <div
          role="group"
          aria-label="Filtrar produtos por departamento"
          className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {filters.map((c) => {
            const on = filter === c.key;
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(c.key)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius)] border px-2.5 text-[13px] font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
              >
                <MenuIcon name={departments[c.key].icon} size={20} /> {c.label}
              </button>
            );
          })}
        </div>
        {pages > 1 && (
          <div className="flex shrink-0 gap-1.5 max-sm:hidden">
            <button
              type="button"
              className={arrow}
              disabled={page === 0}
              onClick={() => setPage((n) => n - 1)}
              aria-label="Ver produtos anteriores"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={arrow}
              disabled={page >= pages - 1}
              onClick={() => setPage((n) => n + 1)}
              aria-label="Ver mais produtos"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div
        key={`${filter}-${page}`}
        role="region"
        tabIndex={0}
        aria-label={`Produtos: ${label}`}
        className="nv-shelf nv-fade-in [&::-webkit-scrollbar]:hidden"
      >
        {shown.map((p, i) => (
          <ProductTile key={p.id} p={p} qty={qtyOf(p.id)} wide={i < wideCount} onAdd={add} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">
          {filter === "todos"
            ? `${matches} produtos na vitrine`
            : `${matches} em ${label}${shown.length > matches ? ", seguidos de outras ofertas" : ""}`}
        </p>
        <PilotNotice className="!bg-card !py-1 !text-foreground !shadow-none !ring-0" />
      </div>

      <CampaignTeaser />

      {count > 0 && (
        <button
          type="button"
          data-cart-target
          onClick={() => setCartOpen(true)}
          aria-label={`Abrir carrinho, ${count} ${count === 1 ? "item" : "itens"}`}
          className="nv-fab fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-3 z-[90] inline-flex size-12 items-center justify-center rounded-xl bg-buy text-buy-foreground shadow-xl sm:hidden"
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
    </section>
  );
}
