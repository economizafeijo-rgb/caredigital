/**
 * Limites personalizados de cafeína e lactose a partir do perfil (idade, peso, sexo e condições).
 * Fontes: EFSA (2015), FDA, Health Canada, AACAP/Mayo Clinic, ACOG, NIDDK e revisão sistemática
 * sobre lactose (Annals of Internal Medicine, 2010). Educativo, não substitui orientação médica.
 */
export type LimitProfile = {
  birth_date: string | null;
  sex: string | null;
  weight_kg: number | null;
  height_cm: number | null;
  health_conditions: string[] | null;
};
export type Limits = {
  /** Perfil com idade, sexo e peso preenchidos. */
  complete: boolean;
  age: number | null;
  caffeineDayMg: number;
  caffeineDoseMg: number;
  /** Horas antes de dormir sem cafeína. */
  caffeineCutoffH: number;
  caffeineReasons: string[];
  caffeineHalfLifeH: number;
  caffeineHalfLifeNote: string;
  lactoseIntolerant: boolean;
  lactoseDayG: number | null;
  lactoseMealG: number | null;
  lactoseReasons: string[];
};
export const LACTOSE_CONDITION = "Intolerância à lactose";
export const CELIAC_CONDITION = "Doença celíaca";
/** O cadastro grava as condições em minúsculas; a comparação não depende disso. */
export function conditionSet(list: string[] | null | undefined) {
  const low = new Set((list ?? []).map((c) => c.toLowerCase()));
  return { has: (c: string) => low.has(c.toLowerCase()) };
}

export const ageFromBirth = (iso: string | null): number | null => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const b = new Date(iso.slice(0, 10) + "T12:00:00Z");
  const n = new Date();
  let a = n.getUTCFullYear() - b.getUTCFullYear();
  if (
    n.getUTCMonth() < b.getUTCMonth() ||
    (n.getUTCMonth() === b.getUTCMonth() && n.getUTCDate() < b.getUTCDate())
  )
    a--;
  return a >= 0 && a < 120 ? a : null;
};

/**
 * Meia-vida da cafeína pelo perfil. Adulto saudável: ~5 h (varia de 1,5 a 9,5 h; NCBI/IOM).
 * Fumar acelera a eliminação (CYP1A2 induzido): ~30% mais rápida. Anticoncepcional com estrogênio:
 * 7,9 h contra 5,4 h (Abernethy, Eur J Clin Pharmacol 1985), ~1,5×. Gestação: a eliminação fica bem
 * mais lenta, sobretudo no fim (usamos 10 h; na amamentação volta ao normal). Doença no fígado:
 * eliminação muito lenta (usamos 12 h). Acima de 65 anos: um pouco mais lenta (~1,2×).
 */
export function caffeineHalfLife(has: { has: (c: string) => boolean }, age: number | null) {
  let h = 5;
  const why: string[] = [];
  if (has.has("Doença no fígado")) {
    h = 12;
    why.push("doença no fígado");
  } else if (has.has("Gestante ou amamentando")) {
    h = 10;
    why.push("gestação (na amamentação a eliminação volta ao normal)");
  }
  if (has.has("Anticoncepcional hormonal")) {
    h *= 1.5;
    why.push("anticoncepcional hormonal");
  }
  if (has.has("Fumante")) {
    h *= 0.7;
    why.push("fumante");
  }
  if (age !== null && age >= 65) {
    h *= 1.2;
    why.push("acima de 65 anos");
  }
  h = Math.round(Math.min(18, Math.max(2.5, h)) * 10) / 10;
  return {
    h,
    note: why.length
      ? `Meia-vida estimada de ${h.toLocaleString("pt-BR")} h pelo seu perfil (${why.join(", ")}).`
      : "Meia-vida média de 5 h (adulto saudável). Fumo, anticoncepcional, gestação e fígado mudam esse tempo: marque em Meu perfil.",
  };
}

export function computeLimits(p: LimitProfile | null): Limits {
  const age = ageFromBirth(p?.birth_date ?? null);
  const kg = p?.weight_kg && p.weight_kg > 0 ? Number(p.weight_kg) : null;
  const has = conditionSet(p?.health_conditions);
  const complete = !!(p && age !== null && p.sex && kg);
  const why: string[] = [];
  let day = 400;
  const cap = (mg: number, reason: string) => {
    if (mg < day) day = mg;
    why.push(reason);
  };
  if (!complete)
    why.push(
      "Limite provisório de adulto saudável (400 mg). Complete seu perfil para personalizar.",
    );
  else if (age! >= 18) why.push("Adulto saudável: até 400 mg por dia (EFSA, FDA).");
  if (age !== null && age < 12)
    cap(
      Math.max(0, Math.min(85, Math.round(2.5 * (kg ?? 30)))),
      "Crianças: cerca de 2,5 mg por kg, no máximo 85 mg (Health Canada). O ideal é evitar.",
    );
  else if (age !== null && age < 18)
    cap(
      Math.min(100, Math.round(2.5 * (kg ?? 40))),
      "Adolescentes: até 100 mg por dia, ou 2,5 mg por kg (AACAP, Health Canada).",
    );
  if (has.has("Gestante ou amamentando"))
    cap(200, "Gestação ou amamentação: até 200 mg por dia (EFSA, ACOG).");
  if (has.has("Hipertensão"))
    cap(300, "Hipertensão: a cafeína pode elevar a pressão; limite prudente de 300 mg.");
  if (has.has("Gastrite"))
    cap(300, "Gastrite: café e outras fontes irritam o estômago; limite prudente de 300 mg.");
  if (has.has("Doença renal")) why.push("Doença renal: confirme seu limite com o médico.");
  if (has.has("Diabetes"))
    why.push("Diabetes: a cafeína pode alterar a glicemia; observe suas medições.");
  if (has.has("Tireoide"))
    why.push("Tireoide: cafeína pode agravar palpitações; observe sintomas.");
  if (age !== null && age >= 65)
    why.push("Acima de 65 anos a eliminação é mais lenta: prefira doses menores à tarde.");
  const dose = Math.max(0, Math.min(200, Math.round(day / 2)));
  const hl = caffeineHalfLife(has, age);
  const intolerant = has.has(LACTOSE_CONDITION);
  return {
    complete,
    age,
    caffeineDayMg: day,
    caffeineDoseMg: dose,
    caffeineCutoffH: has.has("Gestante ou amamentando") || day <= 200 ? 8 : 6,
    caffeineReasons: why,
    caffeineHalfLifeH: hl.h,
    caffeineHalfLifeNote: hl.note,
    lactoseIntolerant: intolerant,
    lactoseDayG: intolerant ? 18 : null,
    lactoseMealG: intolerant ? 12 : null,
    lactoseReasons: intolerant
      ? [
          "Intolerância informada: até 12 g por refeição (cerca de 1 copo de leite) e 18 g por dia, em doses fracionadas.",
          "Com registros de sintomas, o limite por refeição pode baixar para o que o seu corpo tolera.",
        ]
      : [
          "Sem intolerância informada: acompanhamento opcional. Marque “Intolerância à lactose” em Meu perfil para ativar os limites.",
        ],
  };
}
