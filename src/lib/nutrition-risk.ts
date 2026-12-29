import { nutrientRow } from "./nutrient-table";
import { semSalId, semSalSodium } from "./food-diet-variants";
/**
 * Limites de saúde do dia: sódio, açúcar livre e gordura.
 * Sódio: OMS recomenda menos de 2.000 mg/dia (≈ 5 g de sal). Açúcares livres: OMS recomenda
 * menos de 10% das calorias do dia (idealmente 5%). Gordura: meta do perfil (por objetivo).
 * Os valores por alimento são estimativas por 100 g baseadas em TACO/TBCA e rótulos médios, com o
 * sal de cozinha usual (≈ 0,5%) nos preparos caseiros. Sal de mesa, molhos e temperos extras não
 * entram, a menos que o usuário os registre.
 */
export type RiskKey = "sodium" | "sugar" | "fat" | "satfat" | "transfat";
export type RiskLevel = "ok" | "near" | "over" | "severe";

/**
 * Gordura saturada e trans (estimativa): fração da gordura total do alimento. A OMS recomenda
 * saturada < 10% e trans < 1% das calorias do dia. Sem a composição de cada rótulo, usamos a
 * fração típica do tipo de alimento (TACO/USDA); trans só aparece em industrializados e fritos.
 */
const SAT_SHARE: Array<[RegExp, number]> = [
  [
    /manteiga|creme_leite|nata|queijo|requeijao|coco|bacon|toucinho|linguica|calabresa|salsicha/,
    0.62,
  ],
  [/sorvete|chocolate|bolo|biscoito|pizza|coxinha|esfirra|pastel|salgad/, 0.42],
  [/carne|bife|contrafile|picanha|costela|hamburguer|bisteca|panelada|feijoada|jaba|sol/, 0.4],
  [/frango|galinha|ovo|omelete/, 0.3],
  [/oleo|azeite|castanha|amendoim|abacate|peixe|tilapia|sardinha|pirarucu|tambaqui/, 0.2],
];
const satShare = (id: string) => SAT_SHARE.find(([re]) => re.test(id))?.[1] ?? 0.3;
const TRANS_SHARE: Array<[RegExp, number]> = [
  [
    /margarina|biscoito_recheado|sorvete|bolo|biscoito|salgad|pastel|coxinha|esfirra|pizza|empanado/,
    0.02,
  ],
  [/frito|batata_frita|mandioca_frita|banana_frita|quibe|pastel/, 0.01],
];
const transShare = (id: string) => TRANS_SHARE.find(([re]) => re.test(id))?.[1] ?? 0.002;

