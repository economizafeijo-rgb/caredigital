import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import {
  bestPlanFor,
  money,
  PLANS,
  platformRevenue,
  pct,
  SEGMENTS,
  type PlanKey,
} from "@/lib/marketplace";
import { products, vendorById, type VendorId } from "@/lib/store";
import { MenuIcon, type MenuArt } from "./MenuIcon";
import { ArtRow, SecHead } from "./site/kit";

const segmentArt: Record<string, MenuArt> = {
  roupas: "feminino",
  suplementos: "massa",
  farmacia: "medicacao",
  naturais: "ervas",
  autonomo: "clientes",
  outros: "loja",
};
/** Cada segmento mostra uma vitrine de exemplo montada com lojas e produtos ilustrativos da plataforma. */
const segmentVendor: Record<string, VendorId> = {
  roupas: "studio-move",
  suplementos: "arena",
  farmacia: "farmavida",
  naturais: "erva-viva",
  autonomo: "base-athletic",
  outros: "casa-do-treino",
};
const steps: { icon: MenuArt; color: string; title: string; text: string }[] = [
  { icon: "conversa", color: "#2f7fd1", title: "Solicite", text: "Conte sobre o seu negócio" },
  {
    icon: "seguranca",
    color: "#2f8f4e",
    title: "Receba o acesso",
    text: "A equipe aprova e cria a loja",
  },
  { icon: "pedidos", color: "#e07a2f", title: "Publique", text: "Fotos, preços e estoque" },
  { icon: "vendas", color: "#d9485f", title: "Venda", text: "Pedidos e caixa no seu painel" },
];

