import { hasSemSal, SEM_SAL_RE, semSalId, semSalSodium } from "./food-diet-variants";
import { ingredientById, portionNutrition, type Ingredient } from "./nutrition-catalog";
import { sodiumPer100 } from "./nutrition-risk";

/**
 * Integra os registros em texto livre ("2 ovos e 150 g de arroz") ao catálogo nutricional.
 * Valores são estimativas educativas (TACO/TBCA), não análise laboratorial.
 */
export type Micros = {
  vitC: number;
  vitA: number;
  calcium: number;
  iron: number;
  potassium: number;
};
export type Nutrients = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
} & Micros;
/** Açúcar, mel ou sal colocado no alimento: faz parte dele, não é outro item. */
export type AddedPart = { id: string; grams: number; estimated: boolean };
export type ParsedFood = {
  id: string;
  name: string;
  grams: number;
  /** Já inclui o que foi colocado no alimento (`added`). */
  nutrients: Nutrients;
  estimatedPortion: boolean;
  added?: AddedPart[];
};

/** Micronutrientes aproximados por 100 g (vit. C mg, vit. A mcg RAE, cálcio mg, ferro mg, potássio mg). */
export const foodMicros: Record<string, [number, number, number, number, number]> = {
  suco_laranja: [50, 10, 11, 0.1, 180],
  suco_caju: [110, 5, 1, 0.1, 62],
  suco_abacaxi: [17, 2, 11, 0.15, 65],
  suco_manga: [32, 27, 4, 0.05, 69],
  suco_cupuacu: [12, 2, 6, 0.25, 165],
  suco_caja: [13, 15, 13, 0.15, 100],
  suco_melancia: [5, 25, 7, 0.2, 100],
  suco_maca: [1, 1, 1, 0.05, 38],
  limonada: [6, 0, 2, 0, 15],
  suco_caixinha: [0, 0, 3, 0.1, 25],
  cafe_leite_desnatado: [0, 25, 60, 0, 100],
  leite_desnatado: [1, 1, 120, 0.1, 150],
  leite_po_dissolvido: [1, 30, 115, 0.1, 170],
  vitamina_banana: [3, 25, 60, 0.2, 200],
  vitamina_mamao: [28, 45, 65, 0.1, 170],
  baiao_dois: [1, 5, 25, 1.2, 180],
  sopa_legumes: [5, 150, 15, 0.3, 150],
  quibe_macaxeira: [8, 2, 20, 0.8, 180],
  cafe_soluvel: [0, 0, 3, 0, 70],
  leite_integral: [1, 30, 123, 0.1, 133],
  leite_po_integral: [8, 250, 890, 0.5, 1100],
  ninho_integral_preparado: [9.5, 100, 191, 1.4, 0],
  nescau_leite_pronto: [9.2, 100, 318, 1.3, 0],
  // Rótulo: só o ferro é informado (0,7 mg em 30 g).
  bolacha_miragina_agua_sal: [0, 0, 0, 2.3, 0],
  leite_po_desnatado: [5, 0, 1360, 0.9, 1700],
  cereal_com_leite: [3, 100, 95, 1.5, 130],
  pasta_amendoim: [0, 0, 45, 1.9, 560],
  queijo_mussarela: [0, 180, 875, 0.3, 62],
  queijo_prato: [0, 250, 940, 0.3, 80],
  pao_massa_fina: [0, 10, 40, 1.5, 110],
  suco_acerola: [470, 19, 7, 0.1, 83],
  suco_graviola: [10, 0, 7, 0.3, 139],
  salada_frutas: [30, 30, 12, 0.3, 200],
  mangaba: [140, 30, 41, 2.8, 160],
  pitaia: [3, 0, 8, 0.7, 120],
  couve_crua: [96, 400, 131, 0.5, 403],
  cheiro_verde: [52, 400, 179, 3.2, 710],
  cebolinha: [30, 150, 80, 0.6, 250],
  coentro: [27, 340, 67, 1.8, 520],
  mostarda_folha: [39, 200, 68, 1, 300],
  acelga: [22, 0, 43, 0.3, 240],
  pimentao_vermelho: [158, 150, 6, 0.3, 210],
  pimentao_amarelo: [201, 10, 10, 0.4, 220],
  brocolis_cru: [34, 50, 86, 0.6, 320],
  feijao_corda: [1, 1, 17, 1.1, 310],
  grao_bico: [1, 1, 49, 2.9, 291],
  arroz: [0, 0, 4, 0.1, 15],
  arroz_integral: [0, 0, 5, 0.3, 75],
  feijao: [0, 0, 27, 1.3, 255],
  feijao_preto: [0, 0, 29, 1.5, 256],
  frango: [0, 6, 8, 0.4, 250],
  frango_cozido: [0, 12, 9, 0.6, 255],
  frango_coxa: [0, 14, 10, 0.8, 250],
  frango_frito: [0, 6, 8, 0.4, 250],
  frango_frito_oleo: [0, 6, 8, 0.4, 250],
  bife_frito_oleo: [0, 2, 25, 2.5, 60],
  bife_acebolado: [2, 5, 25, 2.5, 90],
  almondega_carne: [0, 15, 30, 1.8, 180],
  azeitona: [0, 20, 52, 0.5, 40],
  esfirra_carne: [0, 2, 25, 1.5, 200],
  bolo_aniversario_confeitado: [0, 30, 60, 0.7, 90],
  salgadinho_festa_carne: [0, 2, 20, 1.3, 150],
  salgadinho_festa_frango: [0, 4, 15, 0.8, 130],
  esfirra_bolinha: [0, 2, 25, 1.5, 200],
  salada_cenoura_beterraba: [4, 600, 20, 0.5, 280],
  coxinha_frango: [0, 4, 15, 1.2, 230],
  quibe_carne_frito: [0, 2, 20, 1.8, 220],
  bolo_trigo_confeitado: [20, 0, 40, 0.5, 70],
  pao_forma_visconti_36_integral: [0, 0, 40, 1.5, 120],
  pao_forma_bauducco_fermentacao_natural: [0, 0, 60, 1.5, 120],
  pao_forma: [0, 0, 50, 1.5, 120],
  frango_molho: [8, 8, 11, 0.9, 260],
  bolo_milho: [0, 30, 60, 0.8, 90],
  bolo_trigo: [0, 40, 45, 1, 80],
  bolo_cenoura: [1, 300, 60, 0.9, 120],
  bolo_leite: [0, 40, 70, 0.7, 80],
  sorvete: [0.5, 70, 110, 0.1, 160],
  iogurte_grego: [0.5, 25, 115, 0.1, 150],
  queijo_regional: [0, 150, 480, 0.3, 60],
  pao_queijo: [0, 100, 90, 0.5, 70],
  pastel: [0, 20, 30, 1.4, 140],
  leite_condensado: [2, 60, 250, 0.2, 380],
  creme_leite: [0.5, 200, 80, 0.1, 100],
  goiabada: [10, 10, 15, 0.4, 100],
  doce_leite: [1, 50, 200, 0.1, 300],
  pe_moleque: [0, 0, 40, 1.2, 300],
  brigadeiro: [0.5, 40, 180, 1.4, 330],
  doce_coco: [1, 0, 15, 1.5, 250],
  carne: [0, 0, 5, 2.4, 290],
  peixe: [0, 10, 20, 0.3, 300],
  tilapia: [0, 0, 10, 0.6, 350],
  sardinha: [0, 30, 438, 2, 400],
  ovo: [0, 140, 50, 1.2, 130],
  leite: [1, 50, 120, 0.1, 150],
  iogurte: [1, 20, 140, 0.1, 180],
  banana_prata: [21, 4, 8, 0.4, 358],
  banana_nanica: [6, 4, 3, 0.3, 376],
  banana_maca: [10, 4, 3, 0.2, 264],
  banana_comprida: [8, 50, 3, 0.5, 450],
  banana_pacova: [15, 40, 3, 0.4, 400],
  laranja: [57, 11, 35, 0.1, 163],
  acerola: [941, 38, 13, 0.2, 165],
  goiaba: [80, 31, 4, 0.2, 198],
  manga: [65, 54, 8, 0.1, 138],
  mamão: [82, 47, 22, 0.2, 126],
  maca: [2, 3, 2, 0.1, 75],
  melancia: [6, 28, 8, 0.2, 104],
  abacaxi: [35, 3, 22, 0.3, 131],
  uva: [2, 3, 9, 0.3, 162],
  abacate: [9, 7, 8, 0.2, 206],
  acai: [1, 20, 35, 0.4, 125],
  cenoura: [1, 850, 26, 0.1, 176],
  abobora: [3, 330, 12, 0.2, 140],
  brocolis: [42, 31, 51, 0.5, 120],
  couve: [77, 400, 177, 0.5, 315],
  espinafre: [6, 470, 112, 0.4, 220],
  tomate: [21, 42, 7, 0.2, 222],
  alface: [4, 110, 28, 0.4, 267],
  beterraba: [3, 2, 15, 0.2, 245],
  batata: [4, 0, 4, 0.2, 160],
  batata_doce: [12, 700, 17, 0.2, 148],
  macaxeira: [11, 1, 19, 0.1, 100],
  cuscuz: [0, 10, 2, 0.2, 30],
  aveia: [0, 0, 48, 4.4, 336],
  tapioca: [0, 0, 5, 0.1, 5],
  farinha: [0, 0, 65, 1.1, 340],
  cupuacu: [24, 3, 13, 0.5, 330],
  buriti: [21, 1700, 74, 2.6, 280],
  tucuma: [6, 900, 46, 0.6, 400],
  pupunha: [3, 220, 20, 0.7, 300],
  graviola: [21, 1, 14, 0.6, 278],
  tapereba: [26, 30, 26, 0.3, 200],
  jambu: [20, 100, 160, 4, 300],
  carne_sol: [0, 0, 10, 3, 300],
  carne_sol_assada: [0, 0, 10, 3, 300],
  charque_cozido: [0, 0, 10, 3.5, 90],
  charque_cru: [0, 0, 10, 3.5, 90],
  farofa_charque: [0, 0, 8, 1.2, 150],
  feijoada_charque: [1, 8, 30, 2.1, 300],
  vatapa: [2, 20, 47, 1.4, 209],
  galinha_picante: [6, 40, 18, 1.2, 230],
  macarrao_sardinha: [3, 15, 90, 1.4, 180],
  conserva_carne: [0, 0, 12, 2.1, 136],
  pave_biscoito: [0, 70, 95, 0.6, 160],
  panetone: [0, 0, 53, 2.6, 132],
  chocotone: [0, 0, 60, 2.4, 205],
  mel: [1, 0, 10, 0.3, 99],
  salgadinho_cheetos: [0, 10, 30, 1.2, 120],
  salgadinho_cebolitos: [0, 10, 30, 1.2, 100],
  galinha_caipira: [0, 20, 12, 1, 230],
  pacoca_carne_sol: [0, 0, 20, 3, 280],
  pamonha: [3, 10, 5, 0.4, 170],
  canjica: [1, 20, 60, 0.3, 140],
  mungunza: [0, 15, 55, 0.4, 120],
  banana_frita: [10, 45, 4, 0.6, 420],
  banana_verde_frita: [12, 40, 4, 0.7, 480],
  doce_banana: [3, 10, 6, 0.3, 230],
  banana_frita_salgada: [8, 45, 4, 0.6, 410],
  banana_frita_doce: [8, 45, 4, 0.6, 330],
  rapadura_banana: [2, 6, 20, 0.8, 360],
  rapadura_coco: [0, 0, 40, 2, 150],
  doce_melao: [4, 10, 8, 0.3, 90],
  pamonha_salgada: [3, 10, 5, 0.4, 190],
  pamonha_coco: [3, 8, 6, 0.6, 210],
  acai_acucar: [1, 20, 30, 0.3, 110],
  abacatada: [5, 15, 55, 0.2, 170],
  suco_goiaba: [40, 15, 3, 0.1, 95],
  mingau_aveia_leite: [1, 40, 105, 0.5, 170],
  mingau_maisena: [1, 40, 95, 0.1, 120],
  cereal_milho: [0, 0, 3, 1.2, 100],
  acucar_gramixo: [0, 0, 127, 8.3, 522],
  acucar: [0, 0, 4, 0.1, 6],
  pizza: [2, 60, 200, 1.2, 180],
  pizza_calabresa: [2, 60, 200, 1.2, 180],
  pizza_portuguesa: [2, 60, 200, 1.2, 180],
  pizza_frango_catupiry: [2, 60, 200, 1.2, 180],
  pizza_quatro_queijos: [2, 60, 200, 1.2, 180],
  pizza_marguerita: [2, 60, 200, 1.2, 180],
  pizza_lombo: [2, 60, 200, 1.2, 180],
  feijoada: [1, 10, 25, 1.3, 220],
  feijoada_jaba: [1, 8, 30, 2.1, 300],
  macarronada: [5, 40, 20, 1.1, 200],
  crepioca: [0, 100, 35, 0.9, 95],
  sopa_carne_legumes: [4, 120, 15, 0.6, 170],
  sopa_frango_legumes: [4, 130, 14, 0.4, 170],
  sopa_frango_arroz: [3, 100, 12, 0.4, 170],
  sopao_macarrao_verdura: [4, 140, 18, 0.7, 170],
  sopao_carne: [4, 110, 16, 0.8, 190],
  panelada: [0, 0, 40, 1.5, 60],
  churrasco: [0, 0, 10, 2.7, 320],
  carne_assada: [0, 0, 6, 3, 330],
  peixe_frito_empanado: [0, 20, 30, 0.6, 300],
  peixe_frito_simples: [0, 20, 25, 0.4, 330],
  pernil_assado: [0, 0, 10, 1.2, 360],
  lombo_assado: [0, 0, 8, 1, 400],
  refrigerante_zero: [0, 0, 3, 0, 5],
  quinari_zero: [0, 0, 0, 0, 0],
  guarana_antarctica_zero: [0, 0, 0, 0, 0],
  frango_assado: [0, 40, 12, 1.1, 240],
  frango_assado_feira: [0, 30, 14, 1.2, 230],
  peru_natal: [0, 0, 14, 0.6, 175],
  pato_assado: [0, 23, 12, 2.7, 252],
  pato_assado_pele: [0, 63, 11, 2.7, 204],
  pato_ensopado: [0, 20, 12, 2.6, 220],
  pato_frito: [0, 20, 12, 2.6, 230],
  pato_tucupi: [3, 30, 30, 2.5, 220],
  pato_cru: [6, 24, 11, 2.4, 271],
  calabresa: [0, 0, 10, 1, 250],
  salsicha: [0, 0, 10, 1.2, 180],
  molho_salsicha: [6, 25, 15, 1, 280],
  pao_molho_salsicha: [4, 15, 30, 1.6, 220],
  abiu: [10, 0, 15, 0.3, 150],
  ameixa: [5, 15, 6, 0.1, 160],
  atemoia: [20, 0, 20, 0.3, 250],
  banana_ouro: [8, 4, 3, 0.3, 350],
  cajamanga: [27, 20, 15, 0.3, 190],
  caju: [219, 10, 1, 0.2, 124],
  caqui: [30, 80, 18, 0.1, 160],
  carambola: [60, 5, 5, 0.2, 133],
  figo: [1, 5, 27, 0.2, 174],
  jabuticaba: [16, 0, 8, 0.1, 130],
  jaca: [15, 5, 11, 0.4, 234],
  jambo: [4, 10, 10, 0.2, 120],
  kiwi: [71, 4, 24, 0.3, 269],
  limao: [38, 1, 51, 0.2, 128],
  mexerica: [112, 34, 17, 0.1, 125],
  tangerina: [48, 34, 13, 0.1, 131],
  morango: [64, 1, 11, 0.3, 184],
  nespera: [3, 76, 16, 0.3, 266],
  pequi: [9, 600, 32, 0.3, 300],
  pessego: [3, 16, 3, 0.2, 124],
  pinha: [36, 0, 24, 0.3, 250],
  pitanga: [25, 75, 18, 0.4, 113],
  roma: [8, 0, 10, 0.3, 230],
  tamarindo: [7, 2, 37, 0.6, 628],
  umbu: [24, 15, 12, 0.4, 200],
  laranja_lima: [44, 11, 30, 0.1, 140],
  camu_camu: [2000, 0, 20, 0.5, 80],
  araca_boi: [40, 30, 15, 0.3, 150],
  biriba: [20, 0, 25, 0.5, 200],
  inga: [10, 0, 20, 0.5, 150],
  sapoti: [15, 3, 21, 0.8, 193],
  agriao: [60, 230, 133, 3.1, 218],
  almeirao: [3, 250, 20, 0.7, 250],
  chicoria: [6, 250, 45, 0.5, 300],
  rucula: [15, 119, 160, 1.5, 369],
  taioba: [20, 300, 140, 1.2, 500],
  repolho: [19, 5, 35, 0.2, 150],
  couve_flor: [24, 1, 16, 0.3, 142],
  cenoura_crua: [5, 830, 23, 0.2, 315],
  cebola: [5, 0, 14, 0.2, 176],
  pimentao: [100, 18, 9, 0.4, 174],
  berinjela: [1, 2, 9, 0.2, 123],
  quiabo: [16, 28, 77, 0.3, 135],
  maxixe: [10, 5, 21, 0.4, 220],
  jilo: [7, 10, 20, 0.3, 210],
  nabo: [10, 0, 30, 0.2, 190],
  rabanete: [10, 0, 21, 0.3, 233],
  palmito: [6, 0, 58, 0.3, 180],
  mandioquinha: [17, 7, 12, 0.4, 260],
  cara: [5, 0, 10, 0.3, 350],
  legumes_grelhados: [15, 200, 25, 0.5, 250],
  batata_doce_assada: [20, 960, 38, 0.7, 475],
  batata_doce_frita: [15, 700, 40, 0.8, 500],
  batata_assada: [10, 1, 15, 1, 535],
  batata_frita: [10, 0, 15, 0.8, 580],
  pure_batata: [8, 2, 25, 0.4, 350],
  macaxeira_assada: [11, 1, 19, 0.1, 100],
  inhame_assado: [7, 5, 15, 0.4, 600],
  frango_grelhado: [0, 6, 9, 0.4, 260],
  contrafile_grelhado: [0, 0, 5, 2.6, 330],
  bisteca_grelhada: [0, 0, 30, 0.9, 330],
  hamburguer_grelhado: [0, 0, 15, 2.4, 300],
  ovo_frito: [0, 150, 60, 1.8, 140],
  omelete: [0, 170, 55, 1.4, 120],
  sanduiche_natural: [5, 60, 90, 1.2, 200],
  misto_quente: [0, 60, 250, 1.3, 170],
  pao_com_ovo: [0, 80, 50, 1.6, 120],
  x_tudo: [3, 60, 100, 1.8, 220],
  cheeseburger: [1, 40, 120, 2.2, 210],
  hamburguer_sanduiche: [1, 10, 60, 2.3, 220],
  cachorro_quente: [3, 20, 50, 1.5, 180],
  lentilha: [1, 1, 16, 1.5, 220],
  suco_maracuja: [14, 30, 4, 0.2, 140],
  cafe: [0, 0, 3, 0, 50],
  amendoim: [0, 0, 39, 2.2, 650],
  castanha_para: [1, 0, 146, 2.3, 650],
};

