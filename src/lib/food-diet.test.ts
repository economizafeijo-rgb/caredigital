import { describe, expect, it } from "vitest";
import { dietTags } from "./food-diet";
import { ingredientById } from "./nutrition-catalog";
import { parseFoodText } from "./food-parser";
import { sodiumPer100 } from "./nutrition-risk";
import { semSalSodium } from "./food-diet-variants";

describe("vatapá e dietas", () => {
  it("reconhece vatapá com valores IBGE", () => {
    const [v] = parseFoodText("vatapá 100 g");
    expect(v.id).toBe("vatapa");
    expect(ingredientById.get("vatapa")).toMatchObject({ kcal: 226, protein: 13.8, fat: 15.6 });
  });
  it("versões sem sal mantêm macros e baixam o sódio", () => {
    for (const id of Object.keys(semSalSodium)) {
      const a = ingredientById.get(id)!;
      const b = ingredientById.get(`${id}_sem_sal`)!;
      expect(b.kcal).toBe(a.kcal);
      expect(b.fat).toBe(a.fat);
      expect(sodiumPer100[b.id]).toBeLessThanOrEqual(140);
      expect(sodiumPer100[b.id]).toBeLessThan(sodiumPer100[id] ?? 1e9);
    }
  });
  it('"arroz sem sal" usa a versão sem sal; "arroz" continua igual', () => {
    expect(parseFoodText("arroz sem sal")[0].id).toBe("arroz_sem_sal");
    expect(parseFoodText("arroz")[0].id).toBe("arroz");
    expect(parseFoodText("feijão sem sal, arroz")[0].id).toBe("feijao_sem_sal");
  });
  it("etiquetas: só aparecem com dado que sustente", () => {
    expect(dietTags({ id: "arroz" })).not.toContain("sem_sal");
    expect(dietTags({ id: "arroz_sem_sal" })).toContain("sem_sal");
    expect(dietTags({ id: "maca" })).toEqual(
      expect.arrayContaining(["sem_sal", "sem_acucar", "pouca_gordura"]),
    );
    expect(dietTags({ id: "acucar" })).not.toContain("sem_acucar");
    expect(dietTags({ id: "bolo_cenoura" })).not.toContain("sem_acucar");
    expect(dietTags({ id: "leite_integral" })).not.toContain("sem_acucar");
    expect(dietTags({ id: "vatapa" })).not.toContain("pouca_gordura");
    expect(dietTags({ id: "charque_cru" })).not.toContain("sem_sal");
  });
});
