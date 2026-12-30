/** Tipo de líquido para gráficos: cor e nome fixos por tipo, em toda a área de hidratação. */
export type DrinkType = {
  key: string;
  label: string;
  color: string;
};
export const DRINK_TYPES: DrinkType[] = [
  { key: "agua", label: "Água", color: "#0ea5e9" },
  { key: "agua_coco", label: "Água de coco", color: "#14b8a6" },
  { key: "cha", label: "Chá", color: "#65a30d" },
  { key: "cafe", label: "Café", color: "#b45309" },
  { key: "leite", label: "Leite e derivados", color: "#e2e8f0" },
  { key: "suco", label: "Suco e vitamina", color: "#f97316" },
  { key: "refrigerante", label: "Refrigerante", color: "#dc2626" },
  { key: "isotonico", label: "Isotônico e energético", color: "#eab308" },
  { key: "shake", label: "Shake e suplemento", color: "#ec4899" },
  { key: "alcool", label: "Bebida alcoólica", color: "#7c3aed" },
  { key: "outra", label: "Outra bebida", color: "#94a3b8" },
];
const byKey = new Map(DRINK_TYPES.map((t) => [t.key, t]));
const KIND_TO_TYPE: Record<string, string> = {
  agua: "agua",
  agua_coco: "agua_coco",
  cha: "cha",
  cafe: "cafe",
  leite: "leite",
  suco: "suco",
  vitamina: "suco",
  refrigerante: "refrigerante",
  isotonico: "isotonico",
  energetico: "isotonico",
  shake: "shake",
  suplemento: "shake",
};
const NAME_RULES: [RegExp, string][] = [
  [
    /cerveja|vinho|cacha[cç]a|whisky|u[ií]sque|vodka|caipirinha|drink|chopp?|licor|espumante/,
    "alcool",
  ],
  [/[aá]gua de coco|coco verde/, "agua_coco"],
  [
    /refrigerante|refri\b|coca|guaran[aá]|fanta|sprite|soda|pepsi|t[oô]nica|antarctica|kuat|quinari/,
    "refrigerante",
  ],
  [/isot[oô]nico|gatorade|powerade|energ[eé]tico|red ?bull|monster|tnt/, "isotonico"],
  [/caf[eé]|nescaf|capuccino|cappuccino|expresso|espresso|cafezinho|latte/, "cafe"],
  [/\bch[aá]\b|mate|camomila|cidreira|melissa|erva.?doce|hibisco|boldo|capim.?santo|espinheira/, "cha"],
  [/suco|vitamina|smoothie|limonada|polpa/, "suco"],
  [/leite|iogurte|achocolatado|nescau|toddy|kefir|coalhada/, "leite"],
  [/whey|shake|prote[ií]na|suplemento|hipercal/, "shake"],
  [/^[aá]gua\b|[aá]gua mineral|[aá]gua com g[aá]s|[aá]gua filtrada/, "agua"],
];
const norm = (s: string) => s.toLowerCase().normalize("NFC");

/** Classifica pelo tipo informado no registro e, se faltar ou for genérico, pelo nome da bebida. */
export function drinkType(entry: {
  source?: string;
  kind?: string | null;
  name?: string | null;
}): DrinkType {
  if (entry.source === "water") return byKey.get("agua")!;
  const name = norm(entry.name ?? "");
  // O nome vence o tipo genérico ("outra") e corrige bebidas alcoólicas registradas como "outra".
  for (const [re, key] of NAME_RULES) if (re.test(name)) return byKey.get(key)!;
  const fromKind = entry.kind ? KIND_TO_TYPE[entry.kind] : undefined;
  return byKey.get(fromKind ?? "outra")!;
}
