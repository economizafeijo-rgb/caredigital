import type { PlateEntry } from "./day-plate";
import { shortFood } from "./day-plate";
import { makeupOf } from "./food-makeup";
import type { Nutrients, ParsedFood } from "./food-parser";
import { ingredientById } from "./nutrition-catalog";
import { nutrientRow, type TableKey } from "./nutrient-table";
import { foodSodium, foodSugar } from "./nutrition-risk";

/**
 * Painel de nutrientes: cada macronutriente, vitamina e mineral separado, com o total do dia,
 * de qual alimento veio e quais alimentos não têm esse dado nas tabelas.
 */
export type NutrientGroup = "macro" | "vitamina" | "mineral";
export type NutrientId =
  "kcal" | "protein" | "carbs" | "fat" | "fiber" | "sugar" | "sodium" | MadeKey | TableKey;
/** Calculados pelos ingredientes do alimento, e não pela tabela. */
type MadeKey = "starch" | "gluten" | "lactose";

export type NutrientDef = {
  id: NutrientId;
  /** Símbolo curto do selo: B12, Ca, Fe. */
  mark: string;
  name: string;
  short?: string;
  group: NutrientGroup;
  part: string;
  unit: string;
  ref: number;
  /** "meta": quanto alcançar. "limite": até quanto ir. "info": sem referência diária. */
  aim: "meta" | "limite" | "info";
  /** Ingestão máxima tolerável por dia, contando a comida (IOM/NASEM, adultos). */
  max?: number;
  does: string;
  tip?: string;
};

const SOL = "Dissolvem na água";
const LIP = "Dissolvem na gordura";
const MAC = "Macrominerais";
const TRA = "Oligoelementos";

