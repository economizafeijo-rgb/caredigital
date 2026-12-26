import { ink } from "@/lib/ink";
import { Pane } from "./WindowDeck";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import { Clock, Droplets, Trash2, Info, Lock, Pencil, Thermometer, X } from "lucide-react";
import { feel, useHourlyTemps } from "@/lib/weather";
import { useDialog } from "@/lib/dialog";
import { useRecordLock } from "./useRecordLock";
import { acreDateKey, acreDateTimeInput, acreTimeLabel } from "@/lib/acre-time";
import {
  MEDICAL_NOTE,
  VOLUME_LABEL,
  avgIntervalMin,
  hourlyCounts,
  hourlyMl,
  hydrationInsight,
  logsOfDay,
  pacingPlan,
  type UrinationLog,
  type UrineVolume,
} from "@/lib/urination";
import { useCareLogs, useLiquids } from "./useCareLogs";
import { ClientHealthHub, type UrineSummary } from "./ClientHealthHub";
import { Collapsible } from "./HealthBits";
import { EmptyState } from "./EmptyState";
import { WaterUrineCompare } from "./WaterUrineCompare";
import {
  MorningUrine,
  UrineColorPicker,
  UrineJar,
  UrineReadingView,
  UrineSignPicker,
  jarLevel,
} from "./UrineCheck";
import { Fold, useCompact } from "./Fold";
import {
  TONE_LABEL,
  URINE_SIGNS,
  colorOf,
  isFirstOfMorning,
  noteRoom,
  readUrine,
  readUrineNote,
  writeUrineNote,
  type UrineColorId,
  type UrineSignId,
} from "@/lib/urine-guide";

const COLS = "id,at,volume,ml,notes";
const toneDot = {
  ok: "bg-emerald-500",
  info: "bg-sky-500",
  warn: "bg-amber-500",
} as const;

