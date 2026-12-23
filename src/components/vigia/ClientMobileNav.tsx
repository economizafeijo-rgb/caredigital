import { useEffect, useRef } from "react";
import {
  Wine,
  Activity,
  BedDouble,
  BookOpen,
  CalendarDays,
  Coffee,
  Droplets,
  HeartPulse,
  History,
  LayoutDashboard,
  Milk,
  Pill,
  Ruler,
  Salad,
  Scale,
  Sparkles,
  Stethoscope,
  Target,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { ClientSection } from "@/lib/client-pages";

const ITEMS: [ClientSection, string, LucideIcon][] = [
  ["hoje", "Hoje", LayoutDashboard],
  ["agenda", "Meu dia", CalendarDays],
  ["medicacao", "Medicação", Pill],
  ["hidratacao", "Hidratação", Droplets],
  ["alimentacao", "Alimentação", Utensils],
  ["guia", "Dietas e dicas", Salad],
  ["cardapios", "Cardápios", BookOpen],
  ["suplementos", "Suplementos", Sparkles],
  ["atividade", "Atividade", Activity],
  ["sono", "Sono", BedDouble],
  ["integrado", "Saúde integrada", HeartPulse],
  ["miccao", "Micção", Droplets],
  ["cafeina", "Cafeína", Coffee],
  ["lactose", "Lactose", Milk],
  ["alcool", "Álcool", Wine],
  ["sintomas", "Sintomas", Stethoscope],
  ["peso", "Peso", Scale],
  ["medidas", "Medidas", Ruler],
  ["batimentos", "Batimentos", HeartPulse],
  ["indicadores", "Indicadores", Target],
  ["historico", "Histórico", History],
];

/** Menu de seções do painel do cliente no celular: abas deslizáveis, sempre visíveis no topo. */
export function ClientMobileNav({
  active,
  onOpen,
}: {
  active: ClientSection;
  onOpen: (section: ClientSection) => void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Só a faixa rola (sem mexer na página), para a aba atual ficar no meio.
    const center = () => {
      const list = ref.current;
      const el = list?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!list || !el) return;
      const a = el.getBoundingClientRect();
      const b = list.getBoundingClientRect();
      list.scrollTo({
        left: list.scrollLeft + a.left - b.left - (b.width - a.width) / 2,
        behavior: "instant",
      });
    };
    center();
    // O roteador restaura a rolagem antiga logo depois de trocar o endereço; centraliza de novo.
    const t = window.setTimeout(center, 60);
    return () => window.clearTimeout(t);
  }, [active]);
  return (
    <nav
      aria-label="Seções do meu acompanhamento"
      className="sticky -top-2 z-30 -mx-2 -mt-2 border-b border-border bg-background pt-2 lg:hidden"
    >
      <ul
        ref={ref}
        className="relative flex gap-2 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {ITEMS.map(([key, label, Icon]) => {
          const on = key === active;
          return (
            <li key={key} className="shrink-0">
              <button
                type="button"
                aria-current={on ? "page" : undefined}
                onClick={() => onOpen(key)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold transition active:scale-95 ${
                  on
                    ? "border-primary/40 bg-primary/15 text-foreground"
                    : "border-border bg-card text-foreground/80"
                }`}
              >
                <Icon size={15} aria-hidden="true" /> {label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
