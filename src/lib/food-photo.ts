const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Nomes que citam um alimento, mas têm outra aparência e ainda não têm foto: ficam com a ilustração. */
const OTHER =
  /rapadura|goiabada|pe de moleque|\bdoce de (coco|melao)|fanta|tipo laranja|quibe|esfirra|pacoca|pamonha|coxinha|couve.(manteiga|flor)|creme de leite|leite condensado|^leite .*em po|salgadinho|confeitado|banana .*frita|banana (frita|doce)|uva italia|pizza (doce )?de (goiabada|prestigio|morango|banana|chocolate)|caja.manga|cana.de|feijao.de.corda|chocotone|panelada|dobradinha|^pato|jambu|baiao|crepioca|mungunza|chibe/;

/** Pratos com foto própria: valem antes da lista geral, onde quer que apareçam no nome. */
const DISHES: [RegExp, string][] = [
  [/vatapa/, "vatapa"],
  [/(galinha|frango).*(picante|apimentad)/, "galinhapicante"],
  [/(macarr|espaguete).*sardinha/, "macarraosardinha"],
  [/conserva de (carne|boi)|carne.* (em|de) (conserva|lata)|carne enlatada/, "conservacarne"],
  [/^panetone\b(?!.*chocolate)/, "panetone"],
  [/\bpave\b/, "pave"],
  [/salada de frutas/, "saladafrutas"],
  [/pure de batata/, "pure"],
  [/^(macaxeira|mandioca|aipim)\b.*cozid/, "macaxeiracozida"],
  [/^batatas?[ -]doces?\b(?!.*(frita|assada|chips|forno))/, "batatadoce"],
  [/cerveja|chope/, "cerveja"],
  [/vinho branco/, "vinhobranco"],
  [/vinho tinto|^vinho$/, "vinho"],
  [/champanhe|espumante/, "espumante"],
  [/whisky|uisque|conhaque|\brum\b/, "destilado"],
  [/nescau|toddy|achocolatado|chocolate quente/, "achocolatado"],
  [/vitamina de|milk.?shake/, "vitamina"],
  [/limonada/, "limonada"],
  [/suco.*(melancia|acerola|goiaba|morango)/, "sucovermelho"],
  [/suco.*(maracuja|abacaxi|caju|caja|manga)/, "sucoamarelo"],
  [/suco verde|abacatada/, "sucoverde"],
  [/^agua$|(gole|copo|garrafinha|garrafa).*agua$|^agua (mineral|filtrada|gelada)/, "agua"],
  [/feijoada/, "feijoada"],
  [/(mixto|misto|mix) de carnes/, "carne"],
  [/mingau/, "aveia"],
  [/baixaria/, "cuscuz"],
  [/cereal|sucrilhos/, "cereal"],
  [/granola/, "granola"],
  [/doce de leite/, "docedeleite"],
  [/brigadeiro/, "brigadeiro"],
  [/pasta de amendoim/, "amendoim"],
  [/sanduiche|misto.quente/, "sanduiche"],
  [/cachorro.quente|hot.?dog|salsicha/, "cachorroquente"],
  [/almondega|\bbolinha/, "bolinha"],
  [/pastel/, "pastel"],
  [/pao de queijo/, "paodequeijo"],
  [/miojo|instantaneo/, "miojo"],
  [/carne moida|picadinho/, "carnemoida"],
  [/cozido de carne|assado de panela|carne de panela|ensopado de carne/, "cozido"],
  [/(carne|costela|lombo) de porco|bisteca|pernil|^bacon/, "porco"],
  [/farofa|^farinha/, "farofa"],
  [/frango (ao|com) molho|galinha (caipira|cozida|ao molho|guisada)/, "frangomolho"],
  [/frango frito/, "frangofrito"],
  [/bolo.*chocolate/, "bolochocolate"],
  [/arroz integral/, "arrozintegral"],
  [/feijao.preto/, "feijaopreto"],
  [/caldo de (piranha|peixe)|peixada|moqueca|caldeirada/, "caldopeixe"],
  [/salada de cenoura/, "salada"],
  [/macaxeira.*frita|mandioca.*frita/, "batatafrita"],
  [/cheiro.verde|cebolinha|coentro|salsa\b/, "ervas"],
];