export function ClientUrinationPage({
  patientId,
  ownerId,
}: {
  patientId: string;
  ownerId: string;
}) {
  // Só grava/lê a temperatura se a coluna já existir no banco (migração aplicada).
  const [tempCol, setTempCol] = useState(false);
  useEffect(() => {
    void (supabase as any)
      .from("care_urination_logs")
      .select("temp_c")
      .limit(1)
      .then((r: { error: unknown }) => setTempCol(!r.error));
  }, []);
  const { items, loaded, remote, error, add, remove, update } = useCareLogs<UrinationLog>(
    "care_urination_logs",
    tempCol ? `${COLS},temp_c` : COLS,
    patientId,
    ownerId,
  );
  const { liquids, goalMl } = useLiquids(patientId, ownerId);
  const range = "dia" as "dia" | "semana";
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState(() => acreDateTimeInput());
  const [volume, setVolume] = useState<UrineVolume>("moderado");
  const [ml, setMl] = useState("");
  const wx = useHourlyTemps(8, { patientId, ownerId });
  const nowFeel = wx.now !== null ? feel(wx.now) : null;
  const [notes, setNotes] = useState("");
  const [color, setColor] = useState<UrineColorId | null>(null);
  const [signs, setSigns] = useState<UrineSignId[]>([]);
  const [finding, setFinding] = useState(0);
  const [fold, setFold] = useState<string | null>("quanto");
  const compact = useCompact();
  // Com a janela aberta, a página de trás não rola nem se mexe.
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [open]);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const lock = useRecordLock();
  const dialog = useDialog();
  const [done, setDone] = useState<string | null>(null);
  // Período escolhido nos filtros (Hoje, Ontem, 7 dias, data, mês): a faixa do topo acompanha.
  const [sel, setSel] = useState<UrineSummary | null>(null);

  const today = acreDateKey();
  const nowMs = Date.now();
  const todayLogs = useMemo(() => logsOfDay(items, today), [items, today]);
  const weekAgo = nowMs - 7 * 86_400_000;
  const scope =
    range === "dia" ? todayLogs : items.filter((l) => new Date(l.at).getTime() >= weekAgo);
  const scopeLiquids =
    range === "dia"
      ? logsOfDay(liquids, today)
      : liquids.filter((l) => new Date(l.at).getTime() >= weekAgo);
  const liquidToday = logsOfDay(liquids, today).reduce((a, l) => a + l.ml, 0);
  const urineMlToday = todayLogs.reduce((a, l) => a + (l.ml ?? 0), 0);

  const counts = hourlyCounts(scope);
  const ml24 = hourlyMl(scopeLiquids);
  const interval = avgIntervalMin(todayLogs);
  const twoH = nowMs - 2 * 3_600_000;
  const insight = hydrationInsight({
    count: todayLogs.length,
    nightCount: todayLogs.filter((l) => {
      const h = Number(acreTimeLabel(l.at).slice(0, 2));
      return h >= 23 || h < 5;
    }).length,
    liquidMl: liquidToday,
    goalMl,
    lastTwoHoursMl: liquids
      .filter((l) => new Date(l.at).getTime() >= twoH)
      .reduce((a, l) => a + l.ml, 0),
    lastTwoHoursCount: todayLogs.filter((l) => new Date(l.at).getTime() >= twoH).length,
    hourNow: Number(acreTimeLabel(nowMs).slice(0, 2)),
  });
  const plan = goalMl
    ? pacingPlan({
        goalMl,
        liquidMl: liquidToday,
        nowMs,
        bedHour: 22,
        nightCount: todayLogs.filter((l) => {
          const h = Number(acreTimeLabel(l.at).slice(0, 2));
          return h >= 23 || h < 5;
        }).length,
      })
    : null;
  const perLiter =
    liquidToday > 0 && todayLogs.length
      ? (todayLogs.length / (liquidToday / 1000)).toFixed(1).replace(".", ",")
      : "–";

  const whenMs = new Date(when + ":00-05:00").getTime();
  const first = isFirstOfMorning(items, whenMs, editId);
  const reading = useMemo(() => readUrine(color, signs, first), [color, signs, first]);

  /** Abre um registro novo, sem restos do anterior. */
  function openNew(atMs = Date.now(), preset: UrineColorId | null = null) {
    setEditId(null);
    setWhen(acreDateTimeInput(atMs));
    setVolume("moderado");
    setMl("");
    setNotes("");
    setColor(preset);
    setSigns([]);
    setFinding(0);
    setFold(preset ? "cor" : "quanto");
    setOpen(true);
  }

  async function save() {
    if (saving) return;
    if (new Date(when + ":00-05:00").getTime() > Date.now() + 60_000) return;
    setSaving(true);
    const mlNum = ml ? Number(ml) : null;
    const row = {
      at: new Date(when + ":00-05:00").toISOString(),
      volume,
      ml: mlNum && mlNum >= 10 && mlNum <= 1500 ? Math.round(mlNum) : null,
      notes: writeUrineNote({ color, signs, text: notes }),
      // Ao editar, mantém a temperatura original; ao criar, usa a da hora do registro.
      ...(tempCol
        ? {
            temp_c: editId
              ? (items.find((x) => x.id === editId)?.temp_c ??
                wx.at(new Date(when + ":00-05:00").getTime()))
              : wx.at(new Date(when + ":00-05:00").getTime()),
          }
        : {}),
    };
    const ok = editId ? await update(editId, row) : await add(row);
    setSaving(false);
    if (ok) {
      setEditId(null);
      setDone(
        `Micção ${editId ? "atualizada" : "registrada"} às ${acreTimeLabel(new Date(when + ":00-05:00").getTime())}.`,
      );
      window.setTimeout(() => setDone(null), 4000);
      setOpen(false);
      setMl("");
      setNotes("");
      setColor(null);
      setSigns([]);
      setWhen(acreDateTimeInput());
    }
  }

  async function startEdit(l: UrinationLog, preset?: UrineColorId | null) {
    if (lock.isLocked(l.at) && !(await lock.unlock())) return;
    setEditId(l.id);
    setWhen(acreDateTimeInput(new Date(l.at).getTime()));
    setVolume(l.volume);
    setMl(l.ml ? String(l.ml) : "");
    const note = readUrineNote(l.notes);
    setNotes(note.text);
    setColor(preset ?? note.color);
    setSigns(note.signs);
    setFinding(0);
    setFold(preset ? "cor" : "quanto");
    setOpen(true);
  }
  async function askRemove(l: UrinationLog) {
    if (lock.isLocked(l.at) && !(await lock.unlock())) return;
    const ok = await dialog.confirm(
      "Excluir este registro?",
      `Micção das ${acreTimeLabel(l.at)}. Não dá para desfazer.`,
      true,
      "Excluir",
    );
    if (ok) await remove(l.id);
  }

  const pickSigns = (x: UrineSignId[]) => {
    setSigns(x);
    setFinding(0);
  };
  const pickColor = (c: UrineColorId | null) => {
    setColor(c);
    setFinding(0);
  };
  const amountText = `${VOLUME_LABEL[volume]}${ml ? ` · ${ml} ml` : ""}`;
  const signHint = !signs.length
    ? "Opcional"
    : signs.length === 1
      ? URINE_SIGNS.find((x) => x.id === signs[0])?.label
      : `${signs.length} marcados`;
  const whenHint = `${when.slice(0, 10) === today ? "Hoje" : when.slice(0, 10).split("-").reverse().slice(0, 2).join("/")} às ${when.slice(11, 16)}`;
  // Blocos do formulário: no computador ficam todos à vista; no celular, em barras retráteis.
  const jar = (
    <UrineJar
      color={color}
      reading={reading}
      active={finding}
      onPick={setFinding}
      amount={amountText}
      level={jarLevel(volume, Number(ml))}
    />
  );
  const out = reading ? (
    <UrineReadingView reading={reading} active={finding} onPick={setFinding} />
  ) : (
    <p className="text-[12.5px] leading-snug text-muted-foreground">
      <b className="text-foreground">Já pode confirmar.</b> Cor e sinais são opcionais: se você
      marcar, o que pode ser aparece aqui.
    </p>
  );
  const whenField = (
    <fieldset className="grid gap-1 text-[13px] font-semibold">
      <legend className="mb-0.5">Quando foi</legend>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ["Agora", 0],
            ["15 min", 15],
            ["30 min", 30],
            ["1 h", 60],
            ["2 h", 120],
          ] as const
        ).map(([label, min]) => {
          const v = acreDateTimeInput(Date.now() - min * 60_000);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={when === v}
              onClick={() => setWhen(v)}
              className={`h-7 rounded-md border px-2 text-[11px] transition active:scale-95 ${when === v ? "border-sky-500 bg-sky-500/15 font-bold" : "border-border font-medium"}`}
            >
              {label}
            </button>
          );
        })}
      </div>
      {/* Data e hora separadas: no celular (iOS) o campo único de data-hora às vezes não aparece. */}
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-2">
        <label className="nv-urine-dt grid gap-0.5 text-[10px] font-semibold text-muted-foreground">
          Data
          <input
            autoComplete="off"
            type="date"
            value={when.slice(0, 10)}
            max={acreDateTimeInput().slice(0, 10)}
            onChange={(e) => e.target.value && setWhen(`${e.target.value}T${when.slice(11, 16)}`)}
            className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-sm font-normal text-foreground"
          />
        </label>
        <label className="nv-urine-dt grid gap-0.5 text-[10px] font-semibold text-muted-foreground">
          Hora
          <input
            autoComplete="off"
            type="time"
            value={when.slice(11, 16)}
            onChange={(e) => e.target.value && setWhen(`${when.slice(0, 10)}T${e.target.value}`)}
            className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-sm font-normal text-foreground"
          />
        </label>
      </div>
      {new Date(when + ":00-05:00").getTime() > Date.now() + 60_000 && (
        <span className="text-xs font-semibold text-destructive">
          Esse horário ainda não chegou. Escolha agora ou um horário passado.
        </span>
      )}
    </fieldset>
  );
  const amountField = (
    <fieldset className="grid gap-1 text-[13px] font-semibold">
      <legend className="mb-0.5">Quantidade</legend>
      <div className="flex gap-1.5">
        {(Object.keys(VOLUME_LABEL) as UrineVolume[]).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={volume === v}
            onClick={() => setVolume(v)}
            className={`h-9 flex-1 rounded-lg border text-[13px] transition active:scale-95 ${volume === v ? "border-sky-500 bg-sky-500/15 font-bold" : "border-border font-medium"}`}
          >
            {VOLUME_LABEL[v]}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const mlField = (
    <div className="nv-fold-row grid gap-1 text-[13px] font-semibold">
      <label htmlFor="urina-ml">Volume em ml</label>
      <input
        autoComplete="off"
        id="urina-ml"
        inputMode="numeric"
        value={ml}
        onChange={(e) => setMl(e.target.value.replace(/\D/g, ""))}
        className="h-9 rounded-lg border border-border bg-background px-3 text-sm font-normal"
        placeholder="ex.: 250"
      />
      <div className="flex flex-wrap gap-1">
        {[100, 200, 300, 400, 500].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setMl(String(v))}
            className={`h-7 rounded-full border px-2 text-[11px] font-semibold ${ml === String(v) ? "border-sky-500 bg-sky-500/15" : "border-border"}`}
          >
            {v} ml
          </button>
        ))}
      </div>
    </div>
  );
  const tempNote =
    nowFeel && wx.now !== null ? (
      <p
        className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] leading-snug"
        style={{
          borderColor: `${nowFeel.color}55`,
          background: `${nowFeel.color}14`,
        }}
      >
        <Thermometer size={13} style={{ color: ink(nowFeel.color) }} />
        <span>
          <b>{Math.round(wx.now)} °C</b> agora · {nowFeel.label}. Anotado no registro.
        </span>
      </p>
    ) : null;
  const notesField = (
    <label className="nv-fold-row grid gap-0.5 text-[13px] font-semibold">
      Observações
      <input
        autoComplete="off"
        maxLength={noteRoom({ color, signs })}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        className="h-9 rounded-lg border border-border bg-background px-3 text-sm font-normal"
      />
    </label>
  );

  return (
    <section className="grid min-w-0 gap-3" aria-labelledby="urina-title">
      <h2 id="urina-title" className="sr-only">
        Registro de micção
      </h2>
      <Pane tab="Hoje">
        <div className="grid gap-1.5 md:grid-cols-[12rem_minmax(0,1fr)]">
          <div className="flex gap-1.5 md:flex-col md:gap-1">
            <button
              type="button"
              onClick={() => openNew()}
              className="inline-flex min-h-10 w-full flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-bold text-primary-foreground shadow-sm transition active:scale-[0.97] hover:brightness-110"
            >
              <Droplets size={16} aria-hidden="true" /> Registrar xixi agora
            </button>
            <button
              type="button"
              onClick={() => openNew(Date.now() - 30 * 60_000)}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg border border-sky-500/40 px-3 text-[11px] md:h-8 font-bold text-sky-700 transition hover:bg-sky-500/10 dark:text-sky-300"
            >
              <Clock size={12} aria-hidden="true" /> Outro horário
            </button>
            {!remote && loaded && (
              <span className="text-xs text-muted-foreground">
                Salvo só neste aparelho por enquanto.
              </span>
            )}
          </div>
          <dl className="grid grid-cols-4 gap-1.5">
            {(() => {
              const sc = sel && sel.label !== "hoje" ? sel : null;
              const count = sc ? sc.count : todayLogs.length;
              const liq = sc ? sc.liquidMl : liquidToday;
              const urine = sc ? sc.urineMl : urineMlToday;
              const itv = sc ? sc.intervalMin : interval;
              const days = sc ? sc.days : 1;
              const pl =
                liq > 0 && count ? (count / (liq / 1000)).toFixed(1).replace(".", ",") : "–";
              const tag = sc ? sc.label : "hoje";
              const fmtL = (ml: number) =>
                ml >= 1000
                  ? `${(ml / 1000).toFixed(1).replace(".", ",")} L`
                  : `${Math.round(ml)} ml`;
              const rows: [string, string, string?][] = [
                [
                  `Idas · ${tag}`,
                  String(count),
                  days > 1 ? `${(count / days).toFixed(1).replace(".", ",")}/dia` : undefined,
                ],
                [
                  "Intervalo",
                  itv ? `${Math.floor(itv / 60)}h${String(itv % 60).padStart(2, "0")}` : "–",
                ],
                ["Ingeridos", fmtL(liq), urine ? `−${Math.round(urine)} ml urinados` : undefined],
                ["Idas/litro", pl],
              ];
              return rows.map(([k, v, sub]) => (
                <div
                  key={k}
                  className="min-w-0 rounded-lg border border-border bg-card px-2 py-1.5"
                >
                  <dt className="truncate text-[10px] leading-tight text-muted-foreground">{k}</dt>
                  <dd className="mt-0.5 truncate text-[15px] font-extrabold leading-tight tabular-nums">
                    {v}
                  </dd>
                  {sub && <dd className="truncate text-[10px] text-muted-foreground">{sub}</dd>}
                </div>
              ));
            })()}
          </dl>
        </div>
        {loaded && (
          <MorningUrine
            logs={items}
            onRegister={(c) => openNew(Date.now(), c)}
            onEdit={(l, c) => void startEdit(l, c)}
          />
        )}
      </Pane>

      {done && (
        <p
          role="status"
          className="rounded-2xl bg-emerald-500/15 px-4 py-3 text-sm font-semibold text-emerald-600 dark:text-emerald-300"
        >
          {done}
        </p>
      )}

      {open &&
        createPortal(
          <div
            className="nv-urine-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Registrar micção"
            style={{ maxHeight: "none" }}
            onClick={(e) => e.target === e.currentTarget && setOpen(false)}
          >
            <div className="nv-urine-dialog">
              <header>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-black leading-tight">
                    {editId ? "Editar micção" : "Registrar micção"}
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    {first ? "Primeira urina da manhã. " : ""}Só a quantidade e a hora são
                    necessárias.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar"
                  onClick={() => {
                    setOpen(false);
                    setEditId(null);
                  }}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                >
                  <X size={16} />
                </button>
              </header>
              {compact ? (
                <div className="nv-urine-form" data-compact="" data-fold={fold ?? ""}>
                  {jar}
                  <div className="nv-urine-folds">
                    <Fold
                      id="quanto"
                      open={fold}
                      onOpen={setFold}
                      title="Quantidade"
                      hint={amountText}
                    >
                      {amountField}
                      {mlField}
                      {notesField}
                    </Fold>
                    <Fold
                      id="quando"
                      open={fold}
                      onOpen={setFold}
                      title="Quando foi"
                      hint={whenHint}
                    >
                      {whenField}
                      {tempNote}
                    </Fold>
                    <Fold
                      id="cor"
                      open={fold}
                      onOpen={setFold}
                      title="Cor"
                      hint={colorOf(color)?.label ?? "Opcional"}
                    >
                      <UrineColorPicker value={color} onChange={pickColor} names />
                    </Fold>
                    <Fold
                      id="sinais"
                      open={fold}
                      onOpen={setFold}
                      title="Sentiu algo?"
                      hint={signHint}
                    >
                      <UrineSignPicker value={signs} onChange={pickSigns} tabs />
                    </Fold>
                    {reading && (
                      <Fold
                        id="leitura"
                        open={fold}
                        onOpen={setFold}
                        title="O que pode ser"
                        hint={TONE_LABEL[reading.tone]}
                        tone={reading.tone}
                      >
                        {out}
                      </Fold>
                    )}
                  </div>
                </div>
              ) : (
                <div className="nv-urine-form">
                  <div className="nv-urine-side">
                    {jar}
                    <div className="nv-urine-out">{out}</div>
                  </div>
                  <div className="nv-urine-ask">
                    <div className="nv-urine-main">
                      {amountField}
                      {mlField}
                    </div>
                    <div className="nv-urine-when">
                      {whenField}
                      {notesField}
                    </div>
                    <fieldset>
                      <legend>
                        Cor <small>{colorOf(color)?.label ?? "opcional"}</small>
                      </legend>
                      <UrineColorPicker value={color} onChange={pickColor} />
                    </fieldset>
                    <fieldset>
                      <legend>
                        Sentiu algo? <small>{signs.length ? signHint : "opcional"}</small>
                      </legend>
                      <UrineSignPicker value={signs} onChange={pickSigns} />
                    </fieldset>
                  </div>
                </div>
              )}
              <footer>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setEditId(null);
                    }}
                    className="h-10 rounded-lg border border-border text-[13px] font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void save()}
                    className="h-10 rounded-lg bg-primary text-[13px] font-bold text-primary-foreground disabled:opacity-60"
                  >
                    {saving ? "Salvando…" : editId ? "Salvar alteração" : "Confirmar"}
                  </button>
                </div>
              </footer>
            </div>
          </div>,
          document.body,
        )}
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      <Pane tab="Ritmo">
        <Collapsible
          title="Ritmo de hidratação"
          summary={insight.title}
          icon={<span className={`size-2 shrink-0 rounded-full ${toneDot[insight.tone]}`} />}
        >
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <span className={`size-2 shrink-0 rounded-full ${toneDot[insight.tone]}`} />
            {insight.title}
          </p>
          <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{insight.text}</p>
          {plan && (
            <p className="mt-2 text-[13px] leading-snug text-muted-foreground">
              <b className="text-foreground">Ritmo para o resto do dia:</b> faltam{" "}
              {plan.remainingMl} ml. Beba cerca de {plan.cupMl} ml a cada {plan.everyMin} min (
              {plan.cups} copos), até {plan.stopAt}, e evite beber muito de uma vez.
            </p>
          )}
          <p className="mt-2 flex gap-1.5 border-t border-border pt-2 text-[11.5px] leading-snug text-muted-foreground">
            <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            {MEDICAL_NOTE}
          </p>
        </Collapsible>
      </Pane>

      <div className="grid gap-3">
        <ClientHealthHub
          patientId={patientId}
          ownerId={ownerId}
          only="miccao"
          onUrineSummary={setSel}
        />

        <Pane tab="Ritmo">
          <Collapsible
            title="Água × micção"
            summary="Quanto você bebeu e foi ao banheiro, dia a dia"
            icon={<Droplets size={16} className="text-cyan-500" />}
          >
            <WaterUrineCompare patientId={patientId} ownerId={ownerId} />
          </Collapsible>
        </Pane>

        <Pane tab="Registros">
          <Collapsible
            title={`Registros ${range === "dia" ? "de hoje" : "dos últimos 7 dias"}`}
            summary={`${scope.length} ${scope.length === 1 ? "ida" : "idas"}`}
            icon={<Droplets size={16} className="text-sky-500" />}
            defaultOpen
          >
            {!scope.length ? (
              <EmptyState
                icon={Droplets}
                tone="#eab308"
                compact
                title="Nenhum registro ainda"
                text="Toque em “Registrar xixi agora” quando for ao banheiro."
              />
            ) : (
              <ul className="divide-y divide-border">
                {scope.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-24 shrink-0 tabular-nums text-muted-foreground">
                      {range === "semana"
                        ? new Date(l.at).toLocaleDateString("pt-BR", {
                            timeZone: "America/Rio_Branco",
                            day: "2-digit",
                            month: "2-digit",
                          }) + " "
                        : ""}
                      {acreTimeLabel(l.at)}
                    </span>
                    <UrineRowText log={l} />
                    {(l.temp_c ?? wx.at(l.at)) !== null ? (
                      <span
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums"
                        style={{
                          background: `${feel((l.temp_c ?? wx.at(l.at))!).color}22`,
                          color: feel((l.temp_c ?? wx.at(l.at))!).color,
                        }}
                        title={`Temperatura na hora do registro: ${feel((l.temp_c ?? wx.at(l.at))!).label}`}
                      >
                        <Thermometer size={11} /> {Math.round((l.temp_c ?? wx.at(l.at))!)}°
                      </span>
                    ) : null}
                    {lock.isLocked(l.at) ? (
                      <button
                        type="button"
                        aria-label="Registro trancado: liberar com a senha"
                        onClick={() => void lock.unlock()}
                        className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                      >
                        <Lock size={15} />
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-label="Editar registro"
                          onClick={() => void startEdit(l)}
                          className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-sky-500"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          aria-label="Excluir registro"
                          onClick={() => void askRemove(l)}
                          className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-red-500"
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Collapsible>
        </Pane>
      </div>
    </section>
  );
}

/** Linha do registro: quantidade, cor (com amostra) e sinais marcados. */
function UrineRowText({ log }: { log: UrinationLog }) {
  const n = readUrineNote(log.notes);
  const c = colorOf(n.color);
  const tone = readUrine(n.color, n.signs)?.tone;
  return (
    <span className="min-w-0 flex-1 truncate">
      {VOLUME_LABEL[log.volume]}
      {log.ml ? ` · ${log.ml} ml` : ""}
      {c && (
        <>
          {" · "}
          <i
            aria-hidden="true"
            className="mr-1 inline-block size-3 rounded-full border border-border align-[-1px]"
            style={{ background: c.hex }}
          />
          {c.label}
        </>
      )}
      {n.signs.length
        ? ` · ${n.signs.length} ${n.signs.length === 1 ? "sinal marcado" : "sinais marcados"}`
        : ""}
      {tone === "alert" && <b className="text-red-700 dark:text-red-300"> · procure atendimento</b>}
      {n.text ? ` · ${n.text}` : ""}
    </span>
  );
}
