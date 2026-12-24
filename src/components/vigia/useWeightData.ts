/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { useWeightGoalVersion } from "@/lib/weight-goal";
import type { Weighing } from "@/lib/weight-journey";

/** Pesagens em ordem de data e a meta. O peso do primeiro cadastro entra como ponto inicial. */
export function useWeightData(
  patientId: string,
  ownerId: string,
  heightCm: number | null,
  revision: number,
) {
  const [points, setPoints] = useState<Weighing[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");
  const goalVersion = useWeightGoalVersion();

  useEffect(() => {
    let active = true;
    const db = supabase as any;
    void Promise.all([
      db
        .from("care_body_measurements")
        .select("id,recorded_on,weight_kg,height_cm")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .order("recorded_on", { ascending: true })
        .limit(730),
      db
        .from("care_nutrition_preferences")
        .select("*")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .maybeSingle(),
    ]).then(
      ([rows, prefs]: any[]) => {
        if (!active) return;
        const goal = Number(prefs.data?.target_weight_kg);
        setTarget(Number.isFinite(goal) && goal > 0 ? goal : null);
        if (rows.error) {
          setState("unavailable");
          return;
        }
        const list: Weighing[] = (rows.data ?? []).map((r: any) => ({
          id: r.id,
          day: r.recorded_on,
          kg: Number(r.weight_kg),
          cm: Number(r.height_cm),
        }));
        const initialKg = Number(prefs.data?.weight_kg);
        const created = prefs.data?.created_at ?? prefs.data?.updated_at;
        const cm = Number(heightCm) || list.find((p) => p.cm > 0)?.cm || 0;
        if (initialKg >= 20 && initialKg <= 350 && created && cm > 0) {
          const day = acreDateKey(created);
          if (!list.some((p) => p.day <= day))
            list.unshift({ id: "initial", day, kg: initialKg, cm });
        }
        setPoints(list);
        setState("ready");
      },
      () => active && setState("unavailable"),
    );
    return () => {
      active = false;
    };
  }, [patientId, ownerId, heightCm, revision, goalVersion]);

  return { points, target, state };
}
