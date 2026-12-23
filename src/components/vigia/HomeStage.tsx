import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Dumbbell,
  HeartPulse,
  Home as HomeIcon,
  LayoutDashboard,
  Scale,
  Shirt,
  ShoppingCart,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { money, products, type Product } from "@/lib/store";
import { openProduct } from "./StoreViews";

type Goal = {
  key: string;
  label: string;
  icon: LucideIcon;
  ids: string[];
  line: string;
  tool: string;
  toolTo: string;
  toolClient: string;
  photo: string;
  /** Ponto da foto que precisa aparecer em qualquer proporção. */
  focus: string;
};

/** Objetivos do visitante: cada um abre os produtos e a ferramenta do app que combinam. */
const goals: Goal[] = [
  {
    key: "saude",
    label: "Rotina de saúde",
    icon: HeartPulse,
    ids: ["multivitaminico", "vitamina-d", "oleo-copaiba"],
    line: "Vitaminas e fitoterápicos com lembrete na hora de cada dose.",
    photo: "/images/hero-hidratacao.webp",
    focus: "60% 50%",
    tool: "Medicação e suplementos",
    toolTo: "/medicamentos",
    toolClient: "/cliente#medicacao",
  },
  {
    key: "massa",
    label: "Ganhar massa",
    icon: Dumbbell,
    ids: ["whey-900", "pre-treino", "coqueteleira"],
    line: "Proteína e pré-treino, com diário para acompanhar a sua meta.",
    photo: "/images/caredigital-esporte.webp",
    focus: "45% 50%",
    tool: "Alimentação e treinos",
    toolTo: "/dietas",
    toolClient: "/cliente#alimentacao",
  },
  {
    key: "peso",
    label: "Cuidar do peso",
    icon: Scale,
    ids: ["proteina-vegetal", "cha-camomila", "tapete"],
    line: "Registre peso e medidas e veja a evolução em gráficos.",
    photo: "/images/hero-alimentacao.webp",
    focus: "42% 45%",
    tool: "Peso e medidas",
    toolTo: "/peso",
    toolClient: "/cliente#peso",
  },
  {
    key: "moda",
    label: "Moda fitness",
    icon: Shirt,
    ids: ["conjunto-fem-1", "camiseta-regata", "legging"],
    line: "Conjuntos, leggings e camisetas de lojas de Feijó.",
    photo: "/images/hero-treinos.webp",
    focus: "50% 50%",
    tool: "Treinos",
    toolTo: "/treinos",
    toolClient: "/cliente#atividade",
  },
  {
    key: "casa",
    label: "Treino em casa",
    icon: HomeIcon,
    ids: ["halteres", "kit-barra", "tapete"],
    line: "Monte o seu espaço e registre cada treino no app.",
    photo: "/images/show-treinos.webp",
    focus: "55% 50%",
    tool: "Registro de treinos",
    toolTo: "/treinos",
    toolClient: "/cliente#atividade",
  },
];

const picksOf = (g: Goal) =>
  g.ids.map((id) => products.find((x) => x.id === id)).filter((x): x is Product => !!x);

