import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { PLANS, money, pct, type PlanKey } from "@/lib/marketplace";
import { HomeFold } from "./HomeFold";

const benefits = [
  "Vitrine com fotos, preços, estoque, endereço próprio e QR Code",
  "Pedidos e chat com o cliente em tempo real, no mesmo painel",
  "A equipe monta a loja e entrega o seu acesso",
];

/** Fotos reais da Sophia Store, loja parceira. */
const photos = [
  { img: "/loja/sophia-store/caneta-pastel.webp", name: "Canetas tons pastel" },
  { img: "/loja/sophia-store/kit-pulseiras.webp", name: "Kit pulseiras" },
  { img: "/loja/sophia-store/scrunchies-candy.webp", name: "Scrunchies de cetim" },
];

/** Convite comercial para lojistas: o que recebe, quanto custa e fotos de uma loja que já vende aqui. */
export function HomePartnerBand() {
  return (
    <HomeFold
      id="lojistas"
      title="Venda online em Feijó"
      sub="Comece sem mensalidade e pague comissão só quando vender."
    >
      <div className="grid overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="min-w-0 p-4 sm:p-6 lg:p-8">
          <ul className="grid gap-2.5">
            {benefits.map((b) => (
              <li key={b} className="flex gap-3 text-[15px] leading-snug">
                <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
                {b}
              </li>
            ))}
          </ul>
          <dl className="mt-5 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
            {(Object.keys(PLANS) as PlanKey[]).map((k) => (
              <div
                key={k}
                className="flex items-baseline justify-between gap-3 bg-surface px-3.5 py-2.5 sm:block sm:py-3"
              >
                <dt className="text-[13px] text-muted-foreground">Plano {PLANS[k].label}</dt>
                <dd className="max-sm:text-right">
                  <strong className="block text-[15px] font-bold tabular-nums">
                    {PLANS[k].feeCents ? `${money(PLANS[k].feeCents)}/mês` : "Sem mensalidade"}
                  </strong>
                  <span className="text-[13px] text-muted-foreground">
                    {pct(PLANS[k].bps)} por venda
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link
              to="/lojista"
              hash="cadastro"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:brightness-110 max-sm:w-full"
            >
              Solicitar minha loja <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              to="/lojista"
              className="inline-flex h-11 items-center justify-center rounded-xl border border-input px-5 text-sm font-semibold transition-colors hover:bg-muted max-sm:w-full"
            >
              Ver como funciona
            </Link>
          </div>
        </div>
        <Link
          to="/loja"
          search={{ loja: "sophia-store" } as never}
          aria-label="Visitar a Sophia Store, loja parceira"
          className="group grid min-h-48 grid-cols-3 gap-px bg-border max-lg:order-first max-lg:min-h-0"
        >
          {photos.map((p, i) => (
            <span
              key={p.name}
              className={`relative block overflow-hidden max-lg:h-28 ${i === 0 ? "lg:col-span-2 lg:row-span-2" : ""}`}
            >
              <img
                src={p.img}
                alt={p.name}
                loading="lazy"
                className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:scale-[1.04]"
              />
            </span>
          ))}
        </Link>
      </div>
    </HomeFold>
  );
}
