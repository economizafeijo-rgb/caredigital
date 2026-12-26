/**
 * Guia alimentar por objetivo ou condição. Conteúdo educativo: não substitui consulta,
 * diagnóstico ou plano alimentar individual. Os alimentos apontam para o catálogo NextVita,
 * então os valores nutricionais são os mesmos da calculadora e do diário.
 */
import { conditionSet } from "./health-limits";
import { ingredientById } from "./nutrition-catalog";

export type GuideKey =
  | "emagrecimento"
  | "massa"
  | "gastrite"
  | "diabetes"
  | "glicemia"
  | "pressao"
  | "colesterol"
  | "intestino"
  | "lactose";

export type Verdict = "prefer" | "moderate" | "avoid";
export const verdictLabels: Record<Verdict, string> = {
  prefer: "Priorize",
  moderate: "Com moderação",
  avoid: "Evite",
};
export const verdictColors: Record<Verdict, string> = {
  prefer: "#10b981",
  moderate: "#f59e0b",
  avoid: "#f43f5e",
};

/** Meta do dia medida a partir do que foi registrado no diário. */
export type GoalMetric = "kcal" | "protein" | "fiber" | "sodium" | "sugar" | "meals";
export type DailyGoal = { metric: GoalMetric; kind: "min" | "max"; label: string; value?: number };

export type GuideFood = { id: string; why: string };
export type GuideMeal = { time: string; name: string; items: [string, number][] };

export type DietGuide = {
  key: GuideKey;
  name: string;
  short: string;
  color: string;
  headline: string;
  principles: string[];
  foods: Record<Verdict, GuideFood[]>;
  /** Outros ids do catálogo que entram na leitura do diário ("pizza*" vale para o prefixo). */
  match: Partial<Record<Verdict, string[]>>;
  day: GuideMeal[];
  goals: DailyGoal[];
  alert: string;
  source: { label: string; url: string };
};

const guiaMS = {
  label: "Guia Alimentar para a População Brasileira (Ministério da Saúde)",
  url: "https://www.gov.br/saude/pt-br/assuntos/saude-brasil/publicacoes-para-promocao-a-saude/guia_alimentar_populacao_brasileira_2ed.pdf",
};
const sbd = {
  label: "Diretrizes da Sociedade Brasileira de Diabetes",
  url: "https://diretriz.diabetes.org.br/",
};
const sbc = { label: "Sociedade Brasileira de Cardiologia", url: "https://www.portal.cardiol.br/" };
const fbg = { label: "Federação Brasileira de Gastroenterologia", url: "https://fbg.org.br/" };

const f = (id: string, why: string): GuideFood => ({ id, why });

const FRITOS = [
  "batata_frita",
  "mandioca_frita",
  "pastel",
  "coxinha*",
  "salgadinho*",
  "frango_frito*",
  "bife_frito_oleo",
  "peixe_frito*",
  "quibe_carne_frito",
  "pato_frito",
  "banana_frita*",
  "banana_verde_frita",
  "batata_doce_frita",
];
const ACUCARADOS = [
  "refrigerante",
  "refrigerante_laranja",
  "coca_cola",
  "guarana_antarctica",
  "guarana_regional",
  "fanta*",
  "suco_artificial_laranja",
  "suco_caixinha",
  "bolo*",
  "biscoito_doce",
  "biscoito_recheado",
  "sorvete",
  "barra_chocolate",
  "chocolate_leite",
  "brigadeiro",
  "pave_biscoito",
  "panetone",
  "chocotone",
  "mel",
  "leite_condensado",
  "doce*",
  "goiabada",
  "rapadura*",
  "acucar*",
  "pe_moleque",
  "acai_acucar",
  "caldo_cana",
  "achocolatado",
];
const EMBUTIDOS = [
  "linguica",
  "calabresa",
  "salsicha",
  "presunto",
  "molho_salsicha",
  "cachorro_quente",
  "pao_molho_salsicha",
  "conserva_carne",
];
const ALCOOL = ["cerveja*", "vinho*", "espumante"];
const VERDURAS = [
  "alface",
  "couve",
  "brocolis",
  "rucula",
  "agriao",
  "espinafre",
  "taioba",
  "chicoria",
  "acelga",
  "repolho",
  "couve_flor",
  "tomate",
  "pepino",
  "cenoura_crua",
  "cenoura",
  "abobrinha",
  "chuchu",
  "vagem",
  "beterraba",
  "quiabo",
  "maxixe",
  "jilo",
  "berinjela",
  "abobora",
];