/** Palavras-chave → alimento do catálogo. Ordem importa: termos mais específicos primeiro. */
const aliases: Array<[RegExp, string]> = [
  [/(galinha|frango)( ao molho)? (picante|apimentad[ao])/, "galinha_picante"],
  [
    /macarrao_sardinha|(macarr[aã]o|espaguete|macarronada) (de|ao molho de) sardinha/,
    "macarrao_sardinha",
  ],
  [
    /conservas? de (carne|boi)|carne( bovina| de boi)? (em|de) (conserva|lata)|carne enlatada|kitut\b/,
    "conserva_carne",
  ],
  [/pav[eê]s?(?![a-zà-ú])/, "pave_biscoito"],
  [/cho[ck]ot+on[ei]s?|chocopanetone|p[ae]n[ei]t+on[ei]s? (de|trufado de) chocolate/, "chocotone"],
  [/p[ae]n[ei]t+on[ei]s?(?![a-zà-ú])/, "panetone"],
  [
    /bolo (confeitado )?de anivers[aá]rio|bolo de festa de anivers[aá]rio/,
    "bolo_aniversario_confeitado",
  ],
  [/salgadinho_festa_carne/, "salgadinho_festa_carne"],
  [/salgadinho_festa_frango/, "salgadinho_festa_frango"],
  [
    /(bolinhas?|mini) (de )?esfi(r|h)r?as?|esfi(r|h)r?as? (em )?bolinhas?|bolinhas? esfi(r|h)r?a/,
    "esfirra_bolinha",
  ],
  [/salada_cenoura_beterraba/, "salada_cenoura_beterraba"],
  [/doces? de mel[aã]o|mel[aã]o (em calda|doce)/, "doce_melao"],
  // Chá de cidreira (erva-cidreira, melissa, capim-cidreira) e cozido de carne: antes dos genéricos.
  [/cidreira|melissa/, "cha_cidreira"],
  [
    /picadinho( de| com| do)?( carne| boi| bovin\w*)?|carne picada|carne em cubos/,
    "picadinho_carne",
  ],
  [
    /cozido( de| com| do)? (carne|boi|bovin|costela|m[uú]sculo|legumes)|^cozido\b|cozid[aã]o/,
    "cozido_carne",
  ],
  // Pato vem antes de "sopa" (ensopado) e dos genéricos.
  [/pato (no|ao|com) tucupi|arroz de pato no tucupi/, "pato_tucupi"],
  [/pato frito/, "pato_frito"],
  [/pato (em peda[cç]os )?(ensopado|cozido|guisado|de panela)|ensopado de pato/, "pato_ensopado"],
  [/pato (assado )?((com|c\/|na) ?pele)|pele de pato|magret/, "pato_assado_pele"],
  [/pato cru/, "pato_cru"],
  [/\bpato( assado| sem pele| grelhado)?\b/, "pato_assado"],
  [/pizza (de )?calabre[sz]a/, "pizza_calabresa"],
  [/pizza (a |à )?portuguesa/, "pizza_portuguesa"],
  [/pizza (de )?frango (com |e )?cheddar/, "pizza_frango_cheddar"],
  [/pizza (de )?frango/, "pizza_frango_catupiry"],
  [/pizza (de )?(4|quatro) queijos/, "pizza_quatro_queijos"],
  [/pizza (de )?marguerita|pizza margherita/, "pizza_marguerita"],
  [/pizza (de )?lombo/, "pizza_lombo"],
  [/pizza (de )?bacon/, "pizza_bacon"],
  [/pizza (de )?pepperoni|pizza (de )?salame/, "pizza_pepperoni"],
  [/pizza (de )?atum/, "pizza_atum"],
  [/pizza (a |à )?napolitana/, "pizza_napolitana"],
  [/pizza (de )?(vegetariana|legumes|palmito|milho|br[oó]colis)/, "pizza_vegetariana"],
  [/pizza (de )?carne (de sol|seca)|pizza nordestina/, "pizza_carne_sol"],
  [/pizza (doce )?(de )?banana/, "pizza_banana"],
  [/pizza (de )?(romeu e julieta|goiabada)/, "pizza_romeu_julieta"],
  [/pizza (de )?prest[ií]gio|pizza (de )?coco/, "pizza_prestigio"],
  [/pizza (de )?morango/, "pizza_morango_chocolate"],
  [/pizza (doce|de chocolate|de brigadeiro|de nutella|de ovomaltine)/, "pizza_chocolate"],
  [/pizza (de )?(mu[sç]{1,2}arela|queijo)/, "pizza"],
  [/p(ão|ao|ães|aes) de queijo/, "pao_queijo"],
  [/bolo (de trigo )?confeitado|bolo com cobertura|bolo de festa/, "bolo_trigo_confeitado"],
  [/bolo de trigo|bolo simples de trigo/, "bolo_trigo"],
  [/esfi(r|h)ra|esfiha/, "esfirra_carne"],
  [/frango frito (no|em|com) [oó]leo|frango frito sem empanar/, "frango_frito_oleo"],
  [/bife (acebolado|com cebola)|carne acebolada|bife a cavalo/, "bife_acebolado"],
  [/alm[oô]ndegas?|amondegas?|amôndegas?|bolinhas? de carne|bolinhos? de carne/, "almondega_carne"],
  [/azeitonas?/, "azeitona"],
  [
    /bife (frito|na frigideira)|bife frito (no|em|com) [oó]leo|carne (de boi )?frita (no|em|com) [oó]leo/,
    "bife_frito_oleo",
  ],
  [/coxinha(?! da asa)/, "coxinha_frango"],
  [/bolo de milho|bolo de fub[aá]/, "bolo_milho"],
  [/bolo de cenoura/, "bolo_cenoura"],
  [/bolo de leite/, "bolo_leite"],
  [/chocolate meio amargo|chocolate amargo|chocolate 70/, "chocolate_meio_amargo"],
  [/chocolate ao leite/, "chocolate_leite"],
  [/barra de chocolate/, "barra_chocolate"],
  [/sorvete|picol[eé] de creme|sundae/, "sorvete"],
  [/iogurte grego|yogurte grego/, "iogurte_grego"],
  [
    /queijo (da|de|na) regi[aã]o|queijo (colonial|artesanal|caseiro)|queijo da terra/,
    "queijo_regional",
  ],
  [/cheetos|ch[ei]+tos|sheetos|chitos/, "salgadinho_cheetos"],
  [/cebolitos|milhitos|mylitos|militos/, "salgadinho_cebolitos"],
  [/pastel|past[eé]is/, "pastel"],
  [/leite condensado/, "leite_condensado"],
  [/creme de leite/, "creme_leite"],
  [/goiabada|doce de goiaba/, "goiabada"],
  [/doce de leite/, "doce_leite"],
  [/brigadeiros?|negrinhos?/, "brigadeiro"],
  [/doces? de coco|cocadas?/, "doce_coco"],
  [/p[eé]\s*-?de\s*-?moleque/, "pe_moleque"],
  [/miojo|macarr[aã]o instant[aâ]neo|lámen|lamen|nissin/, "macarrao_instantaneo"],
  [/catchup|ketchup/, "ketchup"],
  [/maionese/, "maionese"],
  [/cebola (de |em )?palha|cebola frita( crocante)?|cebola crocante/, "cebola_palha"],
  [
    /pimentas? (da terra|de cheiro|malagueta|murupi|biquinho|dedo.de.mo[cç]a)|\bpimenta\b/,
    "pimenta_terra",
  ],
  [/nescafe_leite_lata/, "nescafe_leite_lata"],
  [/ninho_integral_preparado/, "ninho_integral_preparado"],
  [
    /caf[eé][ _]com[ _]leite (de gado|de vaca|fresco|da fazenda|da regi[aã]o|regional)/,
    "cafe_leite_gado",
  ],
  [/caf[eé][ _]com[ _]leite desnatado/, "cafe_leite_desnatado"],
  [/leite desnatado/, "leite_desnatado"],
  [/leite em p[oó] (dissolvido|reconstitu[ií]do)|leite de p[oó]/, "leite_po_dissolvido"],
  [/vitamina de banana/, "vitamina_banana"],
  [/vitamina de mam[aã]o/, "vitamina_mamao"],
  [/suco( natural)? de laranja/, "suco_laranja"],
  [/suco( natural)? de caju/, "suco_caju"],
  [/suco( natural)? de abacaxi/, "suco_abacaxi"],
  [/suco( natural)? de manga/, "suco_manga"],
  [/suco( natural)? de cupua[cç]u/, "suco_cupuacu"],
  [/suco( natural)? de (tapereb[aá]|caj[aá])/, "suco_caja"],
  [/suco( natural)? de melancia/, "suco_melancia"],
  [/suco( natural)? de ma[cç][aã]/, "suco_maca"],
  [/limonada|suco( natural)? de lim[aã]o/, "limonada"],
  [/n[eé]ctar|suco (de )?(caixinha|industrializado|de pacote)/, "suco_caixinha"],
  [/caf[eé][ _]com[ _]leite em p[oó]/, "cafe_leite_po"],
  [/leite em p[oó] desnatado/, "leite_po_desnatado"],
  [/leite em p[oó]|leite ninho/, "leite_po_integral"],
  [/cereal_com_leite/, "cereal_com_leite"],
  [/leite integral|leite de (vaca|gado)/, "leite_integral"],
  [/nescaf[eé]|caf[eé] sol[uú]vel/, "cafe_soluvel"],
  [/bai[aã]o de dois/, "baiao_dois"],
  [
    /sopao_macarrao_verdura|sop[aã]o (com|de) macarr[aã]o|sopa (com|de) macarr[aã]o|macarr[aã]o com sop[aã]o/,
    "sopao_macarrao_verdura",
  ],
  [/sop[aã]o de carne|sopa de carne|sop[aã]o/, "sopao_carne"],
  [/sopa de frango (com|e) arroz|canja/, "sopa_frango_arroz"],
  [/sopa de frango/, "sopa_frango_legumes"],
  [/sopa de (legumes|verduras)/, "sopa_legumes"],
  [
    /quibe (de carne|frito de carne|de trigo)|quibe tradicional|kibe (de carne|tradicional)/,
    "quibe_carne_frito",
  ],
  [/(quibe|kibe) de (macaxeira|mandioca|aipim)/, "quibe_macaxeira"],
  [/pasta de amendoim|manteiga de amendoim/, "pasta_amendoim"],
  [/mu[sç]{1,2}arela|mozarela|mozzarella/, "queijo_mussarela"],
  [/queijo prato/, "queijo_prato"],
  [/p[aã]o (de )?massa fina|massa fina/, "pao_massa_fina"],
  [/suco( natural)? de acerola/, "suco_acerola"],
  [/suco( natural)? de graviola/, "suco_graviola"],
  [/salada de frutas?/, "salada_frutas"],
  [/mangaba/, "mangaba"],
  [/pitai?a|pitaya/, "pitaia"],
  [/couve crua/, "couve_crua"],
  [/cheiro.verde|salsinha|\bsalsa\b/, "cheiro_verde"],
  [/cebolinha/, "cebolinha"],
  [/coentro/, "coentro"],
  [/mostarda/, "mostarda_folha"],
  [/acelga/, "acelga"],
  [/piment[aã]o vermelho/, "pimentao_vermelho"],
  [/piment[aã]o amarelo/, "pimentao_amarelo"],
  [/br[oó]colis cru/, "brocolis_cru"],
  [/feij[aã]o.(de.corda|verde|fradinho|caupi)/, "feijao_corda"],
  [/gr[aã]o.de.bico/, "grao_bico"],
  [/sans?u[ií]che|sanduba/, "sanduiche_natural"],
  [/abiu/, "abiu"],
  [/ameixa/, "ameixa"],
  [/atem[oó]i?a/, "atemoia"],
  [/banana ouro|banana-ouro/, "banana_ouro"],
  [/caj[aá].?manga/, "cajamanga"],
  [/castanha[- ]de[- ]caju|castanha de caju|castanha caju/, "castanha_caju"],
  [/caju\b/, "caju"],
  [/caqui/, "caqui"],
  [/carambola/, "carambola"],
  [/figo/, "figo"],
  [/jabuticaba/, "jabuticaba"],
  [/\bjaca\b/, "jaca"],
  [/jambo/, "jambo"],
  [/kiwi/, "kiwi"],
  [/lim[aã]o/, "limao"],
  [/mexerica|bergamota/, "mexerica"],
  [/tangerina|ponc[aã]|pocan/, "tangerina"],
  [/morango/, "morango"],
  [/n[eê]spera/, "nespera"],
  [/pequi/, "pequi"],
  [/p[eê]ssego/, "pessego"],
  [/pinha|fruta.do.conde/, "pinha"],
  [/pitanga/, "pitanga"],
  [/rom[aã]( |$)/, "roma"],
  [/tamarindo/, "tamarindo"],
  [/umbu|imbu/, "umbu"],
  [/laranja.?lima/, "laranja_lima"],
  [/camu.?camu/, "camu_camu"],
  [/ara[cç][aá].?boi/, "araca_boi"],
  [/birib[aá]/, "biriba"],
  [/\bing[aá]( |$)/, "inga"],
  [/sapoti/, "sapoti"],
  [/agri[aã]o/, "agriao"],
  [/almeir[aã]o/, "almeirao"],
  [/chic[oó]ria|escarola/, "chicoria"],
  [/r[uú]cula/, "rucula"],
  [/taioba/, "taioba"],
  [/repolho/, "repolho"],
  [/couve.?flor/, "couve_flor"],
  [/cenoura (crua|ralada)|salada de cenoura/, "cenoura_crua"],
  [/cebola/, "cebola"],
  [/piment[aã]o/, "pimentao"],
  [/berinjela/, "berinjela"],
  [/quiabo/, "quiabo"],
  [/maxixe/, "maxixe"],
  [/jil[oó]/, "jilo"],
  [/\bnabo/, "nabo"],
  [/rabanete/, "rabanete"],
  [/palmito/, "palmito"],
  [/mandioquinha|batata.?baroa|batata.?salsa/, "mandioquinha"],
  [/^car[aá]( |$)|car[aá] cozido/, "cara"],
  [
    /legumes (grelhados|assados|na brasa)|(abobrinha|berinjela|piment[aã]o) (grelhad|assad)[oa]/,
    "legumes_grelhados",
  ],
  [/batata.?doce (assada|grelhada|na brasa|no forno|na airfryer)/, "batata_doce_assada"],
  [/batata.?doce frita/, "batata_doce_frita"],
  [/batata (inglesa )?(assada|grelhada|r[uú]stica|no forno|na airfryer)/, "batata_assada"],
  [/batata (inglesa )?frita|batatas fritas/, "batata_frita"],
  [/pur[eê] de batata/, "pure_batata"],
  [/(macaxeira|mandioca|aipim) (assad|grelhad)[ao]/, "macaxeira_assada"],
  [/inhame (assado|grelhado)/, "inhame_assado"],
  [
    /frango (ao|com|de|no) molho|frango ensopado|frango (a )?cabidela|molho de frango/,
    "frango_molho",
  ],
  [/frango grelhado|fil[eé] de frango|peito de frango( grelhado)?/, "frango_grelhado"],
  [/fil[eé] (mignon )?(na|de) chapa|fil[eé] mignon na chapa/, "file_mignon_chapa"],
  [/carne (bovina )?(na|de) chapa|bife (na|de) chapa|contra.?fil[eé] na chapa/, "carne_chapa"],
  [/pipoca (de )?micro.?ondas|pipoca (com )?manteiga|pipoca de cinema/, "pipoca_microondas"],
  [/pipoca/, "pipoca"],
  [/\bbife|contra.?fil[eé]|carne grelhada|alcatra grelhada/, "contrafile_grelhado"],
  [/bisteca|costeleta de porco/, "bisteca_grelhada"],
  [/hamb[uú]rguer (grelhado|caseiro|na chapa)|carne de hamb[uú]rguer/, "hamburguer_grelhado"],
  [/ovos? fritos?/, "ovo_frito"],
  [/omelete|ovos? mexidos?/, "omelete"],
  [
    /sandu[ií]che natural|sanduba natural|sandu[ií]che de frango|sandu[ií]che|sanduba/,
    "sanduiche_natural",
  ],
  [/misto( quente| frio)?\b|queijo quente/, "misto_quente"],
  [/p[aã]o_com_ovo/, "pao_com_ovo"],
  [/x.?tudo/, "x_tudo"],
  [/x.?(burguer|burger|salada|bacon|egg)|cheese.?burg/, "cheeseburger"],
  [/hamb[uú]rguer/, "hamburguer_sanduiche"],
  [/pao_molho_salsicha/, "pao_molho_salsicha"],
  [/cachorro.quente|hot.?dog/, "cachorro_quente"],
  [/(macaxeira|mandioca|aipim) frita/, "mandioca_frita"],
  [/farofa (de|com|c\/) (charque|carne[- ]seca|carne de sol|jab[aá])/, "farofa_charque"],
  [/farofa/, "farofa"],
  [/cuscuz/, "cuscuz"],
  [/(quibe|kibe)( acreano)?( de arroz)?/, "quibe_arroz"],
  [/feij[aã]o[- ]preto/, "feijao_preto"],
  [/suco( natural)? de goiaba/, "suco_goiaba"],
  [/quinari_zero/, "quinari_zero"],
  [/guarana_antarctica_zero/, "guarana_antarctica_zero"],
  [/refrigerante_zero/, "refrigerante_zero"],
  [/heineken/, "cerveja_heineken"],
  [/brahma/, "cerveja_brahma"],
  [/budweiser/, "cerveja_budweiser"],
  [/itaipava/, "cerveja_itaipava"],
  [/stella( artois)?/, "cerveja_stella"],
  [/vinho branco/, "vinho_branco"],
  [/vinho( tinto)?|\\btaça de vinho/, "vinho_tinto"],
  [/champ(anhe|agne)|espumante|prosecco/, "espumante"],
  [/cerveja skol|\bskol\b/, "cerveja_skol"],
  [/cerveja amstel|\bamstel\b/, "cerveja_amstel"],
  [/isot[oô]nic\w*|gatorade|powerade|sport ?drink|hidrot[oô]nic\w*/, "isotonico"],
  [
    /(energ[eé]tico|red ?bull|monster|\btnt\b|\bbaly\b|fusion).{0,20}(zero|sugar ?free|sem a[cç][uú]car|diet)/,
    "energetico_zero",
  ],
  [/energ[eé]tico|red ?bull|monster|\btnt\b|\bbaly\b|fusion energ/, "energetico"],
  [/\bsoro\b|reidrata[cç][aã]o|pedialyte|floralyte|rehidrat|hidrafix/, "soro_reidratacao"],
  [/whey|shake (de )?prote[ií]na|shake proteico/, "whey_shake"],
  [/coca.?cola|\bcoca\b/, "coca_cola"],
  [
    /guaran[aá] (do acre|regional|bar[eé]|tuchaua|cajueiro)|\bbar[eé]\b|tuchaua/,
    "guarana_regional",
  ],
  [/guaran[aá] antarctica|\bguaran[aá]\b/, "guarana_antarctica"],
  [/fanta (de )?uva|refrigerante (de )?uva/, "fanta_uva"],
  [/fanta laranja|refrigerante (tipo |de )?laranja/, "fanta_laranja"],
  [
    /suco (artificial|em p[oó]|de p[oó]|de saquinho)( de laranja)?|refresco em p[oó]|\btang\b/,
    "suco_artificial_laranja",
  ],
  [/[aá]gua t[oô]nica/, "agua_tonica"],
  [/cerveja|chope/, "cerveja"],
  [/caldo de cana|garapa/, "caldo_cana"],
  [/ch[aá] preto|ch[aá] mate|\bmate\b/, "cha_preto"],
  [/suco de uva/, "suco_uva"],
  [/peixe (frito )?empanado|peixe frito (na|com) farinha|pescada empanada/, "peixe_frito_empanado"],
  [/peixe frito (sem farinha|sem empanar|puro|simples)/, "peixe_frito_simples"],
  [/carne de porco assada|porco assado|pernil/, "pernil_assado"],
  [/lombo/, "lombo_assado"],
  [/peixe cozido|caldeirada|peixe ensopado/, "peixe"],
  [/carne( bovina| de boi| de gado)? assada/, "carne_assada"],
  [/banana[- ]ma[cç][aã]/, "banana_maca"],
  [/banana[- ]nanica/, "banana_nanica"],
  [/banana[- ]pacov[aã]/, "banana_pacova"],
  [/farinha de (mandioca|macaxeira)/, "farinha"],
  [/ma[cç][aã]( |$)/, "maca"],
  [/\bpera\b|\bpêra\b/, "pera"],
  [/(?<!suco de )maracuj[aá]/, "maracuja"],
  [/inhame/, "inhame"],
  [/chuchu/, "chuchu"],
  [/abobrinha/, "abobrinha"],
  [/vagem/, "vagem"],
  [/pepino/, "pepino"],
  [/mel[aã]o/, "melao"],
  [/ervilha/, "ervilha"],
  [/^coco|coco (fresco|ralado|seco)/, "coco"],
  [/(?<!colheres? de )\bch[aá]( |$)|camomila|erva.doce|capim.santo/, "cha_camomila"],
  [/granola/, "granola"],
  [/neston/, "neston"],
  [/mucilon/, "mucilon"],
  [/pamonha_de_coco/, "pamonha_coco"],
  [/pamonha (salgada|de sal|de queijo|com queijo)/, "pamonha_salgada"],
  [/pamonha/, "pamonha"],
  // No Norte/Nordeste "canjica" é o mingau de milho verde com leite; a de milho branco em grão é mungunzá.
  [/canjica (de )?milho branco|canjica branca|canjica de grão|canjica em grão/, "mungunza"],
  [/canjica|curau|mingau de milho( verde)?/, "canjica"],
  [/mungunz[aá]|munguz[aá]|chá de burro/, "mungunza"],
  [
    /bananas?(-| )?(comprida |da terra )?verdes?(-| )?fritas?|chips de banana|tost[aã]o de banana/,
    "banana_verde_frita",
  ],
  [
    /rapadura (de|com) banana|banana (em )?rapadura|banana doce em barra|bananinha/,
    "rapadura_banana",
  ],
  [/rapadura (de|com) coco|coco (em )?rapadura/, "rapadura_coco"],
  [/doce de banana|bananas? doces?|bananada/, "doce_banana"],
  [
    /bananas?(-| )?(comprida |da terra |prata |nanica )?fritas? (salgad[ao]s?|com sal)/,
    "banana_frita_salgada",
  ],
  [
    /bananas?(-| )?(comprida |da terra |prata |nanica )?fritas? (doces?|com a[cç][uú]car|com canela|caramelizad[ao]s?)/,
    "banana_frita_doce",
  ],
  [/bananas?(-| )?(comprida |da terra |prata |nanica )?fritas?/, "banana_frita"],
  [/a[cç]a[ií] (na tigela|no copo|com xarope|ado[cç]ado|com guaran[aá])/, "acai_acucar"],
  [/abacatada|vitamina de abacate|abacate batido/, "abacatada"],
  [/suco de goiaba/, "suco_goiaba"],
  [/mingau de aveia/, "mingau_aveia_leite"],
  [/mingau de (maisena|maizena|amido)/, "mingau_maisena"],
  [/cereal|sucrilhos|corn ?flakes|flocos de milho/, "cereal_milho"],
  [/gramix[oó]|a[cç][uú]car (macaco|mascavo|preto)|rapadura/, "acucar_gramixo"],
  [/pizza/, "pizza"],
  [/feijoada (enlatada|em lata|de lata|latada|em latada)|lata de feijoada/, "feijoada_lata"],
  [/feij(oada|[aã]o) (de|com|c\/) charque|charque com feij[aã]o/, "feijoada_charque"],
  [/vatap[aá]/, "vatapa"],
  [
    /feij(oada|[aã]o) (de|com|c\/) (jab[aá]|carne[- ]seca|carne de sol)|jab[aá] com feij[aã]o/,
    "feijoada_jaba",
  ],
  [/feijoada/, "feijoada"],
  [/macarronada|macarr[aã]o (ao|à|a) bolonhesa|espaguete (ao|à|a) bolonhesa/, "macarronada"],
  [/crepioca/, "crepioca"],
  [/(?<!colheres? de )sopa/, "sopa_carne_legumes"],
  [/panelada|dobradinha|bucho/, "panelada"],
  [/churrasco|picanha|espetinho|costela/, "churrasco"],
  [/carne assada|assado de panela|lagarto/, "carne_assada"],
  [
    /frango (assado )?(de|da|na) (feira|padaria|televis[aã]o|tv|rua|espeto|churrasqueira)|frango de padaria|frango de televis[aã]o|frango no espeto|frango_assado_feira/,
    "frango_assado_feira",
  ],
  [/frango assado|galeto/, "frango_assado"],
  [/arroz integral/, "arroz_integral"],
  [/arroz/, "arroz"],
  [/feij[aã]o preto/, "feijao_preto"],
  [/feij[aã]o/, "feijao"],
  [/nescafe_leite_lata/, "nescafe_leite_lata"],
  [/ninho_integral_preparado/, "ninho_integral_preparado"],
  [
    /caf[eé][ _]com[ _]leite (de gado|de vaca|fresco|da fazenda|da regi[aã]o|regional)/,
    "cafe_leite_gado",
  ],
  [/caf[eé][ _]com[ _]leite em p[oó]|leite em p[oó]|leite ninho/, "cafe_leite_po"],
  [/caf[eé][ _]com[ _]leite|pingado/, "cafe_com_leite"],
  [/nescau/, "nescau_leite_pronto"],
  [/achocolatado|toddy|chocolate quente/, "achocolatado"],
  [/visconti|p[aã]o 36% integral/, "pao_forma_visconti_36_integral"],
  [/bauducco|fermenta[cç][aã]o natural/, "pao_forma_bauducco_fermentacao_natural"],
  [/p[aã]o (de forma )?integral/, "pao_integral"],
  [/p[aã]o de forma/, "pao_forma"],
  [/p[aã]o|p[aã]ozinho|cacetinho/, "pao_frances"],
  [/manteiga/, "manteiga"],
  [/margarina/, "margarina"],
  [/queijo coalho|queijo assado/, "queijo_coalho"],
  [/requeij[aã]o/, "requeijao"],
  [/queijo|mu[cç]arela|mussarela/, "queijo_minas"],
  [/presunto|peito de peru/, "presunto"],
  [/\bperu\b/, "peru_natal"],
  [/bolo/, "bolo_simples"],
  [
    /(biscoito|bolacha)s? (recheado|de chocolate|oreo|trakinas)|bolacha recheada|biscoito recheado|oreo|trakinas/,
    "biscoito_recheado",
  ],
  [/(biscoito|bolacha)s? (doce|(de )?mai[sz]ena|de leite|maria)/, "biscoito_doce"],
  [
    /(bolacha|biscoito)s? (de )?miragina|miragina (bolacha|biscoito|[aá]gua e sal)|[aá]gua e sal miragina/,
    "bolacha_miragina_agua_sal",
  ],
  [
    /cream cracker|biscoito salgado|bolacha salgada|[aá]gua e sal|biscoito|bolacha/,
    "biscoito_salgado",
  ],
  [/macarr[aã]o|espaguete|massa/, "macarrao"],
  [/baixaria/, "baixaria"],
  [/carne mo[ií]da/, "carne_moida"],
  [/calabresa/, "calabresa"],
  [/molho de salsicha|salsicha (no|ao|com) molho|salsicha refogada/, "molho_salsicha"],
  [/salsicha/, "salsicha"],
  [/lingui[cç]a/, "linguica"],
  [/pirarucu/, "pirarucu"],
  [/tambaqui/, "tambaqui"],
  [/banana cozida|banana comprida cozida/, "banana_cozida"],
  [/mingau de banana/, "mingau_banana"],
  [/[aá]gua de coco/, "agua_coco"],
  [/refrigerante|refri\b|coca/, "refrigerante"],
  [/cupua[cç]u/, "cupuacu"],
  [/buriti/, "buriti"],
  [/tucum[aã]/, "tucuma"],
  [/pupunha/, "pupunha"],
  [/graviola/, "graviola"],
  [/bacuri/, "bacuri"],
  [/tapereb[aá]|caj[aá]/, "tapereba"],
  [/tacac[aá]/, "tacaca"],
  [/jambu/, "jambu"],
  [/caldo de piranha|piranha/, "caldo_piranha"],
  [/galinha caipira/, "galinha_caipira"],
  [/pa[cç]oca de carne/, "pacoca_carne_sol"],
  [/charque (cru|seco|salgado)/, "charque_cru"],
  [/charque/, "charque_cozido"],
  [
    /carne (de sol|seca) (assad|grelhad|na brasa|na chapa)|(assad|grelhad)[ao] de carne (de sol|seca)/,
    "carne_sol_assada",
  ],
  [/carne de sol|carne seca/, "carne_sol"],
  [/matrinx[aã]/, "matrinxa"],
  [/jaraqui/, "jaraqui"],
  [/beiju/, "beiju"],
  [/chib[eé]/, "chibe"],
  [/farinha d.?[aá]gua|farinha de cruzeiro/, "farinha_agua"],
  [/milho/, "milho_cozido"],
  [/quibe/, "quibe_arroz"],
  [/frango frito|frito de frango|frango empanado/, "frango_frito"],
  [/sobrecoxa|coxa( de frango)?|coxinha da asa/, "frango_coxa"],
  [/peito de (frango|galinha)/, "frango"],
  [/frango|galinha/, "frango_cozido"],
  [/sardinha (em|de) lata|sardinha enlatada|lata de sardinha/, "sardinha_lata"],
  [/peixe frito|pescada frita|fil[eé] de peixe frito|til[aá]pia frita/, "peixe_frito"],
  [/til[aá]pia/, "tilapia"],
  [/sardinha/, "sardinha"],
  [/peixe/, "peixe"],
  [/carne|bife|patinho|alcatra/, "carne"],
  [/ovos?\b/, "ovo"],
  [/iogurte/, "iogurte"],
  [/leite/, "leite"],
  [/caf[eé]/, "cafe"],
  [/suco de maracuj[aá]|suco/, "suco_maracuja"],
  [/banana nanica/, "banana_nanica"],
  [/banana ma[cç][aã]/, "banana_maca"],
  [/banana comprida|banana da terra/, "banana_comprida"],
  [/banana/, "banana_prata"],
  [/laranja/, "laranja"],
  [/acerola/, "acerola"],
  [/goiaba/, "goiaba"],
  [/manga/, "manga"],
  [/mam[aã]o/, "mamão"],
  [/ma[cç][aã]\b/, "maca"],
  [/melancia/, "melancia"],
  [/abacaxi/, "abacaxi"],
  [/uva/, "uva"],
  [/abacate/, "abacate"],
  [/a[cç]a[ií]/, "acai"],
  [/cenoura/, "cenoura"],
  [/ab[oó]bora/, "abobora"],
  [/br[oó]colis/, "brocolis"],
  [/couve/, "couve"],
  [/espinafre/, "espinafre"],
  [/tomate/, "tomate"],
  [/alface|salada/, "alface"],
  [/beterraba/, "beterraba"],
  [/batata doce|batata-doce/, "batata_doce"],
  [/batata/, "batata"],
  [/macaxeira|mandioca|aipim/, "macaxeira"],
  [/cuscuz/, "cuscuz"],
  [/mingau/, "mingau_aveia"],
  [/aveia/, "aveia"],
  [/tapioca/, "tapioca"],
  [/a[cç][uú]car/, "acucar"],
  [/^(?!.*p[aã]o de mel).*\bmel\b/, "mel"],
  [/farofa/, "farofa"],
  [/farinha/, "farinha"],
  [/lentilha/, "lentilha"],
  [/amendoim/, "amendoim"],
  [/castanha/, "castanha_para"],
  [/azeite/, "azeite"],
  [/\bchocolate\b/, "barra_chocolate"],
];