/** Sódio (mg) por 100 g do alimento como é consumido. */
export const sodiumPer100: Record<string, number> = {
  pao_forma: 400,
  bolo_simples: 280,
  bolo_trigo: 250,
  bolo_cenoura: 230,
  bolo_leite: 240,
  granola: 40,
  neston: 90,
  mucilon: 60,
  iogurte: 52,
  iogurte_grego: 45,
  cafe_com_leite: 28,
  cafe_leite_gado: 28,
  cafe_leite_desnatado: 28,
  leite_desnatado: 51,
  leite_po_dissolvido: 50,
  crepioca: 250,
  cozido_carne: 250,
  picadinho_carne: 350,
  pernil_assado: 300,
  lombo_assado: 300,
  sorvete: 60,
  chocolate_leite: 77,
  barra_chocolate: 77,
  leite_condensado: 94,
  creme_leite: 45,
  doce_leite: 120,
  brigadeiro: 90,
  pure_batata: 250,
  canjica: 40,
  mingau_aveia_leite: 40,
  mingau_maisena: 40,
  mingau_banana: 40,
  peixe_frito_empanado: 300,
  peixe_frito_simples: 250,
  carne_chapa: 250,
  file_mignon_chapa: 250,
  pipoca_microondas: 650,
  vitamina_banana: 25,
  vitamina_mamao: 25,
  abacatada: 25,
  legumes_grelhados: 100,
  espinafre: 200,
  molho_salsicha: 650,
  pao_molho_salsicha: 650,
  isotonico: 45,
  energetico: 40,
  energetico_zero: 40,
  soro_reidratacao: 100,
  hidrali_sais_45: 104,
  whey_shake: 30,
  ...Object.fromEntries(Object.entries(semSalSodium).map(([id, mg]) => [semSalId(id), mg])),
  pao_frances: 648,
  pao_integral: 506,
  pao_massa_fina: 500,
  pao_com_ovo: 450,
  pao_queijo: 773,
  manteiga: 579,
  margarina: 894,
  queijo_coalho: 526,
  queijo_minas: 346,
  queijo_mussarela: 581,
  queijo_prato: 580,
  queijo_regional: 500,
  requeijao: 540,
  presunto: 1100,
  linguica: 1100,
  calabresa: 1500,
  salsicha: 1100,
  carne_sol: 1000,
  carne_sol_assada: 900,
  charque_cozido: 1450,
  charque_cru: 5875,
  farofa_charque: 900,
  farofa_carne_moida: 400,
  feijoada_charque: 650,
  vatapa: 880,
  galinha_picante: 400,
  macarrao_sardinha: 330,
  conserva_carne: 900,
  pave_biscoito: 130,
  panetone: 200,
  chocotone: 133,
  salgadinho_cheetos: 1108,
  salgadinho_cebolitos: 1000,
  pacoca_carne_sol: 700,
  feijoada: 278,
  feijoada_jaba: 600,
  feijoada_lata: 500,
  panelada: 29,
  pizza: 600,
  pizza_frango_cheddar: 700,
  pizza_bacon: 850,
  pizza_pepperoni: 900,
  pizza_atum: 600,
  pizza_napolitana: 650,
  pizza_vegetariana: 547,
  pizza_carne_sol: 800,
  pizza_banana: 150,
  pizza_romeu_julieta: 250,
  pizza_prestigio: 110,
  pizza_morango_chocolate: 418,
  pizza_calabresa: 800,
  pizza_portuguesa: 750,
  pizza_frango_catupiry: 600,
  pizza_quatro_queijos: 700,
  pizza_marguerita: 550,
  pizza_lombo: 700,
  pizza_chocolate: 120,
  hamburguer_sanduiche: 600,
  cheeseburger: 700,
  x_tudo: 650,
  cachorro_quente: 800,
  misto_quente: 800,
  biscoito_salgado: 850,
  bolacha_miragina_agua_sal: 204,
  macarrao_instantaneo: 500,
  ketchup: 980,
  bife_acebolado: 320,
  almondega_carne: 450,
  azeitona: 1500,
  maionese: 787,
  maionese_caseira: 255,
  cozido_porco: 224,
  cebola_palha: 500,
  sardinha_lata: 400,
  pastel: 1040,
  farofa: 575,
  baixaria: 400,
  caldo_piranha: 350,
  tacaca: 1349,
  sopa_carne_legumes: 250,
  sopa_frango_legumes: 211,
  sopa_frango_arroz: 211,
  sopao_macarrao_verdura: 300,
  sopao_carne: 320,
  sopa_legumes: 250,
  peixe_frito: 300,
  frango_molho: 350,
  frango_assado: 300,
  frango_assado_feira: 380,
  peru_natal: 628,
  pato_assado: 300,
  pato_assado_pele: 300,
  pato_ensopado: 350,
  pato_frito: 350,
  pato_tucupi: 400,
  churrasco: 350,
  carne_assada: 300,
  macarronada: 350,
  baiao_dois: 93,
  palmito: 560,
  cereal_milho: 272,
  cereal_com_leite: 250,
  quibe_macaxeira: 350,
  quibe_arroz: 300,
  sanduiche_natural: 350,
  arroz: 200,
  arroz_integral: 200,
  feijao: 250,
  feijao_preto: 250,
  feijao_corda: 250,
  lentilha: 200,
  grao_bico: 200,
  macarrao: 200,
  carne: 280,
  frango: 280,
  frango_cozido: 280,
  frango_coxa: 280,
  frango_frito: 280,
  frango_frito_oleo: 280,
  bife_frito_oleo: 300,
  esfirra_carne: 438,
  bolo_aniversario_confeitado: 260,
  salgadinho_festa_carne: 520,
  salgadinho_festa_frango: 500,
  esfirra_bolinha: 430,
  salada_cenoura_beterraba: 110,
  coxinha_frango: 480,
  quibe_carne_frito: 500,
  bolo_trigo_confeitado: 250,
  pao_forma_visconti_36_integral: 438,
  pao_forma_bauducco_fermentacao_natural: 452,
  frango_grelhado: 300,
  contrafile_grelhado: 300,
  bisteca_grelhada: 330,
  hamburguer_grelhado: 330,
  ovo: 140,
  ovo_frito: 200,
  omelete: 250,
  peixe: 250,
  tilapia: 250,
  pirarucu: 250,
  tambaqui: 250,
  matrinxa: 250,
  jaraqui: 400,
  galinha_caipira: 300,
  carne_moida: 330,
  cuscuz: 248,
  cuscuz_leite_uht: 149,
  cuscuz_leite_po: 259,
  cuscuz_leite_integral: 149,
  couve: 250,
  jambu: 150,
  sardinha: 300,
  mandioca_frita: 150,
  batata_frita: 250,
  banana_frita: 5,
  banana_frita_salgada: 280,
  banana_frita_doce: 5,
  pamonha_salgada: 280,
  pamonha_coco: 140,
  banana_verde_frita: 5,
  tapioca: 5,
  beiju: 50,
  leite: 50,
  leite_integral: 50,
  achocolatado: 60,
  nescau_leite_pronto: 51,
  nescafe_leite_lata: 29,
  ninho_integral_preparado: 49,
  quinari_zero: 17,
  guarana_antarctica_zero: 15,
  cafe_leite_po: 45,
  biscoito_doce: 290,
  biscoito_recheado: 190,
  pamonha: 150,
  mungunza: 80,
  ervilha: 372,
  milho_cozido: 260,
  bolo_milho: 134,
  leite_po_integral: 323,
  leite_po_desnatado: 432,
};
const SODIUM_DEFAULT = 15;

