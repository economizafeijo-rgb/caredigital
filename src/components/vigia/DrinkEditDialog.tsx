import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, Trash2, X } from "lucide-react";
import type { PlateEntry } from "@/lib/day-plate";
import { useDialog } from "@/lib/dialog";
import { detectDrink, liquidKindOf } from "@/lib/drink-detect";
import { saveDrink } from "@/lib/meal-drink-sync";
import { FoodPhoto } from "./FoodPhoto";
import { acreLocal } from "./MealEditDialog";

const SIZES = [100, 150, 200, 300, 500];

/** Edição de uma bebida: qual foi, quanto e quando. */
export function DrinkEditDialog({
  drink,
  patientId,
  onClose,
  onSaved,
  onDelete,
}: {
  drink: PlateEntry;
  patientId: string;
  onClose: () => void;
  onSaved: () => void;
  onDelete: () => void;
}) {
  const dialog = useDialog();
  const first = drink.text.split(" · ")[0];
  const was = drink.kind ?? liquidKindOf(first);
  const [name, setName] = useState(first);
  const [kind, setKind] = useState<string>(was);
  const [ml, setMl] = useState(String(Math.round(drink.amountMl ?? 200)));
  const [when, setWhen] = useState(acreLocal(drink.at));
  const [saving, setSaving] = useState(false);
  const amount = Math.round(Number(ml.replace(",", ".")) || 0);
  const hits = useMemo(
    () =>
      name.trim() === first || name.trim().length < 2
        ? []
        : detectDrink(name, [], 4).cards.filter((c) => c.text !== name.trim()),
    [name, first],
  );
  const write = (text: string) => {
    setName(text);
    const guess = liquidKindOf(text);
    // Nome livre ("da vovó") continua do mesmo tipo; água que virou outra coisa, não.
    setKind(
      text.trim() === first ? was : guess !== "outra" ? guess : was === "agua" ? "outra" : was,
    );
  };
  const step = (d: number) => setMl(String(Math.min(1500, Math.max(10, amount + d))));

  async function save() {
    const changed = when !== acreLocal(drink.at);
    const time = changed ? Date.parse(`${when}:00-05:00`) : Date.parse(drink.at);
    if (!Number.isFinite(time) || time > Date.now() + 120_000) {
      dialog.notify?.("Informe um horário que não esteja no futuro.", "danger");
      return;
    }
    if (changed && time < Date.now() - 7 * 86_400_000) {
      dialog.notify?.("O limite para mudar a data é de 7 dias atrás.", "danger");
      return;
    }
    if (name.trim().length < 2) {
      dialog.notify?.("Informe o nome da bebida.", "danger");
      return;
    }
    if (amount < 10 || amount > 1500) {
      dialog.notify?.("Informe entre 10 e 1.500 ml.", "danger");
      return;
    }
    const ok = await dialog.confirm(
      "Salvar bebida?",
      `Fica ${name.trim()}, ${amount} ml. Prato, hidratação e métricas são recalculados.`,
      false,
      "Salvar",
    );
    if (!ok) return;
    setSaving(true);
    try {
      await saveDrink(
        patientId,
        { id: drink.entryId!, kind: was, water: drink.water },
        { name: name.trim(), kind, ml: amount, at: new Date(time).toISOString() },
      );
      dialog.notify?.("Bebida atualizada. Métricas recalculadas.");
      onSaved();
      onClose();
    } catch (error) {
      dialog.notify?.(
        (error as { message?: string })?.message || "Não foi possível salvar a bebida.",
        "danger",
      );
      setSaving(false);
      onSaved();
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[150] grid grid-cols-[minmax(0,1fr)] items-end justify-items-center bg-black/65 sm:items-center sm:p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Editar bebida"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        style={{ maxWidth: 440 }}
        className="nv-sheet-up flex max-h-[92dvh] w-full min-w-0 flex-col overflow-hidden rounded-t-3xl border border-border bg-card text-card-foreground shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center gap-3 border-b border-border px-4 py-3">
          <FoodPhoto name={name || first} className="size-11" />
          <p className="min-w-0 flex-1 text-lg font-bold leading-tight">Editar bebida</p>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <X size={16} />
          </button>
        </header>
        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto px-4 py-3 text-[13px] font-semibold">
          <div>
            <label>
              Bebida
              <input
                autoComplete="off"
                value={name}
                maxLength={100}
                onChange={(e) => write(e.target.value)}
                className="field mt-1 h-10 w-full !normal-case"
              />
            </label>
            {hits.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {hits.map((h) => (
                  <button
                    key={h.key}
                    type="button"
                    onClick={() => {
                      setName(h.text);
                      setKind(h.kind);
                    }}
                    className="min-h-9 rounded-full border border-border px-3 hover:bg-muted"
                  >
                    {h.text}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <span id="nv-drink-ml">Quantidade</span>
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                aria-label="Diminuir 10 ml"
                onClick={() => step(-10)}
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted hover:brightness-110"
              >
                <Minus size={16} />
              </button>
              <input
                autoComplete="off"
                inputMode="numeric"
                aria-labelledby="nv-drink-ml"
                value={ml}
                onChange={(e) => setMl(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                className="field h-11 min-w-0 flex-1 text-center text-lg font-bold tabular-nums"
              />
              <span className="font-normal text-muted-foreground">ml</span>
              <button
                type="button"
                aria-label="Aumentar 10 ml"
                onClick={() => step(10)}
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted hover:brightness-110"
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={amount === s}
                  onClick={() => setMl(String(s))}
                  className={`h-9 rounded-xl border tabular-nums ${amount === s ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <label>
            Data e horário (Acre)
            <input
              autoComplete="off"
              type="datetime-local"
              value={when}
              max={acreLocal(new Date().toISOString())}
              onChange={(e) => setWhen(e.target.value)}
              className="field mt-1 h-10 w-full min-w-0"
            />
          </label>
        </div>
        <footer className="flex items-center gap-2 border-t border-border px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onDelete}
            className="mr-auto inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-destructive hover:bg-destructive/10"
          >
            <Trash2 size={16} /> Excluir
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl px-3 text-sm font-semibold text-muted-foreground hover:bg-muted"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
          >
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
