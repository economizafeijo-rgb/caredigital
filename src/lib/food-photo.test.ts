import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FOOD_PHOTO_SLUGS, foodPhoto } from "./food-photo";

const slug = (name: string) => foodPhoto(name)?.match(/([a-z]+)\.webp$/)?.[1] ?? null;

describe("foto do alimento", () => {
  it("toda foto citada existe na pasta, e nenhuma sobra", () => {
    const files = readdirSync("public/images/alimentos")
      .filter((f) => f.endsWith(".webp"))
      .map((f) => f.replace(".webp", ""));
    expect([...FOOD_PHOTO_SLUGS].sort()).toEqual(files.sort());
  });
  it.each([
    ["Arroz branco cozido", "arroz"],
    ["Carne bovina assada", "carne"],
    ["Pão com ovo", "pao"],
    ["Bolo de cenoura", "bolo"],
    ["Café com leite", "cafeleite"],
    ["Queijo coalho", "queijo"],
    ["Ovo de galinha cozido", "ovocozido"],
    ["Suco natural de laranja sem açúcar", "suco"],
    ["Salada de frutas sem açúcar", "saladafrutas"],
    ["Batata frita", "batatafrita"],
    ["Maçã Fuji crua", "maca"],
    ["Peixe frito empanado", "peixefrito"],
    ["Purê de batata", "pure"],
    ["Vatapá", "vatapa"],
    ["Galinha picante (ao molho com pimenta)", "galinhapicante"],
    ["Macarrão com sardinha", "macarraosardinha"],
    ["Conserva de carne (carne bovina em lata)", "conservacarne"],
    ["Pavê de biscoito", "pave"],
    ["Brigadeiro", "brigadeiro"],
    ["Linguiça calabresa defumada", "calabresa"],
    ["Pão de queijo (assado)", "paodequeijo"],
    ["Carne moída refogada", "carnemoida"],
    ["Tapioca com queijo", "tapioca"],
    ["Suco natural de goiaba", "sucovermelho"],
    ["Copo grande de água", "agua"],
    ["Cerveja (contém álcool)", "cerveja"],
    ["Cebolinha crua", "ervas"],
    ["Feijoada de charque", "feijoada"],
    ["Linguiça de porco grelhada", "linguica"],
    ["Peixe frito sem farinha", "peixefrito"],
    ["Biscoito salgado tipo cream cracker", "cracker"],
  ])("%s", (name, want) => expect(slug(name)).toBe(want));
  it.each([
    "Suco de uva (envasado)",
    "Coxinha de frango",
    "Leite condensado",
    "Jambu refogado",
  ])("%s fica com a ilustração, sem foto de outro alimento", (name) =>
    expect(slug(name)).toBeNull(),
  );
});

it("batata-doce cozida tem foto própria; frita e assada seguem com a ilustração", () => {
  expect(foodPhoto("Batata-doce cozida")).toBe("/images/alimentos/batatadoce.webp");
  expect(foodPhoto("Macaxeira/mandioca cozida")).toBe("/images/alimentos/macaxeiracozida.webp");
  expect(foodPhoto("Batata-doce frita")).toBeNull();
  expect(foodPhoto("Batata-doce assada")).toBeNull();
});
