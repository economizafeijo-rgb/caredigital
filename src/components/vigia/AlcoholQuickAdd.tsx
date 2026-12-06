/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { drinkPresets } from "@/lib/drink-presets";
import { detectAlcohol } from "@/lib/intake-detect";

const ZONE = "America/Rio_Branco";
/** Hora de parede do Acre no formato do input datetime-local. */
const acreInput = (date = new Date()) => {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
};
const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });

/** Destilados: ficam só aqui (o cálculo de álcool vem do texto + volume). */
const spirits = [
  ["Cachaça (dose 50 ml)", "cachaça"],
  ["Vodka (dose 50 ml)", "vodka"],
  ["Whisky (dose 50 ml)", "whisky"],
].map(([label, text]) => ({
  key: `outra:${label}`,
  kind: "outra" as const,
  group: "Outras",
  label,
  text,
  ml: 50,
}));

/** Bebidas alcoólicas, com os gramas de álcool puro de cada porção. */
const options = [...drinkPresets, ...spirits]
  .map((p) => ({ p, a: detectAlcohol(p.text, p.ml) }))
  .filter((x) => x.a && x.a.g > 0)
  .map((x) => ({ ...x.p, g: x.a!.g, abv: x.a!.abv }));

/** Botão + formulário compacto para registrar doses de álcool direto na área Álcool. */
export function AlcoholQuickAdd({ patientId }: { patientId: string }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(options[0]?.key ?? "");
  const [qty, setQty] = useState(1);
  const [when, setWhen] = useState(() => acreInput());
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [reqId, setReqId] = useState(() => crypto.randomUUID());
  const sel = useMemo(() => options.find((o) => o.key === key) ?? options[0], [key]);
  if (!sel) return null;
  const grams = sel.g * qty;

  const save = async () => {
    if (saving) return;
    const at = new Date(`${when}:00-05:00`);
    if (!Number.isFinite(at.getTime())) return setMsg({ ok: false, text: "Horário inválido." });
    if (at.getTime() > Date.now() + 60_000)
      return setMsg({ ok: false, text: "O horário está no futuro (Acre)." });
    setSaving(true);
    setMsg(null);
    try {
      const { error } = await (supabase as any).rpc("care_log_unscheduled_intake", {
        p_patient_id: patientId,
        p_kind: sel.kind,
        p_description: sel.text,
        p_amount_ml: sel.ml * qty,
        p_request_id: reqId, // mesmo id em reenvio: não duplica a dose
        p_consumed_at: at.toISOString(),
      });
      if (error) throw error;
      setMsg({
        ok: true,
        text: `${qty}× ${sel.label.replace(/ ?[(-].*$/, "")} registrada (${nf(grams, 0)} g de álcool).`,
      });
      setReqId(crypto.randomUUID());
      setQty(1);
      setWhen(acreInput());
      window.dispatchEvent(new Event("nv-intake-changed"));
    } catch (e) {
      const d = e && typeof e === "object" && "message" in e ? String((e as any).message) : "";
      setMsg({ ok: false, text: `Não foi possível salvar. ${d || "Tente novamente."}` });
    } finally {
      setSaving(false);
    }
  };

  const field =
    "h-9 min-w-0 border border-border bg-background px-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500";
  return (
    <section className="border border-border bg-card p-2.5" aria-label="Registrar dose de álcool">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex h-10 w-full items-center justify-center gap-2 bg-violet-600 text-sm font-bold text-white transition-colors hover:bg-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 active:scale-[0.98]"
      >
        <Plus size={16} aria-hidden /> Registrar dose
      </button>
      {open && (
        <div className="mt-2 grid gap-2">
          <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
            Bebida
            <select className={field} value={sel.key} onChange={(e) => setKey(e.target.value)}>
              {options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label.replace(/ ?[-(]? ?contém álcool\)?/i, "")} · {o.ml} ml
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1 text-[11px] font-medium text-muted-foreground">
              Quantidade
              <div className="flex h-9 items-stretch border border-border">
                <button
                  type="button"
                  aria-label="Menos uma"
                  disabled={qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="grid w-9 place-items-center hover:bg-muted disabled:opacity-40"
                >
                  <Minus size={14} aria-hidden />
                </button>
                <output className="grid flex-1 place-items-center text-sm font-bold tabular-nums">
                  {qty}
                </output>
                <button
                  type="button"
                  aria-label="Mais uma"
                  disabled={qty >= 12}
                  onClick={() => setQty((q) => Math.min(12, q + 1))}
                  className="grid w-9 place-items-center hover:bg-muted disabled:opacity-40"
                >
                  <Plus size={14} aria-hidden />
                </button>
              </div>
            </div>
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
              Quando (Acre)
              <input
                type="datetime-local"
                className={field}
                value={when}
                max={acreInput()}
                onChange={(e) => setWhen(e.target.value)}
              />
            </label>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {qty * sel.ml} ml · {nf(sel.abv, 1)}% · ≈ {nf(grams, 0)} g de álcool puro
            {qty > 1 ? " (tudo no mesmo horário)" : ""}
          </p>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex h-10 items-center justify-center gap-2 border border-violet-600 text-sm font-bold text-violet-700 transition-colors hover:bg-violet-600/10 disabled:opacity-60 dark:text-violet-300"
          >
            <Check size={16} aria-hidden /> {saving ? "Salvando…" : "Salvar dose"}
          </button>
        </div>
      )}
      {msg && (
        <p
          role="status"
          className={`mt-2 text-[11px] font-medium ${msg.ok ? "text-emerald-600" : "text-red-600"}`}
        >
          {msg.text}
        </p>
      )}
    </section>
  );
}