/**
 * Açúcar livre/adicionado (g) por 100 g. Açúcar natural de fruta inteira e de leite não conta;
 * já os sucos (mesmo naturais), o mel e os xaropes contam como açúcar livre (OMS), por isso
 * `juiceFreeSugar` soma os carboidratos dos sucos.
 */
export const sugarPer100: Record<string, number> = {
  bolo_aniversario_confeitado: 38,
  bolo_trigo_confeitado: 34,
  pao_forma: 5,
  pao_forma_visconti_36_integral: 5,
  pao_forma_bauducco_fermentacao_natural: 3,
  pao_integral: 5,
  biscoito_salgado: 4,
  hamburguer_sanduiche: 3,
  cheeseburger: 3,
  x_tudo: 2.5,
  cachorro_quente: 4,
  misto_quente: 2,
  pao_molho_salsicha: 3,
  pao_com_ovo: 1,
  sanduiche_natural: 2,
  doce_banana: 45,
  agua_tonica: 8,
  maionese: 3,
  acucar: 100,
  acucar_gramixo: 95,
  refrigerante: 10.6,
  coca_cola: 10.6,
  isotonico: 6,
  hidrali_sais_45: 2.25,
  energetico: 11,
  guarana_antarctica: 7.5,
  guarana_regional: 6.6,
  fanta_laranja: 10,
  fanta_uva: 5.5,
  suco_artificial_laranja: 2.3,
  suco_caixinha: 10,
  achocolatado: 8,
  nescau_leite_pronto: 7,
  bolacha_miragina_agua_sal: 4.6,
  nescafe_leite_lata: 7.1,
  refrigerante_laranja: 11,
  suco_uva: 14,
  caldo_cana: 18,
  biscoito_doce: 18,
  biscoito_recheado: 35,
  barra_chocolate: 45,
  chocolate_leite: 52,
  chocolate_meio_amargo: 30,
  leite_condensado: 55,
  doce_leite: 55,
  goiabada: 70,
  pe_moleque: 45,
  brigadeiro: 50,
  pave_biscoito: 22,
  panetone: 15.8,
  chocotone: 20.5,
  mel: 82,
  doce_coco: 60,
  banana_frita_doce: 14,
  rapadura_banana: 60,
  rapadura_coco: 65,
  doce_melao: 55,
  sorvete: 20,
  bolo_simples: 25,
  bolo_trigo: 25,
  bolo_milho: 22,
  bolo_cenoura: 28,
  bolo_leite: 26,
  granola: 20,
  neston: 20,
  mucilon: 8,
  cereal_milho: 8,
  cereal_com_leite: 5,
  acai_acucar: 14,
  abacatada: 10,
  vitamina_banana: 5,
  vitamina_mamao: 5,
  mingau_maisena: 6,
  mingau_aveia_leite: 3,
  mingau_banana: 3,
  canjica: 9,
  pamonha: 7,
  pamonha_coco: 7,
  mungunza: 10,
  ketchup: 22,
  pizza: 3,
  pizza_frango_cheddar: 3,
  pizza_bacon: 3,
  pizza_pepperoni: 3,
  pizza_atum: 3,
  pizza_napolitana: 3,
  pizza_vegetariana: 3,
  pizza_carne_sol: 3,
  pizza_banana: 18,
  pizza_romeu_julieta: 22,
  pizza_prestigio: 26,
  pizza_morango_chocolate: 22,
  pizza_calabresa: 3,
  pizza_portuguesa: 3,
  pizza_frango_catupiry: 3,
  pizza_quatro_queijos: 2,
  pizza_marguerita: 3,
  pizza_lombo: 3,
  pizza_chocolate: 25,
  pao_massa_fina: 6,
  pao_frances: 1,
  pasta_amendoim: 3,
};

