/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, expect, it, vi } from "vitest";

const calls: [string, any][] = [];
let own: any[] = [];
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: async (name: string, args: any) => {
      calls.push([name, args]);
      if (name === "care_create_custom_food") return { data: "u_novo", error: null };
      const ids = args.p_items?.map((i: any) => i.id) ?? [args.p_food_id];
      return ids.includes("pave_biscoito") || ids.includes("inventado")
        ? { data: null, error: { message: "Alimento sem dados completos" } }
        : { data: { id: "ok" }, error: null };
    },
    from: () => ({
      select: () => ({
        in: async (_: string, ids: string[]) => ({
          data: ids.filter((i) => i === "banana_prata").map((id) => ({ id })),
          error: null,
        }),
        eq: async () => ({ data: own, error: null }),
      }),
    }),
  },
}));
import { logFoodPortion, saveFoodMeal, withLocalFoods } from "./food-save";
import { ingredients } from "./nutrition-catalog";

beforeEach(() => {
  calls.length = 0;
  own = [];
});
const pave = ingredients.find((f) => f.id === "pave_biscoito")!;

it("alimento que o banco ainda não tem é gravado pela cópia pessoal, com os mesmos valores", async () => {
  const r = await saveFoodMeal({
    p_patient_id: "p",
    p_name: "Lanche",
    p_items: [
      { id: "banana_prata", grams: 80 },
      { id: "pave_biscoito", grams: 120 },
    ],
    p_request_id: "r",
    p_replace_id: null,
  });
  expect(r.error).toBeNull();
  expect(calls[1]).toEqual([
    "care_create_custom_food",
    expect.objectContaining({ p_name: pave.name, p_kcal: pave.kcal }),
  ]);
  expect(calls[2][1].p_items.map((i: any) => i.id)).toEqual(["banana_prata", "u_novo"]);
  expect(calls[2][1].p_request_id).toBe("r");
});
it("a cópia pessoal é criada uma vez só", async () => {
  own = [{ id: "u_antigo", name: pave.name, flags: [] }];
  await logFoodPortion({
    p_patient_id: "p",
    p_food_id: "pave_biscoito",
    p_grams: 1,
    p_request_id: "r",
  });
  expect(calls.map((c) => c[0])).not.toContain("care_create_custom_food");
  expect(calls[1][1].p_food_id).toBe("u_antigo");
});
it("alimento desconhecido mostra o erro original", async () => {
  const r = await logFoodPortion({
    p_patient_id: "p",
    p_food_id: "inventado",
    p_grams: 1,
    p_request_id: "r",
  });
  expect(r.error?.message).toBe("Alimento sem dados completos");
});
it("a lista ganha os alimentos do aplicativo sem repetir a cópia nem trazer arquivados", () => {
  const l = withLocalFoods([{ ...pave, id: "u_antigo" }], ["vatapa"]);
  expect(l.filter((f) => f.name === pave.name).map((f) => f.id)).toEqual(["pave_biscoito"]);
  expect(l.some((f) => f.id === "vatapa")).toBe(false);
});