/** Porção padrão em gramas/ml quando o usuário não informa a quantidade. */
const defaultPortion: Record<string, number> = {
  pimenta_terra: 5,
  cebola_palha: 10,
  macarrao_instantaneo: 270,
  feijoada_lata: 250,
  sardinha_lata: 90,
  ketchup: 15,
  maionese: 15,
  suco_laranja: 250,
  suco_caju: 250,
  suco_abacaxi: 250,
  suco_manga: 250,
  suco_cupuacu: 250,
  suco_caja: 250,
  suco_melancia: 250,
  suco_maca: 250,
  limonada: 250,
  suco_caixinha: 250,
  cafe_leite_desnatado: 200,
  leite_desnatado: 200,
  leite_po_dissolvido: 200,
  vitamina_banana: 300,
  vitamina_mamao: 300,
  baiao_dois: 200,
  sopa_legumes: 300,
  quibe_macaxeira: 80,
  cafe_soluvel: 150,
  leite_integral: 200,
  leite_po_integral: 26,
  leite_po_desnatado: 26,
  cereal_com_leite: 230,
  pasta_amendoim: 15,
  queijo_mussarela: 30,
  queijo_prato: 30,
  pao_massa_fina: 50,
  suco_acerola: 250,
  suco_graviola: 250,
  salada_frutas: 150,
  mangaba: 80,
  pitaia: 150,
  couve_crua: 40,
  cheiro_verde: 5,
  cebolinha: 5,
  coentro: 5,
  mostarda_folha: 40,
  acelga: 40,
  pimentao_vermelho: 30,
  pimentao_amarelo: 30,
  brocolis_cru: 60,
  feijao_corda: 100,
  grao_bico: 100,
  arroz: 120,
  arroz_integral: 120,
  feijao: 100,
  feijao_preto: 100,
  frango: 120,
  frango_cozido: 120,
  frango_coxa: 110,
  frango_frito: 120,
  frango_frito_oleo: 120,
  bife_frito_oleo: 100,
  esfirra_carne: 80,
  bolo_aniversario_confeitado: 100,
  salgadinho_festa_carne: 35,
  salgadinho_festa_frango: 35,
  esfirra_bolinha: 25,
  salada_cenoura_beterraba: 100,
  coxinha_frango: 100,
  quibe_carne_frito: 80,
  bolo_trigo_confeitado: 80,
  pao_forma_visconti_36_integral: 50,
  pao_forma_bauducco_fermentacao_natural: 50,
  pao_forma: 50,
  frango_molho: 150,
  bolo_milho: 60,
  bolo_cenoura: 80,
  bolo_leite: 60,
  sorvete: 60,
  barra_chocolate: 30,
  chocolate_leite: 30,
  chocolate_meio_amargo: 30,
  iogurte_grego: 170,
  queijo_regional: 40,
  pao_queijo: 25,
  pastel: 80,
  leite_condensado: 20,
  creme_leite: 30,
  goiabada: 30,
  doce_leite: 20,
  pe_moleque: 25,
  brigadeiro: 20,
  doce_coco: 40,
  carne: 120,
  peixe: 120,
  tilapia: 120,
  sardinha: 80,
  ovo: 50,
  iogurte: 170,
  leite: 200,
  cafe: 100,
  suco_maracuja: 250,
  banana_prata: 80,
  banana_nanica: 100,
  banana_maca: 70,
  banana_comprida: 150,
  laranja: 150,
  acerola: 100,
  goiaba: 150,
  manga: 150,
  mamão: 150,
  maca: 130,
  melancia: 200,
  abacaxi: 100,
  uva: 100,
  abacate: 100,
  acai: 200,
  pao_frances: 50,
  pao_integral: 50,
  manteiga: 10,
  margarina: 10,
  queijo_coalho: 40,
  queijo_minas: 30,
  requeijao: 15,
  presunto: 30,
  cafe_com_leite: 200,
  achocolatado: 200,
  bolo_simples: 60,
  bolo_trigo: 60,
  biscoito_salgado: 30,
  // Porção do rótulo: 30 g = 10 bolachas.
  bolacha_miragina_agua_sal: 30,
  biscoito_doce: 30,
  biscoito_recheado: 36,
  macarrao: 150,
  carne_moida: 100,
  linguica: 60,
  cafe_leite_gado: 200,
  cafe_leite_po: 200,
  nescafe_leite_lata: 110,
  ninho_integral_preparado: 200,
  nescau_leite_pronto: 200,
  agua_coco: 300,
  refrigerante: 350,
  pirarucu: 120,
  tambaqui: 120,
  baixaria: 250,
  banana_cozida: 120,
  cupuacu: 100,
  buriti: 50,
  tucuma: 50,
  pupunha: 100,
  graviola: 100,
  bacuri: 80,
  tapereba: 100,
  jambu: 30,
  tacaca: 400,
  caldo_piranha: 300,
  galinha_caipira: 120,
  carne_sol: 100,
  carne_sol_assada: 100,
  charque_cozido: 80,
  charque_cru: 80,
  farofa_charque: 60,
  feijoada_charque: 300,
  vatapa: 100,
  galinha_picante: 150,
  macarrao_sardinha: 250,
  conserva_carne: 80,
  pave_biscoito: 120,
  panetone: 80,
  chocotone: 80,
  mel: 15,
  salgadinho_cheetos: 40,
  salgadinho_cebolitos: 25,
  pacoca_carne_sol: 80,
  matrinxa: 120,
  jaraqui: 120,
  mingau_banana: 250,
  beiju: 50,
  chibe: 250,
  farinha_agua: 30,
  milho_cozido: 100,
  quibe_arroz: 80,
  pamonha: 150,
  canjica: 150,
  mungunza: 250,
  banana_frita: 100,
  banana_verde_frita: 80,
  doce_banana: 50,
  banana_frita_salgada: 100,
  banana_frita_doce: 100,
  rapadura_banana: 30,
  rapadura_coco: 30,
  doce_melao: 40,
  pamonha_salgada: 150,
  pamonha_coco: 160,
  acai_acucar: 300,
  abacatada: 250,
  suco_goiaba: 250,
  mingau_aveia_leite: 250,
  mingau_maisena: 250,
  cereal_milho: 30,
  acucar_gramixo: 15,
  acucar: 10,
  pizza: 110,
  pizza_calabresa: 110,
  pizza_portuguesa: 110,
  pizza_frango_catupiry: 110,
  pizza_quatro_queijos: 110,
  pizza_marguerita: 110,
  pizza_lombo: 110,
  pizza_chocolate: 110,
  pizza_frango_cheddar: 110,
  pizza_bacon: 110,
  pizza_pepperoni: 110,
  pizza_atum: 110,
  pizza_napolitana: 110,
  pizza_vegetariana: 110,
  pizza_carne_sol: 110,
  pizza_banana: 110,
  pizza_romeu_julieta: 110,
  pizza_prestigio: 110,
  pizza_morango_chocolate: 110,
  feijoada: 250,
  feijoada_jaba: 300,
  macarronada: 250,
  crepioca: 90,
  sopa_carne_legumes: 350,
  sopa_frango_legumes: 350,
  sopa_frango_arroz: 350,
  sopao_macarrao_verdura: 400,
  sopao_carne: 400,
  panelada: 300,
  churrasco: 150,
  carne_assada: 120,
  pernil_assado: 120,
  lombo_assado: 120,
  peixe_frito: 120,
  peixe_frito_empanado: 120,
  peixe_frito_simples: 120,
  refrigerante_zero: 350,
  refrigerante_laranja: 350,
  agua_tonica: 250,
  cerveja: 350,
  cerveja_skol: 350,
  cerveja_amstel: 350,
  cerveja_heineken: 350,
  cerveja_brahma: 350,
  cerveja_budweiser: 350,
  cerveja_itaipava: 350,
  cerveja_stella: 350,
  vinho_tinto: 150,
  vinho_branco: 150,
  espumante: 120,
  coca_cola: 350,
  isotonico: 500,
  energetico: 250,
  energetico_zero: 250,
  soro_reidratacao: 250,
  whey_shake: 280,
  guarana_antarctica: 350,
  guarana_regional: 350,
  fanta_laranja: 350,
  fanta_uva: 350,
  suco_artificial_laranja: 200,
  file_mignon_chapa: 150,
  carne_chapa: 150,
  pipoca: 30,
  pipoca_microondas: 40,
  caldo_cana: 300,
  cha_preto: 200,
  cha_cidreira: 200,
  cozido_carne: 350,
  picadinho_carne: 80,
  bife_acebolado: 100,
  almondega_carne: 60,
  azeitona: 30,
  suco_uva: 250,
  quinari_zero: 350,
  guarana_antarctica_zero: 350,
  frango_assado: 150,
  frango_assado_feira: 200,
  peru_natal: 150,
  pato_assado: 150,
  pato_assado_pele: 150,
  pato_ensopado: 150,
  pato_frito: 150,
  pato_tucupi: 300,
  pato_cru: 150,
  calabresa: 60,
  salsicha: 50,
  molho_salsicha: 100,
  pao_molho_salsicha: 150,
  abiu: 100,
  ameixa: 70,
  atemoia: 150,
  banana_ouro: 40,
  cajamanga: 100,
  caju: 100,
  caqui: 110,
  carambola: 100,
  figo: 50,
  jabuticaba: 80,
  jaca: 100,
  jambo: 100,
  kiwi: 75,
  limao: 60,
  mexerica: 130,
  tangerina: 140,
  morango: 120,
  nespera: 60,
  pequi: 50,
  pessego: 100,
  pinha: 130,
  pitanga: 60,
  roma: 100,
  tamarindo: 30,
  umbu: 70,
  laranja_lima: 150,
  camu_camu: 50,
  araca_boi: 100,
  biriba: 120,
  inga: 50,
  sapoti: 100,
  agriao: 30,
  almeirao: 40,
  chicoria: 40,
  rucula: 30,
  taioba: 50,
  repolho: 50,
  couve_flor: 80,
  cenoura_crua: 50,
  cebola: 30,
  pimentao: 30,
  berinjela: 80,
  quiabo: 80,
  maxixe: 60,
  jilo: 60,
  nabo: 50,
  rabanete: 40,
  palmito: 50,
  mandioquinha: 130,
  cara: 130,
  legumes_grelhados: 120,
  batata_doce_assada: 130,
  batata_doce_frita: 100,
  batata_assada: 130,
  batata_frita: 100,
  pure_batata: 130,
  macaxeira_assada: 150,
  inhame_assado: 130,
  frango_grelhado: 120,
  contrafile_grelhado: 120,
  bisteca_grelhada: 120,
  hamburguer_grelhado: 90,
  ovo_frito: 50,
  omelete: 100,
  sanduiche_natural: 150,
  misto_quente: 120,
  pao_com_ovo: 100,
  x_tudo: 300,
  cheeseburger: 160,
  hamburguer_sanduiche: 150,
  cachorro_quente: 150,
  alface: 40,
  tomate: 60,
  cuscuz: 150,
  tapioca: 80,
  macaxeira: 150,
  batata: 130,
  batata_doce: 130,
  aveia: 30,
  farofa: 30,
  azeite: 8,
  castanha_para: 10,
  castanha_caju: 30,
  amendoim: 30,
};
const unitGrams: Array<[RegExp, number]> = [
  [/colher(es)? de sopa/, 25],
  [/colher(es)?/, 15],
  [/concha(s)?/, 100],
  [/\bbolas?\b/, 60],
  [/fatia(s)?/, 30],
  [/x[ií]cara(s)?/, 160],
  [/copo(s)?/, 200],
  [/prato(s)?/, 300],
  [/por[cç][aã]o|por[cç][oõ]es/, 0],
  [/unidade(s)?/, 0],
];
const numberWords: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  meio: 0.5,
  meia: 0.5,
};

