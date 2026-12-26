import { describe, expect, it } from "vitest";
import {
  URINE_COLORS,
  URINE_SIGNS,
  firstOfMorning,
  isFirstOfMorning,
  noteRoom,
  readUrine,
  readUrineNote,
  writeUrineNote,
} from "./urine-guide";

const at = (h: string) => `2026-12-26T${h}:00-05:00`;

describe("observação da urina", () => {
  it("guarda e lê cor, sinais e texto livre", () => {
    const n = { color: "ambar", signs: ["ardor", "febre"], text: "doeu no fim" } as const;
    const s = writeUrineNote({ ...n, signs: [...n.signs] });
    expect(s).toBe("[cor: Âmbar; sinais: Ardor ou dor ao urinar + Febre ou calafrio] doeu no fim");
    expect(readUrineNote(s)).toEqual(n);
  });
  it("não mexe em observações antigas", () => {
    expect(readUrineNote("amarela, normal").text).toBe("amarela, normal");
    expect(readUrineNote(null)).toEqual({ color: null, signs: [], text: "" });
    expect(readUrineNote("[lembrete] beber").text).toBe("[lembrete] beber");
  });
  it("cabe no limite do banco mesmo com tudo marcado", () => {
    for (const c of URINE_COLORS) {
      const all = { color: c.id, signs: URINE_SIGNS.map((s) => s.id), text: "x".repeat(300) };
      const s = writeUrineNote(all);
      expect(s.length).toBeLessThanOrEqual(300);
      expect(readUrineNote(s).color).toBe(c.id);
      expect(noteRoom(all)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("primeira urina da manhã", () => {
  const logs = [{ at: at("10:30") }, { at: at("02:10") }, { at: at("06:48") }];
  it("ignora a madrugada e pega a mais cedo", () => {
    expect(firstOfMorning(logs, "2026-12-26")?.at).toBe(at("06:48"));
    expect(firstOfMorning(logs, "2026-12-25")).toBeNull();
  });
  it("reconhece o novo registro", () => {
    expect(isFirstOfMorning([], Date.parse(at("06:10")))).toBe(true);
    expect(isFirstOfMorning(logs, Date.parse(at("08:00")))).toBe(false);
    expect(isFirstOfMorning([], Date.parse(at("14:00")))).toBe(false);
    expect(isFirstOfMorning([{ id: "a", at: at("06:48") }], Date.parse(at("06:50")), "a")).toBe(
      true,
    );
  });
});

describe("leitura da urina", () => {
  it("sem nada marcado não opina", () => expect(readUrine(null, [])).toBeNull());
  it("cor clara é comum", () => expect(readUrine("clara", [])?.tone).toBe("ok"));
  it("escura de manhã é concentração da noite", () => {
    expect(readUrine("forte", [], true)?.title).toMatch(/noite/);
    expect(readUrine("forte", [], false)?.title).toMatch(/Pouca água/);
  });
  it("ardor sugere bexiga; gestante ou diabetes vai no mesmo dia", () => {
    expect(readUrine("turva", ["ardor", "vontade"])).toMatchObject({ tone: "warn" });
    expect(readUrine("turva", ["ardor"])?.findings[0].id).toBe("bexiga");
    expect(readUrine("turva", ["ardor", "risco"])?.tone).toBe("alert");
  });
  it("febre com sinal urinário é alerta para o rim", () => {
    const r = readUrine("amarela", ["ardor", "febre", "costas"]);
    expect(r?.tone).toBe("alert");
    expect(r?.findings[0].id).toBe("rim");
  });
  it("febre não some atrás de uma cor leve", () => {
    expect(readUrine("laranja", ["febre"])?.findings[0].id).toBe("febre");
    expect(readUrine("clara", ["enjoo"])?.tone).toBe("warn");
    expect(readUrine("clara", ["jato", "febre"])?.tone).toBe("alert");
  });
  it("vermelha é alerta, com ou sem dor, salvo alimento sem dor", () => {
    expect(readUrine("vermelha", [])?.tone).toBe("alert");
    expect(readUrine("vermelha", ["alimento"])?.tone).toBe("info");
    expect(readUrine("vermelha", ["alimento", "ardor"])?.tone).toBe("alert");
  });
  it("escura com fezes claras fala do fígado; com treino, do músculo", () => {
    expect(readUrine("marrom", ["fezes"])?.findings[0].id).toBe("figado");
    expect(readUrine("marrom", ["treino"])?.findings[0].id).toBe("musculo");
  });
  it("toda cor e todo sinal têm leitura com motivo", () => {
    for (const c of [null, ...URINE_COLORS.map((x) => x.id)])
      for (const s of [null, ...URINE_SIGNS.map((x) => x.id)]) {
        if (!c && !s) continue;
        const r = readUrine(c, s ? [s] : [])!;
        expect(r.findings.length).toBeGreaterThan(0);
        for (const f of r.findings)
          expect(f.because.length, `${c} ${s} ${f.id}`).toBeGreaterThan(0);
      }
  });
});
