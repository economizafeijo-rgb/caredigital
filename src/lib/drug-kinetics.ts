/**
 * Cinética simplificada de medicamentos e suplementos: quando começa a agir, quando atinge o pico,
 * até quando faz efeito e quando sai da corrente sanguínea.
 *
 * Modelo: absorção oral de 1ª ordem + eliminação de 1ª ordem (curva de Bateman), normalizada para
 * que o pico de uma dose seja 100%. Vários horários somam as curvas (superposição). Os parâmetros
 * (tempo até o pico, meia-vida, início e duração do efeito) são médias de bulas e da literatura
 * farmacológica para adultos saudáveis com a apresentação comum; variam com a pessoa, a
 * formulação, a comida, o fígado e os rins. É educativo e não substitui a orientação médica.
 */
export type KineticKind = "medicamento" | "suplemento";
export type Compound = {
  key: string;
  label: string;
  /** Nomes comerciais e variações que o usuário pode digitar. */
  match: RegExp;
  group: string;
  /** Tempo até a concentração máxima no sangue (horas). */
  tmaxH: number;
  /** Meia-vida de eliminação (horas). */
  halfLifeH: number;
  /** Quando o efeito costuma começar (minutos). */
  onsetMin: number;
  /** Duração habitual do efeito de uma dose (horas). */
  effectH: number;
  /**
   * "plasma": o efeito acompanha a concentração no sangue (analgésicos, por exemplo).
   * "envelope": o efeito dura mais ou menos que a concentração (omeprazol, losartana, estatinas).
   */
  effectMode: "plasma" | "envelope";
  /** Nível acumulado: dias até o estoque do corpo chegar ao patamar com uso diário. */
  stores?: { daysToSteady: number; note: string };
  note: string;
};

const c = (
  key: string,
  label: string,
  match: RegExp,
  group: string,
  tmaxH: number,
  halfLifeH: number,
  onsetMin: number,
  effectH: number,
  effectMode: "plasma" | "envelope",
  note: string,
  stores?: { daysToSteady: number; note: string },
): Compound => ({
  key,
  label,
  match,
  group,
  tmaxH,
  halfLifeH,
  onsetMin,
  effectH,
  effectMode,
  note,
  stores,
});

