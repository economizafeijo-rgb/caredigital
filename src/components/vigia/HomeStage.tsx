import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, LayoutDashboard, ShoppingCart, UserPlus } from "lucide-react";
import { categories, categoryLabel, money, products, type Product } from "@/lib/store";
import type { MenuArt } from "./MenuIcon";
import { openProduct } from "./StoreViews";
import { ArtTile, departments, wash } from "./site/kit";
import { openShop, type ShopFilter } from "./site/shop-filter";

type Goal = {
  key: string;
  label: string;
  icon: MenuArt;
  color: string;
  ids: string[];
  line: string;
  tool: string;
  toolTo: string;
  toolClient: string;
};

/** Objetivos do visitante: cada um abre os produtos e a ferramenta do app que combinam. */
const goals: Goal[] = [
  {
    key: "saude",
    label: "Rotina de saúde",
    icon: "medicacao",
    color: "#d9485f",
    ids: ["multivitaminico", "vitamina-d", "oleo-copaiba"],
    line: "Vitaminas e fitoterápicos com lembrete na hora de cada dose.",
    tool: "Medicação e suplementos",
    toolTo: "/medicamentos",
    toolClient: "/cliente#medicacao",
  },
  {
    key: "massa",
    label: "Ganhar massa",
    icon: "massa",
    color: "#e07a2f",
    ids: ["whey-900", "pre-treino", "coqueteleira"],
    line: "Proteína e pré-treino, com diário para acompanhar a sua meta.",
    tool: "Alimentação e treinos",
    toolTo: "/dietas",
    toolClient: "/cliente#alimentacao",
  },
  {
    key: "peso",
    label: "Cuidar do peso",
    icon: "peso",
    color: "#3a9d5d",
    ids: ["proteina-vegetal", "cha-camomila", "tapete"],
    line: "Registre peso e medidas e veja a evolução em gráficos.",
    tool: "Peso e medidas",
    toolTo: "/peso",
    toolClient: "/cliente#peso",
  },
  {
    key: "moda",
    label: "Moda fitness",
    icon: "feminino",
    color: "#c2479a",
    ids: ["conjunto-fem-1", "camiseta-regata", "legging"],
    line: "Conjuntos, leggings e camisetas de lojas de Feijó.",
    tool: "Treinos",
    toolTo: "/treinos",
    toolClient: "/cliente#atividade",
  },
  {
    key: "casa",
    label: "Treino em casa",
    icon: "esporte",
    color: "#c98a1b",
    ids: ["halteres", "kit-barra", "tapete"],
    line: "Monte o seu espaço e registre cada treino no app.",
    tool: "Registro de treinos",
    toolTo: "/treinos",
    toolClient: "/cliente#atividade",
  },
];

const picksOf = (g: Goal) =>
  g.ids.map((id) => products.find((x) => x.id === id)).filter((x): x is Product => !!x);

const offOf = (p: Product) =>
  p.oldPriceCents ? Math.round((1 - p.priceCents / p.oldPriceCents) * 100) : 0;
const deals = products
  .filter((p) => p.oldPriceCents)
  .sort((a, b) => offOf(b) - offOf(a))
  .slice(0, 3);

const rail: { key: ShopFilter; label: string }[] = [
  { key: "promocoes", label: "Promoções" },
  ...categories.flatMap((c) =>
    c.key !== "todos" && products.some((p) => p.category === c.key)
      ? [{ key: c.key, label: categoryLabel[c.key] }]
      : [],
  ),
];

