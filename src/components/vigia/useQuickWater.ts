import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useDialog } from "@/lib/dialog";

/** Registra água de qualquer tela, sempre depois da confirmação da pessoa. */
export function useQuickWater(patientId: string) {
  const dialog = useDialog();
  const [busy, setBusy] = useState(false);
  const add = async (ml: number) => {
    if (busy) return false;
    const ok = await dialog.confirm(
      "Confirmar registro?",
      `Registrar ${ml} ml de água agora?`,
      false,
      "Confirmar registro",
    );
    if (!ok) return false;
    setBusy(true);
    const { error } = await (supabase as any).rpc("care_log_unscheduled_intake", {
      p_patient_id: patientId,
      p_kind: "agua",
      p_description: "Água",
      p_amount_ml: ml,
      p_request_id: crypto.randomUUID(),
      p_consumed_at: null,
    });
    setBusy(false);
    if (error) {
      dialog.notify("Não foi possível registrar a água. Tente de novo.", "danger");
      return false;
    }
    dialog.notify(`${ml} ml de água registrados.`);
    window.dispatchEvent(new Event("nv-intake-changed"));
    return true;
  };
  return { add, busy };
}
