import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { growFromPhoto } from "@/lib/motion";
import { createPortal } from "react-dom";
import { shareProductLink } from "@/lib/share-product";
import type React from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Check,
  Share2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Truck,
  X,
} from "lucide-react";
import {
  cart,
  categoryLabel,
  money,
  products,
  STORE_WHATSAPP,
  vendorById,
  vendors,
  type Product,
  type VendorId,
} from "@/lib/store";

import { productGrid, StoreFrame, type StoreSort } from "./site/StoreFrame";

/* ---------- abrir produto de qualquer lugar ---------- */
const EVT = "nv-open-product";
export const openProduct = (id: string) => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVT, { detail: id }));
};
export const PENDING_PRODUCT_KEY = EVT;
export const productByImage = (src: string) => products.find((p) => p.img === src);

const vendorAbout: Record<VendorId, { about: string; hours: string; delivery: string }> = {
  arena: {
    about: "Suplementos esportivos das melhores marcas, com atendimento de quem treina.",
    hours: "Seg a sáb · 8h às 20h",
    delivery: "Entrega em Rio Branco em até 24 h",
  },
  farmavida: {
    about: "Farmácia com vitaminas, minerais e cuidados do dia a dia, com orientação farmacêutica.",
    hours: "Todos os dias · 7h às 22h",
    delivery: "Entrega em Tarauacá no mesmo dia",
  },
  "erva-viva": {
    about: "Fitoterápicos e produtos da floresta, de produtores do Acre e da Amazônia.",
    hours: "Seg a sex · 8h às 18h",
    delivery: "Envio para todo o Acre",
  },
  emporio: {
    about: "Alimentos naturais, proteínas vegetais e opções sem lactose.",
    hours: "Seg a sáb · 8h às 19h",
    delivery: "Retirada na loja ou entrega local",
  },
  "studio-move": {
    about: "Moda fitness feminina com tecidos tecnológicos e modelagem que valoriza.",
    hours: "Seg a sáb · 9h às 19h",
    delivery: "Entrega em Rio Branco em até 48 h",
  },
  "base-athletic": {
    about: "Roupas masculinas para treino, corrida e o dia a dia ativo.",
    hours: "Seg a sáb · 9h às 18h",
    delivery: "Envio para todo o Acre",
  },
  "casa-do-treino": {
    about: "Equipamentos e acessórios para montar o seu espaço de treino.",
    hours: "Seg a sáb · 8h às 18h",
    delivery: "Entrega combinada em Feijó e região",
  },
};

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-400">
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} size={13} className={i < Math.round(value) ? "fill-current" : "opacity-30"} />
      ))}
    </span>
  );
}

