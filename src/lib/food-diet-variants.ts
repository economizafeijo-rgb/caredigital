/**
 * Versões "sem sal" dos pratos caseiros em que o sal é escolha de quem cozinha.
 * id do alimento → sódio estimado (mg/100 g) sem sal de cozinha: só o sódio natural do alimento
 * (ordem de grandeza da TACO). Macros e calorias são os mesmos do alimento original.
 * Fica sem imports para o catálogo, o parser e o cálculo de sódio poderem usá-lo sem ciclo.
 */
export const semSalSodium: Record<string, number> = {
  cuscuz: 5,
  arroz: 2,
  arroz_integral: 2,
  macarrao: 3,
  feijao: 3,
  feijao_preto: 3,
  feijao_corda: 3,
  lentilha: 3,
  grao_bico: 5,
  couve: 20,
  jambu: 20,
  pamonha: 10,
  frango: 75,
  frango_cozido: 75,
  frango_grelhado: 75,
  frango_assado: 80,
  galinha_caipira: 75,
  carne: 70,
  carne_moida: 75,
  carne_assada: 70,
  contrafile_grelhado: 70,
  bisteca_grelhada: 70,
  peixe: 70,
  tilapia: 50,
  sardinha: 90,
  pirarucu: 60,
  tambaqui: 60,
  matrinxa: 60,
  jaraqui: 60,
  omelete: 140,
  sopa_legumes: 30,
  sopa_frango_legumes: 40,
  sopa_carne_legumes: 40,
};

export const semSalId = (id: string) => `${id}_sem_sal`;
export const hasSemSal = (id: string) => id in semSalSodium;
export const SEM_SAL_RE = /\bsem sal\b|\bs\/ ?sal\b|\bsem s[oó]dio\b/;
