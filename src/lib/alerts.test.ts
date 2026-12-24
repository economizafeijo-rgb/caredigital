import { beforeEach, expect, it } from "vitest";
import {
  alertLog,
  claimAlert,
  cleanPrefs,
  fireAlert,
  flushSnoozed,
  onAlert,
  SERVICE_KEYS,
  setAlertPrefs,
  snoozeAlert,
  soundOf,
  VOICES,
} from "./alerts";

beforeEach(() => window.localStorage.clear());

it("cada serviço tem um som só dele", () => {
  const voices = SERVICE_KEYS.map((k) => JSON.stringify(VOICES[k]));
  expect(voices.every((v) => v.length > 4)).toBe(true);
  expect(new Set(voices).size).toBe(SERVICE_KEYS.length);
});
it("o mesmo cuidado avisa uma vez só", () => {
  const now = Date.now();
  expect(claimAlert("medicacao:1", now)).toBe(true);
  expect(claimAlert("medicacao:1", now + 1000)).toBe(false);
  expect(claimAlert("medicacao:2", now)).toBe(true);
});
it("preferências estragadas viram válidas", () => {
  const p = cleanPrefs({ volume: 9, on: "x", mute: { sono: true, nada: 1 } });
  expect(p.volume).toBeLessThanOrEqual(1);
  expect(p.mute.sono).toBe(true);
  expect(typeof p.on).toBe("boolean");
});
it("silenciar um serviço não silencia os outros", () => {
  setAlertPrefs({ on: true, mute: { sono: true } });
  expect(soundOf("sono")).toBe(false);
  expect(soundOf("medicacao")).toBe(true);
});
it("aviso chega à tela, fica no histórico e volta depois do adiamento", () => {
  const seen: string[] = [];
  const stop = onAlert((a) => seen.push(a.title));
  const a = { id: "agenda:9", service: "agenda" as const, title: "Consulta" };
  expect(fireAlert(a)).toBe(true);
  expect(fireAlert(a)).toBe(false);
  expect(alertLog()[0].title).toBe("Consulta");
  snoozeAlert(a, 10);
  flushSnoozed(Date.now() + 9 * 60_000);
  expect(seen).toHaveLength(1);
  flushSnoozed(Date.now() + 11 * 60_000);
  expect(seen).toHaveLength(2);
  stop();
});
