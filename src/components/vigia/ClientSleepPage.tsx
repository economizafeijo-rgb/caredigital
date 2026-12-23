import { Pane } from "./WindowDeck";
import { InsightCard } from "./InsightCard";
import { PillTabs } from "./PillTabs";
import { ensureUnlocked } from "@/lib/record-lock";
import { useEffect, useMemo, useRef, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";
import {
  AlarmClock,
  BedDouble,
  Bluetooth,
  BluetoothOff,
  HeartPulse,
  Lightbulb,
  Check,
  Moon,
  MoonStar,
  Save,
  X,
  Sparkles,
  Star,
  Sunrise,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DayDetailDialog } from "./DayDetailDialog";
import { AreaMonthReport } from "./AreaMonthReport";
import { NextUpClock } from "./NextUpClock";
import { SleepInsightsPanel } from "./SleepInsightsPanel";
import { Retractable } from "./Retractable";
import {
  SleepWakePanel,
  WakeFeelingCards,
  withFeeling,
  type WakeFeeling,
} from "./SleepWakeFeeling";
import { acreDateKey } from "@/lib/acre-time";
import { useDialog } from "@/lib/dialog";
import { clientSectionTheme } from "@/lib/client-section-theme";
import { classifySleep, planBedtime, sleepBand } from "@/lib/sleep-insights";
import {
  awakeMinutes,
  dayTotals,
  stripAwake,
  withAwake,
  type SegmentKind,
  type SleepSegment,
} from "@/lib/sleep-segments";
import { SleepTimeline, SLEEP_COLORS, type TimelineDay } from "./SleepTimeline";
import { NapPanel, SegmentDialog, useSleepSegments } from "./SleepSegments";

export type SleepLog = {
  id: string;
  sleep_date: string;
  bed_at: string;
  wake_at: string;
  quality: number;
  awakenings: number;
  avg_hr: number | null;
  min_hr: number | null;
  source: string;
  notes: string | null;
};
const GOAL_HOURS = 8;
const tz = "America/Rio_Branco";
/** Horas de sono: da cama até acordar, menos o tempo acordado durante a noite. */
const hours = (log: Pick<SleepLog, "bed_at" | "wake_at"> & { notes?: string | null }) =>
  Math.max(
    0,
    (Date.parse(log.wake_at) - Date.parse(log.bed_at)) / 3_600_000 - awakeMinutes(log.notes) / 60,
  );
const hm = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
const clock = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );
const short = (key: string) => key.slice(8, 10) + "/" + key.slice(5, 7);
const pad2 = (n: number) => String(n).padStart(2, "0");
const shiftClock = (value: string, delta: number) => {
  const [h, m] = (value || "00:00").split(":").map(Number);
  const t = (((h * 60 + m + delta) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`;
};
const dayBefore = (key: string) =>
  new Date(Date.parse(key + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);

/** Horário com botões de ±15 min, atalhos e o seletor nativo: rápido de ajustar no celular. */
function TimeControl({
  label,
  value,
  presets,
  onChange,
}: {
  label: string;
  value: string;
  presets: string[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-stretch gap-1">
        <button
          type="button"
          aria-label={`${label}: 15 minutos a menos`}
          onClick={() => onChange(shiftClock(value, -15))}
          className="grid h-12 w-11 shrink-0 place-items-center border border-border text-lg font-bold hover:bg-muted active:scale-95"
        >
          −
        </button>
        <input
          autoComplete="off"
          type="time"
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 min-w-0 flex-1 border border-border bg-surface text-center font-display text-xl font-extrabold tabular-nums text-foreground"
        />
        <button
          type="button"
          aria-label={`${label}: 15 minutos a mais`}
          onClick={() => onChange(shiftClock(value, 15))}
          className="grid h-12 w-11 shrink-0 place-items-center border border-border text-lg font-bold hover:bg-muted active:scale-95"
        >
          +
        </button>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {presets.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={value === t}
            onClick={() => onChange(t)}
            className={`h-8 min-w-[3.1rem] border px-2 text-xs font-bold tabular-nums transition active:scale-95 ${value === t ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200" : "border-border text-muted-foreground hover:bg-muted"}`}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Barra com as faixas da idade: não recomendado, pode ser adequado e recomendado. */
function SleepGauge({ hours, age }: { hours: number; age: number | null }) {
  const b = sleepBand(age);
  const max = Math.max(14, b.mayHigh + 2);
  const at = (h: number) => `${(Math.min(max, Math.max(0, h)) / max) * 100}%`;
  const seg = (a: number, z: number, c: string) => (
    <i
      key={a}
      className="absolute inset-y-0"
      style={{ left: at(a), width: `calc(${at(z)} - ${at(a)})`, background: c }}
    />
  );
  return (
    <div className="relative mt-2" aria-hidden="true">
      <div className="relative h-2.5 overflow-hidden rounded-full bg-rose-500/70">
        {seg(b.mayLow, b.rec[0], "#f59e0b")}
        {seg(b.rec[0], b.rec[1], "#10b981")}
        {seg(b.rec[1], b.mayHigh, "#f59e0b")}
      </div>
      <div className="relative mt-0.5 h-3 text-[9px] font-semibold text-muted-foreground">
        <span className="absolute -translate-x-1/2" style={{ left: at(b.rec[0]) }}>
          {b.rec[0]}h
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: at(b.rec[1]) }}>
          {b.rec[1]}h
        </span>
      </div>
      {hours > 0 && (
        <div className="pointer-events-none absolute inset-x-0 -top-[3px] h-4">
          <i
            className="absolute top-0 h-4 w-1 -translate-x-1/2 bg-foreground ring-2 ring-background transition-[left] duration-300"
            style={{ left: at(hours) }}
          />
        </div>
      )}
    </div>
  );
}

/** Nota de 0 a 100: duração frente à meta (60), qualidade percebida (30) e despertares (10). */
export function sleepScore(
  log: Pick<SleepLog, "bed_at" | "wake_at" | "quality" | "awakenings"> & { notes?: string | null },
  goal = GOAL_HOURS,
): number {
  const h = hours(log);
  const duration = Math.min(1, h / goal) * 60 - Math.max(0, h - goal - 1.5) * 6;
  return Math.max(
    0,
    Math.min(100, Math.round(duration + log.quality * 6 + Math.max(0, 10 - log.awakenings * 3))),
  );
}
export const scoreLabel = (score: number) =>
  score >= 85 ? "Excelente" : score >= 70 ? "Bom" : score >= 50 ? "Regular" : "Precisa de atenção";
const scoreColor = (score: number) =>
  score >= 85 ? "#10b981" : score >= 70 ? "#6366f1" : score >= 50 ? "#f59e0b" : "#ef4444";

/** Desvio médio (em minutos) do horário de dormir em relação à média: quanto menor, mais regular. */
export function bedtimeRegularity(logs: Pick<SleepLog, "bed_at">[]): number | null {
  if (logs.length < 3) return null;
  const mins = logs.map((log) => {
    const d = new Date(Date.parse(log.bed_at) - 5 * 3_600_000);
    let m = d.getUTCHours() * 60 + d.getUTCMinutes();
    if (m < 12 * 60) m += 24 * 60;
    return m;
  });
  const avg = mins.reduce((a, b) => a + b, 0) / mins.length;
  return Math.round(mins.reduce((a, b) => a + Math.abs(b - avg), 0) / mins.length);
}

/** Leitura do padrão Bluetooth "Heart Rate Measurement": 8 ou 16 bits conforme o primeiro bit. */
export function parseHeartRate(view: DataView): number {
  return view.getUint8(0) & 1 ? view.getUint16(1, true) : view.getUint8(1);
}

const localKey = (id: string) => `nextvita-sleep-${id}`;
const readLocal = (id: string): SleepLog[] => {
  try {
    return JSON.parse(localStorage.getItem(localKey(id)) ?? "[]");
  } catch {
    return [];
  }
};
const toLocalInput = (date: Date) =>
  new Date(date.getTime() - 5 * 3_600_000).toISOString().slice(0, 16);
const fromLocalInput = (value: string) => new Date(value + ":00-05:00");

function ScoreRing({ score }: { score: number | null }) {
  const r = 70,
    c = 2 * Math.PI * r,
    color = scoreColor(score ?? 0);
  return (
    <div className="relative size-[84px] shrink-0">
      <svg viewBox="0 0 176 176" className="size-full -rotate-90">
        <circle cx="88" cy="88" r={r} fill="none" strokeWidth="10" className="stroke-white/15" />
        <circle
          cx="88"
          cy="88"
          r={r}
          fill="none"
          strokeWidth="10"
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (score ?? 0) / 100)}
          style={{
            transition: "stroke-dashoffset 1s ease",
            filter: `drop-shadow(0 0 8px ${color})`,
          }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <strong className="block text-2xl font-extrabold tabular-nums leading-none">
            {score ?? <BedDouble size={26} className="mx-auto" aria-hidden="true" />}
          </strong>
          <span className="text-[9px] font-semibold text-white/70">
            {score === null ? "Sem nota" : scoreLabel(score)}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Régua da noite (18h → 12h): mostra quando deitou e acordou frente à janela ideal 22h–06h. */
function NightBar({ log, segs = [] }: { log: SleepLog; segs?: SleepSegment[] }) {
  const minutesFrom18 = (iso: string) => {
    const d = new Date(Date.parse(iso) - 5 * 3_600_000);
    let m = d.getUTCHours() * 60 + d.getUTCMinutes() - 18 * 60;
    if (m < 0) m += 24 * 60;
    return m;
  };
  const span = 18 * 60,
    pos = (m: number) => Math.min(100, Math.max(0, (m / span) * 100));
  const a = pos(minutesFrom18(log.bed_at)),
    b = pos(minutesFrom18(log.wake_at));
  return (
    <div className="mt-1" aria-label={`Dormiu ${clock(log.bed_at)}, acordou ${clock(log.wake_at)}`}>
      <div className="group relative h-5 rounded-full bg-white/10 transition-colors hover:bg-white/15">
        <span
          aria-hidden="true"
          className="absolute inset-y-0 rounded-xl border border-dashed border-white/25"
          style={{ left: `${pos(4 * 60)}%`, width: `${pos(12 * 60) - pos(4 * 60)}%` }}
        />
        {segs.map((x) => {
          const sa = pos(minutesFrom18(x.start_at)),
            sb = pos(minutesFrom18(x.end_at));
          return sb > sa ? (
            <span
              key={x.id}
              title={`${x.kind === "back" ? "Voltou a dormir" : "Cochilo"} ${clock(x.start_at)}–${clock(x.end_at)}`}
              className="absolute inset-y-1 rounded-md"
              style={{
                left: `${sa}%`,
                width: `${Math.max(1.5, sb - sa)}%`,
                background: SLEEP_COLORS[x.kind],
              }}
            />
          ) : null;
        })}
        <span
          className="nv-progress absolute inset-y-1 rounded-lg bg-gradient-to-r from-indigo-400 via-violet-400 to-amber-300 shadow-[0_0_18px_rgba(167,139,250,.55)]"
          style={{ left: `${a}%`, width: `${Math.max(2, b - a)}%` }}
        />
        <span
          className="absolute top-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-indigo-950 text-indigo-200 ring-2 ring-indigo-300"
          style={{ left: `${a}%` }}
        >
          <Moon size={13} />
        </span>
        <span
          className="absolute top-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-amber-300 text-amber-900 ring-2 ring-amber-100"
          style={{ left: `${b}%` }}
        >
          <Sunrise size={13} />
        </span>
      </div>
      <div className="mt-1 flex justify-between text-[10px] font-semibold text-white/55">
        {["18h", "21h", "00h", "03h", "06h", "09h", "12h"].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
    </div>
  );
}

export function ClientSleepPage({ patientId, ownerId }: { patientId: string; ownerId: string }) {
  const dialog = useDialog();
  const [logs, setLogs] = useState<SleepLog[]>([]);
  const [remote, setRemote] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [range, setRange] = useState<7 | 14 | 30>(14);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const yesterdayNight = () => {
    const d = new Date();
    d.setHours(d.getHours() - 8);
    return d;
  };
  const defaultNight = () => {
    const today = acreDateKey();
    const prev = new Date(Date.parse(today + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);
    const nowLocal = toLocalInput(new Date());
    const wakeAt = nowLocal.slice(11, 16) < "07:00" ? nowLocal : `${today}T07:00`;
    return { bed: `${prev}T23:00`, wake: wakeAt };
  };
  void yesterdayNight;
  const [bed, setBed] = useState(() => defaultNight().bed);
  const [wake, setWake] = useState(() => defaultNight().wake);
  const [quality, setQuality] = useState(4);
  const [awakenings, setAwakenings] = useState(0);
  const [awakeMin, setAwakeMin] = useState(0);
  const [notes, setNotes] = useState("");
  const [feeling, setFeeling] = useState<WakeFeeling | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [age, setAge] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    void (supabase as any)
      .from("care_patients")
      .select("birth_date")
      .eq("id", patientId)
      .maybeSingle()
      .then(
        (r: any) => {
          const b = r?.data?.birth_date;
          if (active && b) setAge(Math.floor((Date.now() - Date.parse(b)) / (365.25 * 86_400_000)));
        },
        () => undefined,
      );
    return () => {
      active = false;
    };
  }, [patientId]);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  function openForm() {
    setSaved(null);
    setMessage(null);
    setFormOpen(true);
  }
  // Botão "Registrar noite" do cabeçalho abre este formulário.
  useEffect(() => {
    const open = () => openForm();
    window.addEventListener("nv-sleep-register", open);
    return () => window.removeEventListener("nv-sleep-register", open);
  }, []);
  /** Dia em que acordou + hora de dormir + hora de acordar; se dormiu "depois" da hora de acordar, foi na véspera. */
  function setTimes(day: string, bedTime: string, wakeTime: string) {
    if (!day || !bedTime || !wakeTime) return;
    const bt = bedTime.slice(0, 5),
      wt = wakeTime.slice(0, 5);
    const prev = new Date(Date.parse(day + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);
    setWake(`${day}T${wt}`);
    setBed(`${bt > wt ? prev : day}T${bt}`);
  }
  // sensor ao vivo
  const [bpm, setBpm] = useState<number | null>(null);
  const [samples, setSamples] = useState<{ t: number; bpm: number }[]>([]);
  const [deviceName, setDeviceName] = useState("");
  const [session, setSession] = useState<{
    start: number;
    sum: number;
    count: number;
    min: number;
  } | null>(null);
  const [sensorHr, setSensorHr] = useState<{ avg: number; min: number } | null>(null);
  const deviceRef = useRef<any>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const db = supabase as any;
  const seg = useSleepSegments(patientId, ownerId);
  const [segDialog, setSegDialog] = useState<{ kind: SegmentKind | null } | null>(null);
  const [piece, setPiece] = useState<string | null>(null);
  /** Noite + volta a dormir (soma na noite) + cochilos (somam no total de 24 h). */
  const totalsOf = (day: string, log?: SleepLog) => dayTotals(log, seg.segments, day);
  const nightH = (log: SleepLog) => totalsOf(log.sleep_date, log).night;
  /** Nota considera o sono retomado como parte da noite e cada retomada como um despertar. */
  const scoreOf = (log: SleepLog) => {
    const t = totalsOf(log.sleep_date, log);
    if (!t.backCount) return sleepScore(log);
    return sleepScore({
      ...log,
      notes: stripAwake(log.notes), // t.night já desconta o tempo acordado
      wake_at: new Date(Date.parse(log.bed_at) + t.night * 3_600_000).toISOString(),
      awakenings: log.awakenings + t.backCount,
    });
  };
  async function removeSegment(s: SleepSegment) {
    if (!(await ensureUnlocked(s.sleep_date, dialog.prompt, dialog.notify))) return;
    if (
      !(await dialog.confirm(
        s.kind === "back" ? "Excluir volta a dormir?" : "Excluir cochilo?",
        `O registro de ${short(s.sleep_date)}, das ${clock(s.start_at)} às ${clock(s.end_at)}, será removido definitivamente.`,
        true,
      ))
    )
      return;
    await seg.remove(s);
  }
  const bluetooth = typeof navigator !== "undefined" && "bluetooth" in navigator;

  useEffect(() => {
    let active = true;
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
    void db
      .from("care_sleep_logs")
      .select("id,sleep_date,bed_at,wake_at,quality,awakenings,avg_hr,min_hr,source,notes")
      .eq("patient_id", patientId)
      .eq("owner_id", ownerId)
      .gte("sleep_date", since)
      .order("sleep_date")
      .then((r: any) => {
        if (!active) return;
        if (r.error) {
          setRemote(false);
          setLogs(readLocal(patientId));
        } else {
          setRemote(true);
          setLogs(r.data ?? []);
        }
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [patientId, ownerId, reload]);
  useEffect(
    () => () => {
      try {
        deviceRef.current?.gatt?.disconnect();
      } catch {
        /* já desconectado */
      }
    },
    [],
  );

  async function connect() {
    setMessage(null);
    try {
      const device = await (navigator as any).bluetooth.requestDevice({
        filters: [{ services: ["heart_rate"] }],
      });
      deviceRef.current = device;
      device.addEventListener("gattserverdisconnected", () => {
        setBpm(null);
        setDeviceName("");
      });
      const server = await device.gatt.connect();
      const characteristic = await (
        await server.getPrimaryService("heart_rate")
      ).getCharacteristic("heart_rate_measurement");
      characteristic.addEventListener("characteristicvaluechanged", (event: any) => {
        const value = parseHeartRate(event.target.value);
        if (value < 25 || value > 220) return;
        setBpm(value);
        setSamples((current) => [...current.slice(-119), { t: Date.now(), bpm: value }]);
        if (sessionRef.current)
          setSession(
            (s) =>
              s && { ...s, sum: s.sum + value, count: s.count + 1, min: Math.min(s.min, value) },
          );
      });
      await characteristic.startNotifications();
      setDeviceName(device.name || "Sensor cardíaco");
    } catch (failure) {
      if ((failure as Error)?.name !== "NotFoundError")
        setMessage({
          ok: false,
          text: "Não foi possível conectar ao sensor. Verifique se o Bluetooth está ligado e se o aparelho transmite frequência cardíaca.",
        });
    }
  }
  function disconnect() {
    try {
      deviceRef.current?.gatt?.disconnect();
    } catch {
      /* ok */
    }
    setBpm(null);
    setDeviceName("");
  }
  function startNight() {
    setSession({ start: Date.now(), sum: 0, count: 0, min: 999 });
    setSensorHr(null);
    setMessage({
      ok: true,
      text: "Monitoramento da noite iniciado. Mantenha esta tela aberta e o aparelho carregando.",
    });
  }
  function endNight() {
    if (!session) return;
    setBed(toLocalInput(new Date(session.start)));
    setWake(toLocalInput(new Date()));
    if (session.count > 0)
      setSensorHr({ avg: Math.round(session.sum / session.count), min: session.min });
    setSession(null);
    setMessage({
      ok: true,
      text: "Noite encerrada. Confira os horários, avalie a qualidade e salve o registro.",
    });
    setSaved(null);
    setFormOpen(true);
  }

  const draftHours = (() => {
    const h = (fromLocalInput(wake).getTime() - fromLocalInput(bed).getTime()) / 3_600_000;
    return Number.isFinite(h) ? h : 0;
  })();
  async function save() {
    const bedAt = fromLocalInput(bed),
      wakeAt = fromLocalInput(wake);
    const inBed = (wakeAt.getTime() - bedAt.getTime()) / 3_600_000;
    const h = inBed - awakeMin / 60;
    if (awakeMin < 0 || awakeMin / 60 >= inBed)
      return setMessage({
        ok: false,
        text: "O tempo acordado precisa ser menor que o tempo na cama.",
      });
    if (!(h > 0.5 && h <= 20))
      return setMessage({
        ok: false,
        text: "Confira os horários: o sono precisa ter entre 30 minutos e 20 horas.",
      });
    if (wakeAt.getTime() > Date.now() + 60_000)
      return setMessage({ ok: false, text: "O horário de acordar não pode estar no futuro." });
    if (
      !(await dialog.confirm(
        "Confirmar registro de sono?",
        `Registrar ${hm(h)} de sono: dormiu às ${clock(bedAt.toISOString())} e acordou às ${clock(wakeAt.toISOString())}?`,
        false,
        "Confirmar registro",
      ))
    )
      return;
    setSaving(true);
    const row = {
      sleep_date: acreDateKey(wakeAt),
      bed_at: bedAt.toISOString(),
      wake_at: wakeAt.toISOString(),
      quality,
      awakenings,
      avg_hr: sensorHr?.avg ?? null,
      min_hr: sensorHr?.min ?? null,
      source: sensorHr ? "sensor" : "manual",
      notes: withAwake(withFeeling(feeling, notes), awakeMin),
    };
    if (remote) {
      const r = await db
        .from("care_sleep_logs")
        .upsert(
          { ...row, patient_id: patientId, owner_id: ownerId },
          { onConflict: "patient_id,sleep_date" },
        );
      if (r.error) {
        setSaving(false);
        return setMessage({
          ok: false,
          text: `Não foi possível salvar o registro de sono (${r.error.message}). Tente de novo.`,
        });
      }
    } else {
      const list = [
        ...logs.filter((l) => l.sleep_date !== row.sleep_date),
        { ...row, id: crypto.randomUUID() },
      ].sort((a, b) => a.sleep_date.localeCompare(b.sleep_date));
      try {
        localStorage.setItem(localKey(patientId), JSON.stringify(list));
      } catch {
        /* indisponível */
      }
    }
    setSaving(false);
    setMessage({ ok: true, text: `Sono de ${hm(h)} registrado. Nota ${sleepScore(row)}.` });
    setSaved(
      `${hm(h)} de sono, de ${clock(bedAt.toISOString())} às ${clock(wakeAt.toISOString())}. Nota do sono: ${sleepScore(row)}.`,
    );
    setAwakenings(0);
    setSensorHr(null);
    setNotes("");
    setAwakeMin(0);
    setFeeling(null);
    setReload((v) => v + 1);
  }
  async function remove(log: SleepLog) {
    if (!(await ensureUnlocked(log.sleep_date, dialog.prompt, dialog.notify))) return;
    if (
      !(await dialog.confirm(
        "Excluir registro de sono?",
        `O registro de ${short(log.sleep_date)} será removido definitivamente.`,
        true,
      ))
    )
      return;
    if (remote) await db.from("care_sleep_logs").delete().eq("id", log.id);
    else
      try {
        localStorage.setItem(
          localKey(patientId),
          JSON.stringify(logs.filter((l) => l.id !== log.id)),
        );
      } catch {
        /* ok */
      }
    setSelected(null);
    setReload((v) => v + 1);
  }

  const windowLogs = useMemo(() => {
    const since = acreDateKey(new Date(Date.now() - (range - 1) * 86_400_000));
    return logs.filter((l) => l.sleep_date >= since);
  }, [logs, range]);
  const chart = useMemo<TimelineDay[]>(() => {
    const byDay = new Map(windowLogs.map((l) => [l.sleep_date, l]));
    const end = Date.parse(acreDateKey() + "T12:00:00Z");
    // Só a partir do primeiro registro: não mostra dias anteriores, que nunca foram registrados.
    const first = [logs[0]?.sleep_date, ...seg.segments.map((x) => x.sleep_date)]
      .filter(Boolean)
      .sort()[0] as string | undefined;
    if (!first) return [];
    return Array.from({ length: range }, (_, i) => {
      const key = new Date(end - (range - 1 - i) * 86_400_000).toISOString().slice(0, 10);
      const log = byDay.get(key);
      const t = dayTotals(log, seg.segments, key);
      return {
        day: key,
        log,
        segs: seg.segments.filter((x) => x.sleep_date === key),
        night: t.night,
        total: t.total,
        score: log ? scoreOf(log) : null,
      };
    }).filter((d) => d.day >= first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowLogs, logs, range, seg.segments]);
  const last = logs.at(-1);
  const focus = (selected && logs.find((l) => l.sleep_date === selected)) || last;
  const avgHours = windowLogs.length
    ? windowLogs.reduce((s, l) => s + nightH(l), 0) / windowLogs.length
    : 0;
  const avgScore = windowLogs.length
    ? Math.round(windowLogs.reduce((s, l) => s + scoreOf(l), 0) / windowLogs.length)
    : 0;
  const regularity = bedtimeRegularity(windowLogs);
  const debt = chart
    .filter((d) => d.log)
    .reduce((s, d) => s + Math.max(0, GOAL_HOURS - d.total), 0);
  const focusTotals = focus ? totalsOf(focus.sleep_date, focus) : null;
  const backGap = (() => {
    if (!focus || !focusTotals?.backCount) return 0;
    const first = seg.segments
      .filter((x) => x.sleep_date === focus.sleep_date && x.kind === "back")
      .sort((x, y) => x.start_at.localeCompare(y.start_at))[0];
    return first
      ? Math.round((Date.parse(first.start_at) - Date.parse(focus.wake_at)) / 60_000)
      : 0;
  })();
  const tip = !focus
    ? "Registre sua primeira noite para receber orientações."
    : focusTotals &&
        focusTotals.napCount > 0 &&
        classifySleep(nightH(focus), age).key === "insuficiente" &&
        focusTotals.total >= GOAL_HOURS * 0.9
      ? `A noite ficou curta (${hm(focusTotals.night)}), mas com cochilo você somou ${hm(focusTotals.total)} no dia e a meta de horas foi cumprida. O cochilo compensa parte do cansaço, mas não substitui o sono noturno contínuo.`
      : backGap > 30
        ? `Sono em duas partes: você ficou ${backGap} min acordado no meio. As horas somam na noite, mas o sono interrompido descansa menos que o contínuo. Tente manter o horário de acordar fixo.`
        : classifySleep(nightH(focus), age).key === "insuficiente"
          ? `${classifySleep(nightH(focus), age).text} Tente deitar 30 minutos mais cedo hoje e evite telas na última hora.`
          : classifySleep(nightH(focus), age).key === "excessivo"
            ? classifySleep(nightH(focus), age).text
            : focus.awakenings >= 3
              ? "Muitos despertares. Reduza líquidos e cafeína à noite e mantenha o quarto escuro e fresco."
              : regularity !== null && regularity > 60
                ? "Seus horários de dormir variam bastante. Um horário fixo melhora a qualidade do sono."
                : "Bom padrão de sono. Mantenha o horário regular e a rotina de desaceleração.";
  // Horário de dormir recomendado: parte do horário habitual de ACORDAR (mediana das últimas noites),
  // volta a meta de horas + 15 min para pegar no sono e fica dentro da janela 21h–23h30.
  // Se a pessoa já costuma deitar mais cedo que isso, mantém o hábito. O lembrete toca 30 min antes.
  const sleepPlan = planBedtime(logs, GOAL_HOURS);
  const bedTarget = (() => {
    const base = Date.parse(acreDateKey() + "T00:00:00-05:00");
    let at = base + sleepPlan.bed * 60_000;
    if (Date.now() > at + 3 * 3_600_000) at += 86_400_000;
    return at;
  })();
  const wakeLabel = `${String(Math.floor(sleepPlan.wake / 60)).padStart(2, "0")}:${String(sleepPlan.wake % 60).padStart(2, "0")}`;
  const field = "mt-1 block h-9 w-full border border-border bg-surface px-2.5 text-xs";

  return (
    <div className="flex flex-col gap-2.5">
      {!remote && loaded && (
        <p
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm"
        >
          Modo local: seus registros de sono ficam neste navegador até a atualização do banco ser
          aplicada.
        </p>
      )}

      <div id="nv-sleep-form" data-register-target="Registrar noite">
        {message && !formOpen && (
          <p
            role="status"
            className={`px-3 py-2 text-sm font-medium ${message.ok ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-destructive/10 text-destructive"}`}
          >
            {message.text}
          </p>
        )}
      </div>
      <Pane tab="Hoje">
        <div className="grid items-stretch gap-2.5 xl:grid-cols-[19.5rem_minmax(0,1fr)]">
          <section
            className="nv-dark relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#120d3a] via-[#1e1b4b] to-[#3b1d6e] p-3.5 text-white shadow-card"
            aria-label="Resumo do sono"
          >
            <div
              aria-hidden="true"
              className="nv-stars pointer-events-none absolute inset-0 opacity-70"
              style={{
                backgroundImage:
                  "radial-gradient(1.5px 1.5px at 12% 22%, #fff, transparent), radial-gradient(1px 1px at 38% 12%, #fff, transparent), radial-gradient(1.5px 1.5px at 64% 30%, #fff, transparent), radial-gradient(1px 1px at 84% 16%, #fff, transparent), radial-gradient(1px 1px at 74% 62%, #fff, transparent), radial-gradient(1.5px 1.5px at 22% 70%, #fff, transparent)",
              }}
            />
            <div className="relative flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <ScoreRing score={focus ? scoreOf(focus) : null} />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-white/70">
                    {selected ? "Noite selecionada" : "Última noite"}
                    {focus ? ` · ${short(focus.sleep_date)}` : ""}
                  </p>
                  <p className="text-2xl font-extrabold leading-tight tabular-nums">
                    {focus ? hm(nightH(focus)) : "—"}
                    <span className="ml-1.5 text-sm font-semibold text-white/70">de sono</span>
                  </p>
                  {focusTotals && focusTotals.backCount > 0 && (
                    <p className="text-[11px] leading-tight text-white/75">
                      {hm(focusTotals.main)} da noite + {hm(focusTotals.back)} ao voltar a dormir
                    </p>
                  )}
                </div>
              </div>
              <div className="min-w-0">
                {focus && (
                  <NightBar
                    log={focus}
                    segs={seg.segments.filter(
                      (x) => x.sleep_date === focus.sleep_date && x.kind === "back",
                    )}
                  />
                )}
                {focus && (
                  <div className="mt-3 grid auto-cols-fr grid-flow-col gap-px overflow-hidden rounded-xl bg-white/10 text-xs">
                    {[
                      [Moon, "Dormiu", clock(focus.bed_at)],
                      [Sunrise, "Acordou", clock(focus.wake_at)],
                      [
                        AlarmClock,
                        "Despertares",
                        String(focus.awakenings + (focusTotals?.backCount ?? 0)),
                      ],
                      ...(focus.avg_hr ? [[HeartPulse, "FC média", `${focus.avg_hr} bpm`]] : []),
                    ].map(([Icon, label, value]: any) => (
                      <span
                        key={label}
                        className="flex min-w-0 flex-col gap-0.5 bg-slate-950/55 px-2.5 py-2 transition-colors hover:bg-slate-950/30"
                      >
                        <span className="flex items-center gap-1 whitespace-nowrap text-[10px] text-white/70">
                          <Icon size={11} /> {label}
                        </span>
                        <strong className="whitespace-nowrap text-sm tabular-nums">{value}</strong>
                      </span>
                    ))}
                  </div>
                )}
                {focus &&
                  focusTotals &&
                  (focusTotals.backCount > 0 || focusTotals.napCount > 0) &&
                  (() => {
                    const daySegs = seg.segments
                      .filter((x) => x.sleep_date === focus.sleep_date)
                      .sort((x, y) => x.start_at.localeCompare(y.start_at));
                    const backs = daySegs.filter((x) => x.kind === "back");
                    const naps = daySegs.filter((x) => x.kind === "nap");
                    const rows: {
                      c?: string;
                      label: string;
                      time: string;
                      value: string;
                      muted?: boolean;
                    }[] = [
                      {
                        c: SLEEP_COLORS.night,
                        label: "Noite principal",
                        time: `${clock(focus.bed_at)}–${clock(focus.wake_at)}`,
                        value: hm(focusTotals.main),
                      },
                    ];
                    let prevEnd = focus.wake_at;
                    for (const x of backs) {
                      const gap = Math.round(
                        (Date.parse(x.start_at) - Date.parse(prevEnd)) / 60_000,
                      );
                      if (gap > 0)
                        rows.push({
                          label: "Acordado (não conta)",
                          time: `${clock(prevEnd)}–${clock(x.start_at)}`,
                          value: `${gap} min`,
                          muted: true,
                        });
                      rows.push({
                        c: SLEEP_COLORS.back,
                        label: "Voltou a dormir",
                        time: `${clock(x.start_at)}–${clock(x.end_at)}`,
                        value: `+${hm((Date.parse(x.end_at) - Date.parse(x.start_at)) / 3_600_000)}`,
                      });
                      prevEnd = x.end_at;
                    }
                    return (
                      <div className="mt-2 overflow-hidden rounded-xl border border-white/10 text-[11.5px]">
                        <p className="bg-white/[.06] px-2 py-1 text-[10px] font-bold text-white/70">
                          Como esta noite foi contada
                        </p>
                        {rows.map((r, i) => (
                          <p
                            key={i}
                            className={`flex items-center gap-1.5 px-2 py-1 ${r.muted ? "text-white/45" : ""}`}
                          >
                            <i
                              className="size-2 shrink-0 rounded-sm"
                              style={{
                                background: r.c ?? "transparent",
                                outline: r.c ? undefined : "1px dashed rgba(255,255,255,.35)",
                              }}
                            />
                            <span className="min-w-0 flex-1 truncate">{r.label}</span>
                            <span className="tabular-nums text-white/60">{r.time}</span>
                            <strong className="w-12 text-right tabular-nums">{r.value}</strong>
                          </p>
                        ))}
                        <p className="flex items-center gap-1.5 border-t border-white/15 bg-white/[.05] px-2 py-1">
                          <span className="flex-1 font-bold">Sono da noite</span>
                          <span className="text-[10px] text-white/55">vale para nota e médias</span>
                          <strong className="w-12 text-right tabular-nums">
                            {hm(focusTotals.night)}
                          </strong>
                        </p>
                        {naps.length > 0 && (
                          <>
                            {naps.map((x) => (
                              <p key={x.id} className="flex items-center gap-1.5 px-2 py-1">
                                <i
                                  className="size-2 shrink-0 rounded-sm"
                                  style={{ background: SLEEP_COLORS.nap }}
                                />
                                <span className="min-w-0 flex-1 truncate">Cochilo (à parte)</span>
                                <span className="tabular-nums text-white/60">
                                  {clock(x.start_at)}–{clock(x.end_at)}
                                </span>
                                <strong className="w-12 text-right tabular-nums">
                                  +{hm((Date.parse(x.end_at) - Date.parse(x.start_at)) / 3_600_000)}
                                </strong>
                              </p>
                            ))}
                            <p className="flex items-center gap-1.5 border-t border-white/15 px-2 py-1">
                              <span className="flex-1 font-bold">Total em 24 h</span>
                              <span className="text-[10px] text-white/55">abate o débito</span>
                              <strong className="w-12 text-right tabular-nums">
                                {hm(focusTotals.total)}
                              </strong>
                            </p>
                          </>
                        )}
                      </div>
                    );
                  })()}
                <p className="mt-2 flex gap-2 rounded-xl bg-amber-300/10 p-2.5 text-xs leading-snug">
                  <Lightbulb size={15} className="mt-0.5 shrink-0 text-amber-300" />
                  {tip}
                </p>
                <NextUpClock
                  compact
                  className="mt-2"
                  alertKey="sono"
                  title="Hora de desacelerar"
                  color="#c4b5fd"
                  target={bedTarget - 30 * 60_000}
                  from={bedTarget - 4 * 3_600_000}
                  detail={`dormir às ${clock(new Date(bedTarget).toISOString())} · ${GOAL_HOURS} h até acordar às ${wakeLabel}`}
                  actionLabel="Vou dormir"
                  onAction={deviceName ? startNight : undefined}
                />
                <button
                  type="button"
                  onClick={() => openForm()}
                  className="nv-bump mt-2 inline-flex max-sm:hidden h-9 items-center gap-2 rounded-xl bg-primary px-3.5 text-[13px] font-bold text-primary-foreground transition hover:brightness-110 active:scale-[.97]"
                >
                  <BedDouble size={15} /> Registrar noite
                </button>
                <button
                  type="button"
                  onClick={() => setSegDialog({ kind: null })}
                  className="ml-2 mt-2 inline-flex h-9 items-center gap-2 rounded-xl border border-white/30 px-3 max-sm:ml-0 max-sm:h-11 max-sm:w-full max-sm:justify-center max-sm:bg-white/5 text-[13px] font-bold text-white transition hover:bg-white/10 active:scale-[.97]"
                >
                  <MoonStar size={15} /> Cochilo / voltei a dormir
                </button>
              </div>
            </div>
          </section>

          <Retractable
            id="sono-evolucao"
            eyebrow="Quando você dormiu, dia a dia"
            title="Evolução do sono"
            accent="#6366f1"
            summary="Noite, volta a dormir e cochilos"
            bodyClassName="px-3.5 pb-3.5"
            action={
              <PillTabs
                value={range}
                onChange={setRange}
                options={[7, 14, 30].map((n) => ({ value: n as 7 | 14 | 30, label: `${n} dias` }))}
              />
            }
          >
            {focus && (
              <div className="mt-1 grid gap-2.5 sm:grid-cols-2">
                <InsightCard
                  icon={<MoonStar size={16} />}
                  theme="#8b5cf6"
                  title="Sono"
                  headline={`A duração do seu sono foi de ${hm(nightH(focus))} e a pontuação foi de ${scoreOf(focus)} pts.`}
                  value={hm(nightH(focus))}
                  pct={(nightH(focus) / 10) * 100}
                  reference="duração do sono de 6 a 10 h, pontuação de 70 a 100 pts."
                />
                {avgScore > 0 && (
                  <InsightCard
                    icon={<BedDouble size={16} />}
                    theme="#6366f1"
                    title="Pontuação do sono"
                    headline={`Sua pontuação média nos últimos ${range} dias é ${avgScore >= 70 ? "boa" : "abaixo do ideal"}.`}
                    value={String(avgScore)}
                    unit="pts"
                    pct={avgScore}
                    reference="70 a 100 pts."
                  />
                )}
              </div>
            )}
            <div className="mt-2.5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:mt-1 sm:grid-cols-4">
              {[
                ["Média por noite", avgHours ? hm(avgHours) : "—", `meta de ${GOAL_HOURS} h`],
                [
                  "Nota média",
                  avgScore ? String(avgScore) : "—",
                  avgScore ? scoreLabel(avgScore) : "sem registros",
                ],
                [
                  "Regularidade",
                  regularity === null ? "—" : `±${regularity} min`,
                  "no horário de dormir",
                ],
                ["Débito de sono", debt ? hm(debt) : "0h00", `em ${chart.length || range} dias`],
              ].map(([label, value, note]) => (
                <div key={label} className="bg-card px-2.5 py-1 max-sm:py-2">
                  <p className="truncate text-[10.5px] font-semibold text-muted-foreground">
                    {label}
                  </p>
                  <p className="text-[15px] font-extrabold leading-tight tabular-nums">{value}</p>
                  <p className="text-[10px] leading-snug text-muted-foreground sm:truncate">
                    {note}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-2 min-h-[172px]">
              {!loaded ? (
                <div className="h-full animate-pulse rounded-2xl bg-muted/60" />
              ) : chart.length === 0 ? (
                <div className="grid h-full place-items-center rounded-2xl border border-dashed border-border text-center text-sm text-muted-foreground">
                  <span>
                    <BedDouble className="mx-auto mb-2 text-indigo-500" size={28} />
                    Nenhum registro de sono ainda. Registre sua primeira noite.
                  </span>
                </div>
              ) : (
                <SleepTimeline
                  days={chart}
                  selected={selected}
                  onSelect={(d, p) => {
                    setSelected(d);
                    setPiece(p ?? null);
                  }}
                  scoreLabel={scoreLabel}
                />
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              {[
                [SLEEP_COLORS.night, "Noite"],
                [SLEEP_COLORS.back, "Voltou a dormir"],
                [SLEEP_COLORS.nap, "Cochilo"],
              ].map(([c, l]) => (
                <span key={l} className="inline-flex items-center gap-1.5">
                  <i className="size-2.5 rounded-sm" style={{ background: c }} />
                  {l}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-3.5 bg-indigo-500/20" />
                Janela 22h–06h
              </span>
            </div>
            <details className="mt-2 text-[10.5px] leading-snug text-muted-foreground">
              <summary className="font-semibold text-foreground">Como ler o gráfico</summary>
              Cada coluna vai das 18h da véspera às 18h do dia. Azul + lilás formam o sono da noite
              (somam na nota e nas médias). Laranja é cochilo: fica à parte e só entra no total do
              dia e no débito. No total de cada dia: verde 7 h ou mais, amarelo de 5 a 7 h, vermelho
              abaixo de 5 h.
            </details>
            {(() => {
              const row = selected ? chart.find((c) => c.day === selected) : undefined;
              if (!row) return null;
              return (
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-indigo-500/10 p-2.5 text-xs">
                  <strong className="text-sm">{short(row.day)}</strong>
                  {row.log && (
                    <span
                      className={`inline-flex items-center gap-1 px-1 tabular-nums ${piece === "night" ? "bg-indigo-500/20 font-semibold text-foreground ring-1 ring-indigo-500" : ""}`}
                    >
                      <i className="size-2 rounded-sm" style={{ background: SLEEP_COLORS.night }} />
                      Noite {clock(row.log.bed_at)}–{clock(row.log.wake_at)} · {hm(hours(row.log))}
                    </span>
                  )}
                  {row.segs.map((x) => (
                    <span
                      key={x.id}
                      className={`inline-flex items-center gap-1 px-1 tabular-nums ${piece === x.id ? "bg-indigo-500/20 font-semibold text-foreground ring-1 ring-indigo-500" : ""}`}
                    >
                      <i
                        className="size-2 rounded-sm"
                        style={{ background: SLEEP_COLORS[x.kind] }}
                      />
                      {x.kind === "back" ? "Voltou a dormir" : "Cochilo"} {clock(x.start_at)}–
                      {clock(x.end_at)} ·{" "}
                      {hm((Date.parse(x.end_at) - Date.parse(x.start_at)) / 3_600_000)}
                      {x.kind === "nap" && <span className="text-muted-foreground">(à parte)</span>}
                      {piece === x.id && (
                        <button
                          type="button"
                          aria-label="Excluir este registro"
                          title="Excluir este registro"
                          onClick={() => void removeSegment(x)}
                          className="ml-0.5 grid size-5 place-items-center text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </span>
                  ))}
                  <span>
                    Total <strong className="tabular-nums">{hm(row.total)}</strong>
                  </span>
                  {row.score !== null && (
                    <span>
                      Nota <strong>{row.score}</strong> · {scoreLabel(row.score)}
                    </span>
                  )}
                  <span className="ml-auto flex gap-1">
                    <button
                      type="button"
                      onClick={() => setDetail(row.day)}
                      className="h-7 bg-primary px-2.5 font-semibold text-primary-foreground hover:brightness-110"
                    >
                      Ver dia completo
                    </button>
                    {row.log && (
                      <button
                        type="button"
                        aria-label={`Excluir noite de ${short(row.day)}`}
                        title="Excluir noite"
                        onClick={() => void remove(row.log as SleepLog)}
                        className="grid size-7 place-items-center border border-border text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Fechar"
                      onClick={() => {
                        setSelected(null);
                        setPiece(null);
                      }}
                      className="grid size-7 place-items-center text-muted-foreground hover:bg-muted"
                    >
                      <X size={13} />
                    </button>
                  </span>
                </div>
              );
            })()}
          </Retractable>
        </div>
      </Pane>

      <Pane tab="Análise">
        <SleepInsightsPanel logs={logs} patientId={patientId} ownerId={ownerId} />
      </Pane>
      <Pane tab="Cochilos">
        <Retractable
          id="sono-cochilos"
          eyebrow="Fora da noite"
          title="Cochilos e volta a dormir"
          accent="#f59e0b"
          summary="Sesta, cochilo após o almoço e sono retomado"
          defaultOpen={false}
          bodyClassName="px-3.5 pb-3.5"
        >
          {!seg.remote && (
            <p className="mb-2 border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
              Modo local: estes registros ficam neste navegador até a atualização do banco ser
              aplicada.
            </p>
          )}
          <NapPanel
            segments={seg.segments}
            range={range}
            onAdd={() => setSegDialog({ kind: null })}
            onRemove={(x) => void removeSegment(x)}
          />
        </Retractable>
      </Pane>
      {segDialog && (
        <SegmentDialog
          initialKind={segDialog.kind}
          nights={logs}
          segments={seg.segments}
          onClose={() => setSegDialog(null)}
          onSave={seg.add}
          confirm={(t, x) => dialog.confirm(t, x, false, "Confirmar")}
        />
      )}
      <Pane tab="Cochilos">
        <Retractable
          id="sono-acordado"
          eyebrow="Ao acordar"
          title="Como você tem acordado"
          accent="#f59e0b"
          summary="Sono x acordado e como você tem acordado"
          defaultOpen={false}
          bodyClassName="px-1 pb-1"
        >
          <SleepWakePanel logs={logs} range={range} />
        </Retractable>
      </Pane>
      <Pane tab="Sensor">
        <Retractable
          id="sono-sensor"
          eyebrow="Bluetooth"
          title="Sensor em tempo real"
          accent="#f43f5e"
          summary={
            deviceName ? `Conectado: ${deviceName}` : "Batimentos da noite com relógio ou cinta"
          }
          defaultOpen={false}
          bodyClassName="flex flex-col px-3.5 pb-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <HeartPulse size={17} className="text-rose-500" /> Sensor em tempo real
            </h3>
            {deviceName ? (
              <button
                type="button"
                onClick={disconnect}
                className="inline-flex h-9 items-center gap-1.5 border border-border px-3 text-[13px] font-bold transition hover:bg-muted active:scale-[.97]"
              >
                <BluetoothOff size={16} /> Desconectar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void connect()}
                disabled={!bluetooth}
                className="inline-flex h-9 items-center gap-1.5 bg-primary px-3.5 text-[13px] font-bold text-primary-foreground shadow-sm hover:brightness-110 disabled:opacity-50"
              >
                <Bluetooth size={16} /> Conectar sensor
              </button>
            )}
          </div>
          {!bluetooth ? (
            <p className="mt-3 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
              Este navegador não oferece Bluetooth para sites. Use o Chrome ou o Edge no Android ou
              no computador. No iPhone, registre a noite manualmente.
            </p>
          ) : !deviceName ? (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Conecte uma cinta, pulseira ou relógio que transmita frequência cardíaca por Bluetooth
              (padrão "Heart Rate"). Os batimentos aparecem aqui ao vivo e entram no registro da
              noite.
            </p>
          ) : (
            <>
              <div className="mt-3 flex items-end gap-3">
                <span className="relative grid size-12 place-items-center">
                  <span
                    className="absolute inset-0 animate-ping rounded-full bg-rose-500/30"
                    style={{ animationDuration: bpm ? `${Math.max(0.35, 60 / bpm)}s` : "1s" }}
                  />
                  <HeartPulse size={26} className="relative text-rose-500" />
                </span>
                <p className="text-4xl font-extrabold tabular-nums leading-none">
                  {bpm ?? "—"}
                  <span className="ml-1 text-base font-semibold text-muted-foreground">bpm</span>
                </p>
                <span className="ml-auto text-right text-xs text-muted-foreground">
                  {deviceName}
                  <br />
                  {samples.length} leituras
                </span>
              </div>
              <div className="mt-1 h-20">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={samples} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="hrFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#f43f5e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <YAxis hide domain={["dataMin - 5", "dataMax + 5"]} />
                    <Area
                      type="monotone"
                      dataKey="bpm"
                      stroke="#f43f5e"
                      strokeWidth={2.5}
                      fill="url(#hrFill)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {session ? (
                  <button
                    type="button"
                    onClick={endNight}
                    className="inline-flex h-9 items-center gap-2 bg-primary px-3.5 text-[13px] font-bold text-primary-foreground"
                  >
                    <Sunrise size={17} /> Acordei · encerrar noite
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startNight}
                    className="inline-flex h-9 items-center gap-2 bg-primary px-3.5 text-[13px] font-bold text-primary-foreground"
                  >
                    <Moon size={17} /> Vou dormir · iniciar noite
                  </button>
                )}
                {session && (
                  <span className="text-sm text-muted-foreground">
                    Monitorando desde {clock(new Date(session.start).toISOString())}
                    {session.count
                      ? ` · média ${Math.round(session.sum / session.count)} bpm · mínima ${session.min}`
                      : ""}
                  </span>
                )}
              </div>
            </>
          )}
          <ol className="mt-auto grid gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <li>
              1. Ligue o Bluetooth do relógio ou da cinta e ative a transmissão de batimentos.
            </li>
            <li>2. Toque em Conectar sensor e escolha o aparelho na lista.</li>
            <li>3. Deixe a tela aberta durante a noite: a média e a mínima entram no registro.</li>
          </ol>
        </Retractable>
      </Pane>

      {formOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-3"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nv-sleep-dialog-title"
          onKeyDown={(e) => e.key === "Escape" && setFormOpen(false)}
        >
          <div
            className="nv-sleep-pop flex max-h-[96dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-2xl sm:max-w-[26rem] sm:rounded-none"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            <div className="nv-dark relative h-[5.5rem] shrink-0 overflow-hidden text-white">
              <img
                src={clientSectionTheme.sono.image}
                alt=""
                className="absolute inset-0 size-full object-cover"
                style={{ objectPosition: clientSectionTheme.sono.position }}
              />
              <div className="absolute inset-0 bg-gradient-to-r from-indigo-950 via-indigo-950/85 to-indigo-900/30" />
              <div
                aria-hidden="true"
                className="nv-stars pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    "radial-gradient(1.5px 1.5px at 12% 30%, #fff, transparent), radial-gradient(1px 1px at 34% 18%, #fff, transparent), radial-gradient(1.5px 1.5px at 58% 42%, #fff, transparent), radial-gradient(1px 1px at 46% 78%, #fff, transparent)",
                }}
              />
              <div className="relative flex h-full items-center gap-3 px-4">
                <span className="nv-moon nv-round grid size-11 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-white/25">
                  <MoonStar size={20} />
                </span>
                <div className="min-w-0">
                  <h2
                    id="nv-sleep-dialog-title"
                    className="font-display text-lg font-extrabold leading-tight"
                  >
                    Como foi sua noite?
                  </h2>
                  <p className="text-xs text-white/75">Leva menos de 1 minuto</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setFormOpen(false)}
                className="absolute right-2 top-2 z-10 grid size-8 place-items-center text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {saved ? (
              <div className="flex flex-col items-center gap-2 px-6 py-7 text-center" role="status">
                <span className="nv-sleep-check nv-round grid size-14 place-items-center rounded-full bg-emerald-500 text-white">
                  <Check size={28} strokeWidth={3} />
                </span>
                <p className="text-base font-extrabold">Noite registrada</p>
                <p className="text-sm text-muted-foreground">{saved}</p>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="mt-2 inline-flex h-10 items-center bg-primary px-6 text-sm font-bold text-primary-foreground"
                >
                  Concluir
                </button>
              </div>
            ) : (
              <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground">Acordei</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {[
                      ["Hoje", acreDateKey()],
                      ["Ontem", dayBefore(acreDateKey())],
                    ].map(([name, key]) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={wake.slice(0, 10) === key}
                        onClick={() => setTimes(key, bed.slice(11), wake.slice(11))}
                        className={`h-10 flex-1 border text-sm font-bold transition active:scale-95 ${wake.slice(0, 10) === key ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200" : "border-border text-muted-foreground hover:bg-muted"}`}
                      >
                        {name}
                      </button>
                    ))}
                    <input
                      autoComplete="off"
                      type="date"
                      aria-label="Outro dia"
                      className="h-10 min-w-0 flex-[1.4] border border-border bg-surface px-2 text-xs text-foreground"
                      value={wake.slice(0, 10)}
                      max={acreDateKey()}
                      onChange={(e) => setTimes(e.target.value, bed.slice(11), wake.slice(11))}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                  <TimeControl
                    label="Fui dormir às"
                    value={bed.slice(11, 16)}
                    presets={["21:00", "22:00", "23:00", "00:00"]}
                    onChange={(v) => setTimes(wake.slice(0, 10), v, wake.slice(11))}
                  />
                  <TimeControl
                    label="Acordei às"
                    value={wake.slice(11, 16)}
                    presets={["05:00", "06:00", "07:00", "08:00"]}
                    onChange={(v) => setTimes(wake.slice(0, 10), bed.slice(11), v)}
                  />
                </div>
                {(() => {
                  const cls = draftHours > 0 ? classifySleep(draftHours, age) : null;
                  const color = !cls
                    ? "border-border"
                    : cls.tone === "ok"
                      ? "border-emerald-500"
                      : cls.tone === "warn"
                        ? "border-amber-500"
                        : "border-rose-500";
                  return (
                    <div
                      className={`rounded-xl border-l-4 bg-muted/50 px-3 py-2 ${color}`}
                      aria-live="polite"
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="font-display text-2xl font-extrabold tabular-nums">
                          {draftHours > 0 ? hm(draftHours) : "—"}
                        </span>
                        <span className="text-sm font-bold">
                          {cls ? cls.label : "confira os horários"}
                        </span>
                      </div>
                      {cls && (
                        <>
                          <SleepGauge hours={draftHours} age={age} />
                          <p className="mt-1.5 text-xs text-muted-foreground">{cls.text}</p>
                          <p className="mt-0.5 text-[10px] text-muted-foreground/80">
                            Faixas da National Sleep Foundation e da AASM para {cls.band.group}.
                            {age === null
                              ? " Sem a data de nascimento, usamos a faixa de adultos."
                              : ""}
                          </p>
                        </>
                      )}
                    </div>
                  );
                })()}

                <WakeFeelingCards value={feeling} onChange={setFeeling} />

                <div className="grid grid-cols-2 gap-3 text-[11px] font-semibold text-muted-foreground">
                  <div>
                    Qualidade
                    <div className="mt-1 flex" role="group" aria-label="Qualidade de 1 a 5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-pressed={quality >= n}
                          aria-label={`${n} de 5`}
                          onClick={() => setQuality(n)}
                          className="grid size-9 place-items-center hover:bg-muted active:scale-90"
                        >
                          <Star
                            size={22}
                            className={
                              quality >= n
                                ? "fill-amber-400 text-amber-400"
                                : "text-muted-foreground/60"
                            }
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    Acordou na noite
                    <div className="mt-1 flex h-9 items-center border border-border">
                      <button
                        type="button"
                        aria-label="Menos"
                        onClick={() => setAwakenings((v) => Math.max(0, v - 1))}
                        className="grid h-full w-10 place-items-center text-lg text-foreground hover:bg-muted active:scale-90"
                      >
                        −
                      </button>
                      <span className="flex-1 text-center text-xs font-bold text-foreground tabular-nums">
                        {awakenings}×
                      </span>
                      <button
                        type="button"
                        aria-label="Mais"
                        onClick={() => setAwakenings((v) => Math.min(30, v + 1))}
                        className="grid h-full w-10 place-items-center text-lg text-foreground hover:bg-muted active:scale-90"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <label className="block text-[11px] font-semibold text-muted-foreground">
                  Tempo acordado durante a noite (min)
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={600}
                    step={5}
                    value={awakeMin || ""}
                    onChange={(e) =>
                      setAwakeMin(Math.max(0, Math.min(600, Number(e.target.value) || 0)))
                    }
                    placeholder="0 (ex.: 30, como no relógio)"
                    className={field + " mt-1"}
                  />
                </label>
                <input
                  autoComplete="off"
                  aria-label="Observações (opcional)"
                  className={field + " -mt-1"}
                  maxLength={240}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Observações (opcional): café à noite, quarto quente…"
                />

                {sensorHr && (
                  <p className="bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                    Sensor: média {sensorHr.avg} bpm, mínima {sensorHr.min} bpm.
                  </p>
                )}
                {message && !message.ok && (
                  <p
                    role="alert"
                    className="bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
                  >
                    {message.text}
                  </p>
                )}
                <div className="sticky -bottom-4 -mx-4 -mb-4 flex gap-2 border-t border-border bg-card p-3">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="h-12 flex-1 rounded-xl border border-border text-sm font-bold hover:bg-muted"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void save()}
                    className="inline-flex h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-sm hover:brightness-110 active:scale-[.97] disabled:opacity-60"
                  >
                    <Save size={15} /> {saving ? "Salvando…" : "Salvar noite"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <Pane tab="Mês">
        <AreaMonthReport patientId={patientId} ownerId={ownerId} area="sono" />
      </Pane>
      <DayDetailDialog
        patientId={patientId}
        ownerId={ownerId}
        focus="sono"
        day={detail}
        onClose={() => setDetail(null)}
      />
    </div>
  );
}