const emptyNutrients = (): Nutrients => ({
  kcal: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  fiber: 0,
  vitC: 0,
  vitA: 0,
  calcium: 0,
  iron: 0,
  potassium: 0,
});
export function nutrientsFor(item: Ingredient, grams: number): Nutrients {
  const macros = portionNutrition(item, grams);
  const m = foodMicros[item.id] ?? [0, 0, 0, 0, 0];
  const f = grams / 100;
  return {
    kcal: macros.kcal ?? 0,
    protein: macros.protein ?? 0,
    carbs: macros.carbs ?? 0,
    fat: macros.fat ?? 0,
    fiber: macros.fiber ?? 0,
    vitC: m[0] * f,
    vitA: m[1] * f,
    calcium: m[2] * f,
    iron: m[3] * f,
    potassium: m[4] * f,
  };
}

/** Açúcar sem quantidade numa bebida: cerca de 10 g para cada 200 ml (estimativa). */
const sugarFor = (ml: number) => Math.max(5, Math.min(80, Math.round((10 * ml) / 200)));

/** Sal citado no texto, em gramas; sem quantidade, null. Colher de chá rasa ≈ 5 g; pitada ≈ 0,5 g. */
function saltGrams(segment: string) {
  const g = segment.match(/(\d+(?:[.,]\d+)?)\s*(g|gramas?)\b/);
  if (g) return Math.min(50, Number(g[1].replace(",", ".")));
  const count = segment.match(/\d+(?:[.,]\d+)?/)?.[0];
  const word = segment.match(/\b(um|uma|dois|duas|tr[eê]s|meia)\b/)?.[0];
  const n = count ? Number(count.replace(",", ".")) : word ? (numberWords[word] ?? 1) : 1;
  const unit = /pitada/.test(segment)
    ? 0.5
    : /sach[eê]/.test(segment)
      ? 1
      : /colher/.test(segment)
        ? /sopa/.test(segment)
          ? 15
          : /caf[eé]/.test(segment)
            ? 2
            : 5
        : 0;
  return unit ? Math.min(50, n * unit) : null;
}

