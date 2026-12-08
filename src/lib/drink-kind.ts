import {
  Beer,
  CakeSlice,
  Citrus,
  Coffee,
  CupSoda,
  Droplets,
  GlassWater,
  Leaf,
  Milk,
  Wine,
  Zap,
  type LucideIcon,
} from "lucide-react";

export type DrinkKind = {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
};

/** Tipos de bebida em ordem de checagem (o mais específico primeiro). Cores sóbrias e distintas. */
const KINDS: (DrinkKind & { re: RegExp })[] = [
  {
    id: "agua",
    label: "Água",
    icon: GlassWater,
    color: "#38bdf8",
    re: /^\s*água(?! de coco)|água mineral|água com gás|água saborizada/i,
  },
  { id: "coco", label: "Água de coco", icon: Droplets, color: "#5eead4", re: /água de coco/i },
  {
    id: "achocolatado",
    label: "Achocolatado",
    icon: CakeSlice,
    color: "#b08968",
    re: /nescau|toddy|achocolatad|chocolate quente|toddynho/i,
  },
  {
    id: "cafe-leite",
    label: "Café com leite",
    icon: Coffee,
    color: "#c8a27a",
    re: /café com leite|cappuccino|capuccino|latte|pingado|média/i,
  },
  {
    id: "cafe",
    label: "Café",
    icon: Coffee,
    color: "#a0703f",
    re: /café|nescafé|expresso|espresso|cafezinho/i,
  },
  {
    id: "cha",
    label: "Chá",
    icon: Leaf,
    color: "#86c06c",
    re: /\bchá\b|mate|chimarrão|tereré|camomila|erva.doce/i,
  },
  {
    id: "energetico",
    label: "Energético",
    icon: Zap,
    color: "#e9c46a",
    re: /energ[eé]tico|red ?bull|monster/i,
  },
  {
    id: "refri",
    label: "Refrigerante",
    icon: CupSoda,
    color: "#e07a5f",
    re: /refri|coca|guaran[aá]|pepsi|fanta|sprite|soda|t[oô]nica/i,
  },
  {
    id: "suco",
    label: "Suco",
    icon: Citrus,
    color: "#f4a259",
    re: /suco|vitamina de|limonada|laranjada|smoothie|polpa/i,
  },
  {
    id: "leite",
    label: "Leite e derivados",
    icon: Milk,
    color: "#e9e4d8",
    re: /leite|iogurte|kefir|bebida láctea|whey|shake/i,
  },
  { id: "cerveja", label: "Cerveja", icon: Beer, color: "#d4a373", re: /cerveja|chopp|chope/i },
  {
    id: "alcool",
    label: "Vinho e destilados",
    icon: Wine,
    color: "#b5838d",
    re: /vinho|cacha[cç]a|vodka|whisk|gin\b|caipirinha|drink|licor|espumante/i,
  },
];

const OTHER: DrinkKind = { id: "outro", label: "Outras bebidas", icon: CupSoda, color: "#94a3b8" };

export function drinkKind(name: string): DrinkKind {
  return KINDS.find((k) => k.re.test(name)) ?? OTHER;
}

/** Marcadores de açúcar e versão: "sem açúcar", "diet", "zero", "light", "com açúcar", "adoçante". */
export function drinkTags(name: string): { label: string; tone: "good" | "warn" | "info" }[] {
  const n = name.toLowerCase();
  const out: { label: string; tone: "good" | "warn" | "info" }[] = [];
  if (/sem a[cç][uú]car|sem adicao|natural sem/.test(n))
    out.push({ label: "sem açúcar", tone: "good" });
  if (/\bdiet\b/.test(n)) out.push({ label: "diet", tone: "good" });
  if (/\bzero\b/.test(n)) out.push({ label: "zero", tone: "good" });
  if (/\blight\b/.test(n)) out.push({ label: "light", tone: "info" });
  if (/ado[cç]ante/.test(n)) out.push({ label: "adoçante", tone: "info" });
  if (/com a[cç][uú]car|ado[cç]ado|com mel/.test(n))
    out.push({ label: "com açúcar", tone: "warn" });
  if (/desnatado/.test(n)) out.push({ label: "desnatado", tone: "info" });
  if (/integral/.test(n)) out.push({ label: "integral", tone: "info" });
  if (/em p[oó]/.test(n)) out.push({ label: "em pó", tone: "info" });
  return out;
}