export const DRUGS: Compound[] = [
  c(
    "elemento_x",
    "Elemento X",
    /elemento\s*x/,
    "Elemento X",
    2,
    17.5,
    45,
    36,
    "plasma",
    "Começa a agir em cerca de 30 a 60 minutos, pico no sangue em torno de 2 horas (pode variar de 30 minutos a 6 horas) e meia-vida de cerca de 17 horas: o efeito pode durar até 36 horas e a dose some do corpo em 3 a 4 dias. A comida quase não muda a absorção. Evite combinar com nitratos e consulte antes de usar com remédios de pressão.",
  ),
  c(
    "dipirona",
    "Dipirona",
    /dipirona|novalgina|metamizol|lisador|anador/,
    "Dor e febre",
    1.5,
    3.3,
    30,
    4,
    "plasma",
    "Bula: efeito em 30 a 60 minutos, dura cerca de 4 horas. Meia-vida do metabólito ativo (MAA) ≈ 3 horas.",
  ),
  c(
    "paracetamol",
    "Paracetamol",
    /paracetamol|tylenol|acetaminofen|resfenol/,
    "Dor e febre",
    0.75,
    2.2,
    30,
    5,
    "plasma",
    "Pico em 30 a 60 minutos, meia-vida de 2 a 2,5 horas. Respeite o limite diário: excesso machuca o fígado.",
  ),
  c(
    "ibuprofeno",
    "Ibuprofeno",
    /ibuprofeno|advil|alivium|motrin|buscofem/,
    "Dor e febre",
    1.5,
    2,
    30,
    6,
    "plasma",
    "Início em 30 a 60 minutos, pico em 1 a 2 horas; ação de pelo menos 6 horas com 400 mg.",
  ),
  c(
    "aas",
    "Ácido acetilsalicílico (AAS)",
    /aas\b|aspirina|acido acetilsalicilico|ácido acetilsalicílico|somalgin/,
    "Dor e febre",
    1,
    3,
    30,
    5,
    "plasma",
    "O salicilato dura de 2 a 3 horas no sangue em dose baixa; em dose alta a eliminação fica mais lenta. O efeito antiplaquetário dura vários dias.",
  ),
  c(
    "diclofenaco",
    "Diclofenaco",
    /diclofenaco|cataflam|voltaren|flotac/,
    "Dor e inflamação",
    1.5,
    2,
    30,
    7,
    "plasma",
    "Pico em 1 a 2 horas; meia-vida curta, mas o efeito anti-inflamatório dura mais no tecido inflamado.",
  ),
  c(
    "naproxeno",
    "Naproxeno",
    /naproxeno|naprosyn|flanax/,
    "Dor e inflamação",
    2.5,
    14,
    60,
    10,
    "envelope",
    "Meia-vida longa (12 a 17 horas); efeito de 8 a 12 horas.",
  ),
  c(
    "cetoprofeno",
    "Cetoprofeno",
    /cetoprofeno|profenid/,
    "Dor e inflamação",
    1.5,
    2,
    30,
    6,
    "plasma",
    "Início em cerca de 30 minutos; ação de 6 a 8 horas.",
  ),
  c(
    "nimesulida",
    "Nimesulida",
    /nimesulida|nisulid|scaflam/,
    "Dor e inflamação",
    2.5,
    3.5,
    30,
    6,
    "plasma",
    "Pico em 2 a 3 horas; meia-vida de 2 a 5 horas.",
  ),
  c(
    "tramadol",
    "Tramadol",
    /tramadol|tramal/,
    "Dor forte",
    2,
    6,
    45,
    6,
    "plasma",
    "Início em 30 a 60 minutos; efeito de 4 a 8 horas. Só com receita.",
  ),
  c(
    "orfenadrina",
    "Orfenadrina (relaxante muscular)",
    /orfenadrina|dorflex|torsilax|miorrelax/,
    "Dor muscular",
    2,
    14,
    45,
    6,
    "envelope",
    "Associada à dipirona e à cafeína no Dorflex; o efeito dura de 4 a 6 horas.",
  ),
  c(
    "escopolamina",
    "Escopolamina (Buscopan)",
    /escopolamina|buscopan/,
    "Cólica",
    1.5,
    5,
    20,
    5,
    "envelope",
    "Pouco absorvida pelo intestino; age localmente em cerca de 15 a 30 minutos.",
  ),
  c(
    "loratadina",
    "Loratadina",
    /loratadina|claritin|loralerg/,
    "Alergia",
    1.3,
    8,
    60,
    24,
    "envelope",
    "Início em cerca de 1 hora; um comprimido por dia. O metabólito ativo dura mais de 24 horas.",
  ),
  c(
    "desloratadina",
    "Desloratadina",
    /desloratadina|desalex/,
    "Alergia",
    3,
    27,
    60,
    24,
    "envelope",
    "Meia-vida longa (cerca de 27 horas); um comprimido por dia.",
  ),
  c(
    "cetirizina",
    "Cetirizina",
    /cetirizina|zyrtec|zetalerg/,
    "Alergia",
    1,
    8,
    30,
    24,
    "envelope",
    "Início em 20 a 60 minutos; efeito de 24 horas.",
  ),
  c(
    "fexofenadina",
    "Fexofenadina",
    /fexofenadina|allegra/,
    "Alergia",
    2.5,
    14,
    60,
    24,
    "envelope",
    "Início em cerca de 1 hora; efeito de 12 a 24 horas.",
  ),
  c(
    "dexclorfeniramina",
    "Dexclorfeniramina",
    /dexclorfeniramina|polaramine/,
    "Alergia",
    2.5,
    20,
    30,
    8,
    "envelope",
    "Dá sono; efeito de 4 a 8 horas, embora a meia-vida seja longa.",
  ),
  c(
    "omeprazol",
    "Omeprazol",
    /omeprazol|losec|peprazol/,
    "Estômago",
    1.5,
    1,
    60,
    24,
    "envelope",
    "Some do sangue em poucas horas, mas bloqueia a produção de ácido por cerca de 24 horas. O efeito pleno vem em 3 a 5 dias.",
  ),
  c(
    "pantoprazol",
    "Pantoprazol",
    /pantoprazol|pantozol/,
    "Estômago",
    2.4,
    1.8,
    120,
    24,
    "envelope",
    "Efeito de cerca de 24 horas, mesmo com meia-vida curta no sangue (1 a 2 horas).",
  ),
  c(
    "esomeprazol",
    "Esomeprazol",
    /esomeprazol|nexium/,
    "Estômago",
    1.5,
    1.3,
    60,
    24,
    "envelope",
    "Efeito de cerca de 24 horas.",
  ),
  c(
    "lansoprazol",
    "Lansoprazol",
    /lansoprazol|lanzol/,
    "Estômago",
    1.7,
    1.5,
    60,
    24,
    "envelope",
    "Efeito de cerca de 24 horas.",
  ),
  c(
    "domperidona",
    "Domperidona",
    /domperidona|motilium/,
    "Estômago",
    1,
    7.5,
    30,
    8,
    "envelope",
    "Início em cerca de 30 minutos; tomar antes das refeições.",
  ),
  c(
    "metoclopramida",
    "Metoclopramida",
    /metoclopramida|plasil/,
    "Náusea",
    1.5,
    5.5,
    30,
    6,
    "plasma",
    "Início em 30 a 60 minutos; efeito de 4 a 6 horas.",
  ),
  c(
    "ondansetrona",
    "Ondansetrona",
    /ondansetrona|zofran/,
    "Náusea",
    1.5,
    3.5,
    30,
    8,
    "plasma",
    "Início em cerca de 30 minutos; efeito de 8 a 12 horas.",
  ),
  c(
    "losartana",
    "Losartana",
    /losartana|cozaar|aradois/,
    "Pressão",
    3,
    6,
    120,
    24,
    "envelope",
    "O metabólito ativo dura cerca de 6 a 9 horas, mas a pressão fica controlada por 24 horas. O efeito pleno vem em 3 a 6 semanas.",
  ),
  c(
    "enalapril",
    "Enalapril",
    /enalapril|renitec/,
    "Pressão",
    4,
    11,
    60,
    24,
    "envelope",
    "Efeito de 12 a 24 horas; o pico do efeito vem em 4 a 6 horas.",
  ),
  c(
    "captopril",
    "Captopril",
    /captopril|capoten/,
    "Pressão",
    1,
    2,
    30,
    8,
    "envelope",
    "Início em 15 a 30 minutos; efeito de 6 a 12 horas, por isso 2 a 3 doses por dia.",
  ),
  c(
    "anlodipino",
    "Anlodipino",
    /anlodipino|amlodipino|norvasc/,
    "Pressão",
    8,
    40,
    120,
    24,
    "envelope",
    "Meia-vida muito longa (30 a 50 horas); uma vez por dia, com nível estável em 7 a 8 dias.",
    { daysToSteady: 8, note: "Chega ao nível estável em cerca de 7 a 8 dias de uso diário." },
  ),
  c(
    "atenolol",
    "Atenolol",
    /atenolol|angipress/,
    "Pressão e coração",
    3,
    6.5,
    120,
    24,
    "envelope",
    "Efeito de 24 horas com uma dose ao dia.",
  ),
  c(
    "propranolol",
    "Propranolol",
    /propranolol|inderal/,
    "Pressão e coração",
    2,
    4,
    60,
    10,
    "envelope",
    "Efeito de 6 a 12 horas na forma comum.",
  ),
  c(
    "metoprolol",
    "Metoprolol",
    /metoprolol|seloken/,
    "Pressão e coração",
    2,
    4,
    60,
    12,
    "envelope",
    "Efeito de 12 horas na forma comum.",
  ),
  c(
    "hidroclorotiazida",
    "Hidroclorotiazida",
    /hidroclorotiazida|clorana/,
    "Pressão",
    2,
    10,
    120,
    12,
    "envelope",
    "Aumenta a urina por 6 a 12 horas; tome de manhã.",
  ),
  c(
    "furosemida",
    "Furosemida",
    /furosemida|lasix/,
    "Diurético",
    1.5,
    1.5,
    30,
    6,
    "plasma",
    "Início em 30 a 60 minutos; efeito diurético de 6 horas.",
  ),
  c(
    "sinvastatina",
    "Sinvastatina",
    /sinvastatina|zocor/,
    "Colesterol",
    2,
    3,
    240,
    24,
    "envelope",
    "Tomada à noite, pois o fígado produz mais colesterol de madrugada. O efeito pleno vem em 4 a 6 semanas.",
  ),
  c(
    "atorvastatina",
    "Atorvastatina",
    /atorvastatina|lipitor/,
    "Colesterol",
    2,
    14,
    240,
    24,
    "envelope",
    "Pode ser tomada a qualquer hora; efeito pleno em 2 a 4 semanas.",
  ),
  c(
    "metformina",
    "Metformina",
    /metformina|glifage|glucoformin/,
    "Diabetes",
    2.5,
    6,
    120,
    10,
    "envelope",
    "Libera em 2 a 3 horas; efeito de 8 a 12 horas na forma comum. Tomar com as refeições.",
  ),
  c(
    "glibenclamida",
    "Glibenclamida",
    /glibenclamida|daonil/,
    "Diabetes",
    3,
    10,
    60,
    18,
    "envelope",
    "Efeito de até 18 horas; risco de hipoglicemia se pular refeição.",
  ),
  c(
    "glimepirida",
    "Glimepirida",
    /glimepirida|amaryl/,
    "Diabetes",
    3,
    7,
    60,
    24,
    "envelope",
    "Uma vez ao dia, com o café da manhã.",
  ),
  c(
    "amoxicilina",
    "Amoxicilina",
    /amoxicilina|amoxil|novocilin/,
    "Antibiótico",
    1.5,
    1.2,
    60,
    8,
    "plasma",
    "Pico em 1 a 2 horas; repetir a cada 8 horas para manter nível eficaz. Termine o tratamento.",
  ),
  c(
    "azitromicina",
    "Azitromicina",
    /azitromicina|zitromax|astro/,
    "Antibiótico",
    2.5,
    68,
    120,
    24,
    "envelope",
    "Fica nos tecidos por dias (meia-vida ≈ 68 horas); por isso o tratamento é de 3 a 5 dias.",
    { daysToSteady: 4, note: "Acumula nos tecidos e continua agindo por dias após a última dose." },
  ),
  c(
    "cefalexina",
    "Cefalexina",
    /cefalexina|keflex/,
    "Antibiótico",
    1,
    1,
    60,
    6,
    "plasma",
    "Pico em cerca de 1 hora; repetir a cada 6 horas.",
  ),
  c(
    "ciprofloxacino",
    "Ciprofloxacino",
    /ciprofloxacino|cipro\b|ciproflox/,
    "Antibiótico",
    1.5,
    4,
    60,
    12,
    "plasma",
    "Pico em 1 a 2 horas; repetir a cada 12 horas.",
  ),
  c(
    "prednisona",
    "Prednisona / prednisolona",
    /prednisona|prednisolona|meticorten|predsim/,
    "Corticoide",
    2,
    3.5,
    60,
    24,
    "envelope",
    "A meia-vida no sangue é curta, mas o efeito biológico dura de 12 a 36 horas.",
  ),
  c(
    "dexametasona",
    "Dexametasona",
    /dexametasona|decadron/,
    "Corticoide",
    2,
    4,
    60,
    36,
    "envelope",
    "Efeito biológico de 36 a 72 horas.",
  ),
  c(
    "levotiroxina",
    "Levotiroxina",
    /levotiroxina|puran|euthyrox|synthroid/,
    "Tireoide",
    3,
    168,
    0,
    24,
    "envelope",
    "Meia-vida de cerca de 7 dias; o nível estável vem em 6 a 8 semanas. Tomar em jejum.",
    { daysToSteady: 42, note: "O nível estável leva de 6 a 8 semanas." },
  ),
  c(
    "sertralina",
    "Sertralina",
    /sertralina|zoloft|tolrest/,
    "Saúde mental",
    6,
    26,
    0,
    24,
    "envelope",
    "Efeito pleno em 2 a 6 semanas.",
    {
      daysToSteady: 7,
      note: "Nível estável em cerca de 1 semana; o efeito sobre o humor leva semanas.",
    },
  ),
  c(
    "escitalopram",
    "Escitalopram",
    /escitalopram|lexapro|reconter/,
    "Saúde mental",
    4,
    30,
    0,
    24,
    "envelope",
    "Efeito pleno em 2 a 4 semanas.",
    {
      daysToSteady: 7,
      note: "Nível estável em cerca de 1 semana; o efeito sobre o humor leva semanas.",
    },
  ),
  c(
    "fluoxetina",
    "Fluoxetina",
    /fluoxetina|prozac|daforin/,
    "Saúde mental",
    6,
    72,
    0,
    24,
    "envelope",
    "Meia-vida longa (1 a 4 dias); efeito pleno em 4 a 6 semanas.",
    { daysToSteady: 28, note: "Nível estável em 3 a 4 semanas." },
  ),
  c(
    "clonazepam",
    "Clonazepam",
    /clonazepam|rivotril/,
    "Saúde mental",
    2,
    35,
    30,
    10,
    "envelope",
    "Início em 30 a 60 minutos; meia-vida longa (30 a 40 horas). Só com receita.",
  ),
  c(
    "alprazolam",
    "Alprazolam",
    /alprazolam|frontal|apraz/,
    "Saúde mental",
    1.5,
    11,
    30,
    6,
    "envelope",
    "Início em 30 a 60 minutos; efeito de 4 a 6 horas. Só com receita.",
  ),
  c(
    "zolpidem",
    "Zolpidem",
    /zolpidem|stilnox/,
    "Sono",
    1.5,
    2.5,
    30,
    6,
    "plasma",
    "Início em 15 a 30 minutos; tome só na hora de dormir.",
  ),
  c(
    "cafeina",
    "Cafeína",
    /cafe[ií]na|cafeína/,
    "Estimulante",
    0.75,
    5,
    15,
    5,
    "plasma",
    "Início em 15 a 30 minutos; meia-vida de 3 a 7 horas, por isso atrapalha o sono se tomada à tarde.",
  ),
];

