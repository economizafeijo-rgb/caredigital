/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { Check, Lock, LockOpen, Pencil, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useDialog } from "@/lib/dialog";
import { dateText, kgText, monthText, signed } from "@/lib/weight-format";
import { bmiCategory, bmiOf, type Weighing } from "@/lib/weight-journey";
import { measureError, parseKg } from "./WeightRegister";

/** Tempo em que a edição dos registros fica liberada depois da confirmação. */
const UNLOCK_SECONDS = 60;
const PAGE = 5;

/** Histórico protegido por cadeado: corrigir ou excluir exige liberar, e volta a bloquear sozinho. */
export function WeightHistory({
  patientId,
  ownerId,
  points,
  highlightId,
  adult,
  onChanged,
  onDay,
}: {
  patientId: string;
  ownerId: string;
  points: Weighing[];
  highlightId: string | null;
  adult: boolean;
  onChanged: () => void;
  onDay: (day: string) => void;
}) {
  const dialog = useDialog();
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [editing, setEditing] = useState<{ id: string; weight: string; height: string } | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const unlocked = until !== null && now < until;
  const seconds = unlocked ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;

  const lock = () => {
    setUntil(null);
    setEditing(null);
  };
  useEffect(() => {
    if (until === null) return;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= until) lock();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  const list = [...points].reverse();
  const wanted = highlightId ? list.findIndex((p) => p.id === highlightId) + 1 : 0;
  const shown = list.slice(0, Math.max(limit, wanted));
  const kgs = points.map((p) => p.kg);
  const lo = Math.min(...kgs),
    hi = Math.max(...kgs);

  async function unlock() {
    const ok = await dialog.confirm(
      "Liberar a edição dos registros?",
      `Os registros de peso ficam protegidos contra alterações acidentais. Ao continuar, você poderá corrigir ou excluir registros por ${UNLOCK_SECONDS} segundos.`,
    );
    if (!ok) return;
    const t = Date.now();
    setNow(t);
    setUntil(t + UNLOCK_SECONDS * 1000);
    setMessage(null);
  }
  const finish = (failed: boolean, done: string, error: string) => {
    setBusyId(null);
    if (failed) return setMessage({ ok: false, text: error });
    setMessage({ ok: true, text: `${done} A edição foi bloqueada novamente.` });
    lock();
    onChanged();
  };

  async function saveEdit(point: Weighing) {
    if (!editing || busyId || !unlocked) return;
    const kg = parseKg(editing.weight),
      cm = parseKg(editing.height);
    const problem = measureError(kg, cm);
    if (problem) return setMessage({ ok: false, text: problem });
    if (
      !(await dialog.confirm(
        "Salvar alteração?",
        `Alterar o registro de ${dateText(point.day)} para ${kgText(kg)} kg, com altura de ${kgText(cm, 0)} cm?`,
        false,
        "Salvar alteração",
      ))
    )
      return;
    setBusyId(point.id);
    setMessage(null);
    const auth = await supabase.auth.getUser();
    if (!auth.data.user) {
      setBusyId(null);
      return setMessage({ ok: false, text: "Entre na sua conta para alterar o registro." });
    }
    const result = await (supabase as any)
      .from("care_body_measurements")
      .update({ weight_kg: kg, height_cm: cm, recorded_by: auth.data.user.id })
      .eq("id", point.id)
      .eq("patient_id", patientId)
      .eq("owner_id", ownerId)
      .select("id");
    finish(
      Boolean(result.error) || !result.data?.length,
      "Registro alterado.",
      "Não foi possível alterar o registro. Verifique sua conexão e permissões.",
    );
  }

  async function remove(point: Weighing) {
    if (busyId || !unlocked) return;
    const ok = await dialog.confirm(
      "Excluir registro de peso?",
      `O registro de ${kgText(point.kg)} kg em ${dateText(point.day)} será removido definitivamente.`,
      true,
    );
    if (!ok) return;
    setBusyId(point.id);
    setMessage(null);
    const result = await (supabase as any)
      .from("care_body_measurements")
      .delete()
      .eq("id", point.id)
      .eq("patient_id", patientId)
      .eq("owner_id", ownerId)
      .select("id");
    finish(
      Boolean(result.error) || !result.data?.length,
      `Registro de ${dateText(point.day)} excluído.`,
      "Não foi possível excluir o registro. Verifique sua conexão e permissões.",
    );
  }

  const field =
    "mt-0.5 block h-11 w-24 rounded-xl border border-border bg-surface px-3 text-base tabular-nums";
  return (
    <section
      className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card"
      aria-label="Registros de peso"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">Histórico</h3>
        <button
          type="button"
          onClick={() => (unlocked ? lock() : void unlock())}
          className={`inline-flex h-10 items-center gap-2 !rounded-xl px-3.5 text-[13px] font-semibold transition ${unlocked ? "bg-amber-500/15 text-amber-900 ring-1 ring-amber-500/50 dark:text-amber-200" : "bg-muted hover:bg-muted/70"}`}
        >
          {unlocked ? <LockOpen size={15} /> : <Lock size={15} />}
          {unlocked ? `Bloquear agora (${seconds} s)` : "Liberar edição"}
        </button>
      </div>
      {message && (
        <p
          role="status"
          className={`nv-saved mt-3 rounded-xl p-3 text-sm font-medium ${message.ok ? "bg-emerald-500/12 text-emerald-800 dark:text-emerald-200" : "bg-destructive/10 text-destructive"}`}
        >
          {message.text}
        </p>
      )}
      {list.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Seu primeiro registro aparece aqui.
        </p>
      )}
      <div className="mt-2">
        {shown.map((p, i) => {
          const prev = list[i + 1];
          const delta = prev ? p.kg - prev.kg : null;
          const label = dateText(p.day);
          const month = p.day.slice(0, 7);
          const color = bmiCategory(bmiOf(p.kg, p.cm)).color;
          const locked = !unlocked || busyId === p.id || p.id === "initial";
          return (
            <div key={p.id}>
              {(i === 0 || !shown[i - 1].day.startsWith(month)) && (
                <h4 className="pb-1 pt-3 text-[13px] font-semibold text-muted-foreground first-letter:uppercase">
                  {monthText(month)}
                </h4>
              )}
              {editing?.id === p.id ? (
                <div className="nv-saved flex flex-wrap items-end gap-2 rounded-xl bg-amber-500/10 p-3">
                  <span className="basis-full text-sm font-semibold">{label}</span>
                  <label className="text-xs font-medium">
                    Peso (kg)
                    <input
                      autoComplete="off"
                      inputMode="decimal"
                      aria-label={`Novo peso de ${label}`}
                      value={editing.weight}
                      onChange={(e) => setEditing({ ...editing, weight: e.target.value })}
                      className={field}
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Altura (cm)
                    <input
                      autoComplete="off"
                      inputMode="numeric"
                      aria-label={`Nova altura de ${label}`}
                      value={editing.height}
                      onChange={(e) => setEditing({ ...editing, height: e.target.value })}
                      className={field}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => void saveEdit(p)}
                    className="inline-flex h-11 items-center gap-1.5 !rounded-xl bg-primary px-4 text-[13px] font-semibold text-primary-foreground disabled:opacity-60"
                  >
                    <Check size={16} />
                    {busyId === p.id ? "Salvando…" : "Salvar alteração"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="inline-flex h-11 items-center gap-1.5 !rounded-xl px-3 text-[13px] font-semibold"
                  >
                    <X size={16} /> Desistir
                  </button>
                </div>
              ) : (
                <div
                  className={`flex items-center gap-2 border-b border-border/60 py-1.5 ${highlightId === p.id ? "nv-saved rounded-xl bg-amber-500/15 ring-1 ring-amber-500/50" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => onDay(p.day)}
                    title="Ver esse dia"
                    className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 !rounded-xl px-2 py-1.5 text-left transition hover:bg-muted"
                  >
                    <span className="text-[13px] tabular-nums text-muted-foreground">
                      <span>{label}</span>
                      {p.id === "initial" && <span className="block text-xs">do cadastro</span>}
                    </span>
                    <span className="h-1.5 min-w-0 rounded-full bg-muted" aria-hidden="true">
                      <i
                        className="nv-grow-x block h-full rounded-full"
                        style={{
                          width: `${hi > lo ? 12 + ((p.kg - lo) / (hi - lo)) * 88 : 60}%`,
                          background: adult ? color : "#0d9488",
                          animationDelay: `${i * 40}ms`,
                        }}
                      />
                    </span>
                    <span className="text-right leading-tight">
                      <b className="text-[15px] tabular-nums">{kgText(p.kg)} kg</b>
                      <span className="block text-xs tabular-nums text-muted-foreground">
                        {delta === null ? "início" : signed(delta)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    aria-label={`Editar registro de ${label}`}
                    title={unlocked ? "Editar" : "Libere a edição no cadeado"}
                    onClick={() =>
                      setEditing({
                        id: p.id,
                        weight: String(p.kg).replace(".", ","),
                        height: String(p.cm).replace(".", ","),
                      })
                    }
                    className="grid size-10 shrink-0 place-items-center !rounded-xl transition enabled:hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    aria-label={`Excluir registro de ${label}`}
                    title={unlocked ? "Excluir" : "Libere a edição no cadeado"}
                    onClick={() => void remove(p)}
                    className="grid size-10 shrink-0 place-items-center !rounded-xl text-destructive transition enabled:hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {list.length > shown.length && (
        <button
          type="button"
          onClick={() => setLimit(shown.length + 20)}
          className="mt-3 h-11 w-full !rounded-xl bg-muted text-[13px] font-semibold transition hover:bg-muted/70"
        >
          Mostrar mais ({list.length - shown.length})
        </button>
      )}
    </section>
  );
}
