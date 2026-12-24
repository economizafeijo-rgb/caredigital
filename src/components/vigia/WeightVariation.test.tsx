import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { WeightVariation } from "./WeightVariation";

afterEach(() => cleanup());
const w = (day: string, kg: number) => ({ id: day, day, kg, cm: 170 });

describe("variação do peso", () => {
  it("explica que precisa de duas medidas", () => {
    render(<WeightVariation points={[w("2026-11-01", 90)]} onDay={() => undefined} />);
    expect(screen.getByText(/pelo menos duas medidas/)).toBeTruthy();
  });

  it("resume o período e abre o dia da barra tocada", () => {
    const onDay = vi.fn();
    render(<WeightVariation points={[w("2026-11-01", 90), w("2026-11-15", 88.5)]} onDay={onDay} />);
    expect(screen.getByText("Maior queda")).toBeTruthy();
    expect(screen.getByText(/2 medidas em 14 dias/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "15 nov 2026: 1,5 kg a menos" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver o dia 15 nov" }));
    expect(onDay).toHaveBeenCalledWith("2026-11-15");
  });

  it("troca para meses e dias da semana", () => {
    render(
      <WeightVariation
        points={[w("2026-10-01", 90), w("2026-11-15", 88.5)]}
        onDay={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Por mês" }));
    expect(screen.getByRole("button", { name: /novembro de 2026: 1,5 kg a menos/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dia da semana" }));
    expect(screen.getByRole("button", { name: /domingo/ })).toBeTruthy();
  });
});
