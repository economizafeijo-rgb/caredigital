import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Intake } from "@/lib/consumed";
import { IntakeList } from "./IntakeViews";

afterEach(cleanup);
const food = (id: string, name: string): Intake => ({
  id,
  name,
  at: "2026-12-20T12:00:00-05:00",
  kind: "alimento",
  amount: 100,
  unit: "g",
  kcal: 100,
  protein: 10,
  carbs: 5,
  fat: 2,
});
const list = [food("1", "Arroz"), food("2", "Carne"), food("3", "Arroz")];

it("o alimento tocado na animação abre marcado, e só ele", () => {
  const { container } = render(<IntakeList list={list} focus="proteina" mark="3" />);
  const on = container.querySelectorAll("li[aria-current]");
  expect(on).toHaveLength(1);
  expect(on[0]).toBe(container.querySelectorAll("li")[2]);
  expect(on[0].querySelector(".nv-in-macros")).not.toBeNull();
  expect(screen.getAllByText("Você tocou neste")).toHaveLength(1);
});
it("sem escolha, nada fica marcado", () => {
  const { container } = render(<IntakeList list={list} focus="proteina" />);
  expect(container.querySelector("li[aria-current], .nv-in-macros")).toBeNull();
});
