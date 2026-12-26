import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Fold } from "./Fold";
import { UrineSignPicker } from "./UrineCheck";

vi.mock("./objects/RealObject", () => ({ RealObject: () => null }));

function Two() {
  const [open, setOpen] = useState<string | null>("a");
  return (
    <>
      <Fold id="a" title="Sinais" hint="Nada marcado" open={open} onOpen={setOpen}>
        corpo A
      </Fold>
      <Fold id="b" title="Quando" hint="Hoje" open={open} onOpen={setOpen}>
        corpo B
      </Fold>
    </>
  );
}

describe("barras retráteis", () => {
  it("abre uma por vez e recolhe ao tocar de novo", () => {
    render(<Two />);
    expect(screen.getByText("corpo A")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Quando/ }));
    expect(screen.queryByText("corpo A")).toBeNull();
    expect(screen.getByText("corpo B")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Quando/ }));
    expect(screen.queryByText("corpo B")).toBeNull();
  });

  it("sinais em abas: trocar de aba mantém o que foi marcado", () => {
    const change = vi.fn();
    render(<UrineSignPicker value={["ardor"]} onChange={change} tabs />);
    fireEvent.click(screen.getByRole("button", { name: "No corpo" }));
    fireEvent.click(screen.getByRole("button", { name: "Febre ou calafrio" }));
    expect(change).toHaveBeenCalledWith(["ardor", "febre"]);
    expect(screen.getByRole("button", { name: /Dor e jato/ }).textContent).toContain("1");
  });
});