/** Janela do produto: foto grande, preço, quantidade, carrinho e "Conhecer a loja". */
export function ProductQuickViewHost() {
  const [id, setId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  // Link compartilhado (/p/<id>) guarda o produto para abrir assim que a página carrega.
  useEffect(() => {
    try {
      const pending = sessionStorage.getItem(EVT);
      if (pending) {
        sessionStorage.removeItem(EVT);
        if (products.some((x) => x.id === pending)) setId(pending);
      }
    } catch {
      /* sem sessionStorage */
    }
  }, []);
  useEffect(() => {
    const on = (e: Event) => {
      try {
        sessionStorage.removeItem(EVT);
      } catch {
        /* sem sessionStorage */
      }
      setId(String((e as CustomEvent).detail));
      setQty(1);
      setAdded(false);
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  useEffect(() => {
    if (!id) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") setId(null);
    };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [id]);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!id) return;
    const on = (e: MouseEvent) => {
      const r = closeRef.current?.getBoundingClientRect();
      if (
        r &&
        e.clientX >= r.left &&
        e.clientX <= r.right &&
        e.clientY >= r.top &&
        e.clientY <= r.bottom
      ) {
        e.stopPropagation();
        setId(null);
      }
    };
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, [id]);
  const photo = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    if (id) growFromPhoto(photo.current);
  }, [id]);
  const p = products.find((x) => x.id === id);
  if (!p) return null;
  const v = vendorById(p.vendorId);
  const off = p.oldPriceCents ? Math.round((1 - p.priceCents / p.oldPriceCents) * 100) : 0;
  const more = products.filter((x) => x.vendorId === p.vendorId && x.id !== p.id).slice(0, 4);
  const share = () => {
    void shareProductLink({
      url: `${window.location.origin}/p/${p.id}`,
      title: `${p.name} · ${money(p.priceCents)}`,
      text: `${p.name} por ${money(p.priceCents)}${v ? ` na ${v.name}` : ""}`,
      image: p.img,
      fileName: p.name,
    }).then((how) => {
      if (how === "copied") {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    });
  };
  const goStore = () => {
    setId(null);
    void navigate({ to: "/loja", search: { loja: p.vendorId } as never });
    window.scrollTo?.({ top: 0 });
  };
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[2147482000] grid !max-h-none place-items-end bg-slate-950/70 backdrop-blur-sm sm:place-items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={p.name}
    >
      <div className="relative w-full max-w-4xl">
        <button
          type="button"
          ref={closeRef}
          onClick={() => setId(null)}
          aria-label="Fechar"
          title="Fechar"
          style={{ cursor: "pointer" }}
          className="absolute right-3 top-3 z-30 grid size-10 place-items-center rounded-full bg-slate-900/80 text-white shadow-lg ring-1 ring-white/20 backdrop-blur transition hover:bg-slate-900 md:right-4 md:top-4"
        >
          <X size={18} />
        </button>
        <div className="nv-pop grid !max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)] w-full overflow-y-auto overscroll-contain rounded-t-3xl pb-[env(safe-area-inset-bottom)] sm:pb-0 border border-border bg-card shadow-2xl sm:rounded-3xl md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="relative overflow-hidden bg-[#e9eaec]">
            <img
              src={p.img}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 size-full scale-125 object-cover opacity-70 blur-2xl md:hidden"
            />
            <img
              ref={photo}
              src={p.img}
              alt={p.name}
              className="relative h-60 w-full object-contain min-[420px]:h-64 md:aspect-square md:h-auto md:object-cover"
            />
            {off > 0 && (
              <span className="absolute left-3 top-3 rounded-full bg-rose-600 px-3 py-1 text-sm font-extrabold text-white shadow">
                -{off}%
              </span>
            )}
            <div className="absolute right-16 top-3 flex gap-2 md:right-3">
              <button
                type="button"
                onClick={share}
                aria-label={copied ? "Link copiado" : `Compartilhar ${p.name}`}
                title={copied ? "Link copiado" : "Compartilhar"}
                className="nv-tiny grid size-9 place-items-center rounded-full bg-white/90 text-slate-900 shadow transition hover:bg-white"
              >
                {copied ? <Check size={16} /> : <Share2 size={16} />}
              </button>
            </div>
          </div>
          <div className="flex min-w-0 flex-col p-4 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
                  {categoryLabel[p.category]}
                  {p.tag ? ` · ${p.tag}` : ""}
                </p>
                <h2 className="mt-1 text-xl font-extrabold leading-tight sm:text-2xl md:pr-12">
                  {p.name}
                </h2>
              </div>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{p.text}</p>
            <div className="mt-3 rounded-2xl bg-muted/50 p-3">
              {p.oldPriceCents && (
                <p className="text-sm">
                  <span className="text-muted-foreground line-through">
                    {money(p.oldPriceCents)}
                  </span>{" "}
                  <span className="ml-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    economize {money(p.oldPriceCents - p.priceCents)}
                  </span>
                </p>
              )}
              <p className="text-2xl font-extrabold tabular-nums sm:text-3xl">
                {money(p.priceCents)}
              </p>
              <p className="text-xs text-muted-foreground">
                ou 3x de {money(Math.round(p.priceCents / 3))} sem juros ·{" "}
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {money(Math.round(p.priceCents * 0.95))} no Pix
                </strong>
              </p>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <div className="flex h-11 items-center rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Diminuir"
                  className="grid size-11 place-items-center hover:bg-muted"
                >
                  <Minus size={16} />
                </button>
                <span className="w-8 text-center font-bold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(20, q + 1))}
                  aria-label="Aumentar"
                  className="grid size-11 place-items-center hover:bg-muted"
                >
                  <Plus size={16} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  cart.add(p.id, qty);
                  setAdded(true);
                  window.setTimeout(() => setAdded(false), 1400);
                }}
                className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition active:scale-[.98] ${added ? "nv-added bg-emerald-700" : "bg-gradient-to-r from-emerald-700 to-teal-700 hover:brightness-110"}`}
              >
                {added ? (
                  <>
                    <CheckCircle2 size={17} /> Adicionado ao carrinho
                  </>
                ) : (
                  <>
                    <ShoppingCart size={17} /> Adicionar · {money(p.priceCents * qty)}
                  </>
                )}
              </button>
            </div>
            <ul className="mt-3 grid gap-1.5 text-xs text-muted-foreground">
              <li className="flex items-center gap-2">
                <Truck size={14} className="text-primary" />{" "}
                {v ? vendorAbout[v.id].delivery : "Entrega combinada com a equipe"}
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck size={14} className="text-primary" /> Compra protegida pela NextVita
              </li>
            </ul>
            {v && (
              <div className="mt-4 rounded-2xl border border-border p-3">
                <div className="flex items-center gap-3">
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-2xl text-sm font-extrabold text-white shadow"
                    style={{ background: v.hex }}
                  >
                    {v.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-sm font-bold">
                      {v.name}
                      {v.sampleVerified && <BadgeCheck size={15} className="text-sky-500" />}
                    </p>
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Stars value={v.sampleRating} /> {v.sampleRating.toFixed(1).replace(".", ",")}{" "}
                      <span className="rounded bg-muted px-1">exemplo</span> · <MapPin size={11} />{" "}
                      {v.city}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={goStore}
                  className="group mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/5 text-sm font-bold text-primary transition hover:bg-primary/10"
                >
                  <Store size={16} /> Conheça a loja{" "}
                  <ArrowRight
                    size={15}
                    className="transition-transform group-hover:translate-x-0.5"
                  />
                </button>
                {more.length > 0 && (
                  <div className="mt-3 grid grid-cols-4 gap-1.5">
                    {more.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setId(m.id);
                          setQty(1);
                        }}
                        title={m.name}
                        className="overflow-hidden rounded-lg bg-[#e9eaec] ring-1 ring-border transition hover:ring-primary"
                      >
                        <img
                          src={m.img}
                          alt={m.name}
                          className="aspect-square w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Página de uma loja parceira (vitrine própria). Depois será alimentada pelo painel de cada lojista. */
type VendorSort = StoreSort;
const offOf = (p: Product) =>
  p.oldPriceCents ? Math.round((1 - p.priceCents / p.oldPriceCents) * 100) : 0;

/** Página de uma loja parceira: capa com a vitrine da loja, faixa de confiança, filtros com ordenação e grade compacta. */
export function VendorStorePage({ vendorId, onBack }: { vendorId: VendorId; onBack: () => void }) {
  const v = vendorById(vendorId);
  const [cat, setCat] = useState<string>("todos");
  const [sort, setSort] = useState<VendorSort>("relevancia");
  const [added, setAdded] = useState<string | null>(null);
  const list = useMemo(() => products.filter((p) => p.vendorId === vendorId), [vendorId]);
  const cats = useMemo(() => [...new Set(list.map((p) => p.category))], [list]);
  const shown = useMemo(() => {
    const base = cat === "todos" ? list : list.filter((p) => p.category === cat);
    if (sort === "menor") return [...base].sort((a, b) => a.priceCents - b.priceCents);
    if (sort === "desconto") return [...base].sort((a, b) => offOf(b) - offOf(a));
    return base;
  }, [list, cat, sort]);
  const navigate = useNavigate();
  useEffect(() => {
    if (!added) return;
    const t = window.setTimeout(() => setAdded(null), 1600);
    return () => window.clearTimeout(t);
  }, [added]);
  if (!v) return null;
  const info = vendorAbout[v.id];
  const wa = `https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(`Olá! Vi a loja ${v.name} na NextVita e quero tirar uma dúvida.`)}`;
  return (
    <div className="grid gap-3">
      <StoreFrame
        onBack={onBack}
        logo={
          <span
            className="grid size-14 shrink-0 place-items-center rounded-xl text-lg font-black text-white"
            style={{ background: v.hex }}
          >
            {v.initials}
          </span>
        }
        name={v.name}
        verified={v.sampleVerified}
        meta={`${v.sector}, ${v.city.replace(", AC", "")}`}
        about={info.about}
        facts={[
          { icon: "entrega", title: "Entrega", text: info.delivery },
          { icon: "agenda", title: "Atendimento", text: info.hours.replace(" · ", ", ") },
          { icon: "promocoes", title: "5% no Pix", text: "Desconto direto no preço" },
          {
            icon: "destaques",
            title: `Nota ${v.sampleRating.toFixed(1).replace(".", ",")}`,
            text: "Avaliação de exemplo",
          },
        ]}
        actions={
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="nv-btn nv-btn-main flex-1"
          >
            <MessageCircle size={16} aria-hidden="true" /> Falar com a loja
          </a>
        }
        cats={["todos", ...cats].map((c) => ({
          key: c,
          label: c === "todos" ? "Tudo" : categoryLabel[c as Product["category"]],
          n: c === "todos" ? list.length : list.filter((p) => p.category === c).length,
        }))}
        cat={cat}
        onCat={setCat}
        sort={sort}
        onSort={setSort}
      >
        <section aria-label={`Produtos de ${v.name}`} className={productGrid(shown.length)}>
          {shown.map((p) => {
            const off = offOf(p);
            const isAdded = added === p.id;
            return (
              <article key={p.id} className="nv-prod">
                <button
                  type="button"
                  onClick={() => openProduct(p.id)}
                  className="nv-prod-pic relative"
                  aria-label={`Ver ${p.name}`}
                >
                  <img src={p.img} alt={p.name} loading="lazy" className="size-full object-cover" />
                  {off > 0 && (
                    <span className="absolute left-2 top-2 rounded-md bg-buy px-1.5 py-0.5 text-xs font-extrabold text-buy-foreground">
                      -{off}%
                    </span>
                  )}
                </button>
                <div className="flex flex-1 flex-col p-2.5">
                  <span className="text-xs text-muted-foreground">{categoryLabel[p.category]}</span>
                  <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-tight">
                    {p.name}
                  </h3>
                  <p className="mt-auto flex flex-wrap items-baseline gap-x-1.5 pt-2">
                    <strong className="text-[17px] font-extrabold tabular-nums">
                      {money(p.priceCents)}
                    </strong>
                    {p.oldPriceCents && (
                      <span className="text-xs text-muted-foreground line-through tabular-nums">
                        {money(p.oldPriceCents)}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {money(Math.round(p.priceCents * 0.95))} no Pix
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      cart.add(p.id);
                      setAdded(p.id);
                    }}
                    className="nv-btn nv-btn-buy mt-2.5 !h-10 !px-2 !text-[13px]"
                  >
                    {isAdded ? (
                      <>
                        <CheckCircle2 size={15} /> Adicionado
                      </>
                    ) : (
                      <>
                        <ShoppingCart size={15} /> Adicionar
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
        <p className="text-[13px] text-muted-foreground">
          Produtos e preços ilustrativos durante o pré-lançamento.
        </p>
      </StoreFrame>
      <p className="sr-only" role="status" aria-live="polite">
        {added ? "Produto adicionado ao carrinho." : ""}
      </p>

      <section aria-label="Outras lojas parceiras" className="max-md:px-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold tracking-tight">
            Outras lojas parceiras
          </h2>
          <button
            type="button"
            onClick={onBack}
            className="text-sm font-semibold text-primary hover:underline"
          >
            Ver todas
          </button>
        </div>
        <div className="mt-2 grid grid-flow-col auto-cols-[minmax(12rem,1fr)] gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {vendors
            .filter((o) => o.id !== v.id)
            .map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  void navigate({ to: "/loja", search: { loja: o.id } as never });
                  document.getElementById("care-content")?.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="group flex items-center gap-3 rounded-xl border border-border bg-card p-2.5 text-left transition-colors hover:border-primary"
                style={{ "--o": o.hex } as React.CSSProperties}
              >
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-xl text-[13px] font-extrabold text-white transition-transform group-hover:scale-105"
                  style={{ background: o.hex }}
                >
                  {o.initials}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-[13px]">{o.name}</strong>
                  <span className="block truncate text-xs text-muted-foreground">
                    {o.sector}, {o.city.replace(", AC", "")}
                  </span>
                </span>
                <ArrowRight
                  size={14}
                  className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              </button>
            ))}
        </div>
      </section>
    </div>
  );
}
