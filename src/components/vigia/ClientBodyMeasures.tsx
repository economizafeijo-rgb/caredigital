import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  Info,
  Pause,
  Pencil,
  Play,
  Ruler,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useDialog } from "@/lib/dialog";
import type { Sizes } from "@/lib/body-form";
import {
  fatBand,
  MEASURES,
  navyBodyFat,
  waistHeight,
  waistHip,
  type MeasureKey,
} from "@/lib/body-metrics";
import { parseDecimal } from "@/lib/public-signup-validation";
import { ensureUnlocked } from "@/lib/record-lock";
import { BodyFigure } from "./body/BodyFigure";
import { TapeRuler } from "./body/TapeRuler";
import { EvoChart } from "./EvoChart";
import { Pane, REVEAL_EVENT } from "./WindowDeck";

type Row = {
  id: string;
  measured_on: string;
  body_fat_pct: number | null;
  goal_label: string | null;
  notes: string | null;
} & Partial<Record<MeasureKey, number | null>>;
const tz = "America/Rio_Branco";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
const nf = (v: number, d = 1) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const br = (d: string) => d.split("-").reverse().join("/");
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf(Math.abs(v))}`;
/** Partida da fita quando a pessoa nunca mediu aquela parte. */
const START: Record<MeasureKey, number> = {
  neck: 37,
  shoulders: 112,
  chest: 96,
  waist: 82,
  abdomen: 88,
  hip: 98,
  arm_r: 30,
  arm_l: 30,
  forearm: 26,
  thigh_r: 54,
  thigh_l: 54,
  calf: 36,
};
const sizesOf = (rows: Row[]): Partial<Sizes> => {
  const out: Partial<Sizes> = {};
  for (const r of rows)
    for (const m of MEASURES) if (r[m.key] != null) out[m.key] = Number(r[m.key]);
  return out;
};
/** Cintura que sobe é alerta; peito ou coxa que diminui pode ser só emagrecimento, então fica neutro. */
const goodFor = (lower: boolean, d: number) =>
  d === 0 ? undefined : lower ? d < 0 : d > 0 ? true : undefined;
const meta = (k: MeasureKey) => MEASURES.find((m) => m.key === k)!;

const empty = (): Record<MeasureKey, string> =>
  Object.fromEntries(MEASURES.map((m) => [m.key, ""])) as Record<MeasureKey, string>;

/** Medidas do corpo: foto, escolha da medida, registro, evolução e indicadores. */
export function ClientBodyMeasures({
  patientId,
  ownerId,
  heightCm,
  sex,
  weightKg,
}: {
  patientId: string;
  ownerId: string;
  heightCm: number | null;
  sex: string | null;
  weightKg: number | null;
}) {
  const dialog = useDialog();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<MeasureKey>("waist");
  const [form, setForm] = useState<Record<MeasureKey, string>>(empty);
  const [extra, setExtra] = useState({ date: today(), fat: "", goal: "", notes: "" });
  const [editing, setEditing] = useState<string | null>(null);
  /** Medição guiada: `null` fora dela; o passo depois da última medida é a revisão. */
  const [steps, setSteps] = useState<MeasureKey[] | null>(null);
  const [review, setReview] = useState(false);
  const formOpen = steps !== null;
  const setFormOpen = (on: boolean) => {
    if (!on) setSteps(null);
  };
  const [when, setWhen] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const db = supabase as any;

  useEffect(() => {
    let active = true;
    try {
      void db
        .from("care_body_circumferences")
        .select("*")
        .eq("patient_id", patientId)
        .order("measured_on", { ascending: true })
        .limit(400)
        .then(
          (r: any) => {
            if (!active) return;
            setFailed(Boolean(r?.error));
            setRows(
              (r?.data ?? []).map((x: any) =>
                Object.fromEntries(
                  Object.entries(x).map(([k, v]) => [
                    k,
                    typeof v === "string" && /^\d+(\.\d+)?$/.test(v) && k !== "measured_on"
                      ? Number(v)
                      : v,
                  ]),
                ),
              ),
            );
          },
          () => {
            if (!active) return;
            setFailed(true);
            setRows([]);
          },
        );
    } catch {
      setRows([]);
    }
    return () => {
      active = false;
    };
  }, [patientId, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = rows ?? [];
  const last = list.at(-1) ?? null;
  const first = list[0] ?? null;
  const values = useMemo(() => {
    const got = sizesOf(rows ?? []);
    return Object.fromEntries(MEASURES.map((m) => [m.key, got[m.key] ?? null])) as Record<
      MeasureKey,
      number | null
    >;
  }, [rows]);
  const at = when === null ? list.length - 1 : Math.min(when, list.length - 1);
  // O corpo mostra a data escolhida; durante a medição, acompanha o que está sendo digitado.
  const shown = useMemo(() => {
    const base = sizesOf((rows ?? []).slice(0, at + 1));
    if (!formOpen) return base;
    for (const m of MEASURES) {
      const v = parseDecimal(form[m.key]);
      if (v !== null && v >= m.min && v <= m.max) base[m.key] = v;
    }
    return base;
  }, [rows, at, formOpen, form]);
  useEffect(() => {
    if (!playing) return undefined;
    if (at >= list.length - 1) {
      setPlaying(false);
      return undefined;
    }
    const t = window.setTimeout(() => setWhen(at + 1), 1100);
    return () => window.clearTimeout(t);
  }, [playing, at, list.length]);
  const series = list
    .filter((r) => r[selected] != null)
    .map((r) => ({ x: Date.parse(r.measured_on + "T12:00:00Z"), y: Number(r[selected]) }));
  const sel = meta(selected);
  const selFirst = series[0]?.y ?? null,
    selLast = series.at(-1)?.y ?? null,
    selPrev = series.at(-2)?.y ?? null;
  const delta =
    selFirst !== null && selLast !== null && series.length > 1 ? selLast - selFirst : null;
  const good = delta === null ? undefined : goodFor(sel.lowerIsBetter, delta);

  const whr = waistHip(values.waist, values.hip, sex);
  const whtr = waistHeight(values.waist ?? values.abdomen, heightCm);
  const fatNavy = navyBodyFat(
    sex,
    heightCm,
    values.neck,
    values.waist ?? values.abdomen,
    values.hip,
  );
  const fatInformed = [...list].reverse().find((r) => r.body_fat_pct != null)?.body_fat_pct ?? null;
  const fat = fatInformed ?? fatNavy;
  const lostTrunk =
    first && last && first !== last
      ? (["waist", "abdomen", "hip"] as MeasureKey[]).reduce(
          (a, k) =>
            a + ((first[k] ?? 0) && (last[k] ?? 0) ? Number(first[k]) - Number(last[k]) : 0),
          0,
        )
      : null;

  /** Traz a aba e a tela para o corpo, venha a pessoa de onde vier. */
  function toStage() {
    stage.current?.dispatchEvent(new CustomEvent(REVEAL_EVENT, { bubbles: true }));
    window.setTimeout(() => stage.current?.scrollIntoView({ block: "nearest" }), 60);
  }
  function begin(keys: MeasureKey[], from: MeasureKey) {
    setError("");
    setNotice("");
    setReview(false);
    setWhen(null);
    setPlaying(false);
    setSteps(keys);
    setSelected(from);
    toStage();
  }
  function openNew(keys?: MeasureKey[]) {
    setEditing(null);
    setForm(empty());
    setExtra({ date: today(), fat: "", goal: last?.goal_label ?? "", notes: "" });
    begin(
      MEASURES.map((m) => m.key),
      keys?.find((k) => values[k] === null) ?? keys?.[0] ?? selected,
    );
  }
  function openEdit(r: Row) {
    setEditing(r.id);
    setForm(
      Object.fromEntries(
        MEASURES.map((m) => [m.key, r[m.key] != null ? String(r[m.key]).replace(".", ",") : ""]),
      ) as Record<MeasureKey, string>,
    );
    setExtra({
      date: r.measured_on,
      fat: r.body_fat_pct != null ? String(r.body_fat_pct).replace(".", ",") : "",
      goal: r.goal_label ?? "",
      notes: r.notes ?? "",
    });
    begin(
      MEASURES.map((m) => m.key),
      MEASURES.find((m) => r[m.key] != null)?.key ?? "waist",
    );
  }
  async function leave() {
    const some = MEASURES.some((m) => form[m.key].trim());
    if (
      some &&
      !(await dialog.confirm(
        "Sair sem salvar?",
        "O que você mediu agora será descartado.",
        true,
        "Sair",
      ))
    )
      return;
    setSteps(null);
  }
  async function save() {
    const payload: Record<string, unknown> = {};
    let filled = 0;
    for (const m of MEASURES) {
      const raw = form[m.key].trim();
      if (!raw) {
        payload[m.key] = null;
        continue;
      }
      const v = parseDecimal(raw);
      if (v === null || v < m.min || v > m.max) {
        setError(`${m.label}: informe entre ${m.min} e ${m.max} cm.`);
        setSelected(m.key);
        setReview(false);
        return;
      }
      payload[m.key] = Math.round(v * 10) / 10;
      filled++;
    }
    if (!filled) {
      setError("Preencha pelo menos uma medida.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(extra.date) || extra.date > today()) {
      setError("Informe uma data válida (não pode ser futura).");
      return;
    }
    const fatV = extra.fat.trim() ? parseDecimal(extra.fat) : null;
    if (extra.fat.trim() && (fatV === null || fatV < 3 || fatV > 70)) {
      setError("Gordura corporal: entre 3% e 70%.");
      return;
    }
    const sameDay = list.find((r) => r.measured_on === extra.date && r.id !== editing);
    const summary = MEASURES.filter((m) => payload[m.key] != null)
      .map((m) => `${m.label} ${nf(payload[m.key] as number)} cm`)
      .join(", ");
    if (
      !(await dialog.confirm(
        editing
          ? "Salvar alterações?"
          : sameDay
            ? "Completar as medidas do dia?"
            : "Registrar medidas?",
        `${br(extra.date)}: ${summary}${sameDay ? ". Já existe um registro nesta data; as medidas acima entram nele e as demais continuam." : "."}`,
        false,
        editing ? "Salvar" : "Registrar",
      ))
    )
      return;
    setBusy(true);
    setError("");
    const row = {
      ...payload,
      patient_id: patientId,
      owner_id: ownerId,
      measured_on: extra.date,
      body_fat_pct: fatV !== null ? Math.round(fatV * 10) / 10 : null,
      goal_label: extra.goal.trim() || null,
      notes: extra.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    // Medição nova no mesmo dia completa a anterior: o que ficou em branco não apaga o que já havia.
    if (!editing)
      for (const [k, v] of Object.entries(row))
        if (v === null) delete (row as Record<string, unknown>)[k];
    const res = editing
      ? await db.from("care_body_circumferences").update(row).eq("id", editing)
      : await db
          .from("care_body_circumferences")
          .upsert(row, { onConflict: "patient_id,measured_on" });
    setBusy(false);
    if (res.error) {
      setError(res.error.message || "Não foi possível salvar.");
      return;
    }
    setFormOpen(false);
    setNotice(`Medidas de ${br(extra.date)} salvas.`);
    setReload((n) => n + 1);
  }
  async function remove(r: Row) {
    if (!(await ensureUnlocked(r.measured_on, dialog.prompt, dialog.notify))) return;
    if (
      !(await dialog.confirm(
        "Excluir definitivamente?",
        `As medidas de ${br(r.measured_on)} serão apagadas. Não dá para desfazer.`,
        true,
        "Excluir",
      ))
    )
      return;
    const res = await db.from("care_body_circumferences").delete().eq("id", r.id);
    if (res.error) setError(res.error.message);
    else {
      setNotice("Registro excluído.");
      setReload((n) => n + 1);
    }
  }

  const field =
    "h-10 w-full rounded-xl border border-border bg-background px-3 text-sm tabular-nums outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15";
  const step = steps ? steps.indexOf(selected) : -1;
  const done = MEASURES.filter((m) => form[m.key].trim()).length;
  const typed = parseDecimal(form[selected]);
  const start = values[selected] ?? START[selected];
  const go = (by: number) => {
    if (!steps) return;
    setError("");
    if (review && by < 0) return setReview(false);
    const next = steps[step + by];
    if (next) setSelected(next);
    else if (by > 0) setReview(true);
  };
  const trunkGain = lostTrunk === null ? null : -lostTrunk;
  const band = fat === null ? null : fatBand(fat, sex);

  return (
    <section className="nv-bm" aria-label="Medidas do corpo">
      <Pane tab="Medidas">
        <div
          ref={stage}
          className="nv-bm-main"
          data-guided={formOpen || undefined}
          data-fit-list=""
        >
          <div className="nv-bm-stage">
            <BodyFigure
              label={formOpen ? "Corpo com a medida de agora" : "Seu corpo em 3D"}
              sex={sex}
              sizes={shown}
              weightKg={weightKg}
              heightCm={heightCm}
              selected={selected}
              onSelect={(k) => {
                setSelected(k);
                setReview(false);
              }}
              close={formOpen && !review}
              dots={!formOpen}
            />
            {!formOpen && list.length > 1 && (
              <div className="nv-bm-time">
                <button
                  type="button"
                  aria-label={playing ? "Pausar evolução" : "Ver a evolução do corpo"}
                  onClick={() => {
                    if (!playing && at >= list.length - 1) setWhen(0);
                    setPlaying(!playing);
                  }}
                >
                  {playing ? <Pause size={16} /> : <Play size={16} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={list.length - 1}
                  value={at}
                  onChange={(e) => {
                    setPlaying(false);
                    setWhen(Number(e.target.value));
                  }}
                  aria-label="Data das medidas"
                  aria-valuetext={list[at] ? br(list[at].measured_on) : ""}
                />
                <b>{list[at] ? br(list[at].measured_on) : ""}</b>
              </div>
            )}
          </div>

          {formOpen ? (
            <div className="nv-bm-panel" role="group" aria-label="Medição guiada">
              <header>
                <div>
                  <p className="nv-bm-kicker">
                    {review ? "Revisão" : `Medida ${step + 1} de ${steps!.length}`}
                    {editing ? `, registro de ${br(extra.date)}` : ""}
                  </p>
                  <h2>{review ? "Confira antes de salvar" : sel.label}</h2>
                </div>
                <button type="button" aria-label="Sair da medição" onClick={() => void leave()}>
                  <X size={18} />
                </button>
              </header>
              <div className="nv-bm-steps" role="group" aria-label="Medidas">
                {MEASURES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={!review && m.key === selected}
                    data-done={form[m.key].trim() ? "" : undefined}
                    aria-label={`${m.label}${form[m.key].trim() ? `, ${form[m.key]} cm` : ", sem valor"}`}
                    title={m.label}
                    onClick={() => {
                      setSelected(m.key);
                      setReview(false);
                    }}
                  />
                ))}
              </div>
              {review ? (
                <div className="nv-bm-review">
                  <ul>
                    {MEASURES.filter((m) => form[m.key].trim()).map((m) => {
                      const v = parseDecimal(form[m.key]);
                      const was = values[m.key];
                      return (
                        <li key={m.key}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(m.key);
                              setReview(false);
                            }}
                          >
                            <span>{m.label}</span>
                            <b>{v === null ? form[m.key] : nf(v)} cm</b>
                            <small>
                              {v !== null && was !== null && !editing && v !== was
                                ? `${signed(v - was)} cm`
                                : "Editar"}
                            </small>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {!done && (
                    <p className="nv-bm-how">
                      Nenhuma medida preenchida ainda. Volte e meça pelo menos uma.
                    </p>
                  )}
                  <div className="nv-bm-extra">
                    <label>
                      Data
                      <input
                        autoComplete="off"
                        type="date"
                        max={today()}
                        value={extra.date}
                        onChange={(e) => setExtra({ ...extra, date: e.target.value })}
                        className={field}
                      />
                    </label>
                    <label>
                      % de gordura, se souber
                      <input
                        autoComplete="off"
                        inputMode="decimal"
                        value={extra.fat}
                        onChange={(e) => setExtra({ ...extra, fat: e.target.value })}
                        placeholder="Ex.: 18,5"
                        className={field}
                      />
                    </label>
                    <label>
                      Objetivo
                      <input
                        autoComplete="off"
                        value={extra.goal}
                        maxLength={60}
                        onChange={(e) => setExtra({ ...extra, goal: e.target.value })}
                        placeholder="Ex.: academia"
                        className={field}
                      />
                    </label>
                    <label>
                      Observação
                      <input
                        autoComplete="off"
                        value={extra.notes}
                        maxLength={280}
                        onChange={(e) => setExtra({ ...extra, notes: e.target.value })}
                        placeholder="Ex.: medido após o treino"
                        className={field}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <>
                  <p className="nv-bm-how">
                    <Ruler size={16} aria-hidden="true" /> {sel.how}
                  </p>
                  <div className="nv-bm-read">
                    <input
                      className="nv-bm-num"
                      autoComplete="off"
                      inputMode="decimal"
                      aria-label={`${sel.label} em centímetros`}
                      value={form[selected]}
                      placeholder={nf(start)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          [selected]: e.target.value.replace(/[^\d.,]/g, "").slice(0, 5),
                        })
                      }
                      onKeyDown={(e) => e.key === "Enter" && go(1)}
                    />
                    <span>cm</span>
                    <p>
                      {values[selected] !== null
                        ? `Última: ${nf(values[selected]!)} cm`
                        : "Primeira vez"}
                      {typed !== null &&
                        values[selected] !== null &&
                        typed !== values[selected] && <b>{signed(typed - values[selected]!)} cm</b>}
                    </p>
                  </div>
                  <TapeRuler
                    label={`Fita: ${sel.label}`}
                    min={sel.min}
                    max={sel.max}
                    set={typed !== null}
                    value={typed !== null ? Math.max(sel.min, Math.min(sel.max, typed)) : start}
                    onChange={(v) => setForm({ ...form, [selected]: String(v).replace(".", ",") })}
                  />
                  <p className="nv-bm-hint">
                    Arraste a fita ou digite o número. Todas as medidas são opcionais.
                  </p>
                </>
              )}
              {error && (
                <p role="alert" className="nv-bm-error">
                  {error}
                </p>
              )}
              <footer>
                <button type="button" disabled={!review && step === 0} onClick={() => go(-1)}>
                  <ArrowLeft size={16} aria-hidden="true" /> Voltar
                </button>
                {!review && done > 0 && step < steps!.length - 1 && (
                  <button type="button" onClick={() => setReview(true)}>
                    Revisar ({done})
                  </button>
                )}
                {review ? (
                  <button
                    type="button"
                    data-main=""
                    disabled={busy || !done}
                    onClick={() => void save()}
                  >
                    <Save size={16} aria-hidden="true" />
                    {busy ? "Salvando…" : editing ? "Salvar alterações" : "Salvar medidas"}
                  </button>
                ) : (
                  <button type="button" data-main="" onClick={() => go(1)}>
                    {form[selected].trim()
                      ? step === steps!.length - 1
                        ? "Revisar"
                        : "Próxima"
                      : "Pular"}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                )}
              </footer>
            </div>
          ) : (
            <div className="nv-bm-panel">
              <header>
                <div>
                  <h2>{sel.label}</h2>
                  <p className="nv-bm-now">
                    {selLast !== null ? (
                      <>
                        <strong>{nf(selLast)}</strong> cm
                      </>
                    ) : (
                      "Sem medida ainda"
                    )}
                  </p>
                </div>
                <button type="button" data-main="" onClick={() => openNew()}>
                  <Ruler size={16} aria-hidden="true" />
                  {list.length ? "Medir agora" : "Começar a medir"}
                </button>
              </header>
              {selLast !== null && (
                <dl className="nv-bm-delta">
                  <div>
                    <dt>Desde a anterior</dt>
                    <dd>
                      {selPrev !== null ? `${signed(selLast - selPrev)} cm` : "primeiro registro"}
                    </dd>
                  </div>
                  <div>
                    <dt>Desde o início</dt>
                    <dd data-good={good}>
                      {delta !== null ? `${signed(delta)} cm` : "primeiro registro"}
                    </dd>
                  </div>
                </dl>
              )}
              {series.length >= 2 ? (
                <div className="nv-bm-chart">
                  <EvoChart
                    height={132}
                    yAuto
                    ariaLabel={`Evolução de ${sel.label}`}
                    xMin={series[0].x - 86_400_000}
                    xMax={series.at(-1)!.x + 86_400_000}
                    xTicks={series
                      .filter(
                        (_, i) =>
                          series.length <= 6 ||
                          i % Math.ceil(series.length / 6) === 0 ||
                          i === series.length - 1,
                      )
                      .map((p) => ({
                        x: p.x,
                        label: br(new Date(p.x).toISOString().slice(0, 10)).slice(0, 5),
                      }))}
                    formatX={(x) => br(new Date(x).toISOString().slice(0, 10))}
                    formatY={(v) => `${nf(v, Number.isInteger(v) ? 0 : 1)} cm`}
                    series={[
                      {
                        id: "m",
                        label: sel.label,
                        color: "#14b8a6",
                        area: true,
                        dots: true,
                        live: true,
                        points: series,
                      },
                    ]}
                  />
                </div>
              ) : (
                <p className="nv-bm-how">
                  <Ruler size={16} aria-hidden="true" /> {sel.how}
                </p>
              )}
              <ul className="nv-bm-list" aria-label="Escolha a medida">
                {MEASURES.map((m) => {
                  const v = values[m.key];
                  const was = first?.[m.key];
                  const d = v !== null && was != null && list.length > 1 ? v - Number(was) : null;
                  return (
                    <li key={m.key}>
                      <button
                        type="button"
                        aria-pressed={selected === m.key}
                        onClick={() => (v === null ? openNew([m.key]) : setSelected(m.key))}
                      >
                        <span>{m.label}</span>
                        {v !== null ? <b>{nf(v)}</b> : <b data-none="">medir</b>}
                        {d !== null && d !== 0 && (
                          <small data-good={goodFor(m.lowerIsBetter, d)}>{signed(d)}</small>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {failed ? (
                <p role="alert" className="nv-bm-error">
                  Não foi possível ler as suas medidas.{" "}
                  <button type="button" onClick={() => setReload((n) => n + 1)}>
                    Tentar de novo
                  </button>
                </p>
              ) : notice ? (
                <p role="status" className="nv-bm-ok">
                  <Check size={15} aria-hidden="true" /> {notice}
                </p>
              ) : !list.length && rows ? (
                <p className="nv-bm-hint">
                  O corpo ao lado é uma estimativa pelo seu peso e altura. Ao medir, ele passa a ter
                  as suas proporções.
                </p>
              ) : null}
            </div>
          )}
        </div>
      </Pane>

      {!formOpen && (
        <Pane tab="Medidas">
          <div className="nv-bm-facts" data-fit-list="">
            <Gauge
              title="Cintura / quadril"
              value={whr?.value ?? null}
              text={whr ? nf(whr.value, 2) : ""}
              min={0.65}
              max={1.15}
              limit={whr?.limit ?? 0.9}
              note={
                whr
                  ? whr.risk
                    ? `Acima de ${nf(whr.limit, 2)}: atenção`
                    : `Até ${nf(whr.limit, 2)}: adequado`
                  : ""
              }
              bad={whr?.risk}
              ask="Medir cintura e quadril"
              onAsk={() => openNew(["waist", "hip"])}
            />
            <Gauge
              title="Cintura / altura"
              value={whtr?.value ?? null}
              text={whtr ? nf(whtr.value, 2) : ""}
              min={0.35}
              max={0.7}
              limit={0.5}
              note={whtr ? (whtr.risk ? "Acima de 0,50: atenção" : "Até 0,50: adequado") : ""}
              bad={whtr?.risk}
              ask={heightCm ? "Medir a cintura" : "Falta a altura no perfil"}
              onAsk={heightCm ? () => openNew(["waist"]) : undefined}
            />
            <Gauge
              title="Gordura corporal"
              value={fat}
              text={fat !== null ? `${nf(fat)}%` : ""}
              min={3}
              max={45}
              limit={band?.limit ?? 25}
              note={
                band
                  ? `${band.label}, ${fatInformed !== null ? "informada por você" : "estimada pela fita"}`
                  : ""
              }
              bad={band?.high}
              ask={
                sex === "female" ? "Medir pescoço, cintura e quadril" : "Medir pescoço e cintura"
              }
              onAsk={() => openNew(sex === "female" ? ["neck", "waist", "hip"] : ["neck", "waist"])}
            />
            <div className="nv-bm-fact">
              <h3>Tronco desde o início</h3>
              {trunkGain !== null ? (
                <>
                  <strong data-bad={trunkGain > 0 || undefined}>{signed(trunkGain)} cm</strong>
                  <small>Soma de cintura, abdômen e quadril</small>
                </>
              ) : (
                <small>Aparece a partir do segundo registro</small>
              )}
            </div>
          </div>
        </Pane>
      )}

      <Pane tab="Histórico">
        <History
          list={list}
          loading={!rows}
          selected={selected}
          onSelect={setSelected}
          sex={sex}
          weightKg={weightKg}
          heightCm={heightCm}
          onMeasure={() => openNew()}
          onEdit={openEdit}
          onRemove={(r) => void remove(r)}
          onShow={(i) => {
            setSteps(null);
            setWhen(i);
            toStage();
          }}
        />
      </Pane>
      <p className="nv-bm-foot">
        <Info size={14} aria-hidden="true" /> Referências da OMS e do método da Marinha dos EUA. São
        estimativas e não substituem a avaliação de um profissional.
      </p>
    </section>
  );
}

/** Indicador com a faixa de referência; sem dados, leva direto às medidas que faltam. */
function Gauge(p: {
  title: string;
  value: number | null;
  text: string;
  min: number;
  max: number;
  limit: number;
  note: string;
  bad?: boolean;
  ask: string;
  onAsk?: () => void;
}) {
  const pos = (v: number) => Math.max(2, Math.min(98, ((v - p.min) / (p.max - p.min)) * 100));
  if (p.value === null)
    return (
      <div className="nv-bm-fact">
        <h3>{p.title}</h3>
        {p.onAsk ? (
          <button type="button" onClick={p.onAsk}>
            {p.ask} <ArrowRight size={14} aria-hidden="true" />
          </button>
        ) : (
          <small>{p.ask}</small>
        )}
      </div>
    );
  return (
    <div className="nv-bm-fact">
      <h3>{p.title}</h3>
      <strong data-bad={p.bad || undefined}>{p.text}</strong>
      <div className="nv-bm-bar" style={{ "--limit": `${pos(p.limit)}%` } as React.CSSProperties}>
        <i style={{ left: `${pos(p.value)}%` }} data-bad={p.bad || undefined} />
      </div>
      <small>{p.note}</small>
    </div>
  );
}

/** Antes e depois com dois corpos, a diferença de cada medida e a lista de registros. */
function History({
  list,
  loading,
  selected,
  onSelect,
  sex,
  weightKg,
  heightCm,
  onMeasure,
  onEdit,
  onRemove,
  onShow,
}: {
  list: Row[];
  loading: boolean;
  selected: MeasureKey;
  onSelect: (k: MeasureKey) => void;
  sex: string | null;
  weightKg: number | null;
  heightCm: number | null;
  onMeasure: () => void;
  onEdit: (r: Row) => void;
  onRemove: (r: Row) => void;
  onShow: (i: number) => void;
}) {
  const [pair, setPair] = useState<[string | null, string | null]>([null, null]);
  const spot = (i: 0 | 1) => {
    const n = list.findIndex((r) => r.id === pair[i]);
    return n >= 0 ? n : i ? list.length - 1 : 0;
  };
  const sizes = useMemo(() => list.map((_, i) => sizesOf(list.slice(0, i + 1))), [list]);
  if (loading) return <div className="h-40 animate-pulse rounded-2xl bg-muted" />;
  if (!list.length)
    return (
      <div className="nv-bm-none">
        <Ruler size={30} aria-hidden="true" />
        <p>Suas medições aparecem aqui, com a comparação entre duas datas.</p>
        <button type="button" onClick={onMeasure}>
          Começar a medir
        </button>
      </div>
    );
  const a = spot(0);
  const b = spot(1);
  const diffs = MEASURES.flatMap((m) => {
    const x = sizes[a][m.key];
    const y = sizes[b][m.key];
    return x != null && y != null ? [{ m, x, y, d: Math.round((y - x) * 10) / 10 }] : [];
  });
  const top = Math.max(1, ...diffs.map((d) => Math.abs(d.d)));
  return (
    <div className="nv-bm-hist" data-fit-list="">
      {list.length > 1 && (
        <section aria-label="Comparação entre duas datas">
          <div className="nv-bm-pair">
            {([a, b] as const).map((n, i) => (
              <div key={i}>
                <label>
                  {i ? "Depois" : "Antes"}
                  <select
                    value={list[n].id}
                    onChange={(e) =>
                      setPair(i ? [pair[0], e.target.value] : [e.target.value, pair[1]])
                    }
                  >
                    {list.map((r) => (
                      <option key={r.id} value={r.id}>
                        {br(r.measured_on)}
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  {meta(selected).label}
                  <b>
                    {sizes[n][selected] != null ? `${nf(sizes[n][selected]!)} cm` : "sem medida"}
                  </b>
                </p>
                <BodyFigure
                  label={i ? "Corpo depois" : "Corpo antes"}
                  sex={sex}
                  sizes={sizes[n]}
                  weightKg={weightKg}
                  heightCm={heightCm}
                  selected={selected}
                  onSelect={onSelect}
                  dots={false}
                  tag={false}
                />
              </div>
            ))}
          </div>
          <ul className="nv-bm-diff">
            {diffs.map(({ m, x, y, d }) => (
              <li key={m.key}>
                <button
                  type="button"
                  aria-pressed={selected === m.key}
                  onClick={() => onSelect(m.key)}
                  title={`${nf(x)} cm para ${nf(y)} cm`}
                >
                  <span>{m.label}</span>
                  <i aria-hidden="true">
                    <em
                      data-good={goodFor(m.lowerIsBetter, d)}
                      style={
                        {
                          width: `${(Math.abs(d) / top) * 50}%`,
                          [d < 0 ? "right" : "left"]: "50%",
                        } as React.CSSProperties
                      }
                    />
                  </i>
                  <b>{d === 0 ? "igual" : `${signed(d)} cm`}</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="nv-bm-rows" aria-label="Registros">
        {list
          .map((r, i) => ({ r, i }))
          .reverse()
          .map(({ r, i }) => (
            <li key={r.id}>
              <button type="button" onClick={() => onShow(i)}>
                <strong>
                  {br(r.measured_on)}
                  {r.goal_label && <em>{r.goal_label}</em>}
                </strong>
                <small>
                  {MEASURES.filter((m) => r[m.key] != null)
                    .map((m) => `${m.label} ${nf(Number(r[m.key]))}`)
                    .join(" · ")}
                  {r.body_fat_pct != null ? ` · gordura ${nf(Number(r.body_fat_pct))}%` : ""}
                </small>
                {r.notes && <small>{r.notes}</small>}
                <span>
                  <Eye size={14} aria-hidden="true" /> Ver no corpo
                </span>
              </button>
              <button
                type="button"
                onClick={() => onEdit(r)}
                aria-label={`Editar medidas de ${br(r.measured_on)}`}
              >
                <Pencil size={16} />
              </button>
              <button
                type="button"
                data-del=""
                onClick={() => onRemove(r)}
                aria-label={`Excluir medidas de ${br(r.measured_on)}`}
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
      </ul>
    </div>
  );
}
