/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { shortFood } from "@/lib/day-plate";
import { matchesFood } from "@/lib/food-groups";
import { ingredientById, proteinRange, recipes, type Goal } from "@/lib/nutrition-catalog";
import { FoodPhoto } from "./FoodPhoto";
import { Sheet } from "./Sheet";

export const goalOptions: { value: Goal; label: string; description: string }[] = [
  {
    value: "equilibrio",
    label: "Alimentação equilibrada",
    description: "Refeições variadas, com comida de verdade",
  },
  {
    value: "emagrecimento",
    label: "Controle de peso",
    description: "Refeições mais leves, sem restrição extrema",
  },
  {
    value: "ganho_peso",
    label: "Ganho de peso",
    description: "Mais energia em refeições regulares",
  },
  {
    value: "hipertrofia",
    label: "Hipertrofia",
    description: "Proteína distribuída ao longo do dia",
  },
];
type Targets = { protein: string; carbs: string; fat: string; kcal: string };
export type NutritionPrefs = {
  goal: Goal;
  sensitive: boolean;
  avoided: string[];
  weight: string;
  targets: Targets;
};
export const emptyPrefs: NutritionPrefs = {
  goal: "equilibrio",
  sensitive: false,
  avoided: [],
  weight: "",
  targets: { protein: "", carbs: "", fat: "", kcal: "" },
};
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(".", ","));

