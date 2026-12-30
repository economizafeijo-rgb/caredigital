export type TeaGuide = {
  name: string;
  /** Resumo de uma linha, com o aviso que não pode faltar. */
  short: string;
  use: string;
  /** Quem não pode usar, em uma linha sempre visível. */
  warning: string;
  evidence: string;
  prepare: string[];
  dose: string[];
  avoid: string[];
  mix: string;
  effects: string;
  doctor: string;
  sources: { label: string; url: string }[];
};

/** Chás medicinais com orientação oficial, pelo id do alimento no catálogo. */
export const TEA_GUIDE: Partial<Record<string, TeaGuide>> = {
  cha_espinheira_santa: {
    name: "Espinheira-santa",
    short:
      "Ajuda na azia e na má digestão. Não use na gravidez, na amamentação nem em menores de 12 anos.",
    warning: "Não use na gravidez, na amamentação nem em menores de 12 anos.",
    use: "Ajuda a aliviar azia, queimação e má digestão.",
    evidence:
      "A Anvisa reconhece pelo longo uso tradicional. Os estudos em pessoas são poucos: não há prova de que cure gastrite ou úlcera.",
    prepare: [
      "Separe 2 a 3 g da folha seca picada (cerca de 1 colher de sobremesa).",
      "Despeje 150 ml de água fervente (1 xícara pequena) por cima.",
      "Tampe por 10 a 15 minutos, coe e beba logo depois.",
    ],
    dose: [
      "150 ml, 3 a 4 vezes ao dia",
      "1 hora antes das refeições principais",
      "No máximo 6 meses seguidos; para repetir, espere 30 dias",
    ],
    avoid: [
      "Gestantes",
      "Quem amamenta (pode diminuir o leite)",
      "Menores de 12 anos; de 12 a 17, só com orientação",
      "Quem tem alergia à planta",
    ],
    mix: "Não tome junto com álcool. Se você usa remédio todo dia, pergunte antes ao médico ou farmacêutico, principalmente metotrexato, amiodarona, cetoconazol, imunossupressores ou anabolizantes.",
    effects:
      "Pode dar boca seca, gosto alterado, enjoo, dor no estômago ou mais vontade de urinar. Se acontecer, pare e procure orientação.",
    doctor:
      "Procure atendimento se a dor não passar, se emagrecer sem motivo, vomitar sangue ou tiver fezes pretas. O chá não substitui o tratamento.",
    sources: [
      {
        label: "Anvisa, monografia de 2025",
        url: "https://www.gov.br/anvisa/pt-br/setorregulado/regularizacao/medicamentos/fitoterapicos-dinamizados-e-especificos/registro-simplificado-de-fitoterapicos/monografias-para-o-registro-simplificado/monografia_monteverdia_ilicifolia_folium.pdf/@@display-file/file",
      },
      {
        label: "Telessaúde / BVS Atenção Primária",
        url: "https://aps-repo.bvs.br/aps/quais-as-evidencias-cientificas-para-o-uso-da-espinheira-santa-no-tratamento-de-ulcera-gastrica",
      },
    ],
  },
};
