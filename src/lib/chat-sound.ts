/** Sons do chat e da loja: usam o mesmo motor e as mesmas preferências dos avisos da plataforma. */
import { playNotes, playService, alertPrefs } from "./alerts";

export type SoundKind = "incoming" | "sent" | "turn" | "order";
const KEY = "nv-chat-sound";

export const soundEnabled = () => {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
export function setSoundEnabled(on: boolean) {
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* sem armazenamento */
  }
  window.dispatchEvent(new Event("nv-chat-sound"));
}

export function playSound(kind: SoundKind) {
  if (!soundEnabled()) return;
  if (kind === "sent") {
    if (alertPrefs().on) playNotes([{ f: 520, to: 780, at: 0, d: 0.07, v: 0.14 }]);
    return;
  }
  playService(kind === "order" ? "pedido" : kind === "turn" ? "agenda" : "mensagem");
  try {
    navigator.vibrate?.(kind === "turn" ? [80, 60, 80] : 60);
  } catch {
    /* sem vibração */
  }
}
