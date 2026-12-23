import { type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { copy, related, showcaseImage, type ShowcaseKind } from "./PublicCareShowcase";
import { AreaDemo } from "./AreaDemos";
import { MenuIcon, type MenuArt } from "./MenuIcon";
import { ArtTile } from "./site/kit";
import { useFitWindow } from "@/lib/use-fit-window";

/** Cor, ícone da área e um ícone para cada benefício. */
const areaStyle: Record<
  ShowcaseKind,
  { color: string; icon: MenuArt; benefits: [MenuArt, MenuArt, MenuArt]; flip?: boolean }
> = {
  protocols: {
    color: "#1c7a4d",
    icon: "integrada",
    benefits: ["lembretes", "agenda", "historico"],
  },
  medication: {
    color: "#c93a53",
    icon: "medicacao",
    benefits: ["clientes", "lembretes", "historico"],
    flip: true,
  },
  hydration: {
    color: "#1a74b8",
    icon: "hidratacao",
    benefits: ["medidas", "lembretes", "historico"],
  },
  diet: {
    color: "#a65f0a",
    icon: "alimentacao",
    benefits: ["cardapios", "agenda", "metricas"],
    flip: true,
  },
  sports: {
    color: "#b4531a",
    icon: "esporte",
    benefits: ["destaques", "alimentacao", "metricas"],
  },
  supplements: {
    color: "#b4531a",
    icon: "suplementos",
    benefits: ["lembretes", "historico", "biblioteca"],
  },
  weight: {
    color: "#1c7a4d",
    icon: "peso",
    benefits: ["metricas", "medidas", "destaques"],
    flip: true,
  },
  sleep: { color: "#4f5fc0", icon: "sono", benefits: ["destaques", "batimentos", "metricas"] },
  training: {
    color: "#b8431f",
    icon: "atividade",
    benefits: ["bairro", "esporte", "metricas"],
    flip: true,
  },
  metrics: {
    color: "#1a74b8",
    icon: "metricas",
    benefits: ["indicadores", "destaques", "integrada"],
  },
};

const menuOrder: ShowcaseKind[] = [
  "protocols",
  "medication",
  "hydration",
  "diet",
  "supplements",
  "weight",
  "sleep",
  "training",
  "metrics",
];

/** Navegação entre as áreas, com a atual destacada. */
function AreaSwitcher({ kind }: { kind: ShowcaseKind }) {
  return (
    <nav
      aria-label="Outras áreas"
      className="grid auto-cols-max lg:auto-cols-fr grid-flow-col gap-1.5 overflow-x-auto [scrollbar-width:none]"
    >
      {menuOrder.map((k) => {
        const on = k === kind;
        return (
          <Link
            key={k}
            to={related[k].to}
            aria-current={on ? "page" : undefined}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[0.625rem] border px-2.5 text-[13px] font-semibold transition-colors ${on ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card text-muted-foreground hover:border-input hover:text-foreground"}`}
          >
            <MenuIcon name={areaStyle[k].icon} size={20} active={on} />
            <span className="truncate">{related[k].label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Página pública de cada ferramenta: demonstração que funciona de um lado, tudo o que ela faz do outro. */
export function FitShowcase({ kind }: { kind: ShowcaseKind }) {
  const fitRef = useFitWindow<HTMLDivElement>();
  const c = copy[kind];
  const img = showcaseImage[kind];
  const st = areaStyle[kind];
  return (
    <div
      ref={fitRef}
      className="flex w-full flex-col gap-2.5 max-lg:px-3"
      style={{ "--area": st.color } as CSSProperties}
    >
      <AreaSwitcher kind={kind} />
      <div
        className={`grid min-h-0 flex-1 gap-2.5 ${st.flip ? "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"}`}
      >
        <section
          aria-label={`Experimente: ${related[kind].label}`}
          className={`relative isolate flex min-h-0 items-center justify-center overflow-hidden rounded-2xl p-4 max-lg:order-2 ${st.flip ? "lg:order-2" : ""}`}
        >
          <img
            src={img.src}
            alt=""
            className="absolute inset-0 -z-20 size-full object-cover"
            style={{ objectPosition: img.position }}
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[color-mix(in_srgb,var(--area)_30%,#06130d)] opacity-45"
          />
          <div className="max-w-full xl:[zoom:1.25]">
            <AreaDemo kind={kind} />
          </div>
        </section>

        <section className="flex min-h-0 flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-4 xl:p-6">
          <div>
            <div className="flex items-start gap-3">
              <ArtTile icon={st.icon} color={st.color} size={52} />
              <h1 className="text-balance font-display text-2xl font-extrabold leading-[1.12] tracking-tight xl:text-[2rem]">
                {c.title}
              </h1>
            </div>
            <p className="mt-3 max-w-[68ch] text-[15px] leading-relaxed text-muted-foreground">
              {c.description}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href="/entrar?mode=signup" className="nv-btn nv-btn-main max-sm:basis-full">
                Criar conta grátis <ArrowRight size={16} aria-hidden="true" />
              </a>
              <Link to="/cliente" className="nv-btn nv-btn-line max-sm:basis-full">
                <LockKeyhole size={15} aria-hidden="true" /> {c.cta}
              </Link>
            </div>
          </div>

          <ul
            className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3"
            aria-label="Benefícios"
          >
            {c.benefits.map((b, i) => (
              <li key={b.title} className="flex gap-2.5 sm:flex-col">
                <ArtTile icon={st.benefits[i]} color={st.color} size={36} />
                <span className="min-w-0">
                  <strong className="block text-sm leading-tight">{b.title}</strong>
                  <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                    {b.text}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <div className="rounded-xl bg-tint p-3">
            <h2 className="text-sm font-bold">Como funciona</h2>
            <ol className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
              {c.steps.map((s) => (
                <li key={s.name} className="leading-tight">
                  <strong className="block text-[13px] text-primary">{s.name}</strong>
                  <span className="text-xs text-muted-foreground">{s.detail}</span>
                </li>
              ))}
            </ol>
          </div>

          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck size={14} className="mt-px shrink-0" aria-hidden="true" /> {c.privacy}
          </p>
        </section>
      </div>
    </div>
  );
}
