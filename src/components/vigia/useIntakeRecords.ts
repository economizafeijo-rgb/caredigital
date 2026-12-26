/* eslint-disable @typescript-eslint/no-explicit-any */
import { mealDrinkCopies } from "@/lib/meal-drink-copy";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ingredientById } from "@/lib/nutrition-catalog";
import { type ParsedFood, parseFoodText } from "@/lib/food-parser";
import { shortFood } from "@/lib/day-plate";
import { foodLoad } from "@/lib/nutrition-risk";
import { fetchAll } from "@/lib/fetch-all";
import {
  detectAlcohol,
  detectCaffeine,
  detectLactose,
  detectSatFat,
  detectSugar,
} from "@/lib/intake-detect";

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export type IntakeOrigin = "bebida" | "refeicao" | "porcao" | "manual";
export type CaffeineRecord = {
  id: string;
  at: string;
  label: string;
  ml: number | null;
  mg: number;
  origin: IntakeOrigin;
};
export type NutrientRecord = { id: string; at: string; label: string; g: number };
export type AlcoholRecord = NutrientRecord & { ml: number; abv: number; origin: IntakeOrigin };
export type LactoseRecord = {
  id: string;
  at: string;
  label: string;
  amount: number;
  g: number;
  free: boolean;
  origin: IntakeOrigin;
};

/**
 * Lê tudo o que o paciente registrou (bebidas, refeições, porções da biblioteca e registros manuais)
 * e calcula sozinho a cafeína e a lactose de cada ingestão.
 */