/** Objetivo, metas e restrições guardados no perfil da pessoa. */
export function useNutritionPrefs(patientId: string, ownerId: string) {
  const [prefs, setPrefs] = useState<NutritionPrefs>(emptyPrefs);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void (async () => {
      const r = await (supabase as any)
        .from("care_nutrition_preferences")
        .select(
          "objective,gastritis_sensitive,avoided_ingredients,weight_kg,target_protein_g,target_carbs_g,target_fat_g,target_kcal",
        )
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .maybeSingle();
      if (!alive) return;
      if (r.error) {
        // Sem leitura, salvar apagaria o que já existe: o botão fica desligado.
        setError("Não foi possível carregar suas preferências. Recarregue a página.");
        return;
      }
      const d = r.data;
      if (d)
        setPrefs({
          goal: goalOptions.some((o) => o.value === d.objective) ? d.objective : "equilibrio",
          sensitive: Boolean(d.gastritis_sensitive),
          avoided: (Array.isArray(d.avoided_ingredients) ? d.avoided_ingredients : []).filter(
            (id: unknown) => typeof id === "string" && ingredientById.has(id),
          ),
          weight: text(d.weight_kg),
          targets: {
            protein: text(d.target_protein_g),
            carbs: text(d.target_carbs_g),
            fat: text(d.target_fat_g),
            kcal: text(d.target_kcal),
          },
        });
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [patientId, ownerId]);
  return { prefs, setPrefs, loaded, error };
}

const LIMITS: { key: keyof Targets; label: string; unit: string; min: number; max: number }[] = [
  { key: "kcal", label: "Calorias", unit: "kcal", min: 500, max: 7000 },
  { key: "protein", label: "Proteína", unit: "g", min: 1, max: 500 },
  { key: "carbs", label: "Carboidrato", unit: "g", min: 1, max: 1200 },
  { key: "fat", label: "Gordura", unit: "g", min: 1, max: 350 },
];
const parse = (v: string) => (v.trim() ? Number(v.trim().replace(",", ".")) : null);
const field =
  "mt-1 h-11 w-full !rounded-xl border border-border bg-background px-3 text-base font-normal tabular-nums";
/** Só entram ingredientes que aparecem em alguma receita: os outros não mudam o cardápio. */
const recipeFoods = [...new Set(recipes.flatMap((r) => r.ingredients.map(([id]) => id)))]
  .flatMap((id) => ingredientById.get(id) ?? [])
  .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

export function PreferencesSheet({
  patientId,
  ownerId,
  initial,
  canSave,
  loadError,
  estimate,
  onClose,
  onSaved,
}: {
  patientId: string;
  ownerId: string;
  initial: NutritionPrefs;
  canSave: boolean;
  loadError: string;
  /** Metas em uso hoje, mostradas como sugestão nos campos vazios. */
  estimate: { kcal: number; protein: number; carbs: number; fat: number };
  onClose: () => void;
  onSaved: (p: NutritionPrefs) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(loadError);
  const set = (patch: Partial<NutritionPrefs>) => setDraft((d) => ({ ...d, ...patch }));
  const range = proteinRange(parse(draft.weight) ?? 0, draft.goal);
  const foods = useMemo(() => recipeFoods.filter((f) => matchesFood(f.name, query)), [query]);
  const toggle = (id: string) =>
    set({
      avoided: draft.avoided.includes(id)
        ? draft.avoided.filter((x) => x !== id)
        : [...draft.avoided, id],
    });

  async function save() {
    const kg = parse(draft.weight);
    if (kg !== null && !(kg >= 30 && kg <= 300))
      return setError("Informe um peso entre 30 e 300 kg, ou deixe em branco.");
    for (const l of LIMITS) {
      const v = parse(draft.targets[l.key]);
      if (v !== null && !(v >= l.min && v <= l.max))
        return setError(
          `${l.label}: use um valor entre ${l.min} e ${l.max.toLocaleString("pt-BR")} ${l.unit}, ou deixe em branco.`,
        );
    }
    setSaving(true);
    setError("");
    try {
      const { data: user, error: authError } = await supabase.auth.getUser();
      if (authError || !user.user)
        throw new Error("Entre novamente para salvar suas preferências.");
      const r = await (supabase as any)
        .from("care_nutrition_preferences")
        .upsert(
          {
            patient_id: patientId,
            owner_id: ownerId,
            objective: draft.goal,
            gastritis_sensitive: draft.sensitive,
            avoided_ingredients: draft.avoided,
            weight_kg: kg,
            target_protein_g: parse(draft.targets.protein),
            target_carbs_g: parse(draft.targets.carbs),
            target_fat_g: parse(draft.targets.fat),
            target_kcal: parse(draft.targets.kcal),
            updated_by: user.user.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "patient_id" },
        )
        .select("patient_id")
        .single();
      if (r.error || r.data?.patient_id !== patientId)
        throw new Error(r.error?.message ?? "O salvamento não foi confirmado.");
      onSaved(draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
      setSaving(false);
    }
  }

  return (
    <Sheet
      title="Objetivo e preferências"
      subtitle="Vale para o cardápio, as receitas e as metas do seu dia."
      width={680}
      onClose={onClose}
      footer={
        <>
          {error && (
            <p
              role="alert"
              className="mr-auto min-w-0 flex-1 basis-60 text-[13px] text-destructive"
            >
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={!canSave || saving}
            onClick={() => void save()}
            className="h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-50 max-sm:w-full"
          >
            {saving ? "Salvando…" : "Salvar preferências"}
          </button>
        </>
      }
    >
      <div className="grid min-w-0 gap-6">
        <div role="radiogroup" aria-label="Objetivo" className="grid gap-2 sm:grid-cols-2">
          {goalOptions.map((g) => {
            const on = draft.goal === g.value;
            return (
              <button
                key={g.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set({ goal: g.value })}
                className={`flex items-start justify-between gap-3 !rounded-2xl border p-3.5 text-left transition-colors ${on ? "border-primary bg-primary/10" : "border-border hover:border-foreground/25"}`}
              >
                <span>
                  <b className="block text-sm">{g.label}</b>
                  <span className="text-[13px] text-muted-foreground">{g.description}</span>
                </span>
                {on && <Check size={18} className="nv-fade-in shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
        <section>
          <h3 className="text-base font-bold">Metas do dia</h3>
          <p className="text-[13px] text-muted-foreground">
            Em branco, usamos a estimativa pelo seu objetivo e peso.
            {range ? ` Proteína indicada: ${range.low} a ${range.high} g por dia.` : ""}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <label className="text-[13px] font-semibold">
              Peso (kg)
              <input
                autoComplete="off"
                inputMode="decimal"
                value={draft.weight}
                onChange={(e) => set({ weight: e.target.value })}
                placeholder="70"
                className={field}
              />
            </label>
            {LIMITS.map((l) => (
              <label key={l.key} className="text-[13px] font-semibold">
                {l.label} ({l.unit})
                <input
                  autoComplete="off"
                  inputMode="decimal"
                  value={draft.targets[l.key]}
                  onChange={(e) => set({ targets: { ...draft.targets, [l.key]: e.target.value } })}
                  placeholder={String(Math.round(estimate[l.key]))}
                  className={field}
                />
              </label>
            ))}
          </div>
        </section>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={draft.sensitive}
            onChange={(e) => set({ sensitive: e.target.checked })}
            className="mt-1 size-4 shrink-0 accent-primary"
          />
          <span>
            <b className="block">Estômago sensível ou gastrite</b>
            <span className="text-[13px] text-muted-foreground">
              Esconde receitas ácidas, fritas, gordurosas, picantes ou com cafeína. Não garante que
              você tolere todas as outras.
            </span>
          </span>
        </label>
        <section className="min-w-0">
          <h3 className="text-base font-bold">Ingredientes que você não quer</h3>
          {draft.avoided.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {draft.avoided.map((id) => {
                const name = shortFood(ingredientById.get(id)?.name ?? id);
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-label={`Voltar a usar ${name}`}
                      onClick={() => toggle(id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-destructive/10 px-3 text-[13px] font-semibold hover:bg-destructive/20"
                    >
                      {name} <X size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <input
            autoComplete="off"
            type="search"
            aria-label="Buscar ingrediente para evitar"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar ingrediente"
            className="mt-2 h-10 w-full !rounded-xl border border-border bg-background px-3 text-sm"
          />
          <ul className="mt-2 grid grid-cols-2 gap-1 sm:grid-cols-3">
            {foods.map((f) => {
              const off = draft.avoided.includes(f.id);
              return (
                <li key={f.id} className="min-w-0">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={off}
                    onClick={() => toggle(f.id)}
                    className={`flex w-full min-w-0 items-center gap-2 !rounded-xl p-1.5 text-left text-[13px] font-medium transition-colors ${off ? "bg-destructive/10 line-through" : "hover:bg-muted"}`}
                  >
                    <span className={off ? "opacity-40" : ""}>
                      <FoodPhoto name={f.name} className="size-8" />
                    </span>
                    <span className="min-w-0 truncate">{shortFood(f.name)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
