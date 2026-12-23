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
import { InstallAppButton } from "./InstallApp";

const photos = [
  {
    to: "/hidratacao",
    client: "/cliente#minha-hidratacao",
    label: "Hidratação",
    hint: "Meta de água calculada para você",
    img: "/images/caredigital-hidratacao.webp",
    span: "lg:col-span-2",
  },
  {
    to: "/medicamentos",
    client: "/cliente#medicacao",
    label: "Medicação",
    hint: "Doses e horários",
    img: "/images/hero-medicamentos.webp",
    span: "",
  },
  {
    to: "/sono",
    client: "/cliente#sono",
    label: "Sono",
    hint: "Nota de cada noite",
    img: "/images/hero-sono.webp",
    span: "",
  },
  {
    to: "/dietas",
    client: "/cliente#alimentacao",
    label: "Alimentação",
    hint: "Diário e cardápio da semana",
    img: "/images/painel-cardapios.webp",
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

/** Ferramentas gratuitas do app: quatro com foto e as demais em atalhos curtos. */
export function HomeToolAds({ client }: { client: boolean }) {
  return (
    <HomeFold
      id="ferramentas"
      title="Ferramentas grátis do app"
      sub="Sem custo, no celular ou no computador."
      action={
        <span className="empty:hidden max-md:hidden">
          <InstallAppButton />
        </span>
      }
    >
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-6">
        {photos.map((f) => (
          <li key={f.label} className={f.span}>
            <a
              href={client ? f.client : f.to}
              className="group block h-full overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/60"
            >
              <span className="block h-24 overflow-hidden sm:h-36">
                <img
                  src={f.img}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:scale-[1.04]"
                />
              </span>
              <span className="block px-3 py-2.5 sm:px-4 sm:py-3">
                <strong className="block text-[15px] font-bold">{f.label}</strong>
                <span className="block text-[13px] leading-snug text-muted-foreground">
                  {f.hint}
                </span>
              </span>
            </a>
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