export const dietGuides: DietGuide[] = [
  {
    key: "emagrecimento",
    name: "Emagrecimento",
    short: "Perder peso",
    color: "#10b981",
    headline: "Mais volume e saciedade, menos calorias escondidas.",
    principles: [
      "Metade do prato de verduras e legumes no almoço e no jantar.",
      "Uma fonte de proteína em todas as refeições segura a fome.",
      "Bebidas com açúcar e álcool somam calorias sem saciar.",
      "Perda gradual se sustenta; dietas muito restritas costumam falhar.",
    ],
    foods: {
      prefer: [
        f("frango_grelhado", "Proteína magra que sacia"),
        f("ovo", "Proteína prática e barata"),
        f("tilapia", "Peixe com pouca gordura"),
        f("brocolis", "Muito volume, poucas calorias"),
        f("alface", "Comece a refeição por ela"),
        f("feijao", "Fibra e proteína vegetal"),
        f("melancia", "Doce com muita água"),
        f("abobrinha", "Aumenta o prato sem pesar"),
      ],
      moderate: [
        f("arroz", "Porção do tamanho do punho"),
        f("macaxeira", "Prefira cozida"),
        f("tapioca", "Pouca fibra: combine com ovo"),
        f("castanha_para", "Nutritiva e calórica: 2 unidades"),
        f("azeite", "1 colher já tem cerca de 90 kcal"),
      ],
      avoid: [
        f("refrigerante", "Açúcar líquido não sacia"),
        f("batata_frita", "Fritura concentra calorias"),
        f("biscoito_recheado", "Ultraprocessado"),
        f("pizza_calabresa", "Gordura e sódio altos"),
        f("cerveja", "Calorias vazias"),
      ],
    },
    match: {
      prefer: [
        ...VERDURAS,
        "frango",
        "frango_cozido",
        "peixe",
        "pirarucu",
        "tambaqui",
        "maca",
        "pera",
        "mamão",
        "laranja",
        "goiaba",
        "morango",
        "lentilha",
        "feijao_preto",
      ],
      avoid: [...FRITOS, ...ACUCARADOS, ...ALCOOL],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["ovo", 100],
          ["mamão", 150],
          ["aveia", 20],
        ],
      },
      {
        time: "12:00",
        name: "Almoço",
        items: [
          ["frango_grelhado", 120],
          ["arroz_integral", 100],
          ["feijao", 90],
          ["alface", 60],
          ["tomate", 80],
        ],
      },
      {
        time: "16:00",
        name: "Lanche",
        items: [
          ["iogurte", 170],
          ["maca", 130],
        ],
      },
      {
        time: "19:30",
        name: "Jantar",
        items: [
          ["tilapia", 120],
          ["brocolis", 120],
          ["abobora", 100],
        ],
      },
    ],
    goals: [
      { metric: "kcal", kind: "max", label: "Calorias dentro da meta" },
      { metric: "protein", kind: "min", label: "Proteína do dia" },
      { metric: "fiber", kind: "min", label: "Fibras", value: 25 },
    ],
    alert:
      "Gestantes, pessoas com transtorno alimentar ou doença crônica não devem restringir calorias sem acompanhamento.",
    source: guiaMS,
  },
  {
    key: "massa",
    name: "Ganho de massa magra",
    short: "Massa muscular",
    color: "#8b5cf6",
    headline: "Proteína distribuída no dia, energia suficiente e treino de força.",
    principles: [
      "Divida a proteína em 3 a 5 refeições.",
      "Carboidrato antes e depois do treino sustenta o desempenho.",
      "Sem treino de força e sono, o excesso de comida vira gordura.",
      "Suplemento completa a comida, não a substitui.",
    ],
    foods: {
      prefer: [
        f("frango_grelhado", "Cerca de 30 g de proteína por 100 g"),
        f("ovo", "Proteína completa"),
        f("contrafile_grelhado", "Proteína, ferro e creatina"),
        f("iogurte_grego", "Bom lanche proteico"),
        f("feijao", "Com arroz completa os aminoácidos"),
        f("batata_doce", "Energia para treinar"),
        f("banana_prata", "Carboidrato rápido"),
        f("pirarucu", "Peixe regional rico em proteína"),
      ],
      moderate: [
        f("whey_shake", "Útil quando falta proteína na comida"),
        f("pasta_amendoim", "Calórica: 1 colher"),
        f("queijo_coalho", "Traz sódio e gordura"),
      ],
      avoid: [
        f("cerveja", "Atrapalha a recuperação"),
        f("salsicha", "Ultraprocessado, pouca proteína"),
        f("biscoito_recheado", "Calorias de baixa qualidade"),
        f("pastel", "Fritura pesada antes do treino"),
      ],
    },
    match: {
      prefer: [
        "frango",
        "frango_cozido",
        "carne",
        "carne_moida",
        "tilapia",
        "peixe",
        "tambaqui",
        "sardinha",
        "leite",
        "iogurte",
        "arroz",
        "arroz_integral",
        "aveia",
        "macaxeira",
        "lentilha",
        "grao_bico",
      ],
      avoid: [...ALCOOL, ...EMBUTIDOS, ...FRITOS],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["ovo", 150],
          ["aveia", 40],
          ["banana_prata", 100],
          ["leite", 200],
        ],
      },
      {
        time: "12:00",
        name: "Almoço",
        items: [
          ["contrafile_grelhado", 150],
          ["arroz", 180],
          ["feijao", 140],
          ["brocolis", 80],
        ],
      },
      {
        time: "16:00",
        name: "Pré-treino",
        items: [
          ["batata_doce", 200],
          ["frango_grelhado", 80],
        ],
      },
      {
        time: "20:00",
        name: "Jantar",
        items: [
          ["pirarucu", 150],
          ["arroz_integral", 150],
          ["abobora", 100],
        ],
      },
    ],
    goals: [
      { metric: "protein", kind: "min", label: "Proteína do dia" },
      { metric: "kcal", kind: "min", label: "Energia suficiente" },
      { metric: "meals", kind: "min", label: "Refeições no dia", value: 4 },
    ],
    alert:
      "Com doença renal ou hepática, a quantidade de proteína precisa ser definida por profissional.",
    source: guiaMS,
  },
  {
    key: "gastrite",
    name: "Gastrite e refluxo",
    short: "Estômago sensível",
    color: "#06b6d4",
    headline: "Refeições menores, sem longos jejuns, com menos irritantes.",
    principles: [
      "Coma em intervalos regulares, sem exagerar no volume.",
      "Evite deitar nas 2 a 3 horas depois do jantar.",
      "Os gatilhos variam: registre o sintoma e compare com o que comeu.",
      "Álcool, cigarro e anti-inflamatórios pioram a irritação.",
    ],
    foods: {
      prefer: [
        f("banana_maca", "Suave e prática"),
        f("mamão", "Ajuda o intestino"),
        f("aveia", "Fibra solúvel"),
        f("frango_cozido", "Magro e de fácil digestão"),
        f("abobora", "Macia e suave"),
        f("chuchu", "Muito leve"),
        f("cha_camomila", "Sem cafeína"),
      ],
      moderate: [
        f("leite", "Alívio curto; pode aumentar a acidez depois"),
        f("feijao", "Observe gases"),
        f("laranja", "Cítrico: teste sua tolerância"),
      ],
      avoid: [
        f("cafe", "Estimula o ácido do estômago"),
        f("pimenta_terra", "Irritante"),
        f("refrigerante", "Gás distende o estômago"),
        f("cerveja", "Agride a mucosa"),
        f("frango_frito", "Gordura atrasa o esvaziamento"),
        f("chocolate_leite", "Favorece refluxo"),
      ],
    },
    match: {
      prefer: [
        "banana_prata",
        "maca",
        "pera",
        "melancia",
        "arroz",
        "batata",
        "macaxeira",
        "frango_grelhado",
        "peixe",
        "tilapia",
        "cenoura",
        "abobrinha",
        "cha_cidreira",
      ],
      avoid: [
        ...FRITOS,
        ...ALCOOL,
        ...EMBUTIDOS,
        "cafe_soluvel",
        "cha_preto",
        "energetico*",
        "cebola",
        "ketchup",
        "coca_cola",
        "guarana_antarctica",
      ],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["aveia", 30],
          ["banana_maca", 100],
          ["mamão", 100],
        ],
      },
      { time: "10:00", name: "Lanche", items: [["maca", 130]] },
      {
        time: "12:30",
        name: "Almoço",
        items: [
          ["frango_cozido", 120],
          ["arroz", 120],
          ["abobora", 100],
          ["chuchu", 100],
        ],
      },
      { time: "16:00", name: "Lanche", items: [["iogurte", 170]] },
      {
        time: "19:00",
        name: "Jantar",
        items: [
          ["tilapia", 100],
          ["batata", 150],
          ["cenoura", 80],
        ],
      },
    ],
    goals: [
      { metric: "meals", kind: "min", label: "Sem longos jejuns", value: 4 },
      { metric: "fiber", kind: "min", label: "Fibras", value: 20 },
    ],
    alert:
      "Procure atendimento se houver vômito com sangue, fezes pretas, perda de peso sem explicação ou dor forte e persistente.",
    source: fbg,
  },
  {
    key: "diabetes",
    name: "Controle do diabetes",
    short: "Diabetes",
    color: "#3b82f6",
    headline: "Carboidrato em porções regulares, sempre acompanhado de fibra e proteína.",
    principles: [
      "Distribua o carboidrato ao longo do dia e evite grandes cargas.",
      "Prefira a fruta inteira ao suco.",
      "Não pule refeições, principalmente se usa insulina ou remédio.",
      "Meça a glicemia como a equipe orientou e anote o que comeu.",
    ],
    foods: {
      prefer: [
        f("feijao", "Fibra que desacelera a absorção"),
        f("lentilha", "Baixo índice glicêmico"),
        f("brocolis", "Quase sem impacto na glicemia"),
        f("ovo", "Sem carboidrato relevante"),
        f("frango_grelhado", "Proteína magra"),
        f("aveia", "Fibra solúvel"),
        f("abacate", "Gordura boa e fibra"),
      ],
      moderate: [
        f("arroz_integral", "Meça a porção"),
        f("macaxeira", "Carboidrato concentrado"),
        f("banana_prata", "1 unidade por vez"),
        f("pao_integral", "Confira o rótulo"),
      ],
      avoid: [
        f("refrigerante", "Sobe a glicemia rapidamente"),
        f("suco_caixinha", "Açúcar adicionado"),
        f("leite_condensado", "Muito açúcar"),
        f("bolo_simples", "Farinha refinada e açúcar"),
        f("acucar", "Reduza até retirar"),
        f("caldo_cana", "Açúcar líquido"),
      ],
    },
    match: {
      prefer: [
        ...VERDURAS,
        "feijao_preto",
        "feijao_corda",
        "grao_bico",
        "ervilha",
        "tilapia",
        "peixe",
        "sardinha",
        "frango",
        "frango_cozido",
      ],
      moderate: [
        "arroz",
        "cuscuz",
        "tapioca",
        "batata*",
        "inhame",
        "farinha",
        "pao_frances",
        "mamão",
        "manga",
        "uva",
      ],
      avoid: [...ACUCARADOS],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["ovo", 100],
          ["pao_integral", 50],
          ["abacate", 60],
        ],
      },
      {
        time: "10:00",
        name: "Lanche",
        items: [
          ["maca", 130],
          ["castanha_para", 8],
        ],
      },
      {
        time: "12:00",
        name: "Almoço",
        items: [
          ["frango_grelhado", 120],
          ["arroz_integral", 90],
          ["feijao", 120],
          ["couve", 80],
          ["tomate", 80],
        ],
      },
      {
        time: "16:00",
        name: "Lanche",
        items: [
          ["iogurte", 170],
          ["aveia", 20],
        ],
      },
      {
        time: "19:30",
        name: "Jantar",
        items: [
          ["sardinha", 90],
          ["lentilha", 100],
          ["abobrinha", 120],
        ],
      },
    ],
    goals: [
      { metric: "sugar", kind: "max", label: "Açúcar adicionado", value: 25 },
      { metric: "fiber", kind: "min", label: "Fibras", value: 25 },
      { metric: "meals", kind: "min", label: "Refeições regulares", value: 4 },
    ],
    alert:
      "Tremor, suor frio ou confusão podem ser hipoglicemia: meça e siga o plano da sua equipe. Não altere doses por conta própria.",
    source: sbd,
  },
  {
    key: "glicemia",
    name: "Glicemia alterada (pré-diabetes)",
    short: "Glicemia",
    color: "#0ea5e9",
    headline: "Pequenas trocas e movimento podem adiar ou evitar o diabetes.",
    principles: [
      "Troque grãos refinados por integrais e leguminosas.",
      "Comece o prato pelas verduras.",
      "Caminhar depois das refeições ajuda a baixar a glicose.",
      "Perder de 5 a 7% do peso, quando há excesso, faz diferença.",
    ],
    foods: {
      prefer: [
        f("aveia", "Ajuda a modular a glicose"),
        f("feijao", "Fibra e proteína"),
        f("couve", "Verdura rica em fibra"),
        f("goiaba", "Fruta com bastante fibra"),
        f("grao_bico", "Saciedade prolongada"),
        f("tilapia", "Proteína leve"),
      ],
      moderate: [
        f("arroz", "Reduza a porção e junte feijão"),
        f("tapioca", "Sobe rápido: recheie com proteína"),
        f("cuscuz", "Combine com ovo"),
        f("suco_uva", "Mesmo natural, concentra açúcar"),
      ],
      avoid: [
        f("refrigerante", "Açúcar líquido"),
        f("biscoito_recheado", "Açúcar e gordura"),
        f("rapadura_coco", "Açúcar concentrado"),
        f("fanta_laranja", "Bebida açucarada"),
      ],
    },
    match: {
      prefer: [
        ...VERDURAS,
        "arroz_integral",
        "lentilha",
        "feijao_preto",
        "ovo",
        "frango_grelhado",
        "maca",
        "pera",
        "abacate",
      ],
      moderate: ["batata*", "macaxeira", "farinha", "pao_frances", "banana*", "manga"],
      avoid: [...ACUCARADOS],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["aveia", 30],
          ["iogurte", 170],
          ["goiaba", 120],
        ],
      },
      {
        time: "12:00",
        name: "Almoço",
        items: [
          ["couve", 80],
          ["tilapia", 120],
          ["arroz_integral", 100],
          ["feijao", 120],
        ],
      },
      {
        time: "16:00",
        name: "Lanche",
        items: [
          ["maca", 130],
          ["amendoim", 20],
        ],
      },
      {
        time: "19:30",
        name: "Jantar",
        items: [
          ["ovo", 100],
          ["grao_bico", 80],
          ["tomate", 80],
          ["alface", 50],
        ],
      },
    ],
    goals: [
      { metric: "sugar", kind: "max", label: "Açúcar adicionado", value: 25 },
      { metric: "fiber", kind: "min", label: "Fibras", value: 25 },
      { metric: "kcal", kind: "max", label: "Calorias dentro da meta" },
    ],
    alert: "Repita os exames no prazo indicado. Só o médico confirma pré-diabetes ou diabetes.",
    source: sbd,
  },
  {
    key: "pressao",
    name: "Pressão alta",
    short: "Hipertensão",
    color: "#f43f5e",
    headline: "Menos sal e ultraprocessados, mais frutas, verduras e leguminosas.",
    principles: [
      "Tempere com ervas, alho, limão e cheiro-verde.",
      "Embutidos, caldos prontos e salgadinhos concentram sódio.",
      "Frutas e verduras fornecem potássio, que ajuda a pressão.",
      "Continue os remédios mesmo quando a pressão estiver boa.",
    ],
    foods: {
      prefer: [
        f("banana_prata", "Fonte de potássio"),
        f("feijao", "Potássio e fibra"),
        f("couve", "Verdura escura"),
        f("tomate", "Saboroso sem sal"),
        f("melancia", "Hidrata"),
        f("aveia", "Bom para o coração"),
        f("cheiro_verde", "Tempero no lugar do sal"),
      ],
      moderate: [
        f("queijo_minas", "Escolha o com menos sal"),
        f("pao_frances", "Tem bastante sódio"),
        f("cafe", "Observe a pressão depois"),
      ],
      avoid: [
        f("linguica", "Muito sódio"),
        f("presunto", "Embutido"),
        f("charque_cozido", "Carne salgada"),
        f("macarrao_instantaneo", "Tempero com excesso de sódio"),
        f("salgadinho_cheetos", "Sal e gordura"),
      ],
    },
    match: {
      prefer: [
        ...VERDURAS,
        "mamão",
        "laranja",
        "maca",
        "abacate",
        "frango_grelhado",
        "tilapia",
        "peixe",
      ],
      avoid: [
        ...EMBUTIDOS,
        ...ALCOOL,
        "carne_sol*",
        "charque_cru",
        "feijoada*",
        "salgadinho*",
        "azeitona",
        "sardinha_lata",
        "pizza*",
      ],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["aveia", 30],
          ["banana_prata", 100],
          ["leite_desnatado", 200],
        ],
      },
      {
        time: "12:00",
        name: "Almoço",
        items: [
          ["frango_grelhado", 120],
          ["arroz", 120],
          ["feijao", 120],
          ["couve", 80],
          ["tomate", 80],
        ],
      },
      {
        time: "16:00",
        name: "Lanche",
        items: [
          ["mamão", 150],
          ["castanha_caju", 15],
        ],
      },
      {
        time: "19:30",
        name: "Jantar",
        items: [
          ["tilapia", 120],
          ["batata_doce", 150],
          ["brocolis", 100],
        ],
      },
    ],
    goals: [
      { metric: "sodium", kind: "max", label: "Sódio", value: 2000 },
      { metric: "fiber", kind: "min", label: "Fibras", value: 25 },
    ],
    alert:
      "Pressão muito alta com dor no peito, falta de ar, dor de cabeça intensa ou fraqueza pede urgência (SAMU 192).",
    source: sbc,
  },
  {
    key: "colesterol",
    name: "Colesterol alto",
    short: "Colesterol",
    color: "#f59e0b",
    headline: "Troque gordura saturada por gorduras boas e aumente a fibra.",
    principles: [
      "Aveia, feijão e frutas ajudam a reduzir o LDL.",
      "Prefira peixe, frango sem pele e cortes magros.",
      "Evite gordura trans: confira o rótulo.",
      "Atividade física ajuda a subir o HDL.",
    ],
    foods: {
      prefer: [
        f("aveia", "Beta-glucana reduz o LDL"),
        f("sardinha", "Ômega-3"),
        f("abacate", "Gordura monoinsaturada"),
        f("azeite", "Use no lugar da manteiga"),
        f("castanha_para", "1 a 2 por dia"),
        f("feijao", "Fibra solúvel"),
        f("maca", "Pectina"),
      ],
      moderate: [
        f("ovo", "Em geral pode; combine com o médico"),
        f("queijo_mussarela", "Gordura saturada"),
        f("carne", "Prefira cortes magros"),
      ],
      avoid: [
        f("linguica", "Gordura saturada"),
        f("manteiga", "Gordura saturada"),
        f("biscoito_recheado", "Pode ter gordura ruim"),
        f("pastel", "Fritura"),
        f("creme_leite", "Gordura saturada"),
      ],
    },
    match: {
      prefer: [
        ...VERDURAS,
        "tilapia",
        "peixe",
        "pirarucu",
        "frango_grelhado",
        "lentilha",
        "grao_bico",
        "pera",
        "laranja",
      ],
      avoid: [
        ...FRITOS,
        ...EMBUTIDOS,
        "margarina",
        "pato_assado_pele",
        "churrasco",
        "panelada",
        "x_tudo",
        "cheeseburger",
      ],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["aveia", 40],
          ["maca", 130],
          ["leite_desnatado", 200],
        ],
      },
      {
        time: "12:00",
        name: "Almoço",
        items: [
          ["pirarucu", 130],
          ["arroz_integral", 120],
          ["feijao", 120],
          ["alface", 60],
          ["azeite", 8],
        ],
      },
      { time: "16:00", name: "Lanche", items: [["abacate", 100]] },
      {
        time: "19:30",
        name: "Jantar",
        items: [
          ["sardinha", 90],
          ["batata_doce", 150],
          ["couve", 80],
        ],
      },
    ],
    goals: [
      { metric: "fiber", kind: "min", label: "Fibras", value: 25 },
      { metric: "kcal", kind: "max", label: "Calorias dentro da meta" },
    ],
    alert: "Se o médico prescreveu remédio, a alimentação complementa, não substitui.",
    source: sbc,
  },
  {
    key: "intestino",
    name: "Intestino preso",
    short: "Intestino",
    color: "#84cc16",
    headline: "Fibra aos poucos e água suficiente, todos os dias.",
    principles: [
      "Aumente a fibra gradualmente para não formar gases.",
      "Fibra sem água pode piorar: acompanhe sua hidratação.",
      "Reserve um horário calmo para ir ao banheiro.",
      "Movimento diário ajuda o intestino.",
    ],
    foods: {
      prefer: [
        f("mamão", "Ajuda o trânsito"),
        f("laranja", "Coma com o bagaço"),
        f("aveia", "Fibra solúvel"),
        f("feijao", "Muita fibra"),
        f("couve", "Fibra insolúvel"),
        f("ameixa", "Efeito laxativo leve"),
        f("abacate", "Fibra e gordura boa"),
      ],
      moderate: [
        f("banana_maca", "Pode prender em alguns"),
        f("tapioca", "Quase sem fibra"),
        f("queijo_coalho", "Sem fibra"),
      ],
      avoid: [
        f("biscoito_salgado", "Farinha refinada"),
        f("pao_frances", "Pouca fibra"),
        f("salgadinho_cheetos", "Ultraprocessado"),
        f("pizza_quatro_queijos", "Sem fibra e gorduroso"),
      ],
    },
    match: {
      prefer: [
        ...VERDURAS,
        "arroz_integral",
        "lentilha",
        "pera",
        "maca",
        "goiaba",
        "kiwi",
        "pao_integral",
        "granola",
      ],
      avoid: [...FRITOS, "biscoito_recheado", "biscoito_doce"],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["mamão", 200],
          ["aveia", 30],
          ["iogurte", 170],
        ],
      },
      {
        time: "12:00",
        name: "Almoço",
        items: [
          ["couve", 80],
          ["feijao", 140],
          ["arroz_integral", 120],
          ["frango_grelhado", 100],
        ],
      },
      {
        time: "16:00",
        name: "Lanche",
        items: [
          ["laranja", 180],
          ["ameixa", 60],
        ],
      },
      {
        time: "19:30",
        name: "Jantar",
        items: [
          ["lentilha", 100],
          ["abobora", 120],
          ["ovo", 100],
        ],
      },
    ],
    goals: [
      { metric: "fiber", kind: "min", label: "Fibras", value: 25 },
      { metric: "meals", kind: "min", label: "Refeições regulares", value: 3 },
    ],
    alert:
      "Sangue nas fezes, mudança recente do hábito intestinal ou perda de peso precisam de avaliação médica.",
    source: guiaMS,
  },
  {
    key: "lactose",
    name: "Intolerância à lactose",
    short: "Sem lactose",
    color: "#ec4899",
    headline: "Menos lactose sem perder o cálcio.",
    principles: [
      "A tolerância varia: muita gente aceita pequenas porções.",
      "Versões sem lactose e queijos curados costumam ser bem aceitos.",
      "Garanta cálcio com folhas escuras e sardinha.",
      "Leia o rótulo: soro de leite também tem lactose.",
    ],
    foods: {
      prefer: [
        f("couve", "Cálcio vegetal"),
        f("sardinha", "Cálcio e vitamina D"),
        f("feijao", "Proteína sem lactose"),
        f("ovo", "Sem lactose"),
        f("frango_grelhado", "Sem lactose"),
        f("agua_coco", "Alternativa de bebida"),
      ],
      moderate: [
        f("queijo_mussarela", "Pouca lactose"),
        f("iogurte", "A fermentação reduz a lactose"),
        f("manteiga", "Traços de lactose"),
      ],
      avoid: [
        f("leite", "Muita lactose"),
        f("leite_condensado", "Lactose concentrada"),
        f("sorvete", "Leite e creme"),
        f("leite_po_integral", "Lactose concentrada"),
        f("doce_leite", "Muita lactose"),
      ],
    },
    match: {
      prefer: [...VERDURAS, "tilapia", "peixe", "carne", "arroz"],
      avoid: [
        "leite_integral",
        "leite_desnatado",
        "leite_po*",
        "creme_leite",
        "cafe_com_leite",
        "cafe_leite*",
        "requeijao",
        "vitamina*",
        "mingau*leite",
        "nescau_leite_pronto",
      ],
    },
    day: [
      {
        time: "07:00",
        name: "Café da manhã",
        items: [
          ["ovo", 100],
          ["cuscuz", 130],
          ["mamão", 150],
        ],
      },
      {
        time: "12:00",
        name: "Almoço",
        items: [
          ["frango_grelhado", 120],
          ["arroz", 130],
          ["feijao", 120],
          ["couve", 90],
        ],
      },
      {
        time: "16:00",
        name: "Lanche",
        items: [
          ["banana_prata", 100],
          ["amendoim", 25],
        ],
      },
      {
        time: "19:30",
        name: "Jantar",
        items: [
          ["sardinha", 100],
          ["batata", 150],
          ["brocolis", 100],
        ],
      },
    ],
    goals: [
      { metric: "protein", kind: "min", label: "Proteína do dia" },
      { metric: "fiber", kind: "min", label: "Fibras", value: 25 },
    ],
    alert:
      "Intolerância é diferente de alergia à proteína do leite, que exige exclusão total. Confirme o diagnóstico.",
    source: guiaMS,
  },
];

