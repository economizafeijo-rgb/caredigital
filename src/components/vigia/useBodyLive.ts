/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { acreAddDays, acreDateKey } from "@/lib/acre-time";
import { bodyLiveStart, buildBodyLive, type BodyLive } from "@/lib/body-live";
import { createStore } from "@/lib/care-now";
import { CARE_CHANGED_EVENT } from "@/lib/care-sync";
import { buildDays, type DayMetrics, type PeriodRaw, type Targets } from "@/lib/day-metrics";
import { excessesOf, type ExcessLimits } from "@/lib/excess";
import { ageFromBirth, computeLimits, type LimitProfile } from "@/lib/health-limits";
import { loadPeriodRaw, resolveTargets } from "@/lib/period-data";
import { DAYS, loadRecent } from "./area-metrics";

type Loaded = {
  patientId: string;
  raw: PeriodRaw;
  targets: Targets;
  limits: ExcessLimits;
  profile: LimitProfile | null;
};
type Past = { raw: PeriodRaw; profile: LimitProfile | null };

/** O passado muda pouco: fica guardado por 10 min; só os 14 dias finais são relidos a cada registro. */
const past = new Map<string, { at: number; data: Promise<Past> }>();
function loadPast(patientId: string, ownerId: string, today: string): Promise<Past> {
  const key = `${patientId}|${today}`;
  const had = past.get(key);
  if (had && Date.now() - had.at < 600_000) return had.data;
  const data = Promise.all([
    loadPeriodRaw(patientId, ownerId, bodyLiveStart(today), acreAddDays(today, -DAYS)),
    (supabase as any)
      .from("care_patients")
      .select("birth_date,sex,weight_kg,height_cm,health_conditions")
      .eq("id", patientId)
      .maybeSingle(),
  ]).then(([p, row]) => ({ raw: p.raw, profile: (row.data ?? null) as LimitProfile | null }));
  data.catch(() => past.delete(key));
  past.set(key, { at: Date.now(), data });
  return data;
}
async function load(patientId: string, ownerId: string): Promise<Loaded> {
  const today = acreDateKey();
  const [old, now] = await Promise.all([
    loadPast(patientId, ownerId, today),
    loadRecent(patientId, ownerId),
  ]);
  const a = old.raw;
  const b = now.raw;
  const limits = computeLimits(old.profile);
  return {
    patientId,
    raw: {
      ...b,
      water: [...a.water, ...b.water],
      foods: [...a.foods, ...b.foods],
      activities: [...a.activities, ...b.activities],
      weights: [...a.weights, ...b.weights],
      urine: [...(a.urine ?? []), ...(b.urine ?? [])],
      caffeine: [...(a.caffeine ?? []), ...(b.caffeine ?? [])],
      lactoseG: [...(a.lactoseG ?? []), ...(b.lactoseG ?? [])],
    },
    targets: resolveTargets(now.prefs, null),
    limits: { caffeineDayMg: limits.caffeineDayMg, lactoseDayG: limits.lactoseDayG },
    profile: old.profile,
  };
}

export type BodyLiveData = {
  live: BodyLive | null;
  days: DayMetrics[];
  targets: Targets;
  limits: ExcessLimits;
  /** Instante do último cálculo. */
  at: number;
};
/** Peso ao vivo da pessoa: relê a cada registro e recalcula a cada minuto. */
export function useBodyLive(patientId: string, ownerId: string, wait = 0) {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let on = true;
    let turn = 0;
    const read = () => {
      const mine = ++turn;
      load(patientId, ownerId).then(
        (d) => {
          if (!on || mine !== turn) return;
          setData(d);
          setNow(Date.now());
          setFailed(false);
        },
        () => on && mine === turn && setFailed(true),
      );
    };
    const changed = (e: Event) => {
      // Corrigir o perfil ou um dia antigo também refaz a conta inteira.
      if (e.type === "nv-profile-changed") past.clear();
      read();
    };
    const first = window.setTimeout(read, wait);
    const tick = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 60_000);
    const events = [CARE_CHANGED_EVENT, "nv-intake-changed", "nv-profile-changed"];
    events.forEach((e) => window.addEventListener(e, changed));
    return () => {
      on = false;
      window.clearTimeout(first);
      window.clearInterval(tick);
      events.forEach((e) => window.removeEventListener(e, changed));
    };
  }, [patientId, ownerId, wait]);
  const body = useMemo<BodyLiveData | null>(() => {
    if (!data || data.patientId !== patientId) return null;
    const today = acreDateKey(now);
    const days = buildDays(data.raw, bodyLiveStart(today), today, {
      targets: data.targets,
      nowMs: now,
    });
    const p = data.profile;
    return {
      days,
      targets: data.targets,
      limits: data.limits,
      at: now,
      live: buildBodyLive({
        days,
        weights: data.raw.weights,
        nowMs: now,
        profile: {
          weightKg: Number(p?.weight_kg) || null,
          heightCm: Number(p?.height_cm) || null,
          age: ageFromBirth(p?.birth_date ?? null),
          sex: p?.sex ?? null,
        },
      }),
    };
  }, [data, now, patientId]);
  return { body, failed };
}

/** Resumo publicado pelo vigia global: widgets, painel ao vivo e tela cheia leem daqui. */
export type WeightNow = {
  patientId: string;
  kg: number;
  delta: number;
  anchorDay: string;
  live: BodyLive;
  today: DayMetrics;
  /** Instante da conta: a partir dele o peso ao vivo corre sozinho. */
  at: number;
};
/** `undefined` enquanto lê; `null` quando ainda não há nenhum peso registrado. */
export const weightNow = createStore<WeightNow | null | undefined>(undefined);
export const kgText = (kg: number, digits = 1) =>
  kg.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const deltaText = (kg: number) =>
  Math.abs(kg) < 0.05 ? "igual" : `${kg > 0 ? "+" : "−"}${kgText(Math.abs(kg))} kg`;
export const todayExcesses = (b: BodyLiveData) =>
  excessesOf(b.days[b.days.length - 1], b.targets, b.limits);
