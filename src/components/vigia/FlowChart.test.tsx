import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { FlowChart } from "./FlowChart";
import { makeBuckets } from "@/lib/health-ranges";

it("mostra ingerido, urinado e diferença", () => {
  const b = makeBuckets("hoje");
  const at = (h: number) => new Date(b[h].startMs + 600_000).toISOString();
  const { container, getByText } = render(
    <FlowChart
      buckets={b}
      liquids={[{ at: at(1), v: 500 }, { at: at(3), v: 300 }]}
      urine={[{ at: at(2), ml: 400 }]}
    />,
  );
  expect(container.querySelector("svg")).toBeTruthy();
  expect(getByText("Diferença")).toBeTruthy();
  expect(container.textContent).toContain("+400");
});