export function useIntakeRecords(patientId: string, ownerId: string, days = 30) {
  const [caffeine, setCaffeine] = useState<CaffeineRecord[]>([]);
  const [lactose, setLactose] = useState<LactoseRecord[]>([]);
  const [sugar, setSugar] = useState<NutrientRecord[]>([]);
  const [satFat, setSatFat] = useState<NutrientRecord[]>([]);
  const [alcohol, setAlcohol] = useState<AlcoholRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const bump = () => setReload((n) => n + 1);
    // Também recarrega ao voltar para o app (celular): registros feitos em outra tela entram na hora.
    const onVis = () => document.visibilityState === "visible" && bump();
    window.addEventListener("nv-intake-changed", bump);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("nv-intake-changed", bump);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const db = supabase as any;
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const base = (t: string, cols: string, col: string) =>
      fetchAll((a, b) =>
        db
          .from(t)
          .select(cols)
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte(col, since)
          .order(col)
          .range(a, b),
      );
    void Promise.all([
      base("care_client_beverages", "id,name,kind,amount_ml,consumed_at", "consumed_at"),
      base("care_food_consumptions", "id,food_id,grams,recorded_at", "recorded_at"),
      fetchAll((a, b) =>
        db
          .from("care_activity_log")
          .select("id,happened_at,details,event_type,source")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .eq("category", "refeicao")
          .in("event_type", ["confirmed", "logged"])
          .gte("happened_at", since)
          .order("happened_at")
          .range(a, b),
      ),
      base("care_caffeine_logs", "id,at,source,ml,mg", "at"),
      base("care_nutrition_meal_logs", "id,meal_name,items,recorded_at", "recorded_at"),
      db
        .from("care_supplement_plans")
        .select("id,name,kind,dose,unit")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId),
      db
        .from("care_supplement_intakes")
        .select("id,plan_id,taken_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("taken_at", since)
        .limit(2000),
    ]).then(([bev, food, meals, manual, mealLogs, plans, sups]: any[]) => {
      if (!active) return;
      const caf: CaffeineRecord[] = [];
      const lac: LactoseRecord[] = [];
      const sug: NutrientRecord[] = [];
      const sat: NutrientRecord[] = [];
      const alc: AlcoholRecord[] = [];
      const addBoth = (
        id: string,
        at: string,
        text: string,
        amount: number,
        origin: IntakeOrigin,
        kind?: string | null,
        foods: ParsedFood[] = parseFoodText(text, origin === "bebida" ? amount : null),
      ) => {
        const c = detectCaffeine(text, amount, kind);
        if (c && c.mg > 0)
          caf.push({
            id: `${origin}-c-${id}`,
            at,
            label: c.label,
            ml: Math.round(amount),
            mg: c.mg,
            origin,
          });
        // Com açúcar ou mel colocado no alimento, vale a quantidade colocada, e não o volume da bebida.
        const sweet = foods.some((f) => f.added?.some((a) => a.id !== "sal"));
        const sg = sweet
          ? { label: shortFood(foods[0].name), g: Math.round(foodLoad(foods).sugarG * 10) / 10 }
          : detectSugar(text, amount);
        if (sg) sug.push({ id: `${origin}-s-${id}`, at, label: sg.label, g: sg.g });
        const al = detectAlcohol(text, amount);
        if (al)
          alc.push({
            id: `${origin}-a-${id}`,
            at,
            label: al.label,
            g: al.g,
            ml: Math.round(amount),
            abv: al.abv,
            origin,
          });
        const sf = detectSatFat(text, amount);
        if (sf) sat.push({ id: `${origin}-f-${id}`, at, label: sf.label, g: sf.g });
        const l = detectLactose(text, amount);
        if (l)
          lac.push({
            id: `${origin}-l-${id}`,
            at,
            label: l.label,
            amount: Math.round(amount),
            g: l.g,
            free: l.free,
            origin,
          });
      };
      // Bebida escrita na refeição também está na hidratação: cafeína, açúcar e álcool contam uma vez.
      const copies = mealDrinkCopies(
        (meals.data ?? [])
          .filter((r: any) => !r.details?.superseded && r.source !== "client_nutrition_library")
          .map((r: any) => ({
            at: r.happened_at,
            foods: parseFoodText(String(r.details?.description || r.details?.title || "")),
          })),
        (bev.data ?? []).map((r: any) => ({
          id: r.id,
          at: r.consumed_at,
          name: String(r.name ?? ""),
          ml: Number(r.amount_ml),
        })),
      );
      for (const r of bev.data ?? []) {
        if (copies.has(r.id)) continue;
        const ml = Number(r.amount_ml);
        const text = String(r.name || r.kind || "");
        addBoth(r.id, r.consumed_at, text, ml, "bebida", r.kind);
        // Leite sem nome reconhecível ainda é leite.
        if (r.kind === "leite" && !detectLactose(text, ml))
          lac.push({
            id: `bebida-l-${r.id}`,
            at: r.consumed_at,
            label: "Leite",
            amount: Math.round(ml),
            g: Math.round(ml * 0.048 * 10) / 10,
            free: false,
            origin: "bebida",
          });
      }
      for (const r of food.data ?? []) {
        const name = ingredientById.get(r.food_id)?.name ?? String(r.food_id).replace(/_/g, " ");
        addBoth(r.id, r.recorded_at, name, Number(r.grams), "porcao");
      }
      for (const r of meals.data ?? []) {
        if (r.details?.superseded || r.source === "client_nutrition_library") continue;
        const text = String(r.details?.description || r.details?.title || "");
        parseFoodText(text).forEach((f, i) =>
          addBoth(`${r.id}-${i}`, r.happened_at, f.name, f.grams, "refeicao", null, [f]),
        );
      }
      for (const r of mealLogs.error ? [] : (mealLogs.data ?? [])) {
        const items: string[] = Array.isArray(r.items)
          ? r.items.map((i: any) => (typeof i === "string" ? i : String(i?.name ?? i?.food ?? "")))
          : [];
        const text = [r.meal_name, ...items].filter(Boolean).join(", ");
        parseFoodText(text).forEach((f, i) =>
          addBoth(`${r.id}-${i}`, r.recorded_at, f.name, f.grams, "refeicao", null, [f]),
        );
      }
      // Suplementos tomados: cafeína em mg vale a dose; pré-treino e termogênicos têm dose típica.
      const planById = new Map<string, any>(
        (plans.error ? [] : (plans.data ?? [])).map((p: any) => [p.id, p]),
      );
      for (const r of sups.error ? [] : (sups.data ?? [])) {
        const pl = planById.get(r.plan_id);
        if (!pl || !r.taken_at) continue;
        const name = norm(`${pl.name ?? ""} ${pl.kind ?? ""}`);
        let mg = 0;
        const label = String(pl.name || "Suplemento");
        if (/cafeina|caffeine/.test(name))
          mg = String(pl.unit ?? "").toLowerCase() === "mg" ? Number(pl.dose) || 0 : 200;
        else if (/pre.?treino|pre-workout|termogenic/.test(name)) mg = 150;
        if (mg > 0)
          caf.push({
            id: `porcao-c-sup-${r.id}`,
            at: r.taken_at,
            label,
            ml: null,
            mg,
            origin: "porcao",
          });
      }
      // Registros manuais; os automáticos próximos (±10 min) são dispensados para não contar duas vezes.
      const manualRows: CaffeineRecord[] = (manual.error ? [] : (manual.data ?? [])).map(
        (m: any) => ({
          id: m.id,
          at: m.at,
          label: m.source,
          ml: m.ml,
          mg: m.mg,
          origin: "manual" as const,
        }),
      );
      const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) < 600_000;
      // A mesma refeição pode estar em mais de uma tabela: mantém um registro por item e horário.
      const uniq = <T extends { at: string; label: string }>(list: T[]) => {
        const out: T[] = [];
        for (const x of list)
          if (!out.some((o) => o.label === x.label && near(o.at, x.at))) out.push(x);
        return out;
      };
      const cafU = uniq(caf);
      const lacU = uniq(lac);
      const merged = [
        ...manualRows,
        ...cafU.filter((c) => !manualRows.some((m) => near(m.at, c.at))),
      ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      lacU.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      setCaffeine(merged);
      setLactose(lacU);
      setSugar(uniq(sug));
      setSatFat(uniq(sat));
      // Duas latas seguidas são duas doses: só descarta o mesmo item vindo de outra tabela.
      const alcU: AlcoholRecord[] = [];
      for (const a of alc)
        if (!alcU.some((o) => o.origin !== a.origin && o.label === a.label && near(o.at, a.at)))
          alcU.push(a);
      setAlcohol(alcU.sort((x, y) => Date.parse(x.at) - Date.parse(y.at)));
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [patientId, ownerId, days, reload]);

  return { caffeine, lactose, sugar, satFat, alcohol, loaded };
}