const isAdditive = (id: string) => /^acucar|^mel$/.test(id);
const addedLabel = (id: string) =>
  id === "acucar_gramixo"
    ? "açúcar mascavo"
    : id === "mel"
      ? "mel"
      : id === "sal"
        ? "sal"
        : "açúcar";

/** O que foi colocado no alimento, com a quantidade: "10 g de açúcar". `lang` "en" evita a vírgula decimal. */
export const addedText = (added: AddedPart[] | undefined, lang = "pt-BR") =>
  (added ?? []).map(
    (a) => `${a.grams.toLocaleString(lang, { maximumFractionDigits: 1 })} g de ${addedLabel(a.id)}`,
  );

/** Junta açúcar, mel ou sal ao alimento: a quantidade dele não muda, os nutrientes somam. */
function mix(food: ParsedFood, part: AddedPart, nutrients?: Nutrients): ParsedFood {
  const added = [...(food.added ?? [])];
  const had = added.findIndex((a) => a.id === part.id);
  if (had >= 0)
    added[had] = {
      ...part,
      grams: added[had].grams + part.grams,
      estimated: part.estimated || added[had].estimated,
    };
  else added.push(part);
  const base = (food.added ? (ingredientById.get(food.id)?.name ?? food.name) : food.name)
    .split(/,|\s\(/)[0]
    .replace(/ sem a[cç][uú]car/i, "")
    .trim();
  return {
    ...food,
    name: `${base} com ${added.map((a) => addedLabel(a.id)).join(" e ")}`,
    nutrients: nutrients ? sumNutrients([food.nutrients, nutrients]) : food.nutrients,
    added,
  };
}

/** Trecho que é só açúcar, mel ou sal ("2 colheres de açúcar"), sem nenhum alimento. */
export function isOnlyAdditive(text: string) {
  const foods = parseFoodText(text);
  return foods.length
    ? foods.every((f) => isAdditive(f.id))
    : /^[\d\s,.a-zà-ú]*\bsal\b/i.test(text);
}

const FRUIT_IN_JUICE =
  "laranja|lim[aã]o|ma[cç][aã]|abacaxi|manga|mam[aã]o|morango|acerola|maracuj[aá]|melancia|mel[aã]o|uva|goiaba|caju|beterraba|cenoura|couve|gengibre|hortel[aã]|banana|kiwi|pepino";

/** Reconhece alimentos e quantidades em um texto livre. `liquidMl` é usado quando o registro é de um líquido. */
export function parseFoodText(text: string, liquidMl?: number | null): ParsedFood[] {
  // Preparos que levam "com" no nome não devem ser separados em dois alimentos.
  const source = text
    .toLowerCase()
    .normalize("NFC")
    .replace(/nescaf[eé] com leite (cremoso|\(?lata\)?)/g, "nescafe_leite_lata")
    .replace(/[()]/g, " ")
    // "com pele"/"sem pele" descreve o preparo, não é outro alimento (o "com" separaria em dois itens).
    .replace(/\s+(com|sem) pele\b/g, " ")
    .replace(/\s{2,}/g, " ")
    // Colher de chá é medida, não a bebida chá.
    .replace(/(colher(?:es)?|colherinhas?) (?:de )?ch[aá](?![a-zà-ú])/g, "$1_pequena")
    // O açúcar que já é da fruta ou do alimento está na tabela dele: não vira outro item.
    .replace(
      /(,|;|\+|\be\b|\bcom\b)?\s*(o )?a[cç][uú]car (natural|pr[oó]prio|d[ao]s?( pr[oó]pri[ao]s?)? (frutas?|alimentos?|sucos?))( d[ao]s? (frutas?|alimentos?|sucos?))?/g,
      " ",
    )
    // "Adoçado" é açúcar no alimento, a menos que diga com o quê.
    .replace(/(?<!sem )\b(bem )?ado[cç]ad[oa]s? com\b/g, "com")
    .replace(/(?<!a[cç]a[ií] )(?<!sem )(?<!n[aã]o )\b(bem )?ado[cç]ad[oa]s?\b/g, "com açúcar")
    // Suco natural é um item só, mesmo com mais de uma fruta.
    .replace(/\bsucos? (natural|naturais)( d[eoa])? (?=[a-zà-ú])(?!com\b|e\b|sem\b)/g, "suco de ")
    .replace(
      new RegExp(
        `(suco de [a-zà-ú]+)((?: (?:com${liquidMl ? "|e" : ""}) (?:${FRUIT_IN_JUICE}))+)(?![a-zà-ú])`,
        "g",
      ),
      "$1",
    )
    // Gotas de chocolate e frutas são o próprio panetone.
    .replace(/(p[ae]n[ei]t+on[ei]s?) com (gotas de |recheio de )?chocolate/g, "chocotone")
    .replace(/(p[ae]n[ei]t+on[ei]s?) com (frutas( cristalizadas)?|uvas?( |-)passas?)/g, "$1")
    .replace(/(vitamina de [a-zà-ú]+) com leite(?! condensado| de coco)/g, "$1")
    .replace(
      /(leite )?ninho (leite )?integral( preparado| dissolvido)?|leite ninho (preparado|dissolvido)|copo de leite ninho/g,
      "ninho_integral_preparado",
    )
    .replace(/nescaf[eé] com leite em p[oó]/g, "café com leite em pó")
    .replace(/nescaf[eé] com leite desnatado/g, "café com leite desnatado")
    // Frases com "com/e/de" que são um prato só: viram um termo antes de dividir o texto.
    .replace(
      /salada de cenoura (com|e) beterraba|cenoura (com|e) beterraba/g,
      "salada_cenoura_beterraba",
    )
    .replace(
      /(salgadinhos?|salgados?)( de festa)? (com |de )?(recheio de |recheado (com|de) )?(carne( mo[ií]da)?)\b/g,
      "salgadinho_festa_carne",
    )
    .replace(
      /(salgadinhos?|salgados?)( de festa)? (com |de )?(recheio de |recheado (com|de) )?frango\b/g,
      "salgadinho_festa_frango",
    )
    .replace(/nescaf[eé] com leite/g, "café com leite")
    .replace(/caf[eé] com leite/g, "café_com_leite")
    .replace(/sop[aã]o (com|de) macarr[aã]o( e verduras?| e legumes)?/g, "sopao_macarrao_verdura")
    .replace(/sopa de frango (com|e) arroz( e legumes)?/g, "canja")
    .replace(
      /(guaran[aá] )?quinari( guaran[aá])?( zero| 0| diet| sem a[cç][uú]car)+/g,
      "quinari_zero",
    )
    .replace(
      /(guaran[aá] antarctica|guaran[aá] ant[aá]rtica|antarctica)( zero| 0| diet| sem a[cç][uú]car| zero a[cç][uú]car| 0 a[cç][uú]car)+/g,
      "guarana_antarctica_zero",
    )
    .replace(
      /(refrigerante|refri|coca(-| )?cola|coca|guaran[aá])( zero| 0| diet| light| sem a[cç][uú]car| zero a[cç][uú]car| 0 a[cç][uú]car)+/g,
      "refrigerante_zero",
    )
    .replace(/(mingau de [a-zà-ú]+) com leite/g, "$1")
    // Pão com molho de salsicha é um lanche só (não pão + molho separados).
    .replace(
      /p(?:[aã]o|[aã]es)( franc[eê]s| de sal)? (com|de|no|na) molho de salsicha/g,
      "pao_molho_salsicha",
    )
    // Pamonha com recheio de coco é um item só (o coco é o recheio, não um coco à parte).
    .replace(
      /pamonhas?( doce| salgada| de sal)? (com|de) (recheio de )?coco( ralado)?/g,
      "pamonha_de_coco",
    )
    // Canjica/mungunzá já é feita com leite: "com leite" não vira um segundo item.
    .replace(
      /(canjica|mungunz[aá]|munguz[aá])( de milho)?( branc[ao])? com leite(?! condensado| de coco)/g,
      "$1$2$3",
    )
    .replace(
      /(cereal|sucrilhos|flocos de milho|corn ?flakes)( de milho)? com leite/g,
      "cereal_com_leite",
    )
    .replace(/tapioca com ovos?/g, "crepioca")
    .replace(/p[aã]o com ovos?/g, "pão_com_ovo")
    .replace(
      /(mi?xto|misto) de carnes?( assadas?)?|churrasco misto|assado misto/g,
      "80 g de carne assada, 60 g de linguiça, 80 g de frango assado",
    )
    // Água com limão é bebida: a água (0 kcal) mais o suco de cerca de meio limão-taiti (estimativa).
    .replace(/[aá]gua com lim[aã]o inteiro/g, "água, 60 g de limão-taiti")
    .replace(/[aá]gua com lim[aã]o/g, "água, 30 g de limão-taiti")
    .replace(/sopa de carne com legumes/g, "sopa de carne")
    .replace(/pimenta de panela/g, "pimenta da terra")
    .replace(/meio amargo/g, "amargo")
    .replace(/leite com chocolate/g, "achocolatado")
    .replace(/macarr[aã]o com (molho e )?carne mo[ií]da/g, "macarronada")
    .replace(/(macarr[aã]o|espaguete) com (molho (de|e) )?sardinhas?/g, "macarrao_sardinha")
    .replace(/(pav[eê]s?( de [a-zà-ú]+)?) com (biscoito|bolacha|chocolate)/g, "$1");
  // "Biscoito água e sal" é o nome do biscoito; "pão de sal" também não leva sal à parte.
  const split = source.replace(/([aá]gua) e sal\b/g, "$1").split(/(,|;|\+|\be\b|\bcom\b)/);
  const segments: string[] = [];
  /** Ligado ao trecho anterior por "com", "e" ou "+", e não só listado depois da vírgula. */
  const joined: boolean[] = [];
  const separator: (string | undefined)[] = [];
  split.forEach((raw, i) => {
    const part = raw.trim();
    if (i % 2 || !part) return;
    segments.push(part);
    separator.push(split[i - 1]);
    joined.push(i > 0 && !/[,;]/.test(split[i - 1]));
  });
  let found: ParsedFood[] = [];
  /** Alimentos ligados por "com" ao anterior: "pão com manteiga". */
  const partOf = new Set<string>();
  /** Açúcar, mel e sal do texto, com a posição em que aparecem entre os alimentos. */
  const extras: {
    item: Ingredient | null;
    grams: number | null;
    at: number;
    joined: boolean;
    more: number;
  }[] = [];
  // Bebida com adição (café com açúcar, limonada com açúcar): o volume vale para o líquido, não para o açúcar.
  const liquidSegments = segments.filter((part) => {
    const al = aliases.find(([pattern]) => pattern.test(part));
    return al && !isAdditive(al[1]);
  }).length;
  for (const [index, segment] of segments.entries()) {
    const alias = aliases.find(([pattern]) => pattern.test(segment));
    const additive = alias ? isAdditive(alias[1]) : false;
    // "sem açúcar", "açúcar zero" e adoçante não somam açúcar.
    if (additive && /\bsem\b|\bzero\b|ado[cç]ante/.test(segment)) continue;
    const more = /\bpouc|\bmenos/.test(segment) ? 0.5 : /\bmuit|\bbastante/.test(segment) ? 1.5 : 1;
    if (!alias) {
      if (/\bsal\b/.test(segment) && !/\bsem\b|sal de frutas?/.test(segment))
        extras.push({
          item: null,
          grams: saltGrams(segment),
          at: found.length,
          joined: joined[index],
          more,
        });
      continue;
    }
    const dissolved: Record<string, string> = { leite_po_integral: "leite_po_dissolvido" };
    const wanted = liquidMl ? (dissolved[alias[1]] ?? alias[1]) : alias[1];
    // "arroz sem sal": usa a versão com só o sódio natural, quando existe.
    const item = ingredientById.get(
      SEM_SAL_RE.test(segment) && hasSemSal(wanted) ? semSalId(wanted) : wanted,
    );
    if (!item) continue;
    let grams: number | null = null;
    const explicit = segment.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gramas?|ml|l|litros?)\b/);
    if (explicit) {
      const value = Number(explicit[1].replace(",", "."));
      grams = /kg|^l$|litro/.test(explicit[2]) ? value * 1000 : value;
    } else {
      const countMatch = segment
        .replace(/\b(4|quatro) queijos/, "queijos")
        .match(/(\d+(?:[.,]\d+)?)|\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|meio|meia)\b/);
      const count = countMatch
        ? countMatch[1]
          ? Number(countMatch[1].replace(",", "."))
          : (numberWords[countMatch[2]] ?? 1)
        : 1;
      const unit = unitGrams.find(([pattern]) => pattern.test(segment));
      const slice = /^pizza/.test(item.id) && /fatia/.test(segment);
      // Açúcar: colher de sopa ≈ 12 g; colher de chá ≈ 5 g.
      const sugarSpoon =
        additive && /colher/.test(segment)
          ? (/sopa/.test(segment) ? 12 : 5) * (item.id === "mel" ? 1.6 : 1)
          : 0;
      // Pão: uma fatia pesa cerca de 25 g (pão francês fatiado ou de forma).
      const breadSlice = /^pao_/.test(item.id) && /fatia/.test(segment);
      const base = slice
        ? 110
        : breadSlice
          ? 25
          : sugarSpoon
            ? sugarSpoon
            : unit && unit[1] > 0 && !(/fatia/.test(segment) && /^bolo|tone$/.test(item.id))
              ? unit[1]
              : (defaultPortion[item.id] ?? 100);
      grams = count * base;
    }
    if (liquidMl && !explicit && liquidSegments === 1 && !isAdditive(item.id)) grams = liquidMl;
    if (!grams || grams <= 0 || grams > 3000) continue;
    if (additive) {
      // Sem quantidade no texto, ela é estimada pelo tamanho da bebida, mais adiante.
      const said = Boolean(explicit) || /colher|sach[eê]|\d/.test(segment);
      extras.push({
        item,
        grams: said ? grams : null,
        at: found.length,
        joined: joined[index],
        more,
      });
      continue;
    }
    if (joined[index] && separator[index] === "com") partOf.add(item.id);
    found.push({
      id: item.id,
      // "Suco" sem dizer a fruta usa valores aproximados: não afirma que é de maracujá.
      name:
        item.id === "suco_maracuja" && !/maracuj/.test(segment)
          ? "Suco natural de fruta, valores aproximados"
          : item.name,
      grams: Math.round(grams),
      nutrients: nutrientsFor(item, grams),
      estimatedPortion: !explicit,
    });
  }
  // Açúcar, mel e sal fazem parte do alimento em que foram colocados: somam nele, sem virar outro item.
  const alone: ParsedFood[] = [];
  for (const extra of extras) {
    const before = found.slice(0, extra.at);
    // "Pão com manteiga e açúcar": o açúcar é do pão, não da manteiga.
    let tail = before.length - 1;
    while (extra.joined && tail > 0 && partOf.has(before[tail].id) && !isLiquid(before[tail].id))
      tail -= 1;
    const last = before[tail];
    const target =
      last && (extra.joined || isLiquid(last.id) || found.length === 1)
        ? last
        : extra.item
          ? (before.reverse().find((f) => isLiquid(f.id)) ??
            found.slice(extra.at).find((f) => isLiquid(f.id)))
          : last;
    const { item } = extra;
    if (item) {
      const guess =
        target && isLiquid(target.id) ? sugarFor(target.grams) : defaultPortion[item.id];
      const grams = Math.max(1, Math.round(extra.grams ?? (guess ?? 10) * extra.more));
      const part = { id: item.id, grams, estimated: extra.grams === null };
      const n = nutrientsFor(item, grams);
      if (target) found[found.indexOf(target)] = mix(target, part, n);
      else
        alone.push({ id: item.id, name: item.name, grams, nutrients: n, estimatedPortion: true });
      continue;
    }
    // O sal comum do preparo já está na tabela de quase todo prato; só soma quando não está.
    if (!target) continue;
    const seasoned = (sodiumPer100[target.id] ?? 0) >= 50 && extra.grams === null;
    if (seasoned) continue;
    const grams = Math.round((extra.grams ?? extra.more) * 10) / 10;
    found[found.indexOf(target)] = mix(target, {
      id: "sal",
      grams,
      estimated: extra.grams === null,
    });
  }
  found.push(...alone);
  // Limonada sem informação de açúcar: no Brasil costuma ser adoçada. Contamos o mesmo açúcar de "com
  // açúcar" (estimativa, cerca de 10 g para cada 200 ml), a menos que o texto diga que não leva.
  const lemonade = found.find((f) => f.id === "limonada");
  const sugarItem = ingredientById.get("acucar");
  if (
    lemonade &&
    sugarItem &&
    !lemonade.added?.some((a) => isAdditive(a.id)) &&
    !/sem a[cç][uú]car|sem ado[cç]|ado[cç]ante|zero|diet|\bpura\b/.test(source)
  ) {
    const grams = sugarFor(lemonade.grams);
    found = found.map((f) =>
      f === lemonade
        ? mix(f, { id: sugarItem.id, grams, estimated: true }, nutrientsFor(sugarItem, grams))
        : f,
    );
  }
  if (!found.length && liquidMl && /leite|suco|caf[eé]/.test(source)) {
    const alias = aliases.find(([pattern]) => pattern.test(source));
    const item = alias && ingredientById.get(alias[1]);
    if (item)
      found.push({
        id: item.id,
        name: item.name,
        grams: liquidMl,
        nutrients: nutrientsFor(item, liquidMl),
        estimatedPortion: false,
      });
  }
  return found;
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  return list.reduce((total, item) => {
    (Object.keys(total) as (keyof Nutrients)[]).forEach((key) => {
      total[key] += item[key];
    });
    return total;
  }, emptyNutrients());
}

