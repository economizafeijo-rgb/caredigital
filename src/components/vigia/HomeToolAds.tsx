import {
  Activity,
  ArrowRight,
  BarChart3,
  Ruler,
  Scale,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { HomeFold } from "./HomeFold";
import { LiveScene, type SceneKind } from "./LiveScene";
import { InstallAppButton } from "./InstallApp";

type Tool = {
  to: string;
  client: string;
  label: string;
  hint: string;
  scene: SceneKind;
  color: string;
  value: number;
  items?: { label: string; value: number; color: string }[];
  span: string;
};

/** Cada ferramenta é apresentada pela própria cena do app: dá para mexer antes de entrar. */
const tools: Tool[] = [
  {
    to: "/hidratacao",
    client: "/cliente#minha-hidratacao",
    label: "Hidratação",
    hint: "Meta de água calculada para você",
    scene: "liquid",
    color: "#38bdf8",
    value: 0.62,
    span: "lg:col-span-2",
  },
  {
    to: "/medicamentos",
    client: "/cliente#medicacao",
    label: "Medicação",
    hint: "Doses e horários",
    scene: "pills",
    color: "#fb7185",
    value: 0.6,
    items: [
      { label: "tomada", value: 4, color: "#fb7185" },
      { label: "pendente", value: 2, color: "#fb7185" },
    ],
    span: "",
  },
  {
    to: "/sono",
    client: "/cliente#sono",
    label: "Sono",
    hint: "Nota de cada noite",
    scene: "sky",
    color: "#a5b4fc",
    value: 0.8,
    span: "",
  },
  {
    to: "/dietas",
    client: "/cliente#alimentacao",
    label: "Alimentação",
    hint: "Diário e cardápio da semana",
    scene: "food",
    color: "#fbbf24",
    value: 0.6,
    items: [
      { label: "Proteína", value: 8, color: "#fb7185" },
      { label: "Carboidrato", value: 10, color: "#fbbf24" },
      { label: "Gordura", value: 6, color: "#a5b4fc" },
    ],
    span: "lg:col-span-2",
  },
];

const more: { to: string; client: string; label: string; icon: LucideIcon }[] = [
  { to: "/suplementos", client: "/suplementos", label: "Suplementos", icon: Sparkles },
  { to: "/peso", client: "/peso", label: "Peso", icon: Scale },
  { to: "/entrar?mode=signup", client: "/cliente#medidas", label: "Medidas", icon: Ruler },
  { to: "/treinos", client: "/treinos", label: "Treinos", icon: Activity },
  { to: "/metricas", client: "/metricas", label: "Métricas", icon: BarChart3 },
];

/** Ferramentas gratuitas do app: quatro com cena interativa e as demais em atalhos curtos. */
export function HomeToolAds({ client }: { client: boolean }) {
  return (
    <HomeFold
      id="ferramentas"
      title="Ferramentas grátis do app"
      sub="Sem custo. Toque, arraste e veja como cada uma reage."
      action={
        <span className="empty:hidden max-md:hidden">
          <InstallAppButton />
        </span>
      }
    >
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-6">
        {tools.map((f) => (
          <li key={f.label} className={f.span}>
            <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/60">
              <div className="nv-dark relative h-36 select-none overflow-hidden bg-[#0d1420] sm:h-48">
                <LiveScene
                  kind={f.scene}
                  value={f.value}
                  color={f.color}
                  items={f.items}
                  label={`Demonstração animada de ${f.label.toLowerCase()}`}
                />
              </div>
              <a
                href={client ? f.client : f.to}
                className="group flex flex-1 items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-3"
              >
                <span className="min-w-0 flex-1">
                  <strong className="block text-[15px] font-bold">{f.label}</strong>
                  <span className="block text-[13px] leading-snug text-muted-foreground">
                    {f.hint}
                  </span>
                </span>
                <ArrowRight
                  size={16}
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 max-sm:hidden"
                />
              </a>
            </div>
          </li>
        ))}
      </ul>
      <ul className="mt-2.5 grid grid-cols-2 gap-2.5 sm:mt-3 sm:grid-cols-5 sm:gap-3">
        {more.map((f) => (
          <li key={f.label} className="max-sm:last:col-span-2">
            <a
              href={client ? f.client : f.to}
              className="group flex h-12 items-center gap-2.5 rounded-2xl border border-border bg-card px-3.5 text-sm font-semibold transition-colors hover:border-primary/60"
            >
              <f.icon size={18} aria-hidden="true" className="shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate">{f.label}</span>
              <ArrowRight
                size={15}
                aria-hidden="true"
                className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              />
            </a>
          </li>
        ))}
      </ul>
    </HomeFold>
  );
}
