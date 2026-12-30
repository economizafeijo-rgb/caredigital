import { describe, expect, it } from "vitest";
import { foodsForKind, normalize, searchFoods } from "./food-search";
import { parseFoodText } from "./food-parser";

const labels = (q: string) => searchFoods(q).items.map((i) => normalize(i.label));

describe("busca de alimentos", () => {
  it("'bola' não traz carambola nem cebola e acha bolacha/bolo", () => {
    const out = labels("bola").join("|");
    expect(out).not.toMatch(/carambola|cebola/);
  });

  it("'bolacha' acha o biscoito salgado (sinônimo)", () => {
    expect(labels("bolacha").join("|")).toMatch(/biscoito|cream cracker|bolacha/);
  });

  it("'bolo' acha bolos", () => {
    expect(labels("bolo").some((l) => l.startsWith("bolo"))).toBe(true);
  });

  it("ignora acento e caixa", () => {
    expect(labels("MAÇÃ").length).toBeGreaterThan(0);
    expect(labels("maca").length).toBeGreaterThan(0);
  });

  it("não depende da categoria: acha ovo e feijão em qualquer busca", () => {
    expect(labels("ovo").length).toBeGreaterThan(0);
    expect(labels("feijao").length).toBeGreaterThan(0);
  });

  it("tolera um erro de digitação", () => {
    expect(labels("banaa").length).toBeGreaterThan(0);
    expect(labels("bola").some((l) => l.startsWith("bolo"))).toBe(true);
  });

  it("devolve a categoria sugerida sem limitar os resultados", () => {
    const r = searchFoods("banana");
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.suggestedKind).not.toBeNull();
  });

  it("consulta curta não retorna nada", () => {
    expect(searchFoods("b").items).toEqual([]);
  });

  it("aba Frutas lista as frutas do catálogo, inclusive regionais", () => {
    const names = foodsForKind("fruta").map((i) => normalize(i.label));
    for (const esperado of [
      "banana prata",
      "banana maca",
      "melao",
      "maracuja",
      "abacate",
      "morango",
      "tangerina",
      "buriti",
      "acerola",
      "biriba",
      "castanha de caju",
    ])
      expect(names.some((n) => n.startsWith(esperado))).toBe(true);
    expect(names.length).toBeGreaterThan(50);
  });
});

describe("bolacha e biscoito", () => {
  it("bolacha sem qualificativo é o cream cracker; doce e recheado são separados", async () => {
    const { parseFoodText } = await import("./food-parser");
    expect(parseFoodText("bolacha")[0].id).toBe("biscoito_salgado");
    expect(parseFoodText("cream cracker")[0].id).toBe("biscoito_salgado");
    // Produto de marca com rótulo: Miragina Água e Sal (arroz/macarrão Miragina não entram aqui).
    expect(parseFoodText("bolacha miragina")[0].id).toBe("bolacha_miragina_agua_sal");
    expect(parseFoodText("biscoito miragina água e sal")[0].id).toBe("bolacha_miragina_agua_sal");
    expect(parseFoodText("10 bolachas miragina")[0].id).toBe("bolacha_miragina_agua_sal");
    expect(parseFoodText("bolacha doce")[0].id).toBe("biscoito_doce");
    expect(parseFoodText("biscoito maisena")[0].id).toBe("biscoito_doce");
    expect(parseFoodText("bolacha recheada")[0].id).toBe("biscoito_recheado");
    expect(parseFoodText("1 bolacha")[0].grams).toBe(30);
    expect(parseFoodText("2 bolas de sorvete")[0].grams).toBe(120);
  });
});

import { isRegionalFood } from "./food-search";
describe("selo regional", () => {
  it("marca frutas regionais e não marca comuns", () => {
    expect(isRegionalFood("1 porção de buriti")).toBe(true);
    expect(isRegionalFood("100 g de graviola")).toBe(true);
    expect(isRegionalFood("1 banana prata")).toBe(false);
  });
});

describe("bolo de trigo", () => {
  it("bolo de trigo sem confeite não vira confeitado", () => {
    expect(parseFoodText("1 fatia de bolo de trigo").map((f) => f.id)).toEqual(["bolo_trigo"]);
    expect(parseFoodText("bolo de trigo confeitado").map((f) => f.id)).toEqual([
      "bolo_trigo_confeitado",
    ]);
    expect(labels("bolo de trigo")).toContain("bolo de trigo");
  });
});