/** Referências diárias adultas (IOM/ANVISA, aproximadas) para micronutrientes. */
export const microTargets: Record<keyof Micros, { label: string; unit: string; target: number }> = {
  vitC: { label: "Vitamina C", unit: "mg", target: 90 },
  vitA: { label: "Vitamina A", unit: "mcg", target: 800 },
  calcium: { label: "Cálcio", unit: "mg", target: 1000 },
  iron: { label: "Ferro", unit: "mg", target: 14 },
  potassium: { label: "Potássio", unit: "mg", target: 3500 },
};

/** Metas por objetivo quando o perfil ainda não tem metas individuais. */
export function goalTargets(objective: string | null | undefined, weightKg: number | null) {
  const w = weightKg && weightKg >= 30 && weightKg <= 250 ? weightKg : 70;
  const kcalPerKg =
    objective === "emagrecimento"
      ? 25
      : objective === "ganho_peso"
        ? 35
        : objective === "hipertrofia"
          ? 33
          : 30;
  const proteinPerKg =
    objective === "hipertrofia"
      ? 1.6
      : objective === "emagrecimento"
        ? 1.4
        : objective === "ganho_peso"
          ? 1.4
          : 1.0; // ISSN 2017 / RDA
  const kcal = Math.round((w * kcalPerKg) / 50) * 50;
  const protein = Math.round(w * proteinPerKg);
  const fat = Math.round((kcal * 0.28) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat, fiber: 25 };
}