/** Objetivos em painéis que abrem e recolhem: lado a lado no computador, empilhados no celular. */
function GoalPanels({ client }: { client: boolean }) {
  const [idx, setIdx] = useState(0);
  return (
    <section aria-labelledby="goals-title" className="min-w-0">
      <h2 id="goals-title" className="sr-only">
        O que você quer cuidar agora?
      </h2>
      <ul className="nv-goals">
        {goals.map((g, i) => {
          const on = i === idx;
          return (
            <li key={g.key} data-on={on} data-depth className="nv-goal nv-dark">
              <img
                data-depth-layer
                src={g.photo}
                alt=""
                loading={on ? "eager" : "lazy"}
                decoding="async"
                style={{ objectPosition: g.focus }}
                className="absolute inset-0 -z-20 size-full object-cover"
              />
              <span aria-hidden="true" className="nv-goal-veil" />
              <button
                type="button"
                aria-expanded={on}
                aria-controls={`goal-${g.key}`}
                onClick={() => setIdx(i)}
                className="nv-goal-head"
              >
                <g.icon size={19} aria-hidden="true" className="shrink-0" />
                <span>{g.label}</span>
              </button>
              <div id={`goal-${g.key}`} inert={!on} className="nv-goal-body">
                <p className="text-sm leading-snug text-white/85">{g.line}</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {picksOf(g).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openProduct(p.id)}
                      aria-label={`Ver ${p.name}, ${money(p.priceCents)}`}
                      className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-card text-left ring-1 ring-white/15 transition-colors hover:ring-primary sm:flex-row sm:items-center"
                    >
                      <img
                        src={p.img}
                        alt=""
                        width={160}
                        height={160}
                        loading={on ? "eager" : "lazy"}
                        className="h-16 w-full shrink-0 bg-[#e9ebee] object-cover sm:size-14"
                      />
                      <span className="min-w-0 px-2 py-1.5">
                        <span className="hidden truncate text-xs text-muted-foreground sm:block">
                          {p.name}
                        </span>
                        <strong className="block whitespace-nowrap text-[13px] font-bold tabular-nums">
                          {money(p.priceCents)}
                        </strong>
                      </span>
                    </button>
                  ))}
                </div>
                <a
                  href={client ? g.toolClient : g.toolTo}
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                >
                  {g.tool} <ArrowRight size={15} aria-hidden="true" />
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Abertura da página inicial: uma frase, dois botões, uma foto e os objetivos, tudo na primeira tela. */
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
  const main =
    "inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-5 text-[15px] font-bold text-primary-foreground transition hover:brightness-110";
  const ghost =
    "inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-input bg-transparent px-5 text-[15px] font-semibold transition-colors hover:bg-muted";

  return (
    <>
      <section
        data-depth
        aria-labelledby="home-title"
        className="grid min-w-0 overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"
      >
        <div className="flex min-w-0 flex-col justify-center px-4 py-5 sm:px-8 sm:py-8 lg:px-12">
          <h1
            id="home-title"
            className="nv-rise text-balance font-display text-[clamp(1.35rem,6.6vw,1.9rem)] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[2.6rem] xl:text-[3.25rem]"
          >
            {client ? (
              `${greet}, ${firstName}.`
            ) : (
              <>
                <span className="block">Compre de quem é daqui.</span>{" "}
                <span className="block">Cuide de você todo dia.</span>
              </>
            )}
          </h1>
          <p
            style={{ animationDelay: "60ms" }}
            className="nv-rise !mt-3 max-w-[52ch] text-[15px] leading-relaxed text-muted-foreground sm:text-base"
          >
            {client
              ? "Sua rotina de hoje está no painel. As ofertas de Feijó estão logo abaixo."
              : "As lojas de Feijó e a sua rotina de saúde no mesmo aplicativo."}
          </p>
          <div
            style={{ animationDelay: "120ms" }}
            className="nv-rise mt-5 grid grid-cols-2 gap-2.5 sm:flex max-sm:[&>*]:px-2 max-sm:[&>*]:text-sm"
          >
            {panel ? (
              <>
                <Link to={panel} className={main}>
                  <LayoutDashboard size={18} aria-hidden="true" /> Meu painel
                </Link>
                <a href="#ofertas" className={ghost}>
                  <ShoppingCart size={18} aria-hidden="true" /> Ver ofertas
                </a>
              </>
            ) : (
              <>
                <a href="#ofertas" className={main}>
                  <ShoppingCart size={18} aria-hidden="true" /> Ver ofertas
                </a>
                <a href="/entrar?mode=signup" className={ghost}>
                  <UserPlus size={18} aria-hidden="true" /> Criar conta
                </a>
              </>
            )}
          </div>
        </div>
        <div className="relative h-40 min-w-0 overflow-hidden max-md:order-first sm:h-56 md:h-auto md:min-h-[19rem]">
          <img
            data-depth-layer
            src="/images/gate-paciente.webp"
            alt="Mulher sorrindo ao conferir o celular durante uma refeição saudável"
            width={1100}
            height={689}
            fetchPriority="high"
            className="nv-hero-photo absolute inset-0 size-full object-cover object-[60%_25%]"
          />
        </div>
      </section>
      <GoalPanels client={client} />
    </>
  );
}
