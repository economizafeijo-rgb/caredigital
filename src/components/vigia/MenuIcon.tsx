import type { CSSProperties } from "react";
import {
  CloudSun,
  Timer,
  Wind,
  Activity,
  BadgePercent,
  BellRing,
  BicepsFlexed,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  Coffee,
  CupSoda,
  CreditCard,
  Droplets,
  Dumbbell,
  Gift,
  Handshake,
  HeartPulse,
  History,
  House,
  Info,
  LayoutDashboard,
  Leaf,
  MapPin,
  Megaphone,
  MessageCircle,
  Milk,
  Monitor,
  MoonStar,
  NotebookText,
  Package,
  Pill,
  Ruler,
  Salad,
  Scale,
  ShieldCheck,
  ShieldPlus,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Stethoscope,
  Store,
  Tablets,
  Target,
  Toilet,
  TrendingUp,
  Truck,
  UsersRound,
  Utensils,
  Wine,
  Trophy,
  Footprints,
  Bike,
  Egg,
  Wheat,
  Nut,
  Flame,
  type LucideIcon,
} from "lucide-react";

/** Uma cor por assunto, a mesma em todo o app. */
const TONE = {
  teal: "#0f9d8a",
  blue: "#2f7fd1",
  green: "#2f8f4e",
  amber: "#c98a1b",
  orange: "#d9702a",
  rose: "#d9485f",
  violet: "#7c63d8",
  slate: "#64748b",
} as const;

/** Ícones do menu e das áreas: um só traço, um só peso. */
const ICONS = {
  inicio: [House, "teal"],
  agenda: [CalendarDays, "blue"],
  historico: [History, "slate"],
  medicacao: [Pill, "rose"],
  suplementos: [Tablets, "violet"],
  sintomas: [Stethoscope, "rose"],
  hidratacao: [Droplets, "blue"],
  alimentacao: [Utensils, "green"],
  dietas: [Salad, "green"],
  cardapios: [NotebookText, "green"],
  biblioteca: [BookOpen, "amber"],
  atividade: [Activity, "orange"],
  sono: [MoonStar, "violet"],
  cafeina: [Coffee, "amber"],
  bebidas: [CupSoda, "amber"],
  lactose: [Milk, "slate"],
  alcool: [Wine, "rose"],
  miccao: [Toilet, "blue"],
  peso: [Scale, "teal"],
  medidas: [Ruler, "orange"],
  batimentos: [HeartPulse, "rose"],
  indicadores: [Target, "teal"],
  integrada: [ShieldPlus, "teal"],
  loja: [Store, "orange"],
  compras: [ShoppingBag, "amber"],
  protocolos: [ClipboardList, "teal"],
  esporte: [Dumbbell, "orange"],
  parceiros: [Handshake, "blue"],
  sobre: [Info, "slate"],
  metricas: [ChartNoAxesCombined, "blue"],
  vendas: [TrendingUp, "green"],
  clientes: [UsersRound, "blue"],
  propagandas: [Megaphone, "amber"],
  pagamentos: [CreditCard, "violet"],
  gestao: [LayoutDashboard, "teal"],
  masculino: [Shirt, "blue"],
  feminino: [ShoppingBasket, "rose"],
  ervas: [Leaf, "green"],
  promocoes: [BadgePercent, "amber"],
  destaques: [Sparkles, "amber"],
  entrega: [Truck, "orange"],
  conversa: [MessageCircle, "green"],
  timer: [Timer, "orange"],
  respirar: [Wind, "violet"],
  clima: [CloudSun, "amber"],
  massa: [BicepsFlexed, "orange"],
  casa: [House, "teal"],
  celular: [Smartphone, "slate"],
  pedidos: [Package, "orange"],
  presente: [Gift, "rose"],
  seguranca: [ShieldCheck, "teal"],
  lembretes: [BellRing, "amber"],
  bairro: [MapPin, "rose"],
  computador: [Monitor, "slate"],
  meta: [Trophy, "amber"],
  corrida: [Footprints, "orange"],
  bicicleta: [Bike, "orange"],
  proteina: [Egg, "rose"],
  carboidrato: [Wheat, "amber"],
  gordura: [Nut, "violet"],
  sequencia: [Flame, "orange"],
} as const satisfies Record<string, readonly [LucideIcon, keyof typeof TONE]>;
export type MenuArt = keyof typeof ICONS;

/** Decorativo: o nome da área está sempre ao lado. `color` troca a cor do assunto pela do contexto. */
export function MenuIcon({
  name,
  size = 28,
  active,
  color,
}: {
  name: MenuArt;
  size?: number;
  active?: boolean;
  color?: string;
}) {
  const [Icon, tone] = ICONS[name];
  return (
    <span
      aria-hidden="true"
      data-active={active || undefined}
      className="nv-mi"
      style={{ width: size, height: size, "--mi": color ?? TONE[tone] } as CSSProperties}
    >
      <Icon size={Math.round(size * 0.8)} strokeWidth={active ? 2.1 : 1.8} />
    </span>
  );
}
