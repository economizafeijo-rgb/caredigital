import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useKept } from "@/lib/use-kept";
import { AreaPulse } from "./AreaPulse";

const days = vi.hoisted(() =>
  Array.from({ length: 14 }, (_, i) => ({ day: `2026-12-${12 + i}`, protein: 10 * (i + 1) })),
);
vi.mock("./LiveScene", () => ({ LiveScene: () => null }));
vi.mock("./LiveStage", () => ({ StagePhoto: () => null }));
vi.mock("./IntakeViews", () => ({ DayIntakeDialog: () => <p>registros do dia</p> }));
vi.mock("./objects/RealObject", () => ({ RealObject: () => null }));
vi.mock("./area-metrics", () => {
  const m = { label: "Proteína", unit: "g", color: "#f00", scene: "food", focus: "food" };
  return {
    AREA_METRICS: { alimentacao: ["p", "q"] },
    METRICS: {
      p: { ...m, get: (d: { protein: number }) => d.protein },
      q: { ...m, label: "Sódio", get: (d: { protein: number }) => d.protein * 2 },
    },
    DAYS: 14,
    fmt: (v: number) => `${v} g`,
    short: (d: string) => d.slice(8),
    weekday: () => "dia",
    objectText: () => "",
    useAreaDays: () => ({ days, failed: false }),
  };
});
afterEach(cleanup);

const setup = () => {
  render(
    <AreaPulse
      area={"alimentacao" as never}
      patientId="p"
      ownerId="o"
      waterTarget={null}
      revision={0}
    />,
  );
  const plot = screen.getByRole("slider");
  plot.getBoundingClientRect = () => ({ left: 0, width: 140 }) as DOMRect;
  const tap = (x: number) => {
    fireEvent.pointerDown(plot, { clientX: x });
    fireEvent.click(plot, { clientX: x });
  };
  return { plot, tap, now: () => plot.getAttribute("aria-valuenow") };
};

it("mantém o dia clicado depois que o mouse sai e ao trocar de medida", () => {
  const { plot, tap, now } = setup();
  expect(now()).toBe("13");
  tap(45);
  fireEvent.pointerOut(plot, { pointerType: "mouse" });
  fireEvent.blur(plot);
  expect(now()).toBe("4");
  fireEvent.click(screen.getByRole("button", { name: "Sódio" }));
  expect(now()).toBe("4");
  expect(screen.queryByText("registros do dia")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Ver registros" }));
  expect(screen.getByText("registros do dia")).toBeTruthy();
});

it("troca de dia com outro clique e solta ao clicar no mesmo ou em voltar para hoje", () => {
  const { tap, now } = setup();
  tap(45);
  tap(85);
  expect(now()).toBe("8");
  tap(85);
  expect(now()).toBe("13");
  tap(25);
  fireEvent.click(screen.getByRole("button", { name: /hoje/ }));
  expect(now()).toBe("13");
});

it("useKept guarda o item tocado quando o mouse sai", () => {
  let k!: ReturnType<typeof useKept<number>>;
  const Probe = () => ((k = useKept<number>()), null);
  render(<Probe />);
  act(() => (k.peek(2), k.toggle(2)));
  act(() => k.peek(null));
  expect(k.value).toBe(2);
  act(() => k.toggle(2));
  expect(k.value).toBeNull();
});
