import { describe, expect, it } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { UrinationTimeline } from "./UrinationTimeline";

describe("UrinationTimeline", () => {
  it("mostra cada ida com hora e volume", () => {
    const now = Date.now();
    const urine = [
      { at: new Date(now - 3 * 3_600_000).toISOString(), ml: 250, volume: "moderado" },
      { at: new Date(now - 60 * 60_000).toISOString(), ml: null, volume: "pouco" },
    ];
    render(<UrinationTimeline urine={urine} range="7d" />);
    fireEvent.click(screen.getByText(/Ver cada ida/));
    expect(screen.getAllByText("250 ml").length).toBeGreaterThan(0);
    expect(screen.getAllByText("pouco").length).toBeGreaterThan(0);
    expect(screen.getByText(/depois da ida anterior/)).toBeTruthy();
  });
});
