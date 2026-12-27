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
    expect(screen.getByText("2 idas")).toBeTruthy();
    expect(screen.getByText("Igual ao seu costume.")).toBeTruthy();
    expect(screen.getByText("3 por dia")).toBeTruthy();
    expect(screen.getByText("por volta das 7h, 11h e 15h")).toBeTruthy();
    expect(screen.getByText(/Meta batida: 2.100 de 2.000 ml/)).toBeTruthy();
  });

  it("mostra a hora tocada e mantém a escolha até tocar de novo", () => {
    show();
    const bar = screen.getByRole("button", { name: "7h: 5 de 5 dias" });
    fireEvent.click(bar);
    expect(screen.getByText(/você foi em 5 de 5 dias.*Hoje: 07:10, 540 ml/)).toBeTruthy();
    fireEvent.click(bar);
    expect(screen.queryByText(/você foi em 5 de 5/)).toBeNull();
  });

  it("não inventa costume sem registros", () => {
    show({ logs: [], goalMl: 0, liquidMl: 0 });
    expect(screen.getByText(/Registre por alguns dias/)).toBeTruthy();
    expect(screen.getByText(/Defina a sua meta de água/)).toBeTruthy();
  });
});
