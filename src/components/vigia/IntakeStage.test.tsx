// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DialogProvider } from "@/lib/dialog";
import { IntakeStage, trialsFor } from "./IntakeStage";
import { onTrail } from "./LiveStage";

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: "2026-12-23T12:00:00Z", error: null })));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("./objects/RealObject", () => ({ RealObject: () => null }));
afterEach(() => cleanup());

const show = () =>
  render(
    <DialogProvider>
      <IntakeStage
        title="Lactose hoje"
        kind="milk"
        color="#34d399"
        unit="g"
        limit={18}
        status="Dentro do limite."
        patientId="p1"
        empty="Nada"
        trials={trialsFor("lactose")}
        records={[
          { id: "b", at: "2026-12-23T17:00:00Z", name: "Iogurte", value: 6 },
          { id: "a", at: "2026-12-23T12:00:00Z", name: "Queijo", value: 1 },
        ]}
      />
    </DialogProvider>,
  );

describe("área viva da ingestão", () => {
  it("toda área tem bebidas para simular, com valor calculado", () => {
    for (const area of ["lactose", "cafeina", "alcool", "agua"] as const) {
      const list = trialsFor(area);
      expect(list.length).toBeGreaterThan(3);
      expect(list.every((t) => t.value > 0)).toBe(true);
    }
  });
  it("tocar num registro volta o dia até aquele horário", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /^Queijo, / }));
    expect(screen.getByText("Até as 07:00")).toBeTruthy();
  });
  it("a simulação mostra o resultado e só salva depois de confirmar", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Leite integral" }));
    expect(screen.getByText(/Ainda sobrariam|Passaria do limite/)).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    await screen.findByText("Registrar leite integral?");
    const ok = screen.getAllByRole("button", { name: "Registrar" });
    fireEvent.click(ok[ok.length - 1]);
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith(
        "care_log_unscheduled_intake",
        expect.objectContaining({ p_kind: "leite", p_amount_ml: 200 }),
      ),
    );
  });
});

describe("trilha da meta de peso", () => {
  it("vai da base ao topo", () => {
    expect(onTrail(0)).toEqual([330, 905]);
    expect(onTrail(2)).toEqual([1168, 318]);
    expect(onTrail(0.5)[0]).toBeGreaterThan(330);
  });
});
