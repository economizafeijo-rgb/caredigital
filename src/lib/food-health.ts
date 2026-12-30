import { ingredientById, type Ingredient } from "./nutrition-catalog";

/**
 * Indicador educativo de frequência de consumo, inspirado no Guia Alimentar para a
 * População Brasileira: alimentos in natura e minimamente processados são a base;
 * fritos, embutidos, ultraprocessados e açúcar ficam para ocasiões. Não é prescrição.
 */
export type HealthLevel = "frequente" | "moderacao" | "ocasional";
export type HealthInfo = { level: HealthLevel; label: string; reason: string };
type FoodLike = Pick<
  Ingredient,
  "id" | "name" | "group" | "kcal" | "protein" | "carbs" | "fat" | "fiber"
> & { flags?: Ingredient["flags"] | string[] };

export const healthLabels: Record<HealthLevel, string> = {
  frequente: "Pode ser frequente",
  moderacao: "Com moderação",
  ocasional: "De vez em quando",
};

/** Embutidos e carnes processadas (OMS/IARC), doces e bebidas açucaradas. */
const processedMeats = new Set([
  "calabresa",
  "salsicha",
  "linguica",
  "presunto",
  "x_tudo",
  "cachorro_quente",
  "misto_quente",
]);
const sugars = new Set(["acucar", "acucar_gramixo", "refrigerante", "achocolatado"]);
/** Ajustes onde a regra numérica sozinha erraria. */
const overrides: Record<string, [HealthLevel, string]> = {
  azeite: ["moderacao", "Gordura boa, mas muito calórica: use em fio."],
  castanha_para: ["moderacao", "Rica em selênio e gordura boa; 2 a 3 unidades por dia bastam."],
  amendoim: ["moderacao", "Gordura boa e proteína, mas calórico: um punhado."],
  abacate: ["frequente", "Gordura boa, fibras e potássio."],
  ovo: ["frequente", "Proteína completa e barata; cozido é a melhor forma."],
  feijao: ["frequente", "Proteína vegetal e muita fibra: base do prato brasileiro."],
  feijao_preto: ["frequente", "Proteína vegetal e muita fibra: base do prato brasileiro."],
  lentilha: ["frequente", "Proteína vegetal e fibra."],
  arroz: ["frequente", "Com feijão, forma uma combinação completa."],
  pao_frances: ["moderacao", "Farinha refinada: o integral sacia mais."],
  tapioca: ["moderacao", "Quase só carboidrato; com ovo ou queijo sacia mais."],
  acai: ["frequente", "Polpa pura tem fibra e gordura boa; o problema é o xarope."],
  acai_acucar: ["ocasional", "O xarope de guaraná e os complementos somam muito açúcar."],
  tucuma: ["frequente", "Rico em vitamina A e gordura boa; porção pequena."],
  pequi: ["moderacao", "Rico em vitamina A, mas bem gorduroso."],
  coco: ["moderacao", "Gordura saturada; prefira porções pequenas."],
  tamarindo: ["moderacao", "Muito concentrado em açúcar natural."],
  farinha: ["moderacao", "Muito calórica em pouca quantidade."],
  farinha_agua: ["moderacao", "Muito calórica em pouca quantidade."],
  cafe: ["frequente", "Sem açúcar, até 3 a 4 xícaras por dia."],
  manteiga: ["moderacao", "Gordura saturada: pouca quantidade."],
  cozido_carne: [
    "frequente",
    "Carne com legumes no caldo: refeição completa; prefira carne magra e pouco sal.",
  ],
  cozido_porco: [
    "moderacao",
    "Com legumes no caldo é refeição completa, mas o porco é mais gorduroso: prefira lombo, retire a gordura visível e vá com calma no sal.",
  ],
  maionese_caseira: [
    "ocasional",
    "Óleo e ovo: muito gordurosa e calórica, bem mais que a industrializada. 1 colher de sopa por vez; guarde na geladeira e consuma em poucos dias.",
  ],
  picadinho_carne: [
    "moderacao",
    "Boa fonte de proteína; prefira carne magra, pouco óleo e pouco sal.",
  ],
  cha_espinheira_santa: [
    "moderacao",
    "Chá medicinal: 150 ml por vez, até 4 vezes ao dia e por tempo limitado. Não use na gravidez, na amamentação nem em menores de 12 anos.",
  ],
  cha_cidreira: [
    "frequente",
    "Sem açúcar, até 3 xícaras por dia; quem tem problema de tireoide deve conversar com o médico.",
  ],
  feijoada: ["moderacao", "Leva carnes gordas e embutidos; prefira a versão com mais feijão."],
  charque_cozido: ["moderacao", "Muito sódio mesmo dessalgado: porção pequena e sem sal extra."],
  charque_cru: ["moderacao", "Vem salgado (cerca de 5,9 g de sódio por 100 g): dessalgue antes."],
  farofa_charque: ["moderacao", "Charque e gordura somam sódio alto; sirva uma porção pequena."],
  farofa_carne_moida: ["moderacao", "Farinha, carne e manteiga/óleo somam caloria e sal; sirva uma porção pequena e prefira carne magra."],
  cuscuz_leite_po: [
    "moderacao",
    "O leite em pó é concentrado: o prato fica bem mais calórico que o cuscuz com leite líquido; uma porção menor já satisfaz.",
  ],
  galinha_picante: [
    "moderacao",
    "Boa proteína; tire a pele e vá com calma na pimenta se tiver gastrite.",
  ],
  macarrao_sardinha: [
    "moderacao",
    "Sardinha traz ômega-3 e cálcio; escorra o óleo e capriche na salada.",
  ],
  conserva_carne: [
    "ocasional",
    "Carne processada com muito sódio: porção pequena e sem sal extra.",
  ],
  panetone: ["ocasional", "Pão doce com açúcar e gordura: 1 fatia de 80 g por vez."],
  chocotone: ["ocasional", "Chocolate e massa doce: meia fatia já satisfaz."],
  mel: ["ocasional", "Conta como açúcar: 1 colher de chá por vez."],
  pave_biscoito: ["ocasional", "Muito açúcar e gordura: 1 pedaço pequeno por vez."],
  vatapa: [
    "moderacao",
    "Dendê, leite de coco e amendoim deixam o prato muito calórico: porção pequena.",
  ],
  feijoada_charque: [
    "moderacao",
    "O charque deixa o prato salgado; prefira mais feijão e menos carne.",
  ],
  feijoada_jaba: [
    "moderacao",
    "Carne-seca e toucinho deixam o prato salgado e gorduroso; porção moderada.",
  ],
  panelada: ["moderacao", "Gordura e sódio altos; porção pequena."],
  churrasco: ["moderacao", "Cortes gordos; prefira os magros e evite a parte queimada."],
  pizza: ["ocasional", "Massa refinada, queijo e embutidos: muito sódio e gordura."],
  sanduiche_natural: ["frequente", "Com pão integral, frango e salada, é um lanche completo."],
  queijo_coalho: ["moderacao", "Boa proteína, mas gordura e sódio altos."],
  palmito: ["moderacao", "Conserva rica em sódio."],
  pamonha: ["moderacao", "Milho nutritivo, mas a versão doce leva açúcar."],
  canjica: ["moderacao", "Leva açúcar e leite condensado ou coco: sobremesa."],
  mungunza: ["moderacao", "Adoçado e com leite de coco: porção pequena."],
  mingau_maisena: ["moderacao", "Amido refinado e açúcar: o de aveia sacia mais."],
  macarronada: ["moderacao", "Massa refinada: capriche no molho de tomate e na salada."],
  bolo_trigo: [
    "moderacao",
    "Farinha refinada e açúcar: uma fatia pequena, de preferência com fruta ou café sem açúcar.",
  ],
  bolo_milho: [
    "moderacao",
    "Doce de dia de festa: uma fatia pequena e, de preferência, com fruta ou café sem açúcar.",
  ],
  bolo_cenoura: [
    "moderacao",
    "A cobertura de chocolate dobra o açúcar: prefira sem cobertura e fatia pequena.",
  ],
  bolo_leite: ["moderacao", "Açúcar e farinha refinada: fatia pequena e acompanhada de fruta."],
  sorvete: ["ocasional", "Açúcar e gordura saturada: reserve para ocasiões e porção pequena."],
  iogurte_grego: ["frequente", "Rico em proteína e sacia bem; prefira o natural, sem açúcar."],
  queijo_regional: [
    "moderacao",
    "Boa proteína e cálcio, mas sal e gordura altos: porção de 1 fatia.",
  ],
  pao_queijo: [
    "moderacao",
    "Gordura e sódio: poucas unidades; combina melhor com fruta ou café sem açúcar.",
  ],
  pastel: ["ocasional", "Frito e com massa refinada: reserve para ocasiões e prefira o assado."],
  leite_condensado: ["ocasional", "Açúcar concentrado: use em pequena quantidade."],
  creme_leite: ["moderacao", "Muita gordura saturada: use em pouca quantidade no preparo."],
  goiabada: [
    "moderacao",
    "Açúcar concentrado, mas com fibra e vitamina C; fatia fina com queijo é um bom par.",
  ],
  doce_leite: ["ocasional", "Açúcar concentrado: 1 colher de sopa já é uma boa porção."],
  brigadeiro: ["ocasional", "Leite condensado e chocolate: 1 a 2 unidades de festa por vez."],
  doce_coco: ["ocasional", "Açúcar e gordura do coco: 1 pedaço pequeno por vez."],
  rapadura_banana: [
    "ocasional",
    "Doce de banana em barra: açúcar concentrado, mas sem gordura; 1 barrinha.",
  ],
  rapadura_coco: ["ocasional", "Açúcar da rapadura e gordura do coco: 1 pedaço pequeno por vez."],
  doce_melao: ["ocasional", "Doce de fruta: a calda concentra açúcar; poucas colheres."],
  banana_frita_salgada: [
    "moderacao",
    "Frita em óleo: prefira assada ou na frigideira com pouco óleo.",
  ],
  banana_frita_doce: ["ocasional", "Fritura mais açúcar adicionado: sobremesa, em porção pequena."],
  pamonha_salgada: [
    "moderacao",
    "Milho verde com sal, sem açúcar: boa opção; observe a porção se tem pressão alta.",
  ],
  pamonha_coco: [
    "moderacao",
    "O coco do recheio acrescenta gordura e calorias: 1 unidade por vez.",
  ],
  pe_moleque: ["ocasional", "Açúcar e gordura do amendoim: 1 unidade pequena por vez."],
  frango_molho: [
    "moderacao",
    "Prefira sem pele e com pouco óleo no molho; o frango cozido simples é mais leve.",
  ],
  frango_assado: ["moderacao", "A pele concentra a gordura: retire antes de comer."],
  frango_assado_feira: [
    "moderacao",
    "Tempero e salmoura deixam o sódio alto, e a pele concentra a gordura: retire a pele e prefira o peito.",
  ],
  peru_natal: [
    "moderacao",
    "O tempero do peru de Natal deixa o sódio alto: retire a pele, modere o molho e prefira o peito.",
  ],
  pato_assado_pele: [
    "moderacao",
    "Pele e gordura do pato são ricas em gordura saturada: retire antes de comer.",
  ],
  pato_frito: [
    "moderacao",
    "Fritura soma gordura a uma carne que já é gordurosa; prefira assado ou ensopado.",
  ],
  pato_tucupi: ["moderacao", "Prato rico em proteína e ferro; o caldo costuma ter bastante sal."],
  hamburguer_grelhado: [
    "moderacao",
    "Caseiro e grelhado é melhor; o industrializado tem mais sódio.",
  ],
  guarana_antarctica_zero: [
    "moderacao",
    "Sem açúcar e sem calorias, mas com adoçante e um pouco de sódio: água continua sendo a melhor escolha.",
  ],
  quinari_zero: [
    "moderacao",
    "Sem açúcar e sem calorias, mas com adoçantes artificiais: água é a melhor escolha.",
  ],
  refrigerante_zero: [
    "moderacao",
    "Sem açúcar e quase sem calorias, mas ultraprocessado e com adoçantes: água é a melhor escolha.",
  ],
  peixe_frito_simples: [
    "moderacao",
    "Frito sem farinha absorve pouco óleo; cozido ou assado é ainda melhor.",
  ],
  pernil_assado: ["moderacao", "Corte gordo: retire a capa de gordura ou prefira o lombo."],
  crepioca: ["frequente", "Ovo dá proteína e saciedade à tapioca."],
};