describe("assado de panela", () => {
  it("acha e reconhece assado de panela", () => {
    expect(labels("assado de panela")).toContain("assado de panela");
    expect(parseFoodText("120 g de assado de panela").map((f) => f.id)).toEqual(["carne_assada"]);
  });
});

describe("carnes assadas", () => {
  it("acha carne assada e mixto de carnes assadas", () => {
    expect(labels("carne assada")).toContain("carne assada");
    expect(labels("mixto de carnes")).toContain("mixto de carnes assadas");
    const ids = parseFoodText("mixto de carnes assadas").map((f) => f.id);
    expect(ids).toEqual(["carne_assada", "linguica", "frango_assado"]);
  });
});

describe("alimentos pedidos pelo usuário", () => {
  it("acha e reconhece carne moída, bolinha, cozido, sopas, galinha caipira, farofa, macarronada e pão de forma", () => {
    const cases: Array<[string, string]> = [
      ["carne moída", "carne_moida"],
      ["bolinha de carne moída", "almondega_carne"],
      ["cozido de carne", "cozido_carne"],
      ["sopa de carne", "sopao_carne"],
      ["sopa de frango", "sopa_frango_legumes"],
      ["galinha caipira", "galinha_caipira"],
      ["farofa", "farofa"],
      ["macarronada", "macarronada"],
      ["pão de forma", "pao_forma"],
    ];
    for (const [query, id] of cases) {
      expect(labels(query).length, query).toBeGreaterThan(0);
      expect(parseFoodText(query).map((f) => f.id), query).toContain(id);
    }
    expect(parseFoodText("pão de forma integral").map((f) => f.id)).toEqual(["pao_integral"]);
  });
});

describe("purê de batata e vatapá", () => {
  it("acha e reconhece os dois sem confundir purê com batata cozida", () => {
    expect(labels("purê de batata")).toContain("pure de batata");
    expect(parseFoodText("purê de batata").map((f) => f.id)).toEqual(["pure_batata"]);
    expect(labels("vatapá")).toContain("vatapa");
    expect(parseFoodText("vatapá").map((f) => f.id)).toEqual(["vatapa"]);
  });
});

describe("peru de Natal", () => {
  it("acha e reconhece sem confundir com peito de peru fatiado nem frango assado", () => {
    expect(labels("peru de natal")).toContain("peru de natal");
    expect(labels("peru assado")).toContain("peru de natal");
    expect(parseFoodText("peru de natal").map((f) => f.id)).toEqual(["peru_natal"]);
    expect(parseFoodText("peru assado").map((f) => f.id)).toEqual(["peru_natal"]);
    const porcao = parseFoodText("150 g de peru de natal");
    expect(porcao.map((f) => f.id)).toEqual(["peru_natal"]);
    expect(porcao[0].grams).toBe(150);
    expect(parseFoodText("peito de peru").map((f) => f.id)).toEqual(["presunto"]);
    expect(parseFoodText("frango assado").map((f) => f.id)).toEqual(["frango_assado"]);
  });
});