/** Referências diárias para adultos: Anvisa, IN 75/2020. */
export const NUTRIENTS: NutrientDef[] = [
  {
    id: "kcal",
    mark: "kcal",
    name: "Calorias",
    group: "macro",
    part: "Energia",
    unit: "kcal",
    ref: 2000,
    aim: "meta",
    does: "É a energia da comida. Vem do carboidrato, da proteína, da gordura e do álcool.",
  },
  {
    id: "protein",
    mark: "P",
    name: "Proteína",
    group: "macro",
    part: "Proteína",
    unit: "g",
    ref: 50,
    aim: "meta",
    does: "Constrói e repara músculos, pele e órgãos, e ajuda na saciedade.",
    tip: "Quem tem doença renal deve seguir a quantidade indicada pelo médico.",
  },
  {
    id: "carbs",
    mark: "C",
    name: "Carboidrato",
    group: "macro",
    part: "Carboidratos",
    unit: "g",
    ref: 300,
    aim: "meta",
    does: "Principal fonte de energia do corpo e do cérebro.",
    tip: "Prefira os que vêm com fibra: feijão, fruta inteira, aveia e raízes.",
  },
  {
    id: "sugar",
    mark: "Aç",
    name: "Açúcar",
    group: "macro",
    part: "Carboidratos",
    unit: "g",
    ref: 50,
    aim: "limite",
    does: "Dá energia rápida. Em excesso, favorece ganho de peso, cárie e diabetes.",
    tip: "Conta o açúcar colocado e o dos doces, bebidas e sucos.",
  },
  {
    id: "starch",
    mark: "Am",
    name: "Amido",
    group: "macro",
    part: "Carboidratos",
    unit: "g",
    ref: 0,
    aim: "info",
    does: "Carboidrato de grãos, massas e raízes. Vira açúcar no sangue aos poucos.",
    tip: "Estimado: carboidrato menos o açúcar e as fibras.",
  },
  {
    id: "lactose",
    mark: "La",
    name: "Lactose",
    group: "macro",
    part: "Carboidratos",
    unit: "g",
    ref: 0,
    aim: "info",
    does: "Açúcar do leite. Quem tem intolerância costuma tolerar até 12 g por refeição.",
    tip: "Soma também o leite que vai na massa de bolos, purê e doces.",
  },
  {
    id: "gluten",
    mark: "Gl",
    name: "Glúten",
    group: "macro",
    part: "Proteína",
    unit: "g",
    ref: 0,
    aim: "info",
    does: "Proteína do trigo, da cevada e do centeio. Só faz mal a quem tem doença celíaca ou sensibilidade.",
    tip: "Estimado pela farinha de trigo da receita.",
  },
  {
    id: "fiber",
    mark: "Fi",
    name: "Fibras",
    group: "macro",
    part: "Carboidratos",
    unit: "g",
    ref: 25,
    aim: "meta",
    does: "Ajudam o intestino, prolongam a saciedade e seguram o açúcar no sangue.",
    tip: "Aumente aos poucos e beba água junto.",
  },
  {
    id: "fat",
    mark: "G",
    name: "Gordura total",
    group: "macro",
    part: "Gorduras",
    unit: "g",
    ref: 65,
    aim: "meta",
    does: "Guarda energia e permite absorver as vitaminas A, D, E e K.",
  },
  {
    id: "sat",
    mark: "Sat",
    name: "Gordura saturada",
    short: "Saturada",
    group: "macro",
    part: "Gorduras",
    unit: "g",
    ref: 20,
    aim: "limite",
    does: "Em excesso, aumenta o colesterol ruim (LDL) e o risco para o coração.",
    tip: "Vem de carnes gordas, manteiga, queijos, coco e doces.",
  },
  {
    id: "mono",
    mark: "Mon",
    name: "Gordura monoinsaturada",
    short: "Monoinsaturada",
    group: "macro",
    part: "Gorduras",
    unit: "g",
    ref: 0,
    aim: "info",
    does: "Gordura boa para o coração quando entra no lugar da saturada.",
    tip: "Azeite, abacate e castanhas são as fontes mais comuns.",
  },
  {
    id: "poli",
    mark: "Pol",
    name: "Gordura poli-insaturada",
    short: "Poli-insaturada",
    group: "macro",
    part: "Gorduras",
    unit: "g",
    ref: 0,
    aim: "info",
    does: "Inclui o ômega 3 e o ômega 6, que o corpo não produz.",
    tip: "Peixes, castanhas e óleos vegetais têm esse tipo.",
  },
  {
    id: "colesterol",
    mark: "Col",
    name: "Colesterol",
    group: "macro",
    part: "Gorduras",
    unit: "mg",
    ref: 300,
    aim: "limite",
    does: "Só existe em alimentos de origem animal. O corpo também produz o seu.",
    tip: "Para o LDL, a gordura saturada pesa mais que o colesterol da comida.",
  },
  {
    id: "A",
    mark: "A",
    name: "Vitamina A",
    group: "vitamina",
    part: LIP,
    unit: "mcg",
    ref: 800,
    aim: "meta",
    does: "Visão, principalmente no escuro, pele e defesa do corpo.",
    tip: "É melhor absorvida com um pouco de gordura, como um fio de azeite.",
  },
  {
    id: "D",
    mark: "D",
    name: "Vitamina D",
    group: "vitamina",
    part: LIP,
    unit: "mcg",
    ref: 15,
    aim: "meta",
    max: 100,
    does: "Ajuda a absorver o cálcio. Importante para ossos, músculos e imunidade.",
    tip: "A maior fonte é o sol na pele. É comum a comida sozinha não chegar à referência.",
  },
  {
    id: "E",
    mark: "E",
    name: "Vitamina E",
    group: "vitamina",
    part: LIP,
    unit: "mg",
    ref: 15,
    aim: "meta",
    does: "Antioxidante que protege as células e a pele.",
  },
  {
    id: "K",
    mark: "K",
    name: "Vitamina K",
    group: "vitamina",
    part: LIP,
    unit: "mcg",
    ref: 120,
    aim: "meta",
    does: "Essencial para a coagulação do sangue e para os ossos.",
    tip: "Quem usa varfarina deve manter o consumo de folhas estável e falar com o médico.",
  },
  {
    id: "C",
    mark: "C",
    name: "Vitamina C",
    group: "vitamina",
    part: SOL,
    unit: "mg",
    ref: 100,
    aim: "meta",
    max: 2000,
    does: "Imunidade, cicatrização e colágeno. Ajuda a absorver o ferro dos vegetais.",
    tip: "Perde-se com o calor: prefira a fruta crua ou o suco feito na hora.",
  },
  {
    id: "B1",
    mark: "B1",
    name: "Vitamina B1 (tiamina)",
    group: "vitamina",
    part: SOL,
    unit: "mg",
    ref: 1.2,
    aim: "meta",
    does: "Transforma o carboidrato em energia e apoia os nervos.",
    tip: "Álcool em excesso reduz a tiamina no corpo.",
  },
  {
    id: "B2",
    mark: "B2",
    name: "Vitamina B2 (riboflavina)",
    group: "vitamina",
    part: SOL,
    unit: "mg",
    ref: 1.2,
    aim: "meta",
    does: "Produção de energia e saúde da pele, dos olhos e das mucosas.",
  },
  {
    id: "B3",
    mark: "B3",
    name: "Vitamina B3 (niacina)",
    group: "vitamina",
    part: SOL,
    unit: "mg",
    ref: 15,
    aim: "meta",
    does: "Produção de energia, pele e sistema nervoso.",
  },
  {
    id: "B5",
    mark: "B5",
    name: "Vitamina B5 (ácido pantotênico)",
    group: "vitamina",
    part: SOL,
    unit: "mg",
    ref: 5,
    aim: "meta",
    does: "Ajuda a usar gordura e carboidrato como energia e a formar hormônios.",
  },
  {
    id: "B6",
    mark: "B6",
    name: "Vitamina B6 (piridoxina)",
    group: "vitamina",
    part: SOL,
    unit: "mg",
    ref: 1.3,
    aim: "meta",
    max: 100,
    does: "Uso das proteínas, formação do sangue e do sistema nervoso.",
  },
  {
    id: "B9",
    mark: "B9",
    name: "Vitamina B9 (folato)",
    group: "vitamina",
    part: SOL,
    unit: "mcg",
    ref: 400,
    aim: "meta",
    does: "Formação de células e do sangue. Essencial antes e no início da gestação.",
    tip: "No Brasil, as farinhas de trigo e de milho recebem ácido fólico.",
  },
  {
    id: "B12",
    mark: "B12",
    name: "Vitamina B12",
    group: "vitamina",
    part: SOL,
    unit: "mcg",
    ref: 2.4,
    aim: "meta",
    does: "Formação do sangue e funcionamento dos nervos.",
    tip: "Existe quase só em alimento animal: atenção para veganos e idosos.",
  },
  {
    id: "calcio",
    mark: "Ca",
    name: "Cálcio",
    group: "mineral",
    part: MAC,
    unit: "mg",
    ref: 1000,
    aim: "meta",
    max: 2500,
    does: "Ossos e dentes, contração dos músculos e do coração.",
    tip: "A vitamina D melhora a absorção.",
  },
  {
    id: "fosforo",
    mark: "P",
    name: "Fósforo",
    group: "mineral",
    part: MAC,
    unit: "mg",
    ref: 700,
    aim: "meta",
    max: 4000,
    does: "Trabalha com o cálcio nos ossos e guarda energia nas células.",
    tip: "Quem tem doença renal costuma precisar limitar o fósforo.",
  },
  {
    id: "magnesio",
    mark: "Mg",
    name: "Magnésio",
    group: "mineral",
    part: MAC,
    unit: "mg",
    ref: 420,
    aim: "meta",
    does: "Relaxamento muscular, energia e controle do açúcar no sangue.",
  },
  {
    id: "potassio",
    mark: "K",
    name: "Potássio",
    group: "mineral",
    part: MAC,
    unit: "mg",
    ref: 3500,
    aim: "meta",
    does: "Ajuda a controlar a pressão, os músculos e o ritmo do coração.",
    tip: "Quem tem doença renal deve seguir a orientação médica sobre o potássio.",
  },
  {
    id: "sodium",
    mark: "Na",
    name: "Sódio",
    group: "mineral",
    part: MAC,
    unit: "mg",
    ref: 2000,
    aim: "limite",
    does: "Equilibra os líquidos do corpo. Em excesso, aumenta a pressão.",
    tip: "Vem do sal, dos embutidos, dos temperos prontos e dos salgadinhos.",
  },
  {
    id: "ferro",
    mark: "Fe",
    name: "Ferro",
    group: "mineral",
    part: TRA,
    unit: "mg",
    ref: 14,
    aim: "meta",
    max: 45,
    does: "Leva oxigênio pelo sangue. A falta causa anemia.",
    tip: "Coma junto uma fonte de vitamina C e deixe o café para outra hora.",
  },
  {
    id: "zinco",
    mark: "Zn",
    name: "Zinco",
    group: "mineral",
    part: TRA,
    unit: "mg",
    ref: 11,
    aim: "meta",
    max: 40,
    does: "Imunidade, cicatrização, pele e paladar.",
  },
  {
    id: "cobre",
    mark: "Cu",
    name: "Cobre",
    group: "mineral",
    part: TRA,
    unit: "mcg",
    ref: 900,
    aim: "meta",
    max: 10000,
    does: "Ajuda o corpo a usar o ferro e a formar colágeno.",
  },
  {
    id: "manganes",
    mark: "Mn",
    name: "Manganês",
    group: "mineral",
    part: TRA,
    unit: "mg",
    ref: 3,
    aim: "meta",
    max: 11,
    does: "Participa da formação dos ossos e da defesa contra oxidação.",
  },
  {
    id: "selenio",
    mark: "Se",
    name: "Selênio",
    group: "mineral",
    part: TRA,
    unit: "mcg",
    ref: 60,
    aim: "meta",
    max: 400,
    does: "Antioxidante, importante para a tireoide e a imunidade.",
    tip: "Uma castanha-do-pará por dia costuma bastar. Muitas, todo dia, fazem mal.",
  },
];

