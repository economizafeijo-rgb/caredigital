import { detectLactose, detectSugar } from "./intake-detect";
import { createStore } from "./care-now";
import { ingredientById } from "./nutrition-catalog";
import { foodSodium, foodSugar } from "./nutrition-risk";

/**
 * Do que um alimento é feito: ingredientes comuns da receita e, a partir deles, o que contém de
 * glúten, leite, ovo e outros alergênicos, com a quantidade estimada de glúten, amido e lactose.
 * O glúten é estimado pela farinha de trigo da receita (cerca de 9% dela).
 */
export type AllergenId =
  "gluten" | "leite" | "ovo" | "amendoim" | "castanhas" | "soja" | "peixe" | "crustaceos";
export type Allergen = { id: AllergenId; label: string; re: RegExp };
const plain = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    // Nomes que enganam: a couve-manteiga não leva manteiga e o óleo refinado não conta como soja.
    .replace(/(couve|feijao).manteiga/g, "$1")
    .replace(/oleo de soja/g, "oleo");

export const ALLERGENS: Allergen[] = [
  { id: "gluten", label: "Glúten", re: /trigo|cevada|macarrao|\bpao\b|biscoito|malte/ },
  {
    id: "leite",
    label: "Leite",
    re: /\bleite\b(?! de coco)|queijo|mussarela|manteiga(?! de cacau)|requeijao|iogurte|chocolate|soro do leite/,
  },
  { id: "ovo", label: "Ovo", re: /\bovos?\b|maionese/ },
  { id: "amendoim", label: "Amendoim", re: /amendoim/ },
  { id: "castanhas", label: "Castanhas", re: /castanha/ },
  { id: "soja", label: "Soja", re: /\bsoja\b/ },
  {
    id: "peixe",
    label: "Peixe",
    re: /peixe|sardinha|atum|tilapia|pescada|pirarucu|tambaqui|matrinxa|jaraqui|piranha/,
  },
  { id: "crustaceos", label: "Camarão", re: /camarao/ },
];