describe("maionese caseira, cozido de porco, assado de porco e cozido de carne", () => {
  it("acha e reconhece os quatro sem confundir os vizinhos", () => {
    // Maionese caseira é item novo; a industrializada continua sendo a genérica.
    expect(labels("maionese caseira")).toContain("maionese caseira");
    expect(parseFoodText("maionese caseira").map((f) => f.id)).toEqual(["maionese_caseira"]);
    const colher = parseFoodText("15 g de maionese caseira");
    expect(colher.map((f) => f.id)).toEqual(["maionese_caseira"]);
    expect(colher[0].grams).toBe(15);
    expect(parseFoodText("maionese").map((f) => f.id)).toEqual(["maionese"]);
    expect(parseFoodText("maionese industrializada").map((f) => f.id)).toEqual(["maionese"]);

    // Cozido de porco é item novo e não cai no cozido de carne.
    expect(labels("cozido de porco")).toContain("cozido de porco com legumes");
    expect(parseFoodText("cozido de porco").map((f) => f.id)).toEqual(["cozido_porco"]);
    expect(parseFoodText("porco cozido").map((f) => f.id)).toEqual(["cozido_porco"]);
    const prato = parseFoodText("350 g de cozido de porco");
    expect(prato.map((f) => f.id)).toEqual(["cozido_porco"]);
    expect(prato[0].grams).toBe(350);

    // Assado de porco é o pernil assado que já existia.
    expect(labels("assado de porco")).toContain("carne de porco assada");
    expect(parseFoodText("assado de porco").map((f) => f.id)).toEqual(["pernil_assado"]);
    const fatia = parseFoodText("120 g de assado de porco");
    expect(fatia.map((f) => f.id)).toEqual(["pernil_assado"]);
    expect(fatia[0].grams).toBe(120);

    // Cozido de carne já existia e continua intacto.
    expect(labels("cozido de carne")).toContain("cozido de carne com legumes");
    expect(parseFoodText("cozido de carne").map((f) => f.id)).toEqual(["cozido_carne"]);
    expect(parseFoodText("350 g de cozido de carne").map((f) => f.id)).toEqual(["cozido_carne"]);

    // Vizinhos que não podem quebrar.
    expect(parseFoodText("frango assado").map((f) => f.id)).toEqual(["frango_assado"]);
    expect(parseFoodText("peru de natal").map((f) => f.id)).toEqual(["peru_natal"]);
    expect(parseFoodText("peito de peru").map((f) => f.id)).toEqual(["presunto"]);
    expect(parseFoodText("assado de panela").map((f) => f.id)).toEqual(["carne_assada"]);
  });
});

describe("carne moída, cozido e farofa de carne moída", () => {
  it("acha e reconhece os três sem confundir os vizinhos", () => {
    // Carne moída já existia como refogada; a frase pura cai nela.
    expect(labels("carne moída")).toContain("carne moida refogada");
    expect(parseFoodText("carne moída").map((f) => f.id)).toEqual(["carne_moida"]);
    const carne = parseFoodText("100 g de carne moída");
    expect(carne.map((f) => f.id)).toEqual(["carne_moida"]);
    expect(carne[0].grams).toBe(100);

    // "Cozido" sem complemento é o de carne com legumes, convenção do app.
    expect(labels("cozido")).toContain("cozido de carne com legumes");
    expect(parseFoodText("cozido").map((f) => f.id)).toEqual(["cozido_carne"]);
    const prato = parseFoodText("350 g de cozido");
    expect(prato.map((f) => f.id)).toEqual(["cozido_carne"]);
    expect(prato[0].grams).toBe(350);

    // Farofa de carne moída é item novo.
    expect(labels("farofa de carne moída")).toContain("farofa de carne moida");
    expect(parseFoodText("farofa de carne moída").map((f) => f.id)).toEqual([
      "farofa_carne_moida",
    ]);
    const farofa = parseFoodText("60 g de farofa de carne moída");
    expect(farofa.map((f) => f.id)).toEqual(["farofa_carne_moida"]);
    expect(farofa[0].grams).toBe(60);

    // Vizinhos que não podem quebrar.
    expect(parseFoodText("bolinha de carne moída").map((f) => f.id)).toEqual([
      "almondega_carne",
    ]);
    expect(parseFoodText("almôndega").map((f) => f.id)).toEqual(["almondega_carne"]);
    expect(parseFoodText("farofa").map((f) => f.id)).toEqual(["farofa"]);
    expect(parseFoodText("farofa de charque").map((f) => f.id)).toEqual(["farofa_charque"]);
    expect(parseFoodText("cozido de carne").map((f) => f.id)).toEqual(["cozido_carne"]);
    expect(parseFoodText("cozido de porco").map((f) => f.id)).toEqual(["cozido_porco"]);
  });
});