export const nutrientById = new Map(NUTRIENTS.map((n) => [n.id, n]));

export type FoodUse = {
  key: string;
  id?: string;
  name: string;
  at: string;
  qty: number;
  liquid: boolean;
  /** `undefined` = o alimento não tem esse dado nas tabelas. */
  v: Partial<Record<NutrientId, number>>;
};

type Needs = Pick<ParsedFood, "id" | "name" | "grams" | "nutrients" | "added">;

function valuesOf(f: Needs): FoodUse["v"] {
  const made = makeupOf(f);
  const v: FoodUse["v"] = {
    starch: made.starch,
    gluten: made.gluten,
    lactose: made.lactose,
    kcal: f.nutrients.kcal,
    protein: f.nutrients.protein,
    carbs: f.nutrients.carbs,
    fat: f.nutrients.fat,
    fiber: f.nutrients.fiber,
    sugar: foodSugar(f),
    sodium: foodSodium(f),
  };
  const add = (id: string, grams: number) => {
    const row = nutrientRow(id);
    if (!row) return;
    for (const [k, per100] of Object.entries(row) as [TableKey, number][])
      v[k] = (v[k] ?? 0) + (per100 * grams) / 100;
  };
  add(f.id, f.grams);
  // Açúcar e mel colocados no alimento trazem o pouco que têm; o sal só soma sódio.
  if (nutrientRow(f.id)) for (const a of f.added ?? []) if (a.id !== "sal") add(a.id, a.grams);
  return v;
}