export function foodHealth(food: FoodLike): HealthInfo {
  const flags = new Set<string>(
    (food.flags as string[] | undefined) ?? ingredientById.get(food.id)?.flags ?? [],
  );
  const kcal = food.kcal ?? 0,
    fat = food.fat ?? 0,
    fiber = food.fiber ?? 0,
    protein = food.protein ?? 0,
    carbs = food.carbs ?? 0;
  const make = (level: HealthLevel, reason: string): HealthInfo => ({
    level,
    label: healthLabels[level],
    reason,
  });
  const o = overrides[food.id.replace(/_sem_sal$/, "")];
  if (o) return make(o[0], o[1]);
  if (sugars.has(food.id)) return make("ocasional", "Açúcar livre: prefira adoçar com frutas.");
  if (processedMeats.has(food.id))
    return make("ocasional", "Embutido: muito sódio e conservantes.");
  if (flags.has("frito")) return make("ocasional", "Frito: absorve óleo e dobra as calorias.");
  if (flags.has("industrializado") && (fat >= 10 || (carbs >= 55 && fiber < 3)))
    return make("ocasional", "Ultraprocessado, com muita gordura ou carboidrato refinado.");
  if (food.group === "frutas" || food.group === "legumes")
    return make(
      "frequente",
      fiber >= 3 ? "Fibras, vitaminas e minerais." : "Vitaminas, minerais e água.",
    );
  if (food.group === "proteinas" && !flags.has("industrializado")) {
    if (fat <= 10) return make("frequente", "Proteína com pouca gordura.");
    return make("moderacao", "Proteína boa, mas com gordura alta.");
  }
  if (food.group === "cereais" && !flags.has("industrializado") && fat <= 5 && kcal <= 200)
    return make(
      "frequente",
      fiber >= 2 ? "Energia com fibras." : "Energia de alimento pouco processado.",
    );
  if (food.group === "bebidas" && !flags.has("industrializado") && kcal <= 30)
    return make("frequente", "Hidrata com poucas calorias.");
  if (protein >= 15 && fat <= 8) return make("frequente", "Boa fonte de proteína.");
  return make(
    "moderacao",
    flags.has("industrializado")
      ? "Processado: confira o rótulo e a porção."
      : "Calórico ou gorduroso: atenção à porção.",
  );
}