export const guideByKey = new Map(dietGuides.map((g) => [g.key, g]));

/** Nomes do catálogo que a leitura do diário confundiria com outro alimento. */
const DIARY_NAMES: Record<string, string> = {
  ovo: "ovo cozido",
  biscoito_recheado: "biscoito recheado",
  frango_cozido: "frango cozido",
  laranja: "laranja",
  couve: "couve",
};

/** Texto gravado no diário: precisa ser reconhecido de volta como os mesmos alimentos. */
export const diaryText = (items: [string, number][]) =>
  items
    .map(([id, grams]) => `${grams} g de ${DIARY_NAMES[id] ?? ingredientById.get(id)?.name ?? id}`)
    .join(", ");

/** Versões "sem sal" contam como o alimento original. */
const baseId = (id: string) => id.replace(/_sem_sal$/, "");
const hits = (pattern: string, id: string) => {
  if (!pattern.includes("*")) return pattern === id;
  const [head, tail = ""] = pattern.split("*");
  return id.startsWith(head!) && id.endsWith(tail);
};

/** Classifica um alimento do catálogo para o guia. `null` = o guia não opina sobre ele. */
export function verdictFor(guide: DietGuide, foodId: string): Verdict | null {
  const id = baseId(foodId);
  const order: Verdict[] = ["avoid", "moderate", "prefer"];
  // A lista curada vale mais que os padrões amplos.
  for (const v of order) if (guide.foods[v].some((x) => x.id === id)) return v;
  for (const v of order) if (guide.match[v]?.some((p) => hits(p, id))) return v;
  return null;
}

