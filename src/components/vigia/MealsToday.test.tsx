// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { foodMeals, type PlateEntry } from "@/lib/day-plate";
import { parseFoodText } from "@/lib/food-parser";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { MealList } from "./MealsToday";

vi.mock("@/lib/dialog", () => ({ useDialog: () => ({}) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
afterEach(cleanup);

const at = (h: string) => new Date(`2026-12-25T${h}:00-05:00`).toISOString();
const entry = (h: string, text: string, id: string): PlateEntry => ({
  at: at(h),
  text,
  source: "Refeição registrada",
  foods: parseFoodText(text),
  entryType: "meal",
  entryId: id,
});

describe("O que você comeu hoje", () => {
  it("mostra um prato só, com tipo, data e hora, e edita cada registro dele", () => {
    const entries = [
      entry("12:30", "120 g de arroz branco cozido", "a"),
      entry("12:34", "100 g de feijão", "b"),
    ];
    const pick = vi.fn();
    const Board = () => {
      const [detail, setDetail] = useState<string | null>(null);
      return (
        <MealList
          data={
            {
              entries,
              loaded: true,
              patientId: "p",
              refresh: () => {},
            } as unknown as DailyNutrition
          }
          meals={foodMeals(entries) as Parameters<typeof MealList>[0]["meals"]}
          selected={null}
          onSelect={pick}
          amount={() => "230 kcal"}
          detail={detail}
          onDetail={setDetail}
        />
      );
    };
    render(<Board />);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Almoço")).toBeTruthy();
    expect(screen.getByText("25/12, 12:30 às 12:34")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^(?!Detalhes).*Almoço/ }));
    expect(pick).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: /Detalhes e edição: Almoço/ }));
    const box = within(screen.getByRole("dialog"));
    expect(box.getAllByRole("button", { name: /^Editar/ })).toHaveLength(2);
    expect(box.getAllByRole("button", { name: /^Excluir/ })).toHaveLength(2);
  });
});
