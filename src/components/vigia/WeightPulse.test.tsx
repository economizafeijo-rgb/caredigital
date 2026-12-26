// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { OPEN_AREA, pulseOpen } from "@/lib/care-now";
import { weightNow } from "./useBodyLive";
import { PulseHero } from "./PulseHero";
import { PulseWidget } from "./WeightPulse";
import { PulseSheet } from "./WeightPulseSheet";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  pulseOpen.set(false);
  weightNow.set(undefined);
  document.body.innerHTML = "";
});
const show = (el: React.ReactElement) => {
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  act(() => root.render(el));
  return { box, root };
};

it.each([undefined, null])("o widget sempre abre a tela, mesmo sem peso (%s)", (state) => {
  weightNow.set(state);
  const { box, root } = show(<PulseWidget />);
  act(() => box.querySelector("button")!.click());
  expect(pulseOpen.get()).toBe(true);
  act(() => root.unmount());
});

it("sem peso registrado, a tela explica e leva ao registro", () => {
  weightNow.set(null);
  const close = vi.fn();
  const area = vi.fn();
  window.addEventListener(OPEN_AREA, area);
  const { root } = show(<PulseSheet over onClose={close} />);
  const dialog = document.querySelector('[role="dialog"]')!;
  expect(dialog.textContent).toContain("Falta o seu primeiro peso");
  const go = [...dialog.querySelectorAll("button")].find(
    (b) => b.textContent === "Registrar peso",
  )!;
  act(() => go.click());
  expect(close).toHaveBeenCalled();
  expect((area.mock.calls[0][0] as CustomEvent).detail).toBe("peso");
  act(() => root.unmount());
});

it("a balança da página do peso espera o primeiro peso sem quebrar", () => {
  weightNow.set(null);
  const { box, root } = show(<PulseHero />);
  expect(box.textContent).toContain("Registre o seu peso");
  act(() => root.unmount());
});
