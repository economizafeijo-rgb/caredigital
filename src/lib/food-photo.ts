const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Pratos e produtos que citam um alimento da biblioteca, mas têm outra aparência: ficam com a ilustração. */
const OTHER =
  /mingau|vitamina|rapadura|\bdoce\b(?! recheado)|fanta|tipo laranja|quibe|coxinha|salgad(o|inho) de festa|esfirra|pastel|pacoca|pamonha|canjica|mungunza|cereal|cozido de carne|couve-manteiga|creme de leite|achocolatado|^leite .*em po|almondega|bolinha|picadinho|carne moida|confeitado|recheado|macaxeira frita|mandioca frita|macaxeira\/mandioca frita|arroz integral|feijao.(preto|de.corda)|instantaneo|pasta de|farofa de charque|hamburguer bovino|salada de cenoura|banana .*frita|banana frita|uva italia|pizza de (goiabada|prestigio|morango)|caja.manga|castanha/;

/** Vence o que aparecer primeiro no nome ("Pão com ovo" é pão); empate, o que vier antes na lista. */
const RULES: [RegExp, string][] = [
  [/refrigerante tipo cola|coca/, "refri"],
  [/cafe com leite|capp?uccino|nescafe com leite/, "cafeleite"],
  [/cafe\b(?! da manha)/, "cafe"],
  [/suco (natural )?de laranja|laranjada/, "suco"],
  [/suco|limonada/, ""],
  [/leite condensado|leite de coco|bolo de leite/, ""],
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
  [/farofa|cuscuz/, ""],
  [/hamburguer|x-(tudo|burguer|salada)|cheeseburger/, "hamburguer"],
  [/pao de queijo/, ""],
  [/pao\b/, "pao"],
  [/queijo/, "queijo"],
  [/manteiga/, "manteiga"],
  [/omelete|ovos? mexidos?/, "omelete"],
  [/ovos? fritos?/, "ovo"],
  [/ovos?\b/, "ovocozido"],
  [/arroz/, "arroz"],
  [/feijao/, "feijao"],
  [/frango assado/, "frangoassado"],
  [/frango (frito|ao molho)|sobrecoxa|galinha/, ""],
  [/peito de frango|frango/, "frango"],
  [/(linguica )?calabresa/, "calabresa"],
  [/linguica/, "linguica"],
  [/peixe frito/, "peixefrito"],
  [/tilapia|peixe|pirarucu|tambaqui|matrinxa/, "peixe"],
  [/carne de porco/, ""],
  [/carne\b|bife|picanha|churrasco|alcatra|costela/, "carne"],
  [/salada de frutas/, "fruta"],
  [/salada/, "salada"],
  [/alface/, "alface"],
  [/espinafre/, "espinafre"],
  [/tomate/, "tomate"],
  [/cenoura/, "cenoura"],
  [/brocolis|legumes/, "legumes"],
  [/batata[ -]doce/, ""],
  [/batatas? fritas?/, "batatafrita"],
  [/pure de batata/, "batata"],
  [/batata/, ""],
  [/farinha/, ""],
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
];
export const FOOD_PHOTO_SLUGS = [...new Set(RULES.map(([, slug]) => slug).filter(Boolean))];

/** Foto do alimento, ou `null` quando só há a ilustração. Nunca mostra um alimento por outro. */
export function foodPhoto(name: string): string | null {
  const text = norm(name);
  if (OTHER.test(text)) return null;
  let best: { at: number; slug: string } | null = null;
  for (const [re, slug] of RULES) {
    const at = text.search(re);
    if (at >= 0 && (!best || at < best.at)) best = { at, slug };
  }
  return best?.slug ? `/images/alimentos/${best.slug}.webp` : null;
}