/** Tudo o que foi consumido, um item por alimento de cada registro. */
export function foodUses(entries: PlateEntry[]): FoodUse[] {
  return entries.flatMap((e, i) => {
    const one = (f: Needs, j: number, liquid: boolean): FoodUse => ({
      key: `${i}-${j}`,
      id: f.id,
      name: shortFood(f.name),
      at: e.at,
      qty: f.grams,
      liquid,
      v: valuesOf(f),
    });
    if (e.foodId && e.direct)
      return [
        one(
          {
            id: e.foodId,
            name: e.foodName ?? e.foodId.replace(/_/g, " "),
            grams: e.grams ?? 0,
            nutrients: e.direct,
          },
          0,
          false,
        ),
      ];
    if (e.foods.length) return e.foods.map((f, j) => one(f, j, e.entryType === "beverage"));
    // Bebida sem nome no catálogo: só as calorias e os macros do tipo dela são conhecidos.
    const d: Nutrients | undefined = e.direct;
    if (!d?.kcal) return [];
    return [
      {
        key: `${i}-0`,
        name: shortFood((e.text || e.source).split(" · ")[0]),
        at: e.at,
        qty: e.amountMl ?? 0,
        liquid: true,
        v: { kcal: d.kcal, protein: d.protein, carbs: d.carbs, fat: d.fat },
      },
    ];
  });
}

export type NutrientTotal = {
  /** `null` = nenhum alimento registrado traz esse dado. */
  value: number | null;
  /** Alimentos que somaram, do maior para o menor. */
  sources: { use: FoodUse; value: number }[];
  /** Alimentos sem esse dado nas tabelas. */
  missing: string[];
};

export function nutrientTotal(uses: FoodUse[], id: NutrientId): NutrientTotal {
  const sources: NutrientTotal["sources"] = [];
  const missing = new Set<string>();
  let known = false;
  let value = 0;
  for (const use of uses) {
    const v = use.v[id];
    if (v === undefined) {
      // Água, café e bebidas zero não fazem falta na conta.
      if ((use.v.kcal ?? 0) >= 5) missing.add(use.name);
      continue;
    }
    known = true;
    value += v;
    if (v > 0) sources.push({ use, value: v });
  }
  sources.sort((a, b) => b.value - a.value);
  return { value: known ? value : null, sources, missing: [...missing] };
}

