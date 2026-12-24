/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { foodGroups } from "@/lib/food-groups";
import type { Ingredient } from "@/lib/nutrition-catalog";
import { parseDecimal } from "@/lib/public-signup-validation";
import { MacroStrip } from "./RecipeViews";
import { Sheet } from "./Sheet";

const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const FIELDS = [
  ["kcal", "Calorias", "kcal"],
  ["protein", "Proteína", "g"],
  ["carbs", "Carboidrato", "g"],
  ["fat", "Gordura", "g"],
  ["fiber", "Fibras", "g"],
] as const;
const field =
  "mt-1 h-11 w-full !rounded-xl border border-border bg-background px-3 text-base font-normal";

/** Alimento próprio a partir do rótulo. Só a pessoa vê. */
export function CreateFoodSheet({
  patientId,
  onClose,
  onCreated,
}: {
  patientId: string;
  onClose: () => void;
  onCreated: (id: string | null) => void;
}) {
  const [draft, setDraft] = useState({
    name: "",
    group: "cereais" as Ingredient["group"],
    base: "100",
    kcal: "",
    protein: "",
    carbs: "",
    fat: "",
    fiber: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof draft>) => {
    setError("");
    setDraft((d) => ({ ...d, ...patch }));
  };
  const base = parseDecimal(draft.base);
  const k = base && base > 0 ? 100 / base : 0;
  const per = {
    kcal: (parseDecimal(draft.kcal) ?? 0) * k,
    protein: (parseDecimal(draft.protein) ?? 0) * k,
    carbs: (parseDecimal(draft.carbs) ?? 0) * k,
    fat: (parseDecimal(draft.fat) ?? 0) * k,
    fiber: (parseDecimal(draft.fiber || "0") ?? 0) * k,
  };
  async function save() {
    if (busy) return;
    if (draft.name.trim().length < 2) return setError("Dê um nome ao alimento.");
    if (!base || base < 1 || base > 2000)
      return setError("Informe o tamanho da porção entre 1 e 2.000 g.");
    if (
      [draft.kcal, draft.protein, draft.carbs, draft.fat, draft.fiber || "0"].some((v) => {
        const x = parseDecimal(v);
        return x === null || x < 0;
      })
    )
      return setError("Preencha calorias, proteína, carboidrato e gordura. Use 0 se não tiver.");
    if (per.protein + per.carbs + per.fat + per.fiber > 100.5)
      return setError("Os nutrientes somam mais que o peso da porção. Confira o rótulo.");
    if (per.kcal > 900)
      return setError("Calorias acima do possível para esse peso. Confira o rótulo.");
    setBusy(true);
    const r = await (supabase as any).rpc("care_create_custom_food", {
      p_patient_id: patientId,
      p_name: draft.name.trim(),
      p_group: draft.group,
      p_kcal: +per.kcal.toFixed(2),
      p_protein: +per.protein.toFixed(2),
      p_carbs: +per.carbs.toFixed(2),
      p_fat: +per.fat.toFixed(2),
      p_fiber: +per.fiber.toFixed(2),
    });
    setBusy(false);
    if (r.error) return setError(r.error.message);
    onCreated(r.data ? String(r.data) : null);
  }
  return (
    <Sheet
      title="Criar alimento"
      subtitle="Copie os valores do rótulo. Só você vê este alimento."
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
            disabled={busy}
            onClick={() => void save()}
            className="h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60 max-sm:w-full"
          >
            {busy ? "Criando…" : "Criar alimento"}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <label className="text-[13px] font-semibold">
          Nome
          <input
            autoComplete="off"
            maxLength={80}
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="Bolo de macaxeira da vó"
            className={field}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[13px] font-semibold">
            Grupo
            <select
              value={draft.group}
              onChange={(e) => set({ group: e.target.value as Ingredient["group"] })}
              className={field}
            >
              {foodGroups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[13px] font-semibold">
            Porção do rótulo (g)
            <input
              autoComplete="off"
              inputMode="decimal"
              value={draft.base}
              onChange={(e) => set({ base: e.target.value })}
              className={field}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {FIELDS.map(([key, label, unit]) => (
            <label key={key} className="text-[13px] font-semibold">
              {label} ({unit})
              <input
                autoComplete="off"
                inputMode="decimal"
                value={draft[key]}
                onChange={(e) => set({ [key]: e.target.value })}
                placeholder="0"
                className={field}
              />
            </label>
          ))}
        </div>
        <div className="rounded-2xl bg-muted/60 p-3 text-[13px]">
          <p className="tabular-nums">
            Em 100 g: <b>{n1(per.kcal)} kcal</b>, proteína {n1(per.protein)} g, carboidrato{" "}
            {n1(per.carbs)} g, gordura {n1(per.fat)} g.
          </p>
          <div className="mt-2">
            <MacroStrip n={per} />
          </div>
        </div>
      </div>
    </Sheet>
  );
}
