import { useMemo, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  Camera,
  TrendingUp,
  CheckCircle2,
  CreditCard,
  HeartPulse,
  LayoutGrid,
  Leaf,
  MapPin,
  Pill,
  ShoppingBag,
  Store,
  Users,
} from "lucide-react";
import {
  bestPlanFor,
  money,
  PLANS,
  platformRevenue,
  pct,
  SEGMENTS,
  type PlanKey,
} from "@/lib/marketplace";
import { money as brl, products, vendorById, type VendorId } from "@/lib/store";

const segmentIcon = {
  roupas: ShoppingBag,
  suplementos: HeartPulse,
  farmacia: Pill,
  naturais: Leaf,
  autonomo: Users,
  outros: Store,
} as const;
/** Cada segmento mostra uma vitrine de exemplo montada com lojas e produtos ilustrativos da plataforma. */
const segmentVendor: Record<string, VendorId> = {
  roupas: "studio-move",
  suplementos: "arena",
  farmacia: "farmavida",
  naturais: "erva-viva",
  autonomo: "base-athletic",
  outros: "casa-do-treino",
};
const steps = [
  { icon: Store, title: "Solicite", text: "Conte sobre o seu negócio" },
  { icon: BadgeCheck, title: "Aprovação", text: "Criamos sua loja e seu acesso" },
  { icon: LayoutGrid, title: "Publique", text: "Fotos, preços e estoque" },
  { icon: CreditCard, title: "Venda", text: "Pedidos no seu painel" },
] as const;

