import { ArrowRight } from "lucide-react";
import { LiveScene, type SceneKind } from "./LiveScene";
import { MenuIcon, type MenuArt } from "./MenuIcon";
import { SecHead } from "./site/kit";

type Tool = {
  to: string;
  client: string;
  label: string;
  hint: string;
  scene: SceneKind;
  color: string;
  value: number;
  items?: { label: string; value: number; color: string }[];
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
  },
  {
    to: "/sono",
    client: "/cliente#sono",
    label: "Sono",
    hint: "Nota de cada noite",
    scene: "sky",
    color: "#a5b4fc",
    value: 0.8,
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
  },
];

const more: { to: string; client: string; label: string; icon: MenuArt }[] = [
  { to: "/suplementos", client: "/suplementos", label: "Suplementos", icon: "suplementos" },
  { to: "/peso", client: "/peso", label: "Peso", icon: "peso" },
  { to: "/entrar?mode=signup", client: "/cliente#medidas", label: "Medidas", icon: "medidas" },
  { to: "/treinos", client: "/treinos", label: "Treinos", icon: "atividade" },
  { to: "/metricas", client: "/metricas", label: "Métricas", icon: "metricas" },
];

/** Ferramentas gratuitas do app: quatro com cena interativa e as demais em atalhos com ícone. */
export function HomeToolAds({ client }: { client: boolean }) {
  return (
    <section aria-labelledby="ferramentas-title" className="flex h-full min-w-0 flex-col">
      <SecHead
        id="ferramentas-title"
        title="Ferramentas grátis"
        sub="Toque e arraste para experimentar."
      />
      <ul className="grid min-h-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
        {tools.map((f) => (
          <li key={f.label} className="nv-prod">
            <div className="nv-dark relative min-h-[6.75rem] flex-1 select-none overflow-hidden bg-[#0d1a15]">
              <LiveScene
                kind={f.scene}
                value={f.value}
                color={f.color}
                items={f.items}
                label={`Demonstração animada de ${f.label.toLowerCase()}`}
              />
            </div>
            <a href={client ? f.client : f.to} className="block px-2.5 py-2 leading-tight">
              <strong className="flex items-center justify-between gap-1 text-[13.5px] font-bold">
                {f.label}
                <ArrowRight size={14} aria-hidden="true" className="shrink-0 text-primary" />
              </strong>
              <span className="mt-0.5 block text-xs text-muted-foreground">{f.hint}</span>
            </a>
          </li>
        ))}
      </ul>
      <ul className="mt-2 grid grid-cols-5 gap-2 max-sm:grid-cols-[1.4fr_1fr_1fr_1fr_1fr] max-sm:gap-1.5">
        {more.map((f) => (
          <li key={f.label}>
            <a
              href={client ? f.client : f.to}
              className="nv-prod h-full flex-col items-center gap-1 px-1 py-1.5 text-center text-xs font-semibold max-sm:px-0.5"
            >
              <MenuIcon name={f.icon} size={26} />
              <span className="max-w-full !whitespace-nowrap max-sm:!text-[10.5px] max-sm:tracking-tighter max-[359px]:!text-[10px]">
                {f.label}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
