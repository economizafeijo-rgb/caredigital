import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { PLANS, money, pct, type PlanKey } from "@/lib/marketplace";
import { SecHead } from "./site/kit";

const benefits = [
  "Vitrine com fotos, preços, estoque, endereço próprio e QR Code",
  "Pedidos e chat com o cliente em tempo real, no mesmo painel",
  "A equipe monta a loja e entrega o seu acesso",
];

/** Convite para lojistas: o que recebe, quanto custa e uma foto da Sophia Store, que já vende aqui. */
export function HomePartnerBand() {
  return (
    <section aria-labelledby="venda-title" className="flex h-full min-w-0 flex-col">
      <SecHead
        id="venda-title"
        title="Venda online em Feijó"
        sub="Sem mensalidade no plano Básico."
      />
      <div className="grid min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-tint sm:grid-cols-[minmax(0,1fr)_9rem]">
        <div className="flex min-w-0 flex-col justify-between gap-2.5 p-3.5">
          <ul className="grid gap-1.5">
            {benefits.map((b) => (
              <li key={b} className="flex gap-2 text-[13px] leading-snug">
                <Check
                  size={16}
                  strokeWidth={2.6}
                  aria-hidden="true"
                  className="mt-px shrink-0 text-primary"
                />
                {b}
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-3 gap-1.5">
            {(Object.keys(PLANS) as PlanKey[]).map((k) => (
              <div key={k} className="rounded-[var(--radius)] bg-card px-2 py-1.5 leading-tight">
                <dt className="text-xs text-muted-foreground">{PLANS[k].label}</dt>
                <dd>
                  <strong className="block whitespace-nowrap text-sm font-extrabold tabular-nums">
                    {PLANS[k].feeCents ? money(PLANS[k].feeCents) : "Grátis"}
                    {PLANS[k].feeCents > 0 && (
                      <span className="text-xs font-medium max-sm:hidden">/mês</span>
                    )}
                  </strong>
                  <span className="text-xs text-muted-foreground">
                    {pct(PLANS[k].bps)} por venda
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            <Link to="/lojista" hash="cadastro" className="nv-btn nv-btn-main max-sm:flex-1">
              Solicitar minha loja <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link to="/lojista" className="nv-btn nv-btn-line max-sm:flex-1">
              Como funciona
            </Link>
          </div>
        </div>
        <Link
          to="/loja"
          search={{ loja: "sophia-store" } as never}
          aria-label="Visitar a Sophia Store, loja parceira"
          className="relative block min-h-0 overflow-hidden max-sm:hidden"
        >
          <img
            src="/loja/sophia-store/caneta-pastel.webp"
            alt="Canetas em tons pastel da Sophia Store"
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
        </Link>
      </div>
    </section>
  );
}
