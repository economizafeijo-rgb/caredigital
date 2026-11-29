import { describe, expect, it } from "vitest";
import { classifySegment, dayTotals, overlaps, segmentAdvice, segmentDay } from "./sleep-segments";

const at = (s: string) => Date.parse(s + "-05:00");
const night = {
  sleep_date: "2026-11-29",
  bed_at: "2026-11-29T13:00:00Z",
  wake_at: "2026-11-29T15:46:00Z",
}; // 08:00–10:46 Acre

describe("sleep segments", () => {
  it("voltar a dormir logo após acordar soma na noite", () => {
    expect(classifySegment(at("2026-11-29T11:30:00"), [night])).toBe("back");
    expect(segmentDay("back", at("2026-11-29T11:30:00"), at("2026-11-29T12:30:00"), [night])).toBe(
      "2026-11-29",
    );
  });
  it("à tarde vira cochilo", () => {
    expect(classifySegment(at("2026-11-29T14:00:00"), [night])).toBe("nap");
  });
  it("totais separam noite e cochilos", () => {
    const segs = [
      {
        id: "a",
        kind: "back" as const,
        sleep_date: "2026-11-29",
        start_at: "2026-11-29T16:00:00Z",
        end_at: "2026-11-29T17:00:00Z",
        notes: null,
      },
      {
        id: "b",
        kind: "nap" as const,
        sleep_date: "2026-11-29",
        start_at: "2026-11-29T19:00:00Z",
        end_at: "2026-11-29T19:30:00Z",
        notes: null,
      },
    ];
    const t = dayTotals(night, segs, "2026-11-29");
    expect(t.night).toBeCloseTo(2.7667 + 1, 2);
    expect(t.total).toBeCloseTo(4.2667, 2);
  });
  it("detecta sobreposição com a noite", () => {
    expect(overlaps(at("2026-11-29T10:00:00"), at("2026-11-29T11:00:00"), [night], [])).toBe(true);
    expect(overlaps(at("2026-11-29T11:00:00"), at("2026-11-29T12:00:00"), [night], [])).toBe(false);
  });
  it("orienta conforme duração e horário", () => {
    expect(
      segmentAdvice({
        kind: "nap",
        start_at: "2026-11-29T18:30:00Z",
        end_at: "2026-11-29T18:50:00Z",
      }).tone,
    ).toBe("ok");
    expect(
      segmentAdvice({
        kind: "nap",
        start_at: "2026-11-29T18:00:00Z",
        end_at: "2026-11-29T19:30:00Z",
      }).tone,
    ).toBe("alert");
    expect(
      segmentAdvice({
        kind: "nap",
        start_at: "2026-11-29T21:00:00Z",
        end_at: "2026-11-29T21:20:00Z",
      }).tone,
    ).toBe("warn");
  });
});