/**
 * Açúcares naturais (g por 100 g) de alimentos comuns, somados ao total consumido. Valores do USDA
 * FoodData Central: arroz branco cozido 0,08; feijão pinto 0,54; leite em pó integral 38,42 (lactose).
 * Café com leite em pó: estimativa de 12 g de leite em pó por 100 g de bebida (2 colheres de sopa em
 * 200 ml, como no catálogo) × 38,42 = 4,6 g, coerente com os 4,5 g/100 ml do rótulo do Nescafé com leite.
 */
export const naturalSugarPer100: Record<string, number> = {
  arroz: 0.08,
  feijao: 0.54,
  leite_po_integral: 38.42,
  cafe_leite_po: 4.6,
};

/** Parcela dos carboidratos de um suco natural que a OMS conta como açúcar livre. */
const JUICE_FREE_SHARE = 0.9;
const isNaturalJuice = (id: string) => /^suco_/.test(id) && !(id in sugarPer100);

/** Perigos por alimento, em linguagem simples (aparecem junto do alerta). */
export const foodHazard: Record<string, string> = {
  presunto:
    "Carne processada: sódio alto e nitrito. A OMS associa ao câncer colorretal; consuma pouco.",
  linguica: "Carne processada: sódio e gordura altos; a OMS associa ao câncer colorretal.",
  calabresa: "Carne processada e defumada: sódio muito alto; a OMS associa ao câncer colorretal.",
  salsicha: "Carne processada: sódio e conservantes; a OMS associa ao câncer colorretal.",
  conserva_carne:
    "Carne processada: sódio muito alto e nitrito; a OMS associa ao câncer colorretal.",
  panetone: "Pão doce: açúcar e gordura da massa. Uma fatia de 80 g já basta.",
  chocotone: "Açúcar e gordura do chocolate e da massa: prefira meia fatia.",
  pave_biscoito: "Açúcar e gordura do creme e do biscoito: prefira um pedaço pequeno.",
  carne_sol_assada: "Carne curada: sódio muito alto; modere, sobretudo com pressão alta.",
  carne_sol: "Carne curada: sódio muito alto; modere, sobretudo com pressão alta.",
  macarrao_instantaneo: "Um pacote pode ter quase o limite diário de sódio; evite com frequência.",
  refrigerante: "Bebida açucarada: uma lata já traz cerca de metade do limite ideal de açúcar.",
  suco_caixinha:
    "Suco de caixinha tem açúcar adicionado; prefira a fruta ou o suco natural sem açúcar.",
  leite_condensado: "Quase 55% de açúcar: poucas colheres já passam do ideal do dia.",
  doce_leite: "Açúcar concentrado: uma colher de sopa é uma boa porção.",
  brigadeiro: "Muito açúcar do leite condensado: 1 a 2 unidades já bastam.",
  doce_coco: "Açúcar e gordura saturada do coco: prefira um pedaço pequeno.",
  rapadura_banana: "Doce de banana em barra: açúcar concentrado, 1 barrinha por vez.",
  rapadura_coco: "Rapadura com coco: açúcar e gordura do coco; 1 pedaço pequeno por vez.",
  doce_melao: "Doce de fruta em calda/massa: muito açúcar; prefira poucas colheres.",
  pastel: "Frito e com massa refinada: gordura e sódio altos.",
  batata_frita: "Fritura em óleo: gordura e sódio; prefira assada.",
  peixe_frito: "Fritura: mais gordura; prefira assado ou cozido.",
  ketchup: "Sódio e açúcar escondidos: use pouco.",
  feijoada_lata: "Enlatados concentram sódio; prefira feijão cozido em casa.",
  cebola_palha: "Cebola frita industrializada: sódio e gordura; use pouco.",
};