export type Adherence = {
  score: number | null;
  prefer: number;
  moderate: number;
  avoid: number;
  avoided: string[];
};

/** Priorize vale 100, moderação 50, evite 0. Alimentos sem opinião não entram na conta. */
export function adherence(guide: DietGuide, foods: { id: string; name: string }[]): Adherence {
  const out: Adherence = { score: null, prefer: 0, moderate: 0, avoid: 0, avoided: [] };
  for (const food of foods) {
    const v = verdictFor(guide, food.id);
    if (!v) continue;
    out[v] += 1;
    if (v === "avoid" && !out.avoided.includes(food.name)) out.avoided.push(food.name);
  }
  const total = out.prefer + out.moderate + out.avoid;
  if (total) out.score = Math.round(((out.prefer + out.moderate * 0.5) / total) * 100);
  return out;
}

/** Guias sugeridos pelo objetivo e pelas condições informadas no cadastro. */
export function suggestedGuides(objective: string | null, conditions: string[]): GuideKey[] {
  const out: GuideKey[] = [];
  const has = conditionSet(conditions);
  if (has.has("Diabetes")) out.push("diabetes");
  if (has.has("Gastrite")) out.push("gastrite");
  if (has.has("Hipertensão")) out.push("pressao");
  if (has.has("Colesterol alto")) out.push("colesterol");
  if (has.has("Intolerância à lactose")) out.push("lactose");
  if (objective === "emagrecimento") out.push("emagrecimento");
  if (objective === "hipertrofia" || objective === "ganho_peso") out.push("massa");
  return out;
}
