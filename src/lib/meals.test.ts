import { describe, expect, it } from "vitest";
import { groupMeals, mealDate, mealTime, type MealPart } from "./meals";

const at = (h: string, day = "2026-12-25") => new Date(`${day}T${h}:00-05:00`).toISOString();
const food = (h: string, kind?: string, day?: string): MealPart => ({
  at: at(h, day),
  kind,
  entryType: kind ? "meal" : "food",
});
const drink = (h: string): MealPart => ({ at: at(h), entryType: "beverage" });
const seen = (list: MealPart[]) =>
  groupMeals(list).map((m) => `${m.title} ${mealTime(m)} (${m.entries.length})`);

describe("refeições do dia", () => {
  it("junta no mesmo prato os alimentos registrados um a um", () => {
    expect(seen([food("12:30"), food("12:31"), food("12:40"), food("12:33")])).toEqual([
      "Almoço 12:30 às 12:40 (4)",
    ]);
  });
  it("respeita o tipo escolhido, mesmo fora do horário comum", () => {
    expect(seen([food("15:10", "almoco"), food("15:12")])).toEqual(["Almoço 15:10 às 15:12 (2)"]);
  });
  it("lanche depois do almoço continua separado", () => {
    expect(seen([food("12:00", "almoco"), food("12:50", "sobremesa"), food("16:00")])).toEqual([
      "Almoço 12:00 às 12:50 (2)",
      "Lanche da tarde 16:00 (1)",
    ]);
  });
  it("a bebida acompanha a refeição; a avulsa vai para Bebidas", () => {
    expect(seen([drink("12:35"), food("12:30", "almoco"), drink("09:00"), drink("16:00")])).toEqual(
      ["Bebidas 09:00 às 16:00 (2)", "Almoço 12:30 às 12:35 (2)"],
    );
  });
  it("não mistura dias e não perde registro", () => {
    const list = [food("23:50"), food("00:10", undefined, "2026-12-26"), food("19:00", "jantar")];
    const meals = groupMeals(list);
    expect(meals.map((m) => mealDate(m.at))).toEqual(["25/12", "25/12", "26/12"]);
    expect(meals.flatMap((m) => m.entries)).toHaveLength(3);
  });
  it("só fruta continua sendo Fruta", () => {
    expect(seen([food("10:00", "fruta")])).toEqual(["Fruta 10:00 (1)"]);
  });
});