/** Trocas mais saudáveis do mesmo tipo de refeição (ids do catálogo). */
const swaps: Record<string, string[]> = {
  refrigerante: ["agua_coco", "suco_maracuja"],
  achocolatado: ["leite", "mingau_aveia_leite"],
  acucar: ["banana_prata", "mamão"],
  acucar_gramixo: ["banana_prata", "mamão"],
  calabresa: ["frango_grelhado", "ovo"],
  salsicha: ["frango_grelhado", "ovo"],
  linguica: ["frango_grelhado", "carne_moida"],
  presunto: ["frango", "queijo_minas"],
  batata_frita: ["batata_assada", "batata_doce_assada"],
  batata_doce_frita: ["batata_doce_assada"],
  mandioca_frita: ["macaxeira_assada", "macaxeira"],
  banana_frita: ["banana_cozida"],
  banana_verde_frita: ["banana_cozida"],
  jaraqui: ["tambaqui", "pirarucu"],
  quibe_arroz: ["cuscuz", "baixaria"],
  ovo_frito: ["ovo"],
  omelete: ["ovo"],
  pizza: ["sanduiche_natural", "crepioca"],
  cachorro_quente: ["sanduiche_natural", "crepioca"],
  x_tudo: ["sanduiche_natural", "crepioca"],
  cheeseburger: ["sanduiche_natural", "crepioca"],
  hamburguer_sanduiche: ["sanduiche_natural"],
  misto_quente: ["sanduiche_natural", "crepioca"],
  acai_acucar: ["acai"],
  bolo_simples: ["banana_prata", "mingau_aveia_leite"],
  biscoito_salgado: ["tapioca", "pao_integral"],
  bolacha_miragina_agua_sal: ["tapioca", "pao_integral"],
  pao_frances: ["pao_integral", "cuscuz"],
  margarina: ["azeite"],
  refrigerante_zero: ["agua_coco", "suco_maracuja"],
  quinari_zero: ["agua_coco", "suco_maracuja"],
  guarana_antarctica_zero: ["agua_coco", "suco_maracuja"],
  peixe_frito: ["peixe", "tilapia"],
  peixe_frito_empanado: ["peixe_frito_simples", "peixe"],
  peixe_frito_simples: ["peixe", "tilapia"],
  pernil_assado: ["lombo_assado", "frango_grelhado"],
  canjica: ["milho_cozido"],
  mungunza: ["milho_cozido", "mingau_aveia_leite"],
  pamonha: ["milho_cozido"],
  macarronada: ["arroz", "feijao"],
  galinha_picante: ["frango_cozido", "frango_grelhado"],
  conserva_carne: ["carne_moida", "sardinha"],
  hamburguer_grelhado: ["contrafile_grelhado", "frango_grelhado"],
  cereal_milho: ["aveia", "mingau_aveia_leite"],
  mingau_maisena: ["mingau_aveia_leite"],
  frango_assado: ["frango_grelhado"],
  frango_assado_feira: ["frango_grelhado", "frango_assado"],
  pato_assado_pele: ["pato_assado", "pato_ensopado"],
  pato_frito: ["pato_assado", "pato_ensopado"],
  frango_molho: ["frango", "frango_grelhado"],
  churrasco: ["contrafile_grelhado", "frango_grelhado"],
  bisteca_grelhada: ["contrafile_grelhado", "frango_grelhado"],
  tapioca: ["crepioca"],
  arroz: ["arroz_integral"],
  farofa: ["macaxeira"],
  feijoada: ["feijao", "feijao_preto"],
  feijoada_jaba: ["feijao", "feijao_corda"],
  panelada: ["carne_assada", "galinha_caipira"],
};
const groupFallback: Partial<Record<Ingredient["group"], string[]>> = {
  proteinas: ["frango_grelhado", "peixe"],
  cereais: ["batata_doce_assada", "cuscuz"],
  bebidas: ["agua_coco"],
  frutas: ["mamão", "banana_prata"],
};

/** Doces trocam por fruta, seja qual for o grupo em que estão na tabela. */
const SWEET =
  /brigadeiro|\bdoce\b|pavê|pudim|sorvete|\bbolo\b|chocolate|paçoca|rapadura|goiabada|cocada|moleque|leite condensado|biscoito recheado|bombom|mousse|panetone|chocotone/i;
const SWEET_SWAPS = ["salada_frutas", "banana_prata"];

/** Até duas sugestões mais saudáveis para um alimento de consumo ocasional ou moderado. */
export function healthierSwaps(food: FoodLike): Ingredient[] {
  const info = foodHealth(food);
  if (info.level === "frequente") return [];
  const ids =
    swaps[food.id] ??
    (info.level !== "ocasional"
      ? []
      : SWEET.test(food.name)
        ? SWEET_SWAPS
        : (groupFallback[food.group as Ingredient["group"]] ?? []));
  return ids
    .filter((id) => id !== food.id)
    .map((id) => ingredientById.get(id))
    .filter((x): x is Ingredient => !!x)
    .slice(0, 2);
}

export const healthDotClass: Record<HealthLevel, string> = {
  frequente: "bg-emerald-500",
  moderacao: "bg-amber-400",
  ocasional: "bg-rose-500",
};