export type RiskInfo = {
  key: RiskKey;
  label: string;
  unit: string;
  value: number;
  limit: number;
  pct: number;
  level: RiskLevel;
  left: number;
  /** Alimentos que mais contribuíram (valor na unidade do risco). */
  culprits: { id: string; name: string; amount: number }[];
};

export const levelOf = (pct: number): RiskLevel =>
  pct >= 1.3 ? "severe" : pct >= 1 ? "over" : pct >= 0.8 ? "near" : "ok";
export const levelRank: Record<RiskLevel, number> = { ok: 0, near: 1, over: 2, severe: 3 };

type FoodLike = {
  id: string;
  name: string;
  grams: number;
  nutrients: { fat: number; carbs?: number };
  /** Açúcar, mel ou sal colocado no alimento, já somado nos nutrientes. */
  added?: { id: string; grams: number }[];
};

/** Um grama de sal de cozinha tem cerca de 388 mg de sódio. */
const SALT_SODIUM_MG = 388;
/** Sódio (mg) do alimento com o sal colocado nele. */
export const foodSodium = (f: FoodLike) =>
  ((sodiumPer100[f.id] ?? SODIUM_DEFAULT) * f.grams) / 100 +
  (f.added ?? []).reduce((t, a) => t + (a.id === "sal" ? a.grams * SALT_SODIUM_MG : 0), 0);
/** Açúcar (g) do alimento, com o que foi colocado nele; no suco natural, conta o da própria fruta. */
export function foodSugar(f: FoodLike) {
  const put = (f.added ?? []).reduce((t, a) => t + ((sugarPer100[a.id] ?? 0) * a.grams) / 100, 0);
  const own = isNaturalJuice(f.id)
    ? Math.max(0, (f.nutrients.carbs ?? 0) - put) * JUICE_FREE_SHARE
    : ((sugarPer100[f.id] ?? naturalSugarPer100[f.id] ?? 0) * f.grams) / 100;
  return own + put;
}
type EntryLike = {
  foods: FoodLike[];
  direct?: { fat: number } | null;
  /** Porção da biblioteca alimentar: só traz o id e a quantidade, sem a lista de alimentos. */
  foodId?: string;
  grams?: number;
  foodName?: string;
};