/** Página de captação de lojistas: proposta, passos, planos com simulador e quem vende, tudo à vista. */
export function LojistaLanding({ onStart }: { onStart: () => void }) {
  const [segment, setSegment] = useState<string>("suplementos");
  const [sales, setSales] = useState(3000);
  const best = useMemo(() => bestPlanFor(sales * 100), [sales]);
  const vendor = vendorById(segmentVendor[segment]);
  const items = products.filter((p) => p.vendorId === vendor?.id).slice(0, 3);

  return (
    <div className="grid min-w-0 content-start gap-3">
      <section
        aria-labelledby="loj-title"
        className="relative isolate flex min-h-[11rem] items-center overflow-hidden rounded-2xl bg-[#0b3523] p-5 text-white sm:p-6"
      >
        <img
          src="/loja/gym2.webp"
          alt=""
          className="absolute inset-0 -z-20 size-full object-cover object-[50%_30%]"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0b3523] via-[#0b3523]/85 to-[#0b3523]/25"
        />
        <div>
          <h1
            id="loj-title"
            className="max-w-[24ch] font-display text-[1.7rem] font-extrabold leading-[1.1] tracking-tight sm:text-3xl"
          >
            Venda para quem já cuida da saúde todos os dias
          </h1>
          <p className="mt-2 max-w-[48ch] text-[15px] leading-snug text-white/90">
            Vitrine própria com selo e avaliações, mais painel de pedidos, estoque, caixa e
            relatórios.
          </p>
          <div className="mt-3.5 flex flex-wrap gap-2">
            <button type="button" onClick={onStart} className="nv-btn nv-btn-buy">
              Solicitar minha loja <ArrowRight size={16} aria-hidden="true" />
            </button>
            <a href="#simulador" className="nv-btn nv-btn-glass">
              Simular custos
            </a>
          </div>
        </div>
      </section>

      <ol className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-tint p-3 lg:grid-cols-4">
        {steps.map((st) => (
          <li key={st.title} className="min-w-0">
            <ArtRow {...st} size={38} />
          </li>
        ))}
      </ol>

      <section id="simulador" aria-labelledby="planos-title" className="scroll-mt-4">
        <SecHead id="planos-title" title="Planos" sub="Arraste para ver quanto fica com você." />
        <label className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-sm font-semibold">
          <span>
            Vendas por mês:{" "}
            <strong className="inline-block min-w-[6.5rem] text-lg font-extrabold tabular-nums text-primary">
              {money(sales * 100)}
            </strong>
          </span>
          <input
            autoComplete="off"
            type="range"
            min={500}
            max={20000}
            step={100}
            value={sales}
            onChange={(e) => setSales(Number(e.target.value))}
            aria-label="Vendas por mês"
            className="min-w-[12rem] flex-1 accent-[var(--primary)]"
          />
        </label>
        <div className="mt-2.5 grid gap-2.5 md:grid-cols-3">
          {(Object.keys(PLANS) as PlanKey[]).map((key) => {
            const p = PLANS[key];
            const r = platformRevenue(sales * 100, key);
            const isBest = key === best;
            return (
              <article
                key={key}
                className={`flex flex-col rounded-2xl border p-3.5 ${isBest ? "border-primary bg-tint" : "border-border bg-card"}`}
              >
                <h3 className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-base font-extrabold">{p.label}</span>
                  {isBest && (
                    <span className="text-xs font-bold text-primary">Melhor para você</span>
                  )}
                </h3>
                <p className="text-[13px] text-muted-foreground">{p.tagline}</p>
                <p className="mt-1.5">
                  <strong className="text-2xl font-extrabold tabular-nums">
                    {p.feeCents ? money(p.feeCents) : "Grátis"}
                  </strong>
                  <span className="text-[13px] text-muted-foreground">
                    {p.feeCents ? " /mês" : ""} + {pct(p.bps)} por venda
                  </span>
                </p>
                <ul className="mt-2 grid gap-1 text-[13px] leading-snug">
                  {p.perks.map((t) => (
                    <li key={t} className="flex items-start gap-1.5">
                      <Check
                        size={15}
                        strokeWidth={2.6}
                        className="mt-px shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      {t}
                    </li>
                  ))}
                </ul>
                <p className="mt-auto pt-2.5 text-[13px] text-muted-foreground">
                  Custo {money(r.total)}, você fica com{" "}
                  <strong className="text-sm tabular-nums text-foreground">
                    {money(r.vendorKeeps)}
                  </strong>
                </p>
              </article>
            );
          })}
        </div>
        <p className="mt-2 text-[13px] text-muted-foreground">
          O cliente paga direto a você. A NextVita envia uma fatura mensal com a mensalidade e a
          comissão das vendas confirmadas.
        </p>
      </section>

      <section aria-labelledby="quem-title">
        <SecHead id="quem-title" title="Quem vende aqui" sub="Lojas e produtos ilustrativos." />
        <div className="grid gap-2.5 lg:grid-cols-2">
          <ul className="grid grid-cols-2 gap-1.5">
            {SEGMENTS.map((sg) => {
              const on = segment === sg.key;
              return (
                <li key={sg.key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSegment(sg.key)}
                    className={`flex h-full w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${on ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card hover:border-input"}`}
                  >
                    <MenuIcon name={segmentArt[sg.key] ?? "loja"} size={28} active={on} />
                    <span className="min-w-0 leading-tight">
                      <strong className="block text-[13px]">{sg.label}</strong>
                      <span className="block truncate text-xs text-muted-foreground">
                        {sg.hint}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {vendor && (
            <Link to="/loja" search={{ loja: vendor.id } as never} className="nv-prod gap-2 p-2.5">
              <span className="flex items-center gap-2 text-sm font-bold">
                <span className="truncate">{vendor.name}</span>
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[13px] text-primary">
                  Ver exemplo <ArrowRight size={14} aria-hidden="true" />
                </span>
              </span>
              <span className="grid flex-1 auto-cols-fr grid-flow-col gap-2">
                {items.map((p) => (
                  <span key={p.id} className="flex min-w-0 flex-col">
                    <span className="nv-prod-pic relative min-h-24 flex-1 rounded-lg">
                      <img src={p.img} alt="" className="absolute inset-0 size-full object-cover" />
                    </span>
                    <span className="mt-1 truncate text-xs text-muted-foreground">{p.name}</span>
                    <strong className="text-[13px] font-extrabold tabular-nums">
                      {money(p.priceCents)}
                    </strong>
                  </span>
                ))}
              </span>
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
