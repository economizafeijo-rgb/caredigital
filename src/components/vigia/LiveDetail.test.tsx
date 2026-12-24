import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { GoalResult } from "@/lib/day-metrics";
import { DayBars, goalSaid } from "./LiveDetail";

afterEach(cleanup);
const goal = (g: Partial<GoalResult>): GoalResult => ({
  metric: "hidratacao",
  label: "Hidratação",
  unit: "ml",
  target: 2500,
  actual: 2000,
  pct: 80,
  status: "em_andamento",
  rule: "",
  monotonic: true,
  ...g,
});
it("a meta diz quanto falta em palavras", () => {
  expect(goalSaid(goal({}))).toBe("Faltam 500 ml");
  expect(goalSaid(goal({ status: "nao_atingida" }))).toBe("Faltaram 500 ml");
  expect(goalSaid(goal({ status: "nao_atingida", unit: "doses", target: 3, actual: 2 }))).toBe(
    "Faltou 1 dose",
  );
  expect(goalSaid(goal({ status: "nao_atingida", actual: 2700 }))).toBe("200 ml acima");
});
it("tocar numa coluna do gráfico escolhe aquela data", () => {
  const onDay = vi.fn();
  render(
    <DayBars
      rows={[
        { label: "15/12", day: "2026-12-15", v: 1550 },
        { label: "16/12", day: "2026-12-16", v: null },
      ]}
      goal={2500}
      line={false}
      color="#38bdf8"
      fmt={(v) => `${v ?? "—"} ml`}
      active="2026-12-16"
      onDay={onDay}
      label="Líquidos por dia"
    />,
  );
  expect(screen.getByText("1.550")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /15\/12/ }));
  expect(onDay).toHaveBeenCalledWith("2026-12-15");
});
