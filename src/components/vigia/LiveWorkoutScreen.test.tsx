// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { WorkoutLive } from "./LiveWorkoutScreen";

vi.mock("./TrailView", () => ({ TrailView: () => null }));
afterEach(() => cleanup());

const props = {
  name: "Maria Souza",
  type: "corrida",
  status: "moving" as const,
  elapsed: 0,
  distanceKm: 0,
  speed: 3,
  route: [],
  gpsLost: false,
  locked: false,
  onLock: vi.fn(),
  onTogglePause: vi.fn(),
  onStop: vi.fn(),
  stillPrompt: null,
  onStillHere: vi.fn(),
  onFinishNow: vi.fn(),
  maxMinutes: 240,
};

describe("tela do treino", () => {
  it("mostra o nome, o movimento e muda quando a pessoa para", () => {
    const { rerender } = render(<WorkoutLive {...props} />);
    expect(screen.getByText("Maria Souza")).toBeTruthy();
    expect(screen.getByText("Correndo")).toBeTruthy();
    rerender(<WorkoutLive {...props} status="auto" />);
    expect(screen.getByText("Parado")).toBeTruthy();
    expect(screen.getByText(/Parado há 0:00/)).toBeTruthy();
  });
  it("cada quilômetro fechado vira parcial com o tempo real", () => {
    const { rerender } = render(<WorkoutLive {...props} />);
    rerender(<WorkoutLive {...props} distanceKm={1.002} elapsed={335} />);
    expect(screen.getByText("Este km levou 5:35")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Parciais" }));
    expect(screen.getByRole("list", { name: "Tempo de cada quilômetro" }).textContent).toContain(
      "km 15:35",
    );
  });
  it("treino retomado no meio do km não inventa o tempo dele", () => {
    const { rerender } = render(<WorkoutLive {...props} distanceKm={0.9} elapsed={600} />);
    rerender(<WorkoutLive {...props} distanceKm={1.01} elapsed={640} />);
    expect(screen.getByText("Em 10:40 de treino")).toBeTruthy();
    expect(screen.queryByText(/Este km levou/)).toBeNull();
  });
  it("bloqueada, só o cadeado responde", async () => {
    const onLock = vi.fn();
    render(<WorkoutLive {...props} locked onLock={onLock} />);
    expect(screen.getByText("Segure o cadeado para desbloquear")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("button", { name: "Segure para desbloquear" }), {
      key: "Enter",
    });
    expect(screen.getByText("Tela desbloqueada")).toBeTruthy();
    await vi.waitFor(() => expect(onLock).toHaveBeenCalledWith(false), { timeout: 2000 });
  });
});