/** Junta o mesmo alimento de horários diferentes na lista de origem. */
export function mergeSources(sources: NutrientTotal["sources"]) {
  const out = new Map<
    string,
    { name: string; qty: number; liquid: boolean; value: number; ats: string[] }
  >();
  for (const { use, value } of sources) {
    const had = out.get(use.name);
    if (had) {
      had.qty += use.qty;
      had.value += value;
      had.ats.push(use.at);
    } else
      out.set(use.name, {
        name: use.name,
        qty: use.qty,
        liquid: use.liquid,
        value,
        ats: [use.at],
      });
  }
  return [...out.values()].sort((a, b) => b.value - a.value);
}

export type NutrientState = "falta" | "perto" | "ok" | "acima" | "sem" | "info";

/** Situação do nutriente diante da referência. */
export function nutrientState(def: NutrientDef, value: number | null, ref: number): NutrientState {
  if (value === null) return "sem";
  if (def.max && value > def.max) return "acima";
  if (def.aim === "info" || !ref) return "info";
  const p = value / ref;
  if (def.aim === "limite") return p > 1 ? "acima" : p >= 0.8 ? "perto" : "ok";
  // Energia, carboidrato e gordura também têm teto.
  if (["kcal", "carbs", "fat"].includes(def.id) && p > 1.1) return "acima";
  return p >= 0.9 ? "ok" : p >= 0.6 ? "perto" : "falta";
}

/** Porções comuns, para sugerir de onde tirar o que falta. */
const PORTIONS: [id: string, label: string, grams: number][] = [
  ["feijao", "Feijão", 140],
  ["lentilha", "Lentilha", 140],
  ["feijao_corda", "Feijão-de-corda", 140],
  ["arroz_integral", "Arroz integral", 120],
  ["aveia", "Aveia", 30],
  ["pao_integral", "Pão integral", 50],
  ["ovo", "Ovo cozido", 100],
  ["leite_integral", "Leite", 240],
  ["iogurte", "Iogurte natural", 170],
  ["queijo_minas", "Queijo minas", 40],
  ["sardinha", "Sardinha", 80],
  ["tilapia", "Tilápia", 120],
  ["frango_grelhado", "Frango grelhado", 120],
  ["carne", "Carne magra", 100],
  ["lombo_assado", "Lombo de porco", 100],
  ["castanha_para", "Castanha-do-pará", 4],
  ["castanha_caju", "Castanha-de-caju", 25],
  ["amendoim", "Amendoim", 25],
  ["abacate", "Abacate", 100],
  ["azeite", "Azeite", 13],
  ["banana_prata", "Banana", 100],
  ["laranja", "Laranja", 150],
  ["acerola", "Acerola", 40],
  ["goiaba", "Goiaba", 120],
  ["mamão", "Mamão", 150],
  ["manga", "Manga", 150],
  ["melancia", "Melancia", 200],
  ["acai", "Açaí sem açúcar", 150],
  ["pupunha", "Pupunha", 80],
  ["batata_doce", "Batata-doce", 130],
  ["macaxeira", "Macaxeira", 120],
  ["cenoura", "Cenoura", 60],
  ["abobora", "Abóbora", 100],
  ["couve", "Couve refogada", 45],
  ["espinafre", "Espinafre", 60],
  ["brocolis", "Brócolis", 80],
  ["tomate", "Tomate", 80],
  ["beterraba", "Beterraba", 80],
];

/** Alimentos comuns que mais somam do nutriente em uma porção normal. */
export function richFoods(id: NutrientId, count = 5) {
  if (
    nutrientById.get(id)?.aim === "limite" ||
    ["kcal", "carbs", "fat", "starch", "gluten", "lactose"].includes(id)
  )
    return [];
  const per100 = (food: string) =>
    id === "protein" || id === "fiber"
      ? (ingredientById.get(food)?.[id] ?? 0)
      : (nutrientRow(food)?.[id as TableKey] ?? 0);
  return PORTIONS.map(([food, name, grams]) => ({
    id: food,
    name,
    grams,
    value: (per100(food) * grams) / 100,
  }))
    .filter((f) => f.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, count);
}
