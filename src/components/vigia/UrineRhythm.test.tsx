import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { UrineRhythm } from "./UrineRhythm";
import type { UrinationLog } from "@/lib/urination";

const day = (n: number) => String(n).padStart(2, "0");
const log = (d: number, h: string, ml: number | null = 300) =>
  ({
    id: `${d}-${h}`,
    at: `2026-12-${day(d)}T${h}:00-05:00`,
    volume: "moderado",
    ml,
  }) as UrinationLog;
const logs = [
  ...[20, 21, 22, 23].flatMap((d) => [log(d, "07:00"), log(d, "11:00"), log(d, "15:00")]),
  log(24, "07:10", 540),
  log(24, "11:20"),
];
const show = (over = {}) =>
  render(
    <UrineRhythm
      logs={logs}
      insight={{ tone: "ok", title: "Tudo bem", text: "Texto" }}
      plan={null}
      goalMl={2000}
      liquidMl={2100}
      onNew={() => undefined}
      {...over}
    />,
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-24T12:00:00-05:00"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ritmo da micção", () => {
  it("diz a próxima ida, o costume e os horários em palavras", () => {
    show();
    expect(screen.getByText("Perto das 15:20")).toBeTruthy();
    expect(screen.getAllByText("2 idas").length).toBe(2);
    expect(screen.getByText("A esta hora, o seu costume é 2.")).toBeTruthy();
    expect(screen.getByText("3 por dia")).toBeTruthy();
    expect(screen.getByText(/Meta batida: 2.100 de 2.000 ml/)).toBeTruthy();
  });

  it("mostra a ida tocada e mantém a escolha até tocar de novo", () => {
    show();
    const step = screen.getByRole("button", { name: "2ª ida, 11:20, 300 ml" });
    fireEvent.click(step);
    expect(screen.getByText("2ª ida, às 11:20:").parentElement!.textContent).toMatch(
      /300 ml, 4h10 depois da anterior/,
    );
    fireEvent.click(step);
    expect(screen.queryByText("2ª ida, às 11:20:")).toBeNull();
  });

  it("soma o volume ao longo do dia", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Volume" }));
    expect(screen.getByText("840 ml")).toBeTruthy();
    expect(screen.getByText(/a esta hora o costume é 600 ml/)).toBeTruthy();
  });

  it("não inventa costume sem registros", () => {
    show({ logs: [], goalMl: 0, liquidMl: 0 });
    expect(screen.getByText(/Nenhuma ida hoje ainda/)).toBeTruthy();
    expect(screen.getByText(/Defina a sua meta de água/)).toBeTruthy();
  });
});