/** [alimento, ingredientes, % de farinha de trigo no alimento pronto]. A primeira regra que combina vence. */
type Recipe = [RegExp, string, number?];
const PIZZA = "farinha de trigo, queijo mussarela, molho de tomate, óleo, fermento, sal";
const RECIPES: Recipe[] = [
  [/farinha (de (mandioca|puba)|d.agua)/, "mandioca"],
  [
    /bolo.*(confeitad|aniversario|recheio|recheado)/,
    "farinha de trigo, açúcar, ovos, leite, creme ou glacê, óleo ou margarina, fermento, sal",
    22,
  ],
  [
    /bolo.*(milho|fuba)/,
    "milho ou fubá, açúcar, ovos, leite, óleo, farinha de trigo, fermento, sal",
    12,
  ],
  [/bolo.*cenoura/, "farinha de trigo, açúcar, cenoura, ovos, óleo, chocolate, fermento, sal", 28],
  [
    /bolo.*(macaxeira|mandioca|puba|tapioca)/,
    "macaxeira, açúcar, ovos, leite, coco, manteiga, sal",
  ],
  [
    /\bbolos?\b(?! de (carne|arroz))|\bcuca\b|brownie|cupcake/,
    "farinha de trigo, açúcar, ovos, leite, óleo ou margarina, fermento, sal",
    33,
  ],
  [/\btorta\b/, "farinha de trigo, ovos, leite, óleo ou margarina, recheio, sal", 28],
  [
    /chocotone/,
    "farinha de trigo, açúcar, gotas de chocolate, ovos, manteiga, leite, fermento, sal",
    40,
  ],
  [
    /panetone/,
    "farinha de trigo, açúcar, frutas cristalizadas, ovos, manteiga, leite, fermento, sal",
    45,
  ],
  [/\bpave\b/, "biscoito de trigo, leite condensado, creme de leite, chocolate, ovos", 18],
  [/pao de queijo/, "polvilho, queijo, leite, ovos, óleo, sal"],
  [/misto.?quente/, "pão de trigo, queijo, presunto, manteiga, sal", 40],
  [/pao com ovo/, "pão de trigo, ovo, óleo, sal", 38],
  [/pao.*salsicha/, "pão de trigo, salsicha, molho de tomate, soja, sal", 30],
  [/cachorro.?quente|hot.?dog/, "pão de trigo, salsicha, molho de tomate, maionese, soja, sal", 30],
  [
    /\bx.?tudo|\bx.?burg|cheeseburg/,
    "pão de trigo, carne, queijo, ovo, bacon, maionese, molho, sal",
    22,
  ],
  [/hamburguer (sanduiche|\(sanduiche)/, "pão de trigo, carne, alface, tomate, molho, sal", 28],
  [/sanduiche/, "pão de trigo, frango, queijo, alface, tomate, sal", 32],
  [/hamburguer/, "carne moída, gordura, soja, temperos, sal"],
  [/torrada/, "farinha de trigo, fermento, sal", 72],
  [
    /\b(pao|paes)\b.*integral/,
    "farinha de trigo integral, farinha de trigo, fermento, açúcar, sal",
    60,
  ],
  [/\b(pao|paes)\b/, "farinha de trigo, água, fermento, açúcar, sal", 63],
  [
    /pizza.*(banana|romeu|prestigio|chocolate)/,
    "farinha de trigo, queijo mussarela, cobertura doce, açúcar, fermento",
    35,
  ],
  [/pizza.*(calabresa|pepperoni|bacon|lombo)/, `${PIZZA}, embutido de porco`, 38],
  [/pizza.*portuguesa/, `${PIZZA}, ovos, presunto`, 35],
  [/pizza.*atum/, `${PIZZA}, atum`, 36],
  [/pizza/, PIZZA, 38],
  [
    /coxinha/,
    "farinha de trigo, frango, leite, manteiga, farinha de rosca de trigo, óleo, sal",
    30,
  ],
  [/salgadinho festa|\brisole|empad/, "farinha de trigo, carne ou frango, leite, óleo, sal", 30],
  [/esfirra|esfiha/, "farinha de trigo, carne, tomate, cebola, óleo, fermento, sal", 48],
  [/pastel/, "farinha de trigo, recheio, óleo de fritura, sal", 45],
  [/quibe.*arroz/, "arroz, carne moída, temperos, óleo de fritura, sal"],
  [/quibe.*(macaxeira|mandioca)/, "macaxeira, carne moída, temperos, óleo de fritura, sal"],
  [/quibe|kibe/, "trigo para quibe, carne moída, cebola, hortelã, óleo de fritura, sal", 28],
  [
    /macarrao instantaneo|miojo/,
    "macarrão de trigo, óleo, tempero com sal, realçador de sabor, soja",
    20,
  ],
  [/macarrao.*sardinha/, "macarrão de trigo, sardinha, molho de tomate, cebola, óleo, sal", 27],
  [/macarronada/, "macarrão de trigo, carne moída, molho de tomate, óleo, sal", 26],
  [/lasanha/, "massa de trigo, queijo, carne moída, molho de tomate, leite, sal", 20],
  [/sopao.*macarrao/, "macarrão de trigo, legumes, óleo, sal", 7],
  [/macarrao|espaguete|talharim|nhoque/, "macarrão de trigo, sal", 38],
  [
    /biscoito recheado|bolacha recheada|wafer/,
    "farinha de trigo, açúcar, gordura vegetal, cacau, soja, soro do leite, sal",
    48,
  ],
  [
    /biscoito doce|bolacha doce|cookie|maisena \(biscoito/,
    "farinha de trigo, açúcar, gordura vegetal, soro do leite, sal",
    65,
  ],
  [/biscoito|bolacha/, "farinha de trigo, gordura vegetal, açúcar, fermento, sal", 70],
  [/neston/, "trigo, cevada, aveia, açúcar, vitaminas", 60],
  [/mucilon/, "farinha de cereais, açúcar, vitaminas e minerais"],
  [/granola/, "aveia, açúcar ou mel, castanhas, frutas secas, óleo"],
  [/sem alcool.*cerveja|cerveja|chop+\b/, "água, malte de cevada, lúpulo"],
  [
    /vatapa/,
    "pão ou farinha de trigo, camarão, leite de coco, azeite de dendê, amendoim, castanha, sal",
    8,
  ],
  [/sem farinha/, "peixe, óleo de fritura, sal"],
  [/peixe.*empanad/, "peixe, farinha de trigo, ovo, óleo de fritura, sal", 9],
  [/peixe frito/, "peixe, farinha de trigo ou de mandioca, óleo de fritura, sal", 4],
  [/sem empanar/, "frango, óleo de fritura, sal"],
  [/empanad|milanesa|nugget/, "carne ou frango, farinha de trigo, ovo, óleo de fritura, sal", 9],
  [/almondega/, "carne moída, farinha de rosca de trigo, ovo, cebola, sal", 5],
  [/estrogonof|strogonof/, "carne ou frango, creme de leite, molho de tomate, óleo, sal"],
  [/pure de batata/, "batata, leite, manteiga, sal"],
  [/pamonha.*salgada/, "milho verde, óleo, sal"],
  [/pamonha/, "milho verde, açúcar, coco, sal"],
  [/canjica|mungunza|curau/, "milho, leite, açúcar, canela"],
  [/mingau.*(aveia).*agua/, "aveia, água"],
  [/mingau.*aveia/, "aveia, leite, açúcar"],
  [/mingau.*maisena/, "amido de milho, leite, açúcar"],
  [/mingau.*banana/, "banana, leite, açúcar"],
  [/aveia/, "aveia"],
  [/cereal.*leite/, "flocos de milho, leite, açúcar, malte de cevada, sal"],
  [/cereal|sucrilhos/, "flocos de milho, açúcar, malte de cevada, sal"],
  [/brigadeiro/, "leite condensado, chocolate em pó, manteiga"],
  [/leite condensado|doce de leite/, "leite, açúcar"],
  [/sorvete|picole/, "leite, açúcar, gordura vegetal, aromas"],
  [/chocolate (meio )?amargo/, "massa de cacau, açúcar, manteiga de cacau, soja"],
  [/achocolatado|nescau|toddy/, "leite, cacau, açúcar, soja"],
  [/chocolate|bombom/, "açúcar, leite, massa de cacau, manteiga de cacau, soja"],
  [/pe de moleque/, "amendoim, açúcar"],
  [/pasta de amendoim|\bpacoca\b(?!.*carne)/, "amendoim, açúcar"],
  [/amendoim/, "amendoim"],
  [/rapadura.*coco|doce de coco|cocada/, "coco, açúcar"],
  [/rapadura|banana doce|doce de|goiabada/, "fruta, açúcar"],
  [/castanha/, "castanha"],
  [/whey/, "proteína do soro do leite"],
  [/maionese caseira/, "óleo, ovos, limão, sal"],
  [/maionese/, "óleo, ovos, amido, vinagre, açúcar, sal"],
  [/ketchup|catchup/, "tomate, açúcar, vinagre, sal"],
  [/omelete|ovo mexido/, "ovos, óleo, sal"],
  [/crepioca/, "goma de tapioca, ovo, sal"],
  [/baixaria/, "cuscuz de milho, carne moída, ovo, tomate, cheiro-verde, sal"],
  [/ovo frito/, "ovo, óleo, sal"],
  [/\bovos?\b/, "ovo"],
  [/shoyu/, "soja, trigo, sal"],
  [/\bsoja\b|tofu/, "soja"],
  [/salsicha|linguica|calabresa|mortadela|salame/, "carne, gordura, sal, soja, conservantes"],
  [/presunto|apresuntado|peito de peru/, "carne, sal, açúcar, soja, conservantes"],
  [/conserva de carne/, "carne bovina, sal, conservantes"],
  [/cheetos|requeijao \(salgadinho/, "farinha de milho, óleo, sal, soro do leite, aromas"],
  [/cebolitos|salgadinho/, "farinha de milho, óleo, sal, aromas"],
  [/cebola.*palha/, "cebola, farinha de trigo, óleo de fritura, sal", 20],
  [/tacaca/, "tucupi, goma de tapioca, jambu, camarão seco, sal"],
  [/farofa de charque/, "farinha de mandioca, charque, óleo, sal"],
  [/pacoca.*carne/, "farinha de mandioca, carne de sol, óleo, sal"],
  [/farofa/, "farinha de mandioca, óleo, cebola, sal"],
  [/feijoada/, "feijão, carnes salgadas, gordura, sal"],
  [/baiao/, "arroz, feijão, queijo, sal"],
  [/margarina/, "óleos vegetais, sal, soro do leite"],
  [/abacatada|vitamina de/, "fruta, leite, açúcar"],
  [/cafe.*leite|cappuccino/, "café, leite"],
  [/iogurte|coalhada/, "leite, fermento lácteo"],
  [/creme de leite/, "creme de leite"],
  [/requeijao/, "leite, creme de leite, sal"],
  [/queijo|mussarela|ricota/, "leite, coalho, sal"],
  [/manteiga/, "creme de leite, sal"],
  [/leite de coco/, "coco, água"],
  [/\bleite\b/, "leite"],
  [/sardinha.*lata/, "sardinha, óleo, sal"],
  [
    /caldo de piranha|sardinha|atum|tilapia|pirarucu|tambaqui|matrinxa|jaraqui|salmao|pescada|\bpeixe\b/,
    "peixe",
  ],
  [/camarao/, "camarão"],
];
/** Costuma dividir máquinas ou tempero com trigo: não dá para garantir sem ler o rótulo. */
const MAYBE_GLUTEN =
  /aveia|granola|mucilon|cereal|sucrilhos|salsicha|linguica|calabresa|mortadela|salame|presunto|hamburguer|achocolatado|nescau|toddy|chocolate|sorvete|salgadinho|cheetos|cebolitos|ketchup|maionese industrializada|farofa(?! de charque)/;
/** Tem amido: grãos, raízes, farinhas e massas. */
const STARCH =
  /arroz|milho|cuscuz|pipoca|aveia|granola|cereal|mandioca|macaxeira|tapioca|beiju|farinha|farofa|batata|inhame|\bcara\b|chibe|tacaca|baiao|baixaria|feij|lentilha|ervilha|grao.de.bico|banana.*(comprida|verde|frita|cozida)|mingau|canjica|mungunza|pamonha|pupunha|crepioca|sopa|sopao|cozido de|polvilho|pao de queijo|salgadinho|cheetos|cebolitos|quibe|pure|mucilon|neston|amendoim|castanha/;

export type MakeupFood = {
  id: string;
  name: string;
  grams: number;
  nutrients: { fat: number; carbs?: number; fiber?: number };
  added?: { id: string; grams: number }[];
};
export type Makeup = {
  /** g de cada um na porção; o sal já convertido do sódio. */
  sugar: number;
  salt: number;
  fat: number;
  starch: number;
  gluten: number;
  lactose: number;
  /** "sim": leva trigo, cevada ou malte. "pode": só o rótulo confirma. */
  glutenLevel: "sim" | "pode" | null;
  allergens: AllergenId[];
  made: string[];
};

const cache = new Map<string, { made: string[]; wheat: number; text: string }>();
function recipeOf(id: string, name: string) {
  const key = `${id}|${name}`;
  const had = cache.get(key);
  if (had) return had;
  const text = plain(`${ingredientById.has(id) ? id.replace(/_/g, " ") : ""} ${name}`);
  const rule = RECIPES.find(([re]) => re.test(text));
  const out = { made: rule ? rule[1].split(", ") : [], wheat: rule?.[2] ?? 0, text };
  cache.set(key, out);
  return out;
}

const FREE_GLUTEN = /sem gluten|gluten free/;
export function makeupOf(f: MakeupFood): Makeup {
  const { made, wheat, text } = recipeOf(f.id, f.name);
  const free = FREE_GLUTEN.test(text);
  const flour = free ? 0 : (wheat * f.grams) / 100;
  const list = plain(made.join(", "));
  const allergens = ALLERGENS.filter((a) => a.re.test(list) && !(free && a.id === "gluten")).map(
    (a) => a.id,
  );
  const known = ingredientById.has(f.id);
  const sugar = foodSugar(f) || (known ? 0 : (detectSugar(f.name, f.grams)?.g ?? 0));
  const lactose = allergens.includes("leite") ? (detectLactose(f.name, f.grams)?.g ?? 0) : 0;
  const { carbs = 0, fiber = 0, fat } = f.nutrients;
  const starchy = wheat > 0 || STARCH.test(text);
  return {
    sugar,
    salt: (foodSodium(f) * 2.54) / 1000,
    fat,
    starch: starchy ? Math.max(0, carbs - fiber - sugar - lactose) : 0,
    gluten: flour * 0.09,
    lactose,
    glutenLevel: allergens.includes("gluten")
      ? "sim"
      : // Alimento desconhecido: sem receita, não dá para garantir que não leva trigo.
        !free && (MAYBE_GLUTEN.test(text) || (!known && !made.length))
        ? "pode"
        : null,
    allergens,
    made,
  };
}

/** O que um alimento contém, só pelo nome. */
export const nameMakeup = (name: string) =>
  makeupOf({ id: "", name, grams: 0, nutrients: { fat: 0 } }).allergens;

type Entry = {
  foods: MakeupFood[];
  direct?: MakeupFood["nutrients"];
  foodId?: string;
  foodName?: string;
  grams?: number;
};
/** Alimentos de um registro, venha ele do texto ou da biblioteca. */
export const entryFoods = (e: Entry): MakeupFood[] =>
  e.foodId && e.direct
    ? [
        {
          id: e.foodId,
          name: e.foodName ?? e.foodId.replace(/_/g, " "),
          grams: e.grams ?? 0,
          nutrients: e.direct,
        },
      ]
    : e.foods;

export type PartId = "sugar" | "salt" | "fat" | "starch" | "gluten" | "lactose";
/** Limite do dia para adultos (OMS e Anvisa); sem número onde não existe referência. */
export const PARTS: { id: PartId; label: string; color: string; ref?: number }[] = [
  { id: "gluten", label: "Glúten", color: "#ea580c" },
  { id: "sugar", label: "Açúcar", color: "#ec4899", ref: 50 },
  { id: "salt", label: "Sal", color: "#0ea5e9", ref: 5 },
  { id: "fat", label: "Gordura", color: "#f59e0b", ref: 65 },
  { id: "starch", label: "Amido", color: "#a16207" },
  { id: "lactose", label: "Lactose", color: "#6366f1" },
];

export type FoodPart = { name: string; value: number; made: string[]; maybe: boolean };
/** Soma de uma refeição, com a parte de cada alimento. */
export function mealMakeup(foods: MakeupFood[]) {
  const all = foods.map((f) => ({ f, m: makeupOf(f) }));
  const parts = PARTS.map((p) => {
    const from: FoodPart[] = all
      .map(({ f, m }) => ({
        name: f.name.split(/,|\s\(/)[0].trim(),
        value: m[p.id],
        made: m.made,
        maybe: p.id === "gluten" && m.glutenLevel !== null && m.gluten === 0,
      }))
      .filter((x) => x.value >= 0.05 || x.maybe)
      .sort((a, b) => b.value - a.value);
    return { ...p, value: from.reduce((t, x) => t + x.value, 0), from };
  });
  const glutenLevel: Makeup["glutenLevel"] = all.some((x) => x.m.glutenLevel === "sim")
    ? "sim"
    : all.some((x) => x.m.glutenLevel === "pode")
      ? "pode"
      : null;
  const allergens = ALLERGENS.filter((a) => all.some((x) => x.m.allergens.includes(a.id))).map(
    (a) => ({
      id: a.id,
      label: a.label,
      from: all
        .filter((x) => x.m.allergens.includes(a.id))
        .map((x) => x.f.name.split(/,|\s\(/)[0].trim()),
    }),
  );
  return { parts, allergens, glutenLevel };
}

/** O que a pessoa marcou no perfil e precisa de aviso ao comer. */
export const foodAlerts = createStore({ gluten: false, lactose: false });