export const SUPPLEMENTS: Compound[] = [
  c(
    "vitamina_d",
    "Vitamina D (colecalciferol)",
    /vitamina d|vit d|colecalciferol|d3\b|addera/,
    "Vitaminas",
    12,
    360,
    0,
    24,
    "envelope",
    "É lipossolúvel e fica estocada na gordura; a forma medida no exame (25-OH) tem meia-vida de cerca de 15 dias. Tomar com uma refeição que tenha gordura.",
    {
      daysToSteady: 60,
      note: "O nível no sangue sobe aos poucos e estabiliza em cerca de 8 semanas de uso diário.",
    },
  ),
  c(
    "vitamina_c",
    "Vitamina C",
    /vitamina c|vit c|[aá]cido asc[oó]rbico|redoxon|cebion/,
    "Vitaminas",
    3,
    3,
    30,
    8,
    "plasma",
    "Hidrossolúvel: o excesso sai pela urina em poucas horas. Doses acima de 200 mg por vez são pouco absorvidas.",
  ),
  c(
    "vitamina_b12",
    "Vitamina B12",
    /vitamina b12|b12|cobalamina|metilcobalamina/,
    "Vitaminas",
    8,
    144,
    0,
    24,
    "envelope",
    "Absorvida em 8 a 12 horas; o fígado guarda reservas por meses.",
    { daysToSteady: 30, note: "As reservas sobem em semanas de uso diário e duram meses." },
  ),
  c(
    "complexo_b",
    "Complexo B",
    /complexo b|vitamina b|b-?complex|neurobion|benerva/,
    "Vitaminas",
    2,
    4,
    30,
    12,
    "plasma",
    "Vitaminas do complexo B são hidrossolúveis e o excesso sai na urina em horas; por isso o uso é diário.",
  ),
  c(
    "acido_folico",
    "Ácido fólico (vitamina B9)",
    /[aá]cido f[oó]lico|folato|vitamina b9|folico/,
    "Vitaminas",
    1,
    4,
    30,
    24,
    "envelope",
    "Absorvido em 1 hora; o efeito sobre as células do sangue leva semanas de uso diário.",
    { daysToSteady: 28, note: "O folato dentro das hemácias sobe ao longo de 4 a 8 semanas." },
  ),
  c(
    "vitamina_e",
    "Vitamina E",
    /vitamina e|tocoferol/,
    "Vitaminas",
    6,
    48,
    0,
    24,
    "envelope",
    "Lipossolúvel; absorção lenta e precisa de gordura na refeição.",
  ),
  c(
    "vitamina_k2",
    "Vitamina K2 (MK-7)",
    /vitamina k|k2|mk-?7|menaquinona/,
    "Vitaminas",
    6,
    68,
    0,
    24,
    "envelope",
    "A forma MK-7 dura cerca de 3 dias no sangue; lipossolúvel.",
    { daysToSteady: 14, note: "Nível estável em 2 semanas de uso diário." },
  ),
  c(
    "ferro",
    "Ferro",
    /ferro|sulfato ferroso|noripurum|ferrous|ferro quelato/,
    "Minerais",
    3,
    5,
    120,
    12,
    "envelope",
    "O ferro do sangue sobe em 2 a 4 horas, mas o estoque (ferritina) só melhora em 2 a 3 meses. Absorve melhor em jejum e com vitamina C.",
    {
      daysToSteady: 60,
      note: "A hemoglobina sobe em 2 a 4 semanas e os estoques (ferritina) em 2 a 3 meses.",
    },
  ),
  c(
    "zinco",
    "Zinco",
    /zinco|zinc/,
    "Minerais",
    2.5,
    4,
    60,
    12,
    "envelope",
    "Pico em 2 a 3 horas; absorve melhor longe de café, leite e fibras.",
  ),
  c(
    "magnesio",
    "Magnésio",
    /magn[eé]sio|magnesium|dimalato|glicinato/,
    "Minerais",
    4,
    12,
    120,
    12,
    "envelope",
    "Pico em 2 a 6 horas conforme o sal (glicinato e citrato absorvem melhor); o excesso sai pelo rim.",
  ),
  c(
    "calcio",
    "Cálcio",
    /c[aá]lcio|calcium/,
    "Minerais",
    3,
    5,
    60,
    8,
    "envelope",
    "Absorve melhor em doses de até 500 mg por vez e com vitamina D.",
  ),
  c(
    "omega3",
    "Ômega-3 (EPA/DHA)",
    /[oô]mega.?3|[oó]leo de peixe|fish oil|epa|dha/,
    "Gorduras",
    6,
    96,
    0,
    24,
    "envelope",
    "Absorvido com gordura em 5 a 8 horas; o efeito sobre os triglicerídeos leva semanas.",
    { daysToSteady: 56, note: "O índice de ômega-3 nas hemácias estabiliza em 8 a 12 semanas." },
  ),
  c(
    "creatina",
    "Creatina",
    /creatina|creatine/,
    "Esporte",
    1.5,
    3,
    0,
    24,
    "envelope",
    "Pico no sangue em 1 a 2 horas; o efeito vem da saturação do músculo, que leva de 3 a 4 semanas com 3 a 5 g por dia.",
    {
      daysToSteady: 28,
      note: "O músculo satura em cerca de 4 semanas com 3 a 5 g por dia (ou 1 semana com dose de ataque).",
    },
  ),
  c(
    "whey",
    "Whey protein / proteína",
    /whey|prote[ií]na|albumina|isolado/,
    "Esporte",
    1.5,
    2,
    15,
    4,
    "plasma",
    "Os aminoácidos chegam ao pico em 60 a 90 minutos e voltam ao nível basal em 3 a 4 horas.",
  ),
  c(
    "bcaa",
    "BCAA / aminoácidos",
    /bcaa|aminoácido|aminoacido|leucina|glutamina/,
    "Esporte",
    0.75,
    1.5,
    15,
    3,
    "plasma",
    "Absorvem rápido, com pico em 30 a 60 minutos.",
  ),
  c(
    "colageno",
    "Colágeno hidrolisado",
    /col[aá]geno/,
    "Pele e articulações",
    1.5,
    3,
    30,
    6,
    "plasma",
    "Os peptídeos chegam ao sangue em 1 a 2 horas; o benefício sobre pele e articulações aparece depois de 8 a 12 semanas de uso diário.",
    {
      daysToSteady: 56,
      note: "Os efeitos sobre pele e articulações aparecem entre 8 e 12 semanas.",
    },
  ),
  c(
    "melatonina",
    "Melatonina",
    /melatonina|melatonin/,
    "Sono",
    0.75,
    0.75,
    30,
    5,
    "plasma",
    "Início em 30 minutos; meia-vida de cerca de 45 minutos. Tomar 30 a 60 minutos antes de dormir.",
  ),
  c(
    "coq10",
    "Coenzima Q10",
    /coenzima q10|q10|coq10|ubiquinol/,
    "Antioxidantes",
    6,
    33,
    0,
    24,
    "envelope",
    "Lipossolúvel, absorção lenta; nível estável em 1 a 2 semanas.",
    { daysToSteady: 14, note: "Nível estável em 1 a 2 semanas de uso diário." },
  ),
  c(
    "curcuma",
    "Cúrcuma (curcumina)",
    /c[uú]rcuma|curcumina|turmeric/,
    "Antioxidantes",
    1.5,
    6,
    30,
    8,
    "plasma",
    "Baixa absorção sozinha; com pimenta-preta (piperina) ou gordura a absorção aumenta bastante.",
  ),
  c(
    "probiotico",
    "Probiótico",
    /probi[oó]tico|lactobacilo|bifidobact|floratil/,
    "Intestino",
    4,
    72,
    0,
    24,
    "envelope",
    "Passa pelo intestino em 1 a 3 dias; os benefícios exigem uso diário contínuo.",
    { daysToSteady: 7, note: "Colonização transitória: some em cerca de 1 semana após parar." },
  ),
  c(
    "multivitaminico",
    "Multivitamínico",
    /multivitam[ií]nico|centrum|polivitam[ií]nico|poli vitam/,
    "Vitaminas",
    3,
    6,
    60,
    12,
    "envelope",
    "Mistura de vitaminas e minerais; cada nutriente tem seu próprio tempo (hidrossolúveis saem em horas, lipossolúveis ficam dias).",
  ),
];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Encontra o composto pelo nome digitado (aceita nome comercial e variações). */
export function findCompound(name: string, kind: KineticKind): Compound | null {
  const list = kind === "medicamento" ? DRUGS : SUPPLEMENTS;
  const text = norm(name);
  return list.find((x) => x.match.test(text) || x.match.test(name.toLowerCase())) ?? null;
}