function StorefrontPreview({ segment }: { segment: string }) {
  const v = vendorById(segmentVendor[segment]);
  const items = products.filter((p) => p.vendorId === v?.id).slice(0, 3);
  if (!v) return null;
  return (
    <div
      key={segment}
      className="nv-fade-in overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl ring-1 ring-black/5"
    >
      <div
        className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2"
        aria-hidden="true"
      >
        <span className="size-2 rounded-full bg-rose-400" />
        <span className="size-2 rounded-full bg-amber-400" />
        <span className="size-2 rounded-full bg-emerald-400" />
        <span className="ml-2 truncate rounded bg-white px-2 py-0.5 text-[11px] text-slate-500">
          nextvita.life/loja/{v.id}
        </span>
      </div>
      <div className="flex items-center gap-3 p-4">
        <span
          className={`grid size-12 shrink-0 place-items-center rounded-xl text-base font-bold text-white ${v.color}`}
        >
          {v.initials}
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-1 font-display text-base font-bold">
            {v.name} <BadgeCheck size={16} className="text-sky-600" aria-hidden="true" />
          </p>
          <p className="flex items-center gap-1 text-xs text-slate-500">
            <MapPin size={12} aria-hidden="true" /> {v.city} · {v.sector}
          </p>
        </div>
        <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
          exemplo
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-2 px-4 pb-4">
        {items.map((p, i) => (
          <li
            key={p.id}
            className="nv-rise overflow-hidden rounded-xl border border-slate-200"
            style={{ animationDelay: `${120 + i * 110}ms` }}
          >
            <img src={p.img} alt="" className="aspect-square w-full bg-[#e6e7e9] object-cover" />
            <p className="truncate px-2 pt-1.5 text-[11px] font-semibold">{p.name}</p>
            <p className="px-2 pb-2 text-xs font-extrabold">{brl(p.priceCents)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const TABS = [
  ["como", "Como funciona"],
  ["quem", "Quem vende"],
  ["planos", "Planos"],
  ["simulador", "Simular custos"],
] as const;
type Tab = (typeof TABS)[number][0];

/** Página de captação de lojistas: cabeçalho compacto e conteúdo em abas, para caber numa tela. */
export function LojistaLanding({ onStart }: { onStart: () => void; fit?: boolean }) {
  const [segment, setSegment] = useState<string>("suplementos");
  const [sales, setSales] = useState(3000);
  const [tab, setTab] = useState<Tab>("como");
  const best = useMemo(() => bestPlanFor(sales * 100), [sales]);
  const cta =
    "inline-flex h-10 items-center justify-center gap-2 bg-[#3fe0c8] px-4 text-sm font-extrabold text-slate-950 transition hover:bg-[#6ae9d6] active:scale-[.98]";

  return (
    <div className="mx-auto flex w-full max-w-[84rem] flex-col gap-3">
      <section
        aria-labelledby="loj-title"
        className="nv-dark relative isolate overflow-hidden bg-[#0a1226] px-4 py-4 text-white ring-1 ring-white/10 sm:px-6"
      >
        <img
          src="/loja/v2/conjunto-preto.webp"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-20 size-full object-cover opacity-20"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0a1226] via-[#0a1226]/90 to-[#0a1226]/60"
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#3fe0c8]">
              <Store size={14} aria-hidden="true" /> Para lojas, marcas e autônomos de Feijó
            </p>
            <h1
              id="loj-title"
              className="mt-1 font-display text-xl font-extrabold leading-tight tracking-tight sm:text-2xl"
            >
              Venda para quem já cuida da saúde todos os dias
            </h1>
            <p className="mt-1 max-w-[70ch] text-[13px] text-white/75">
              Vitrine própria, selo da loja, avaliações e painel com pedidos, estoque, caixa e
              relatórios. Comece grátis.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={onStart} className={cta}>
              Quero vender <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setTab("simulador")}
              className="inline-flex h-10 items-center gap-2 border border-white/30 px-3.5 text-sm font-semibold transition-colors hover:bg-white/10"
            >
              <Calculator size={15} aria-hidden="true" /> Simular custos
            </button>
          </div>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-px bg-white/10 sm:grid-cols-4">
          {[
            [Camera, "Vitrine própria", "Fotos, preços e estoque"],
            [BadgeCheck, "Selo de loja", "Confiança para comprar"],
            [TrendingUp, "Relatórios", "Vendas, margem e metas"],
            [CreditCard, "Caixa e pedidos", "Tudo no mesmo painel"],
          ].map(([I, t, d]) => {
            const Icon = I as typeof Store;
            return (
              <li key={t as string} className="flex items-center gap-2 bg-[#0d1830]/90 px-3 py-2">
                <Icon size={16} className="shrink-0 text-[#3fe0c8]" aria-hidden="true" />
                <span className="min-w-0 leading-tight">
                  <strong className="block truncate text-[13px]">{t as string}</strong>
                  <span className="block truncate text-[11px] text-white/60">{d as string}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="border border-border bg-card">
        <div
          role="tablist"
          aria-label="Informações para lojistas"
          className="flex overflow-x-auto border-b border-border"
        >
          {TABS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`h-10 shrink-0 border-b-2 px-4 text-[13px] font-semibold transition-colors ${tab === k ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="p-3 sm:p-4">
          {tab === "como" && (
            <ol className="grid gap-px bg-border sm:grid-cols-4">
              {steps.map((st, i) => (
                <li key={st.title} className="flex items-center gap-3 bg-card p-3">
                  <span className="grid size-9 shrink-0 place-items-center bg-primary/10 text-primary">
                    <st.icon size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block text-[11px] font-semibold text-muted-foreground">
                      Passo {i + 1}
                    </span>
                    <strong className="block text-sm">{st.title}</strong>
                    <span className="block text-xs text-muted-foreground">{st.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}

          {tab === "quem" && (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <ul className="grid content-start gap-1 sm:grid-cols-2">
                {SEGMENTS.map((sg) => {
                  const Icon = segmentIcon[sg.key as keyof typeof segmentIcon];
                  const on = segment === sg.key;
                  return (
                    <li key={sg.key}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setSegment(sg.key)}
                        className={`flex w-full items-center gap-2 border px-2.5 py-2 text-left transition-colors ${on ? "border-primary bg-primary/10" : "border-border hover:border-foreground/30"}`}
                      >
                        <Icon size={16} className="shrink-0 text-primary" aria-hidden="true" />
                        <span className="min-w-0 leading-tight">
                          <strong className="block text-[13px]">{sg.label}</strong>
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {sg.hint}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="bg-muted/50 p-3">
                <StorefrontPreview segment={segment} />
                <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                  Loja e produtos ilustrativos.
                </p>
              </div>
            </div>
          )}

          {tab === "planos" && (
            <div className="grid gap-px bg-border md:grid-cols-3">
              {(Object.keys(PLANS) as PlanKey[]).map((key) => {
                const p = PLANS[key];
                const star = key === "vitrine";
                return (
                  <article
                    key={key}
                    className={`flex flex-col p-3.5 ${star ? "bg-primary/[.07]" : "bg-card"}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <strong className="font-display text-base font-extrabold">{p.label}</strong>
                      {star && (
                        <span className="bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                          Mais escolhido
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground">{p.tagline}</span>
                    <p className="mt-2">
                      <strong className="text-2xl font-extrabold tabular-nums">
                        {p.feeCents ? money(p.feeCents) : "R$ 0"}
                      </strong>
                      <span className="text-xs text-muted-foreground"> /mês</span>
                      <span className="ml-2 text-xs font-semibold text-primary">
                        + {pct(p.bps)} por venda
                      </span>
                    </p>
                    <ul className="mt-2 grid gap-1 text-[12.5px]">
                      {p.perks.map((t) => (
                        <li key={t} className="flex items-start gap-1.5">
                          <CheckCircle2
                            size={14}
                            className="mt-0.5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          {t}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={onStart}
                      className="mt-3 h-9 border border-border text-[13px] font-semibold transition-colors hover:border-primary/60 hover:text-primary md:mt-auto"
                    >
                      Começar com este plano
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {tab === "simulador" && (
            <div id="simulador">
              <label className="block text-[13px] font-semibold">
                Quanto você vende por mês:{" "}
                <strong className="text-lg font-extrabold text-primary tabular-nums">
                  {money(sales * 100)}
                </strong>
                <input
                  autoComplete="off"
                  type="range"
                  min={500}
                  max={20000}
                  step={100}
                  value={sales}
                  onChange={(e) => setSales(Number(e.target.value))}
                  aria-label="Vendas por mês"
                  className="mt-2 w-full accent-[#3fe0c8]"
                />
              </label>
              <div className="mt-3 grid gap-px bg-border sm:grid-cols-3">
                {(Object.keys(PLANS) as PlanKey[]).map((key) => {
                  const r = platformRevenue(sales * 100, key);
                  const isBest = key === best;
                  return (
                    <div key={key} className={`p-3 ${isBest ? "bg-primary/10" : "bg-card"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-sm">{PLANS[key].label}</strong>
                        {isBest && (
                          <span className="bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                            Melhor para você
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Mensalidade {money(r.fee)} + comissão {money(r.commission)}
                      </p>
                      <p className="text-lg font-extrabold tabular-nums">{money(r.total)}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Você fica com{" "}
                        <strong className="text-foreground tabular-nums">
                          {money(r.vendorKeeps)}
                        </strong>
                      </p>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                O pagamento é combinado direto entre você e o cliente. A NextVita emite uma fatura
                mensal com a mensalidade e a comissão das vendas confirmadas.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
