import { ensureUnlocked, isRecordLocked } from "./record-lock";
import type { useDialog } from "./dialog";

/**
 * Trava da refeição já registrada. No mesmo dia, é preciso segurar o botão para editar; depois de
 * 24 horas continua valendo a senha dos registros antigos.
 */
export async function unlockMeal(
  dialog: ReturnType<typeof useDialog>,
  at: string | number | Date,
  what: "refeição" | "bebida" = "refeição",
): Promise<boolean> {
  if (isRecordLocked(at)) return ensureUnlocked(at, dialog.prompt, dialog.notify);
  const time = new Date(at).toLocaleTimeString("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
  });
  return dialog.unlock(
    what === "bebida" ? "Bebida trancada" : "Refeição trancada",
    `A ${what} das ${time} já foi registrada. Para não mudar sem querer, segure o botão até liberar a edição.`,
  );
}
