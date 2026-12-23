import { Link } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck, Store } from "lucide-react";
import { money, segmentLabel } from "@/lib/marketplace";
import { useLiveStores } from "./LiveStores";
import { StoreLed } from "./store/StoreLed";
import { HomePartnerBand } from "./HomePartnerBand";
import type { MenuArt } from "./MenuIcon";
import { ArtRow, SecHead } from "./site/kit";
import { productGrid } from "./site/StoreFrame";

const promises: { icon: MenuArt; color: string; title: string; text: string }[] = [
  {
    icon: "bairro",
    color: "#d9485f",
    title: "Compre de quem é daqui",
    text: "O dinheiro fica com o comerciante que emprega gente de Feijó.",
  },
  {
    icon: "celular",
    color: "#2f7fd1",
    title: "Peça pelo celular",
    text: "Monte o carrinho e acompanhe o pedido pelo app, sem fila.",
  },
  {
    icon: "entrega",
    color: "#e07a2f",
    title: "Retire ou receba em casa",
    text: "Cada loja informa se entrega, se tem retirada e se está aberta.",
  },
  {
    icon: "presente",
    color: "#2f8f4e",
    title: "Cupons nas datas especiais",
    text: "Promoções no Dia das Mães, no Natal, na Black Friday e mais.",
  },
];

/** Página pública das lojas parceiras: por que comprar perto, as lojas, os produtos delas e o convite para vender. */
export function PartnersShowcase() {
  const { vendors, products } = useLiveStores();
  const shelf = products.filter((p) => p.image_url).slice(0, 12);
  return (
    <div className="grid gap-4 max-md:px-3">
      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="parceiros-titulo"
          className="relative isolate flex min-h-[13.5rem] items-center overflow-hidden rounded-2xl bg-[#0b3523] p-5 text-white sm:p-7"
        >
          <img
            src="/images/sobre-acre.webp"
            alt=""
            className="absolute inset-0 -z-20 size-full object-cover"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0b3523] via-[#0b3523]/85 to-[#0b3523]/20"
          />
          <div>
            <h1
              id="parceiros-titulo"
              className="font-display text-[1.7rem] font-extrabold leading-[1.1] tracking-tight sm:text-4xl"
            >
              Quem é de Feijó compra de Feijó.
            </h1>
            <p className="mt-2 max-w-[44ch] text-[15px] leading-snug text-white/90">
              Escolha pelo celular, retire na loja ou receba em casa. Quem vende é o vizinho que
              você conhece.
            </p>
            <a href="#lojas" className="nv-btn nv-btn-buy mt-4">
              Ver as lojas <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
        </section>
        <ul className="grid content-between gap-3 rounded-2xl border border-border bg-tint p-3.5 sm:grid-cols-2 lg:grid-cols-1">
          {promises.map((p) => (
            <li key={p.title}>
              <ArtRow {...p} />
            </li>
          ))}
        </ul>
      </div>

      <section id="lojas" aria-labelledby="lojas-titulo" className="scroll-mt-4">
        <SecHead
          id="lojas-titulo"
          title="Lojas parceiras"
          sub={
            vendors.length
              ? `${vendors.length} ${vendors.length === 1 ? "loja já vende" : "lojas já vendem"} aqui.`
              : "As primeiras vitrines aparecem aqui em breve."
          }
        />
        <ul className="grid gap-2.5 md:grid-cols-[repeat(auto-fit,minmax(24rem,1fr))]">
          {vendors.map((v) => {
            const items = products.filter((p) => p.vendor_id === v.id && p.image_url).slice(0, 4);
            return (
              <li key={v.id} className="min-w-0">
                <Link
                  to="/loja"
                  search={{ loja: v.slug } as never}
                  className="nv-prod h-full gap-3 p-3"
                >
                  <span className="flex items-center gap-3">
                    <span
                      className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl text-white"
                      style={{ background: v.accent_hex ?? "#0b6b41" }}
                    >
                      {v.logo_url ? (
                        <img src={v.logo_url} alt="" className="size-full bg-white object-cover" />
                      ) : (
                        <Store size={20} aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <strong className="flex items-center gap-1.5 font-display text-base font-extrabold">
                        <span className="truncate">{v.name}</span>
                        {v.verified && (
                          <BadgeCheck
                            size={16}
                            className="shrink-0 text-primary"
                            aria-label="Loja verificada"
                          />
                        )}
                      </strong>
                      <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                        {segmentLabel(v.segment)}, {v.city || "Feijó, AC"}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[13px]">
                        <StoreLed open={!!v.is_open} />
                        {v.is_open ? "Aberta agora" : "Fechada agora"}
                        {v.opening_hours && (
                          <span className="truncate text-muted-foreground">{v.opening_hours}</span>
                        )}
                      </span>
                    </span>
                    <span className="nv-btn nv-btn-line max-sm:hidden">
                      Entrar <ArrowRight size={15} aria-hidden="true" />
                    </span>
                  </span>
                  {items.length > 0 && (
                    <span className="grid flex-1 auto-cols-fr grid-flow-col gap-2">
                      {items.map((p) => (
                        <span key={p.id} className="min-w-0">
                          <span className="nv-prod-pic h-24 rounded-lg sm:h-28">
                            <img
                              src={p.image_url ?? ""}
                              alt=""
                              loading="lazy"
                              className="size-full object-cover"
                            />
                          </span>
                          <strong className="mt-1 block truncate text-[13px] font-extrabold tabular-nums">
                            {money(p.price_cents)}
                          </strong>
                        </span>
                      ))}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {shelf.length > 0 && (
        <section aria-labelledby="produtos-titulo">
          <SecHead
            id="produtos-titulo"
            title="Produtos das lojas"
            sub="Toque para abrir na vitrine de quem vende."
          />
          <ul className={productGrid(shelf.length)}>
            {shelf.map((p) => (
              <li key={p.id} className="min-w-0">
                <Link
                  to="/loja"
                  search={{ loja: p.vendor.slug } as never}
                  className="nv-prod h-full"
                >
                  <span className="nv-prod-pic">
                    <img
                      src={p.image_url ?? ""}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  </span>
                  <span className="flex flex-1 flex-col p-2.5">
                    <span className="truncate text-xs text-muted-foreground">{p.vendor.name}</span>
                    <span className="line-clamp-2 text-sm font-semibold leading-tight">
                      {p.name}
                    </span>
                    <strong className="mt-auto pt-1.5 text-base font-extrabold tabular-nums">
                      {money(p.price_cents)}
                    </strong>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <HomePartnerBand />
    </div>
  );
}