export function goalAdvice(
  objective: string | null | undefined,
  total: Nutrients,
  target: ReturnType<typeof goalTargets>,
): string {
  const proteinGap = target.protein - total.protein;
  const kcalGap = target.kcal - total.kcal;
  if (objective === "emagrecimento")
    return kcalGap < 0
      ? "Você passou da meta calórica de hoje. Prefira legumes, saladas e proteínas magras no restante do dia."
      : proteinGap > 20
        ? `Faltam ~${Math.round(proteinGap)} g de proteína: priorize frango, peixe, ovos ou iogurte para manter a saciedade.`
        : "Ótimo equilíbrio para o emagrecimento. Mantenha a hidratação e as fibras.";
  if (objective === "hipertrofia")
    return proteinGap > 0
      ? `Faltam ~${Math.round(proteinGap)} g de proteína para a hipertrofia. Distribua entre as próximas refeições.`
      : "Meta de proteína atingida! Garanta carboidratos em torno do treino.";
  if (objective === "ganho_peso")
    return kcalGap > 300
      ? `Faltam ~${Math.round(kcalGap)} kcal. Inclua lanches calóricos e nutritivos: abacate, castanhas, aveia, banana.`
      : "Você está próximo da meta calórica para ganho de peso.";
  return Math.abs(kcalGap) < 250
    ? "Consumo equilibrado para a manutenção do peso."
    : kcalGap > 0
      ? `Ainda há ~${Math.round(kcalGap)} kcal disponíveis no dia.`
      : "Consumo acima do necessário para manter o peso.";
}