describe("cuscuz com leite UHT, leite em pó e leite integral", () => {
  it("acha e reconhece os três, inclusive com a grafia cuzcuz, sem roubar os vizinhos", () => {
    // Busca pelos três nomes pedidos.
    expect(labels("cuscuz com leite uht")).toContain("cuscuz com leite uht");
    expect(labels("cuscuz com leite em pó")).toContain("cuscuz com leite em po");
    expect(labels("cuscuz com leite integral")).toContain("cuscuz com leite integral");
    expect(labels("cuzcuz com leite")).toContain("cuscuz com leite integral");

    // Reconhecimento, com as duas grafias e com gramas.
    expect(parseFoodText("cuzcuz com leite uht").map((f) => f.id)).toEqual([
      "cuscuz_leite_uht",
    ]);
    const uht = parseFoodText("300 g de cuscuz com leite UHT");
    expect(uht.map((f) => f.id)).toEqual(["cuscuz_leite_uht"]);
    expect(uht[0].grams).toBe(300);

    expect(parseFoodText("cuzcuz com leite em pó").map((f) => f.id)).toEqual([
      "cuscuz_leite_po",
    ]);
    const po = parseFoodText("175 g de cuscuz com leite em pó");
    expect(po.map((f) => f.id)).toEqual(["cuscuz_leite_po"]);
    expect(po[0].grams).toBe(175);

    expect(parseFoodText("cuscuz com leite integral").map((f) => f.id)).toEqual([
      "cuscuz_leite_integral",
    ]);
    const integral = parseFoodText("300 g de cuzcuz com leite integral");
    expect(integral.map((f) => f.id)).toEqual(["cuscuz_leite_integral"]);
    expect(integral[0].grams).toBe(300);

    // Sem complemento, cai no leite integral líquido.
    expect(parseFoodText("cuscuz com leite").map((f) => f.id)).toEqual([
      "cuscuz_leite_integral",
    ]);

    // Vizinhos que não podem quebrar.
    expect(parseFoodText("cuscuz").map((f) => f.id)).toEqual(["cuscuz"]);
    expect(parseFoodText("cuzcuz").map((f) => f.id)).toEqual(["cuscuz"]);
    expect(parseFoodText("150 g de cuscuz de milho").map((f) => f.id)).toEqual(["cuscuz"]);
    expect(parseFoodText("leite integral").map((f) => f.id)).toEqual(["leite_integral"]);
    expect(parseFoodText("leite em pó").map((f) => f.id)).toEqual(["leite_po_integral"]);
    expect(parseFoodText("café com leite em pó").map((f) => f.id)).toEqual(["cafe_leite_po"]);
    expect(parseFoodText("café com leite").map((f) => f.id)).toEqual(["cafe_com_leite"]);
    expect(parseFoodText("cereal com leite").map((f) => f.id)).toEqual(["cereal_com_leite"]);
  });
});

describe("hidrali sais 45", () => {
  it("reconhece o Hidrali sem roubar soro genérico nem isotônico", () => {
    for (const q of ["hidrali", "hidrali sais 45", "soro hidrali", "sais 45", "1 garrafa de hidrali"])
      expect(parseFoodText(q).map((f) => f.id), q).toEqual(["hidrali_sais_45"]);
    expect(parseFoodText("hidrali")[0].grams).toBe(250);
    expect(parseFoodText("soro caseiro").map((f) => f.id)).toEqual(["soro_reidratacao"]);
    expect(parseFoodText("soro de reidratação").map((f) => f.id)).toEqual(["soro_reidratacao"]);
    expect(parseFoodText("isotônico").map((f) => f.id)).toEqual(["isotonico"]);
    expect(parseFoodText("gatorade").map((f) => f.id)).toEqual(["isotonico"]);
  });
});

describe("maçã, batata-doce, macaxeira cozida e chá de espinheira-santa", () => {
  const ids = (q: string) => parseFoodText(q).map((f) => f.id);
  it("acha os três alimentos pelo nome, com ou sem acento", () => {
    for (const q of ["maça", "maçã", "maca"]) expect(ids(q), q).toEqual(["maca"]);
    const first = (q: string) => searchFoods(q).items[0]?.label ?? "";
    expect(first("maça")).toMatch(/^Maçã/);
    expect(first("batata doce")).toMatch(/^Batata.doce/i);
    expect(first("macaxeira cozida")).toMatch(/macaxeira/i);
    expect(ids("batata doce")).toEqual(["batata_doce"]);
    expect(ids("macaxeira cozida")).toEqual(["macaxeira"]);
  });
  it("reconhece a espinheira-santa sem virar camomila", () => {
    for (const q of ["chá de espinheira santa", "espinheira-santa", "150 ml de chá de espinheira-santa"])
      expect(ids(q), q).toEqual(["cha_espinheira_santa"]);
    expect(ids("chá de camomila")).toEqual(["cha_camomila"]);
  });
});