export function evaluateRisks(
  entries: EntryLike[],
  target: { kcal: number; fat: number },
): RiskInfo[] {
  const agg = {
    sodium: new Map<string, { name: string; amount: number }>(),
    sugar: new Map<string, { name: string; amount: number }>(),
    fat: new Map<string, { name: string; amount: number }>(),
    satfat: new Map<string, { name: string; amount: number }>(),
    transfat: new Map<string, { name: string; amount: number }>(),
  };
  const add = (k: RiskKey, id: string, name: string, v: number) => {
    if (v <= 0) return;
    const cur = agg[k].get(id) ?? { name, amount: 0 };
    cur.amount += v;
    agg[k].set(id, cur);
  };
  let fatDirect = 0;
  for (const e of entries) {
    if (e.direct) fatDirect += e.direct.fat;
    // Porções da biblioteca entram com sódio e açúcar pelo id e pela quantidade registrada.
    if (e.foodId && e.grams && e.grams > 0) {
      const short = (e.foodName ?? e.foodId).split(",")[0].split("(")[0].trim();
      add("sodium", e.foodId, short, ((sodiumPer100[e.foodId] ?? SODIUM_DEFAULT) * e.grams) / 100);
      add(
        "sugar",
        e.foodId,
        short,
        ((sugarPer100[e.foodId] ?? naturalSugarPer100[e.foodId] ?? 0) * e.grams) / 100,
      );
    }
    for (const f of e.foods) {
      const short = f.name.split(",")[0].split("(")[0].trim();
      add("sodium", f.id, short, foodSodium(f));
      add("sugar", f.id, short, foodSugar(f));
      add("fat", f.id, short, f.nutrients.fat);
      const sat = nutrientRow(f.id)?.sat;
      add(
        "satfat",
        f.id,
        short,
        sat === undefined ? f.nutrients.fat * satShare(f.id) : (sat * f.grams) / 100,
      );
      add("transfat", f.id, short, f.nutrients.fat * transShare(f.id));
    }
  }
  const sum = (m: Map<string, { amount: number }>) =>
    [...m.values()].reduce((a, b) => a + b.amount, 0);
  const defs: Array<{ key: RiskKey; label: string; unit: string; limit: number; extra?: number }> =
    [
      { key: "sodium", label: "Sódio", unit: "mg", limit: 2000 },
      {
        key: "sugar",
        label: "Açúcar livre",
        unit: "g",
        limit: Math.max(25, Math.round((target.kcal * 0.1) / 4)),
      },
      {
        key: "fat",
        label: "Gordura",
        unit: "g",
        limit: Math.max(20, target.fat),
        extra: fatDirect,
      },
      // OMS: gordura saturada < 10% e trans < 1% das calorias do dia (9 kcal por grama).
      {
        key: "satfat",
        label: "Gordura saturada",
        unit: "g",
        limit: Math.max(10, Math.round((target.kcal * 0.1) / 9)),
        extra: fatDirect * 0.3,
      },
      {
        key: "transfat",
        label: "Gordura trans",
        unit: "g",
        limit: Math.max(1, Math.round(((target.kcal * 0.01) / 9) * 10) / 10),
        extra: fatDirect * 0.005,
      },
    ];
  return defs.map((d) => {
    const value = sum(agg[d.key]) + (d.extra ?? 0);
    const pct = d.limit > 0 ? value / d.limit : 0;
    return {
      key: d.key,
      label: d.label,
      unit: d.unit,
      value,
      limit: d.limit,
      pct,
      level: levelOf(pct),
      left: d.limit - value,
      culprits: [...agg[d.key].entries()]
        .map(([id, v]) => ({ id, name: v.name, amount: v.amount }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 3),
    };
  });
}

/** Sódio (mg), açúcar (g) e gordura saturada (g) de uma lista de alimentos, na mesma conta dos limites. */
export function foodLoad(foods: FoodLike[]) {
  const risks = evaluateRisks([{ foods }], { kcal: 2000, fat: 60 });
  const of = (key: RiskKey) => risks.find((r) => r.key === key)?.value ?? 0;
  return { sodiumMg: of("sodium"), sugarG: of("sugar"), satFatG: of("satfat") };
}

/** Alimentos do dia com aviso de perigo próprio (carne processada, bebida açucarada…). */
export function hazardsFor(entries: EntryLike[]) {
  const seen = new Map<string, { id: string; name: string; text: string }>();
  for (const e of entries)
    for (const f of e.foods) {
      const text = foodHazard[f.id];
      if (text && !seen.has(f.id))
        seen.set(f.id, { id: f.id, name: f.name.split(",")[0].split("(")[0].trim(), text });
    }
  return [...seen.values()];
}

export const levelText: Record<RiskLevel, string> = {
  ok: "Dentro da referência",
  near: "Perto da referência",
  over: "Acima da referência",
  severe: "Bem acima da referência",
};
/** Tons claros para TEXTO sobre fundo escuro (contraste mínimo 4,5:1); levelColor serve para barras e ícones. */
export const levelInk: Record<RiskLevel, string> = {
  ok: "#6ee7b7",
  near: "#fcd34d",
  over: "#fda4af",
  severe: "#ffb4b4",
};

export const levelColor: Record<RiskLevel, string> = {
  ok: "#10b981",
  near: "#f59e0b",
  over: "#f43f5e",
  severe: "#dc2626",
};

/** Por que cada excesso importa para a saúde (texto curto para alertas e relatórios). */
export const riskDanger: Record<RiskKey, string> = {
  sodium:
    "Sódio em excesso, dia após dia, eleva a pressão arterial, sobrecarrega coração e rins e causa inchaço.",
  sugar:
    "Açúcar livre em excesso eleva a glicemia, favorece ganho de peso, diabetes tipo 2 e cáries.",
  fat: "Gordura acima da meta aumenta as calorias do dia e favorece ganho de peso.",
  satfat: "Gordura saturada em excesso eleva o colesterol LDL e o risco cardiovascular.",
  transfat:
    "Gordura trans, mesmo em pouca quantidade, eleva o LDL, baixa o HDL e aumenta o risco de infarto.",
};
