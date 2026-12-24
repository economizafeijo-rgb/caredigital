/** Estado do cuidado compartilhado por todas as telas: prontuário da conta, meta de água e próximos horários. */
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { MetricKey } from "@/components/vigia/area-metrics";
import type { AlertService } from "./alerts";
import type { ClientSection } from "./client-pages";

export function createStore<T>(first: T) {
  let value = first;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => {
      if (Object.is(next, value)) return;
      value = next;
      subs.forEach((f) => f());
    },
    use: () =>
      useSyncExternalStore(
        (f) => {
          subs.add(f);
          return () => {
            subs.delete(f);
          };
        },
        () => value,
        () => first,
      ),
  };
}

export type PatientLink = {
  patientId: string;
  ownerId: string;
  name: string;
  heightCm: number | null;
};
/** Prontuário da pessoa que entrou. */
export async function findPatientLink(): Promise<PatientLink | null> {
  const db = supabase as any;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const grant = await db
    .from("care_patient_access")
    .select("patient_id")
    .eq("user_id", data.user.id)
    .limit(1);
  const id = grant.data?.[0]?.patient_id;
  const patient = id
    ? await db.from("care_patients").select("id,owner_id,full_name,height_cm").eq("id", id).limit(1)
    : await db
        .from("care_patients")
        .select("id,owner_id,full_name,height_cm")
        .eq("owner_id", data.user.id)
        .limit(1);
  const row = patient.data?.[0];
  return row
    ? {
        patientId: row.id,
        ownerId: row.owner_id,
        name: row.full_name,
        heightCm: Number(row.height_cm) || null,
      }
    : null;
}

export type NextCare = {
  id: string;
  service: AlertService;
  title: string;
  detail: string;
  at: number;
};
/** Próximos cuidados do dia, já em ordem de horário. */
export const nextCare = createStore<NextCare[]>([]);
/** Meta de água do dia: a visão geral publica a dela; nas outras telas o vigia consulta. */
export const waterGoal = createStore<{ patientId: string; ml: number | null } | null>(null);

/** Abre uma área do acompanhamento a partir de qualquer tela; o painel ao vivo se fecha sozinho. */
export const OPEN_AREA = "nv-open-area";
export const openArea = (area: ClientSection) =>
  window.dispatchEvent(new CustomEvent<ClientSection>(OPEN_AREA, { detail: area }));

/** Cenas que abrem em tela cheia. */
export type SceneKey =
  MetricKey | "bebidas" | "batimentos" | "medidas" | "sintomas" | "agenda" | "historico";
export type SceneOpen = { key: SceneKey; day?: string };
export const sceneOpen = createStore<SceneOpen | null>(null);

/** Tela do peso ao vivo, aberta de qualquer widget. Quem desenha é a central, acima de tudo. */
export const pulseOpen = createStore(false);

/** Timer rápido do widget; o fim avisa em qualquer tela. */
export type QuickTimer = { endsAt: number; total: number };
const TIMER = "nv-quick-timer";
export const quickTimer = createStore<QuickTimer | null>(null);
export function loadQuickTimer() {
  try {
    const t = JSON.parse(window.localStorage.getItem(TIMER) ?? "null") as QuickTimer | null;
    if (t && Number(t.endsAt) > 0 && Number(t.total) > 0) quickTimer.set(t);
  } catch {
    /* sem timer guardado */
  }
}
export function setQuickTimer(minutes: number | null) {
  const t = minutes ? { endsAt: Date.now() + minutes * 60_000, total: minutes * 60_000 } : null;
  quickTimer.set(t);
  try {
    if (t) window.localStorage.setItem(TIMER, JSON.stringify(t));
    else window.localStorage.removeItem(TIMER);
  } catch {
    /* sem armazenamento */
  }
}
