import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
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
import { ArtRow } from "./site/kit";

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

const TABS = [
  ["planos", "Planos"],
  ["como", "Como funciona"],
  ["quem", "Quem vende"],
] as const;
const planKeys = Object.keys(PLANS) as PlanKey[];

/**
 * Captação de lojistas em um painel só, do tamanho da tela: proposta e abas de um lado,
 * solicitação do outro. No celular a solicitação abre no lugar das abas.
 */
export function LojistaLanding({ children }: { children?: ReactNode }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("planos");
  const [applying, setApplying] = useState(false);
  const [segment, setSegment] = useState<string>("suplementos");
  const [sales, setSales] = useState(3000);
  /** No celular aparece um plano por vez; sem escolha, o que sai mais barato. */
  const [picked, setPicked] = useState<PlanKey | null>(null);
  const best = useMemo(() => bestPlanFor(sales * 100), [sales]);
  const shown = picked ?? best;
  const vendor = vendorById(segmentVendor[segment]);
  const items = products.filter((p) => p.vendorId === vendor?.id).slice(0, 3);

  return (
    <div
      className={`nv-sell ${children ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}
      data-applying={applying || undefined}
    >
      <div className="nv-sell-pitch">
        <section aria-labelledby="loj-title" className="nv-sell-hero">
          <img src="/loja/gym2.webp" alt="" />
          <h1 id="loj-title">Venda para quem já cuida da saúde todos os dias</h1>
          <p>Vitrine com selo e avaliações, pedidos, estoque, caixa e relatórios.</p>
        </section>

        <div role="tablist" aria-label="Sobre vender na NextVita" className="nv-sell-tabs">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`loj-tab-${key}`}
              aria-selected={tab === key}
              aria-controls="loj-panel"
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          key={tab}
          role="tabpanel"
          id="loj-panel"
          aria-labelledby={`loj-tab-${tab}`}
          className="nv-sell-panel nv-fade-in"
        >
          {tab === "planos" && (
            <>
              <label className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold">
                <span>
                  Vendas por mês:{" "}
                  <strong className="inline-block min-w-[6.75rem] text-lg font-extrabold tabular-nums text-primary">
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
                  className="h-6 min-w-[12rem] flex-1 cursor-pointer accent-[var(--primary)]"
                />
              </label>
              <div role="group" aria-label="Plano" className="grid grid-cols-3 gap-1.5 md:hidden">
                {planKeys.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={shown === key}
                    onClick={() => setPicked(key)}
                    className={`h-11 rounded-xl border text-sm font-semibold transition-colors ${shown === key ? "border-primary bg-accent text-accent-foreground" : "border-border"}`}
                  >
                    {PLANS[key].label}
                  </button>
                ))}
              </div>
              <div className="grid flex-1 gap-2.5 md:grid-cols-3">
                {planKeys.map((key) => {
                  const p = PLANS[key];
                  const r = platformRevenue(sales * 100, key);
                  const isBest = key === best;
                  return (
                    <article
                      key={key}
                      className={`flex flex-col rounded-2xl border p-3.5 transition-colors ${isBest ? "border-primary bg-tint" : "border-border"} ${shown === key ? "" : "max-md:hidden"}`}
                    >
                      <h2 className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-base font-extrabold">{p.label}</span>
                        {isBest && (
                          <span className="whitespace-nowrap text-xs font-bold text-primary">
                            Melhor<span className="lg:max-xl:hidden"> para você</span>
                          </span>
                        )}
                      </h2>
                      <p className="mt-0.5">
                        <strong className="text-[1.375rem] font-extrabold tabular-nums">
                          {p.feeCents ? money(p.feeCents) : "Grátis"}
                        </strong>
                        <span className="text-[13px] text-muted-foreground">
                          {p.feeCents ? " /mês" : ""} + {pct(p.bps)}
                          <span className="lg:max-xl:hidden"> por venda</span>
                        </span>
                      </p>
                      <ul className="mt-2 grid gap-1 text-[13px] leading-snug">
                        {/* A comissão já está no preço acima. */}
                        {p.perks
                          .filter((t) => !t.startsWith("Comissão"))
                          .map((t) => (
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
                        Você fica com{" "}
                        <strong className="whitespace-nowrap text-base font-extrabold tabular-nums text-foreground">
                          {money(r.vendorKeeps)}
                        </strong>
                      </p>
                    </article>
                  );
                })}
              </div>
            </>
          )}

          {tab === "como" && (
            <>
              <ol className="grid flex-1 content-evenly gap-x-6 gap-y-4 sm:grid-cols-2">
                {steps.map((st) => (
                  <li key={st.title} className="min-w-0">
                    <ArtRow {...st} size={48} />
                  </li>
                ))}
              </ol>
              <p className="border-t border-border pt-3 text-sm leading-relaxed text-muted-foreground">
                O cliente paga direto a você. A NextVita envia uma fatura mensal com a mensalidade e
                a comissão das vendas confirmadas.
              </p>
            </>
          )}

          {tab === "quem" && (
            <div className="grid flex-1 gap-2.5 md:grid-cols-2">
              <ul className="grid auto-rows-fr grid-cols-2 gap-1.5">
                {SEGMENTS.map((sg) => {
                  const on = segment === sg.key;
                  return (
                    <li key={sg.key}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setSegment(sg.key)}
                        className={`flex h-full w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-colors max-md:min-h-11 max-md:py-1 ${on ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card hover:border-input"}`}
                      >
                        <MenuIcon name={segmentArt[sg.key] ?? "loja"} size={28} active={on} />
                        <span className="min-w-0 leading-tight">
                          <strong className="nv-sell-seg line-clamp-2 text-[13px] leading-tight">
                            {sg.label}
                          </strong>
                          <span className="nv-sell-hint text-xs text-muted-foreground">
                            {sg.hint}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {vendor && (
                <Link
                  to="/loja"
                  search={{ loja: vendor.id } as never}
                  className="nv-prod gap-2 p-2.5"
                >
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <span className="truncate">{vendor.name}</span>
                    <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[13px] text-primary">
                      Ver exemplo <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </span>
                  <span className="grid flex-1 auto-cols-fr grid-flow-col gap-2">
                    {items.map((p) => (
                      <span key={p.id} className="flex min-w-0 flex-col">
                        <span className="nv-prod-pic relative min-h-20 flex-1 md:min-h-24 rounded-lg">
                          <img
                            src={p.img}
                            alt=""
                            className="absolute inset-0 size-full object-cover"
                          />
                        </span>
                        <span className="nv-sell-name mt-1 text-xs text-muted-foreground">
                          {p.name}
                        </span>
                        <strong className="text-[13px] font-extrabold tabular-nums">
                          {money(p.priceCents)}
                        </strong>
                      </span>
                    ))}
                  </span>
                </Link>
              )}
            </div>
          )}
        </div>

        {children && (
          <button
            type="button"
            data-seller-start
            onClick={() => setApplying(true)}
            className="nv-btn nv-btn-buy w-full lg:!hidden"
          >
            Solicitar minha loja <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {children && (
        <div id="cadastro" className="nv-sell-form">
          <button
            type="button"
            onClick={() => setApplying(false)}
            className="mb-1 inline-flex h-11 items-center gap-2 self-start text-sm font-semibold text-muted-foreground hover:text-foreground lg:hidden"
          >
            <ArrowLeft size={16} aria-hidden="true" /> Voltar aos planos
          </button>
          {children}
        </div>
      )}
    </div>
  );
}