/** Porção usual (g ou ml) de um alimento, usada como "1 unidade/porção" na calculadora. */
// As versões "sem sal" herdam micronutrientes e porção padrão do alimento original.
for (const id of Object.keys(semSalSodium)) {
  if (foodMicros[id]) foodMicros[semSalId(id)] = foodMicros[id];
  if (defaultPortion[id]) defaultPortion[semSalId(id)] = defaultPortion[id];
}
export const typicalPortion = (id: string) => defaultPortion[id] ?? 100;

const liquidIds = new Set([
  "refrigerante_laranja",
  "agua_tonica",
  "cerveja",
  "cerveja_skol",
  "cerveja_amstel",
  "cerveja_heineken",
  "cerveja_brahma",
  "cerveja_budweiser",
  "cerveja_itaipava",
  "cerveja_stella",
  "vinho_tinto",
  "vinho_branco",
  "espumante",
  "coca_cola",
  "isotonico",
  "energetico",
  "energetico_zero",
  "soro_reidratacao",
  "whey_shake",
  "guarana_antarctica",
  "guarana_regional",
  "fanta_laranja",
  "fanta_uva",
  "suco_artificial_laranja",
  "caldo_cana",
  "cha_preto",
  "cha_cidreira",
  "suco_uva",
  "leite",
  "caldo_piranha",
  "tacaca",
  "iogurte",
  "sopa_carne_legumes",
  "sopa_frango_legumes",
  "sopa_frango_arroz",
  "sopao_macarrao_verdura",
  "sopao_carne",
]);
/** Líquidos são medidos em ml (densidade ≈ 1 g/ml); sólidos em g. */
export function isLiquid(id: string): boolean {
  return liquidIds.has(id) || ingredientById.get(id)?.group === "bebidas";
}
export const measureUnit = (id: string) => (isLiquid(id) ? "ml" : "g");