/** Departamentos: coluna no computador, fileira de ícones no celular. */
function Departments() {
  return (
    <nav
      aria-label="Departamentos da loja"
      className="min-h-0 min-w-0 rounded-2xl border border-border bg-card max-lg:self-start lg:p-1.5"
    >
      <ul className="flex gap-1 overflow-x-auto p-2 [scrollbar-width:none] lg:h-full lg:flex-col lg:gap-0 lg:p-0 [&::-webkit-scrollbar]:hidden">
        {rail.map((d) => (
          <li key={d.key} className="shrink-0 lg:min-h-0 lg:flex-1">
            <button
              type="button"
              onClick={() => openShop(d.key)}
              className="group flex h-full w-[5.75rem] flex-col items-center gap-1.5 rounded-xl px-1 py-1.5 text-center !text-[12px] font-semibold leading-tight transition-colors hover:bg-muted lg:w-full lg:flex-row lg:gap-2.5 lg:px-2 lg:py-0 lg:text-left lg:text-[13px]"
            >
              <ArtTile {...departments[d.key]} size={30} />
              <span className="min-w-0 flex-1 lg:truncate">{d.label}</span>
              <ArrowRight
                size={14}
                aria-hidden="true"
                className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 max-lg:hidden"
              />
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Três maiores descontos do momento, calculados pelo preço anterior de cada produto. */
function Deals() {
  return (
    <section
      aria-labelledby="deals-title"
      className="flex min-h-0 min-w-0 flex-col rounded-2xl border border-border bg-card p-2 max-lg:hidden"
    >
      <div className="flex items-center justify-between px-1.5 pb-1.5 pt-0.5">
        <h2 id="deals-title" className="font-display text-[15px] font-extrabold">
          Maiores descontos
        </h2>
        <button
          type="button"
          onClick={() => openShop("promocoes")}
          className="nv-tiny text-[13px] font-semibold text-primary hover:underline"
        >
          Ver todos
        </button>
      </div>
      <ul className="grid min-h-0 flex-1 grid-rows-3 gap-1.5">
        {deals.map((p) => (
          <li key={p.id} className="min-h-0">
            <button
              type="button"
              onClick={() => openProduct(p.id)}
              aria-label={`Ver ${p.name}, ${money(p.priceCents)}, ${offOf(p)}% de desconto`}
              className="nv-prod h-full w-full !flex-row items-stretch text-left"
            >
              <span className="nv-prod-pic relative w-[5.25rem] shrink-0">
                <img src={p.img} alt="" className="absolute inset-0 size-full object-cover" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col justify-center px-2.5 py-1.5">
                <span className="line-clamp-2 text-[13px] font-semibold leading-tight">
                  {p.name}
                </span>
                <span className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap tabular-nums">
                  <strong className="text-[15px] font-extrabold">{money(p.priceCents)}</strong>
                  <span className="text-xs font-extrabold text-deal">-{offOf(p)}%</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Cinco objetivos lado a lado: produtos com preço e a ferramenta do app que acompanha cada um. */
function Goals({ client }: { client: boolean }) {
  return (
    <section aria-labelledby="goals-title" className="min-w-0">
      <h2 id="goals-title" className="sr-only">
        Compre por objetivo
      </h2>
      <ul className="flex snap-x gap-2.5 overflow-x-auto [scrollbar-width:none] xl:grid xl:grid-cols-5 [&::-webkit-scrollbar]:hidden">
        {goals.map((g, i) => (
          <li
            key={g.key}
            data-glow
            className="nv-lift nv-rise flex w-[15.5rem] shrink-0 snap-start flex-col rounded-2xl border border-border p-2.5 xl:w-auto"
            style={{ ...wash(g.color, 13), animationDelay: `${i * 50}ms` }}
          >
            <div className="flex items-center gap-2.5">
              <ArtTile icon={g.icon} color={g.color} size={36} />
              <div className="min-w-0">
                <h3 className="font-display text-[15px] font-extrabold leading-tight">{g.label}</h3>
                <a
                  href={client ? g.toolClient : g.toolTo}
                  className="flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline"
                >
                  <span className="truncate">{g.tool}</span>
                  <ArrowRight size={13} aria-hidden="true" className="shrink-0" />
                </a>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {picksOf(g).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openProduct(p.id)}
                  aria-label={`Ver ${p.name}, ${money(p.priceCents)}`}
                  title={p.name}
                  className="nv-prod !rounded-[var(--radius)]"
                >
                  <span className="nv-prod-pic h-[3.75rem]">
                    <img
                      src={p.img}
                      alt=""
                      width={120}
                      height={120}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  </span>
                  <strong className="whitespace-nowrap py-1 text-[12px] font-bold tabular-nums">
                    {money(p.priceCents)}
                  </strong>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12.5px] leading-snug text-muted-foreground">{g.line}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Primeira tela da loja: departamentos, chamada principal, descontos e objetivos. */
export function HomeStage({
  client,
  panel,
  firstName,
}: {
  client: boolean;
  panel: string | null;
  firstName: string;
}) {
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => setHour(new Date().getHours()), []);
  const greet =
    hour === null ? "Olá" : hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  return (
    <>
      <div className="grid min-w-0 gap-2.5 lg:grid-rows-[18.75rem] lg:grid-cols-[13rem_minmax(0,1fr)_17.5rem]">
        <Departments />
        <section
          data-depth
          aria-labelledby="home-title"
          className="nv-dark relative isolate flex min-w-0 items-center overflow-hidden rounded-2xl bg-[#0a3a26] text-white max-lg:order-first max-lg:min-h-[13rem]"
        >
          <img
            data-depth-layer
            src="/images/gate-paciente.webp"
            alt="Mulher sorrindo ao conferir o celular durante uma refeição saudável"
            width={1100}
            height={689}
            fetchPriority="high"
            className="nv-hero-photo absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-[70%_25%] sm:w-[64%]"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#0a3a26_0%,#0a3a26_34%,rgb(10_58_38/.86)_50%,rgb(10_58_38/.1)_78%)] max-sm:bg-[linear-gradient(90deg,rgb(10_58_38/.96)_30%,rgb(10_58_38/.55))]"
          />
          <div className="max-w-[31rem] px-5 py-5 sm:px-8">
            <h1
              id="home-title"
              className="nv-rise font-display text-[clamp(1.45rem,6.4vw,1.75rem)] font-extrabold leading-[1.1] tracking-[-0.03em] sm:text-[2rem] xl:text-[2.15rem]"
            >
              {client ? (
                `${greet}, ${firstName}.`
              ) : (
                <>
                  <span className="block sm:whitespace-nowrap">Compre de quem é daqui.</span>{" "}
                  <span className="block sm:whitespace-nowrap">Cuide de você todo dia.</span>
                </>
              )}
            </h1>
            <p
              style={{ animationDelay: "60ms" }}
              className="nv-rise !mt-2.5 max-w-[38ch] text-[15px] leading-snug text-white/85"
            >
              {client
                ? "Sua rotina de hoje está no painel. As ofertas de Feijó estão logo abaixo."
                : "As lojas de Feijó e a sua rotina de saúde no mesmo aplicativo."}
            </p>
            <div style={{ animationDelay: "120ms" }} className="nv-rise mt-4 flex flex-wrap gap-2">
              <a href="#ofertas" className="nv-btn nv-btn-buy">
                <ShoppingCart size={17} aria-hidden="true" /> Ver ofertas
              </a>
              {panel ? (
                <Link to={panel} className="nv-btn nv-btn-glass">
                  <LayoutDashboard size={17} aria-hidden="true" /> Meu painel
                </Link>
              ) : (
                <a href="/entrar?mode=signup" className="nv-btn nv-btn-glass">
                  <UserPlus size={17} aria-hidden="true" /> Criar conta
                </a>
              )}
            </div>
          </div>
        </section>
        <Deals />
      </div>
      <Goals client={client} />
    </>
  );
}