/** Constante de absorção ka (1/h) para que o pico caia em tmax, dada a eliminação ke (1/h). */
export function absorptionRate(tmaxH: number, halfLifeH: number): number {
  const ke = Math.LN2 / halfLifeH;
  const f = (ka: number) => Math.log(ka / ke) / (ka - ke) - tmaxH;
  let lo = ke * 1.0005;
  let hi = 400;
  // f decresce com ka: se mesmo no limite inferior o pico já é mais cedo, devolve o mínimo.
  if (f(lo) <= 0) return lo;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

type Shape = { ka: number; ke: number; peak: number };
function shapeOf(x: Compound): Shape {
  const ke = Math.LN2 / x.halfLifeH;
  const ka = absorptionRate(x.tmaxH, x.halfLifeH);
  const tp = Math.log(ka / ke) / (ka - ke);
  const peak = Math.exp(-ke * tp) - Math.exp(-ka * tp);
  return { ka, ke, peak };
}

/** Concentração relativa (pico de uma dose = 1) de uma dose tomada há `hours` horas. */
export function singleDose(x: Compound, hours: number): number {
  if (hours <= 0) return 0;
  const { ka, ke, peak } = shapeOf(x);
  return (Math.exp(-ke * hours) - Math.exp(-ka * hours)) / peak;
}

const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** Efeito relativo (0 a 1) de uma dose tomada há `hours` horas. */
export function singleEffect(x: Compound, hours: number): number {
  if (hours <= 0) return 0;
  if (x.effectMode === "plasma") {
    const th = 0.2;
    return Math.min(1, Math.max(0, (singleDose(x, hours) - th) / (1 - th)));
  }
  const onset = x.onsetMin / 60;
  const peakAt = Math.max(x.tmaxH, onset * 1.6, 0.25);
  if (hours < onset) return 0;
  if (hours < peakAt) return smooth((hours - onset) / Math.max(0.05, peakAt - onset));
  const hold = Math.max(peakAt, x.effectH * 0.55);
  if (hours <= hold) return 1;
  if (hours >= x.effectH) return 0;
  return 1 - smooth((hours - hold) / (x.effectH - hold));
}

export type DosePoint = { at: number; projected?: boolean };

/** Soma as curvas de todas as doses (nível pode passar de 100% se as doses se acumulam). */
export function levelAt(x: Compound, doses: DosePoint[], at: number) {
  let conc = 0;
  let effect = 0;
  for (const d of doses) {
    const h = (at - d.at) / 3_600_000;
    conc += singleDose(x, h);
    effect = Math.max(effect, singleEffect(x, h));
  }
  return { conc, effect };
}

export type Milestones = {
  onsetH: number;
  peakH: number;
  effectEndH: number;
  clearH: number;
};

/** Marcos de uma dose: início, pico, fim do efeito e saída do sangue (abaixo de 5% do pico). */
export function milestones(x: Compound): Milestones {
  const peakH = x.tmaxH;
  let clearH = peakH;
  for (let h = peakH; h < 24 * 60; h += 0.1) {
    clearH = h;
    if (singleDose(x, h) < 0.05) break;
  }
  return { onsetH: x.onsetMin / 60, peakH, effectEndH: x.effectH, clearH };
}

/** O gráfico em horas serve quando tudo se resolve em até ~36 h; senão usa dias. */
export const isSlow = (x: Compound) => Boolean(x.stores) || milestones(x).clearH > 96;

export type Stage = {
  key: string;
  label: string;
  tone: "idle" | "rise" | "peak" | "fall" | "done";
};

/** Em que fase da última dose o corpo está agora. */
export function stageOf(x: Compound, doses: DosePoint[], now: number): Stage {
  const past = doses.filter((d) => !d.projected && d.at <= now);
  if (!past.length) return { key: "nenhuma", label: "Sem dose registrada", tone: "idle" };
  const last = Math.max(...past.map((d) => d.at));
  const h = (now - last) / 3_600_000;
  const m = milestones(x);
  if (h < m.onsetH)
    return { key: "absorvendo", label: "Sendo absorvido, ainda sem efeito", tone: "rise" };
  if (h < Math.max(m.peakH, m.onsetH + 0.1))
    return { key: "subindo", label: "Começando a agir", tone: "rise" };
  if (h < Math.max(m.peakH * 1.6, m.peakH + 0.5))
    return { key: "pico", label: "No pico", tone: "peak" };
  if (h < m.effectEndH) return { key: "efeito", label: "Fazendo efeito", tone: "peak" };
  if (h < m.clearH)
    return { key: "saindo", label: "Efeito acabou; ainda saindo do sangue", tone: "fall" };
  return { key: "eliminado", label: "Já saiu da corrente sanguínea", tone: "done" };
}

export type CurvePoint = { t: number; conc: number; effect: number };

/** Curva entre `from` e `to` (epoch ms) com `steps` pontos. */
export function curve(
  x: Compound,
  doses: DosePoint[],
  from: number,
  to: number,
  steps = 240,
): CurvePoint[] {
  const out: CurvePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    out.push({ t, ...levelAt(x, doses, t) });
  }
  return out;
}

/**
 * Simulação de uso diário (para quem acumula no corpo): uma dose por dia por `days` dias. O nível
 * é relativo ao patamar estável. Usa a escala de dias de `stores.daysToSteady`.
 */
export function dailyBuildUp(x: Compound, days: number, stepsPerDay = 8) {
  const halfDays = Math.max(0.2, x.halfLifeH / 24);
  const ke = Math.LN2 / halfDays;
  // Patamar estável de doses diárias: 1 / (1 - e^{-ke}) em unidade da dose (amplitude média).
  const steady = 1 / (1 - Math.exp(-ke));
  const out: Array<{ day: number; level: number }> = [];
  for (let i = 0; i <= days * stepsPerDay; i++) {
    const day = i / stepsPerDay;
    let level = 0;
    for (let k = 0; k <= Math.floor(day); k++) level += Math.exp(-ke * (day - k));
    out.push({ day, level: level / steady });
  }
  return out;
}

export const fmtDuration = (hours: number) => {
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 36) {
    const total = Math.round(hours * 60);
    const h = Math.floor(total / 60);
    const m = total % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  return `${Math.round(hours / 24)} dias`;
};
