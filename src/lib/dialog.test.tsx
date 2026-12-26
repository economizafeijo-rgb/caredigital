// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DialogProvider, useDialog } from "./dialog";
import { unlockMeal } from "./meal-lock";

let result: boolean | undefined;
function Probe({ at }: { at: string }) {
  const dialog = useDialog();
  return (
    <button onClick={() => void unlockMeal(dialog, at).then((ok) => (result = ok))}>Editar</button>
  );
}
const open = (at = new Date().toISOString()) => {
  render(
    <DialogProvider>
      <Probe at={at} />
    </DialogProvider>,
  );
  fireEvent.click(screen.getByText("Editar"));
};
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe("trava da refeição registrada", () => {
  beforeEach(() => {
    result = undefined;
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  it("um toque rápido não libera; segurar libera", async () => {
    open();
    const hold = screen.getByRole("button", { name: "Segure para editar" });
    fireEvent.pointerDown(hold, { button: 0 });
    await wait(300);
    fireEvent.pointerUp(hold);
    fireEvent.click(hold, { detail: 1 });
    await wait(2000);
    expect(result).toBeUndefined();
    fireEvent.pointerDown(hold, { button: 0 });
    await wait(1300);
    expect(result).toBe(true);
    expect(screen.queryByText("Refeição trancada")).toBeNull();
  });
  it("cancelar mantém a refeição trancada", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await wait(10);
    expect(result).toBe(false);
  });
  it("depois de 24 horas continua pedindo a senha", () => {
    open(new Date(Date.now() - 30 * 3_600_000).toISOString());
    expect(screen.getByText("Registro protegido")).toBeTruthy();
  });
});