/** Vence o que aparecer primeiro no nome ("Pão com ovo" é pão); empate, o que vier antes na lista. */
const RULES: [RegExp, string][] = [
  [/refrigerante( zero.*)?$|refrigerante tipo cola|coca/, "refri"],
  [/(nes)?cafe com leite|capp?uccino|nescafe com leite/, "cafeleite"],
  [/cafe\b(?! da manha)/, "cafe"],
  [/suco (natural )?de laranja|laranjada/, "suco"],
  [/suco|limonada|bala\b|refresco/, ""],
  [/leite de coco/, ""],
  [/iogurte|coalhada/, "iogurte"],
  [/leite/, "leite"],
  [/pizza/, "pizza"],
  [/bolo\b/, "bolo"],
  [/sorvete/, "sorvete"],
  [/chocolate\b/, "chocolate"],
  [/biscoito salgado|cream cracker|bolacha .*agua e sal/, "cracker"],
  [/biscoito|bolacha/, "biscoito"],
  [/sopa\b|sopao/, "sopa"],
  [/macarr|espaguete/, "massa"],
  [/cuscuz/, "cuscuz"],
  [/tapioca|beiju/, "tapioca"],
  [/hamburguer|x-(tudo|burguer|salada)|cheeseburger/, "hamburguer"],
  [/pao\b/, "pao"],
  [/queijo/, "queijo"],
  [/manteiga/, "manteiga"],
  [/omelete|ovos? mexidos?/, "omelete"],
  [/ovos? fritos?/, "ovo"],
  [/ovos?\b/, "ovocozido"],
  [/arroz/, "arroz"],
  [/feijao/, "feijao"],
  [/\bperu\b/, "peru"],
  [/frango assado/, "frangoassado"],
  [/sobrecoxa|coxa de frango/, "frangoassado"],
  [/peito de frango|frango/, "frango"],
  [/(linguica )?calabresa/, "calabresa"],
  [/linguica/, "linguica"],
  [/peixe frito/, "peixefrito"],
  [/tilapia|peixe|pirarucu|tambaqui|matrinxa/, "peixe"],
  [/carne\b|file mignon|bife|picanha|churrasco|alcatra|costela/, "carne"],
  [/salada/, "salada"],
  [/alface/, "alface"],
  [/espinafre/, "espinafre"],
  [/tomate/, "tomate"],
  [/cenoura/, "cenoura"],
  [/brocolis|legumes/, "legumes"],
  [/batata[ -]doce/, ""],
  [/batatas? fritas?/, "batatafrita"],
  [/batata/, "batata"],
  [/macaxeira|mandioca|aipim/, "mandioca"],
  [/milho/, "milho"],
  [/banana/, "banana"],
  [/maca\b/, "maca"],
  [/laranja|mexerica|tangerina/, "laranja"],
  [/abacate/, "abacate"],
  [/abacaxi/, "abacaxi"],
  [/manga\b/, "manga"],
  [/mamao/, "mamao"],
  [/melancia/, "melancia"],
  [/uva\b/, "uva"],
  [/amendoim/, "amendoim"],
  [/limao/, "limao"],
  [/acai/, "acai"],
  [/\bpera\b/, "pera"],
  [/maracuja/, "maracuja"],
  [/\bmelao\b/, "melao"],
  [/\bcoco\b/, "coco"],
  [/kiwi/, "kiwi"],
  [/morango/, "morango"],
  [/pessego|nectarina/, "pessego"],
  [/ameixa/, "ameixa"],
  [/castanha.de.caju/, "caju"],
  [/castanha/, "castanha"],
  [/roma\b/, "roma"],
  [/figo/, "figo"],
  [/caqui/, "caqui"],
  [/^frutas?$/, "fruta"],
  [/presunto|mortadela/, "presunto"],
  [/maionese|requeijao/, "maionese"],
  [/margarina/, "manteiga"],
  [/sardinha/, "sardinha"],
  [/jaraqui/, "peixefrito"],
  [/ketchup|molho de tomate/, "ketchup"],
  [/azeite\b/, "azeite"],
  [/pepino/, "pepino"],
  [/beterraba/, "beterraba"],
  [/abobrinha/, "abobrinha"],
  [/abobora|jerimum/, "abobora"],
  [/cebola/, "cebola"],
  [/pimentao/, "pimentao"],
  [/berinjela/, "berinjela"],
  [/quiabo/, "quiabo"],
  [/azeitona/, "azeitona"],
  [/vagem/, "vagem"],
  [/lentilha/, "lentilha"],
  [/pipoca/, "pipoca"],
  [/inhame|\bcara\b/, "inhame"],
  [/aveia/, "granola"],
  [/^cha\b/, "cha"],
];
export const FOOD_PHOTO_SLUGS = [
  ...new Set([...DISHES, ...RULES].map(([, slug]) => slug).filter(Boolean)),
];

/** Fotos cuja licença pede o nome do autor junto da imagem. */
export const PHOTO_CREDIT: Record<string, { text: string; url: string }> = {
  "/images/alimentos/vatapa.webp": {
    text: "Foto: Elingunnur, CC BY 3.0 (recortada)",
    url: "https://commons.wikimedia.org/wiki/File:Vatap%C3%A1.jpg",
  },
  "/images/alimentos/macaxeiracozida.webp": {
    text: "Foto: Juan Emilio Prades Bel, CC BY 4.0 (recortada)",
    url: "https://commons.wikimedia.org/wiki/File:Yuca_cocida.jpg",
  },
  "/images/alimentos/batatadoce.webp": {
    text: "Foto: Dtarazona, CC BY-SA 3.0 (recortada)",
    url: "https://commons.wikimedia.org/wiki/File:Camote_hervido_(Peru).JPG",
  },
  "/images/alimentos/panetone.webp": {
    text: "Foto: Popo le Chien, CC BY-SA 3.0 (recortada)",
    url: "https://commons.wikimedia.org/wiki/File:Panettone_2_(cropped).jpg",
  },
  "/images/alimentos/brigadeiro.webp": {
    text: "Foto: Kátia Goretti Dias Vazzoller, CC BY 2.0 (recortada)",
    url: "https://commons.wikimedia.org/wiki/File:Brigadeiro_(2724257004).jpg",
  },
};

/** Foto do alimento, ou `null` quando só há a ilustração. Nunca mostra um alimento por outro. */
export function foodPhoto(name: string): string | null {
  const text = norm(name);
  if (OTHER.test(text)) return null;
  const dish = DISHES.find(([re]) => re.test(text));
  if (dish) return `/images/alimentos/${dish[1]}.webp`;
  let best: { at: number; slug: string } | null = null;
  for (const [re, slug] of RULES) {
    const at = text.search(re);
    if (at >= 0 && (!best || at < best.at)) best = { at, slug };
  }
  return best?.slug ? `/images/alimentos/${best.slug}.webp` : null;
}
