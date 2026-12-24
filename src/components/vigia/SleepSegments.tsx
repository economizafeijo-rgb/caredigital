import { ink } from "@/lib/ink";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Coffee, MoonStar, RotateCcw, Sun, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import {
  classifySegment,
  napStats,
  nightBefore,
  overlaps,
  segMinutes,
  segmentAdvice,
  segmentDay,
  type SegmentKind,
  type SleepSegment,
} from "@/lib/sleep-segments";
import { SLEEP_COLORS } from "./SleepTimeline";

type Night = { sleep_date: string; bed_at: string; wake_at: string };
const tz = "America/Rio_Branco";
const clock = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );
const short = (key: string) => key.slice(8, 10) + "/" + key.slice(5, 7);
const fmtMin = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m} min`;
const localKey = (id: string) => `nextvita-sleep-seg-${id}`;
const readLocal = (id: string): SleepSegment[] => {
  try {
    return JSON.parse(localStorage.getItem(localKey(id)) ?? "[]");
  } catch {
    return [];
  }
};
const writeLocal = (id: string, list: SleepSegment[]) => {
  try {
    localStorage.setItem(localKey(id), JSON.stringify(list));
  } catch {
    /* indisponível */
  }
};
const toneClass = {
  ok: "border-emerald-500 bg-emerald-500/10",
  warn: "border-amber-500 bg-amber-500/10",
  alert: "border-rose-500 bg-rose-500/10",
} as const;

/** Registros de volta a dormir e cochilos, no banco ou (sem a tabela) neste navegador. */
export function useSleepSegments(patientId: string, ownerId: string) {
  const db = supabase as any;
  const [segments, setSegments] = useState<SleepSegment[]>([]);
  const [remote, setRemote] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
    void db
      .from("care_sleep_segments")
      .select("id,kind,sleep_date,start_at,end_at,notes")
      .eq("patient_id", patientId)
      .eq("owner_id", ownerId)
      .gte("sleep_date", since)
      .order("start_at")
      .then((r: any) => {
        if (!alive) return;
        if (r.error) {
          setRemote(false);
          setSegments(readLocal(patientId));
        } else {
          setRemote(true);
          setSegments(r.data ?? []);
        }
      });
    return () => {
      alive = false;
    };
  }, [patientId, ownerId, tick]);

  const add = useCallback(
    async (row: Omit<SleepSegment, "id">): Promise<string | null> => {
      if (remote) {
        const r = await db
          .from("care_sleep_segments")
          .insert({ ...row, patient_id: patientId, owner_id: ownerId });
        if (r.error) return r.error.message;
      } else writeLocal(patientId, [...readLocal(patientId), { ...row, id: crypto.randomUUID() }]);
      setTick((v) => v + 1);
      return null;
    },
    [remote, patientId, ownerId],
  );
  const remove = useCallback(
    async (seg: SleepSegment) => {
      if (remote) await db.from("care_sleep_segments").delete().eq("id", seg.id);
      else
        writeLocal(
          patientId,
          readLocal(patientId).filter((s) => s.id !== seg.id),
        );
      setTick((v) => v + 1);
    },
    [remote, patientId],
  );
  return { segments, remote, add, remove };
}

const pad = (n: number) => String(n).padStart(2, "0");
const nowClock = () => {
  const d = new Date(Date.now() - 5 * 3_600_000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
const minusClock = (v: string, min: number) => {
  const [h, m] = v.split(":").map(Number);
  const t = (((h * 60 + m - min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
};

/** Formulário curto: dia, início e fim. O sistema sugere se foi volta a dormir ou cochilo. */
export function SegmentDialog({
  initialKind,
  nights,
  segments,
  onClose,
  onSave,
  confirm,
}: {
  initialKind: SegmentKind | null;
  nights: Night[];
  segments: SleepSegment[];
  onClose: () => void;
  onSave: (row: Omit<SleepSegment, "id">) => Promise<string | null>;
  confirm: (title: string, text: string) => Promise<boolean>;
}) {
  const today = acreDateKey();
  const lastNight = nights.find((n) => n.sleep_date === today);
  const [day, setDay] = useState(today);
  const [start, setStart] = useState(() =>
    initialKind === "back" && lastNight
      ? minusClock(clock(lastNight.wake_at), -15)
      : minusClock(nowClock(), 30),
  );
  const [end, setEnd] = useState(() => nowClock());
  const [manual, setManual] = useState<SegmentKind | null>(initialKind);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const startMs = Date.parse(`${day}T${start}:00-05:00`);
  let endMs = Date.parse(`${day}T${end}:00-05:00`);
  if (endMs <= startMs) endMs += 86_400_000;
  const minutes = Math.round((endMs - startMs) / 60_000);
  const auto = classifySegment(startMs, nights);
  const kind = manual ?? auto;
  const parent = nightBefore(startMs, nights);
  const gap = parent ? Math.round((startMs - Date.parse(parent.wake_at)) / 60_000) : undefined;
  const draft = {
    kind,
    start_at: new Date(startMs).toISOString(),
    end_at: new Date(endMs).toISOString(),
  };
  const advice = minutes > 0 ? segmentAdvice(draft, gap) : null;

  async function save() {
    setError(null);
    if (minutes < 5 || minutes > 8 * 60)
      return setError("O sono precisa ter entre 5 minutos e 8 horas.");
    if (endMs > Date.now() + 60_000)
      return setError("O horário de acordar não pode estar no futuro.");
    if (overlaps(startMs, endMs, nights, segments))
      return setError(
        "Esse horário se sobrepõe à noite ou a outro registro. Ajuste o início ou o fim.",
      );
    const sleepDate = segmentDay(kind, startMs, endMs, nights);
    const label = kind === "back" ? "volta a dormir" : "cochilo";
    if (
      !(await confirm(
        `Registrar ${label}?`,
        `${fmtMin(minutes)}, das ${start} às ${end}${kind === "back" ? `. Soma na noite de ${short(sleepDate)}.` : "."}`,
      ))
    )
      return;
    setBusy(true);
    const err = await onSave({ ...draft, sleep_date: sleepDate, notes: null });
    setBusy(false);
    if (err) return setError(`Não foi possível salvar (${err}).`);
    onClose();
  }

  const field =
    "h-11 w-full border border-border bg-surface text-center font-display text-lg font-extrabold tabular-nums";
  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nv-seg-title"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div className="flex max-h-[96dvh] w-full flex-col overflow-y-auto rounded-t-2xl border border-border bg-card shadow-2xl sm:max-w-[25rem] sm:rounded-none">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <span className="grid size-9 place-items-center bg-indigo-500/15 text-indigo-500">
            <MoonStar size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="nv-seg-title" className="text-base font-extrabold leading-tight">
              Cochilo ou voltei a dormir
            </h2>
            <p className="text-xs text-muted-foreground">Sono fora da noite principal</p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="grid size-8 place-items-center hover:bg-muted"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-col gap-3 p-4">
          <div className="flex gap-1.5">
            {[
              ["Hoje", today],
              [
                "Ontem",
                new Date(Date.parse(today + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10),
              ],
            ].map(([n, k]) => (
              <button
                key={k}
                type="button"
                aria-pressed={day === k}
                onClick={() => setDay(k)}
                className={`h-10 flex-1 border text-sm font-bold ${day === k ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200" : "border-border text-muted-foreground hover:bg-muted"}`}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-semibold text-muted-foreground">
              Dormi às
              <input
                autoComplete="off"
                type="time"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className={`mt-1 ${field}`}
              />
            </label>
            <label className="text-[11px] font-semibold text-muted-foreground">
              Acordei às
              <input
                autoComplete="off"
                type="time"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className={`mt-1 ${field}`}
              />
            </label>
          </div>
          <p className="text-center text-sm">
            Duração: <strong className="tabular-nums">{minutes > 0 ? fmtMin(minutes) : "—"}</strong>
          </p>
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground">
              Contar como{" "}
              {manual === null && <span className="font-normal">(sugestão automática)</span>}
            </p>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              {(
                [
                  ["back", RotateCcw, "Voltei a dormir", "soma na noite"],
                  ["nap", Sun, "Cochilo", "sesta ou outro horário"],
                ] as const
              ).map(([k, Icon, label, note]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  disabled={k === "back" && !parent}
                  onClick={() => setManual(k)}
                  className={`flex flex-col items-start border px-2.5 py-2 text-left disabled:opacity-40 ${kind === k ? "border-indigo-500 bg-indigo-500/10" : "border-border hover:bg-muted"}`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-bold">
                    <Icon size={14} style={{ color: ink(SLEEP_COLORS[k]) }} /> {label}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{note}</span>
                </button>
              ))}
            </div>
            {!parent && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                "Voltei a dormir" vale até {3} h depois de acordar da noite registrada, antes das
                13h.
              </p>
            )}
            {parent && kind === "back" && gap !== undefined && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Ficou acordado {fmtMin(Math.max(0, gap))} depois de acordar às{" "}
                {clock(parent.wake_at)}.
              </p>
            )}
          </div>
          {advice && (
            <p className={`border-l-2 px-2.5 py-2 text-xs leading-snug ${toneClass[advice.tone]}`}>
              <strong>{advice.title}.</strong> {advice.text}
            </p>
          )}
          {error && (
            <p className="bg-destructive/10 px-2.5 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void save()}
            className="h-11 bg-primary text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
          >
            {busy ? "Salvando…" : "Salvar registro"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Resumo dos cochilos no período e orientação baseada em evidências. */
export function NapPanel({
  segments,
  range,
  onAdd,
  onRemove,
}: {
  segments: SleepSegment[];
  range: number;
  onAdd: () => void;
  onRemove: (s: SleepSegment) => void;
}) {
  const since = acreDateKey(new Date(Date.now() - (range - 1) * 86_400_000));
  const st = useMemo(() => napStats(segments, since), [segments, since]);
  const backs = segments.filter((s) => s.kind === "back" && s.sleep_date >= since);
  const recent = segments
    .filter((s) => s.sleep_date >= since)
    .slice()
    .sort((a, b) => b.start_at.localeCompare(a.start_at))
    .slice(0, 8);
  const verdict =
    st.count === 0
      ? null
      : st.long > 0
        ? {
            tone: "alert" as const,
            text: `${st.long} cochilo(s) acima de 60 min. Se for frequente, observe o sono da noite e converse com o médico.`,
          }
        : st.late > 0
          ? {
              tone: "warn" as const,
              text: `${st.late} cochilo(s) começaram depois das 15h, o que pode atrasar o sono da noite.`,
            }
          : st.avgMin > 30
            ? {
                tone: "warn" as const,
                text: "Média acima de 30 min: encurtar ajuda a acordar sem ficar grogue.",
              }
            : { tone: "ok" as const, text: "Cochilos curtos e cedo: o padrão recomendado." };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
          {[
            ["Cochilos", String(st.count), `em ${st.days} dia(s)`],
            ["Duração média", st.count ? fmtMin(st.avgMin) : "—", "ideal 10–30 min"],
            ["Depois das 15h", String(st.late), "atrasam a noite"],
            ["Voltou a dormir", String(backs.length), "sono em duas partes"],
          ].map(([l, v, n]) => (
            <div key={l} className="bg-card px-2.5 py-1.5">
              <p className="truncate text-[11px] font-semibold text-muted-foreground">{l}</p>
              <p className="text-base font-extrabold tabular-nums">{v}</p>
              <p className="truncate text-[10px] text-muted-foreground">{n}</p>
            </div>
          ))}
        </div>
        {verdict && (
          <p className={`border-l-2 px-2.5 py-2 text-xs leading-snug ${toneClass[verdict.tone]}`}>
            {verdict.text}
          </p>
        )}
        <ul className="divide-y divide-border border border-border">
          {recent.length === 0 ? (
            <li className="px-3 py-3 text-center text-xs text-muted-foreground">
              Nenhum cochilo ou volta a dormir neste período.
            </li>
          ) : (
            recent.map((s) => {
              const a = segmentAdvice(s);
              return (
                <li key={s.id} className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
                  <i
                    className="size-2.5 shrink-0 rounded-sm"
                    style={{ background: SLEEP_COLORS[s.kind] }}
                  />
                  <span className="w-11 shrink-0 tabular-nums text-muted-foreground">
                    {short(s.sleep_date)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    <strong>{s.kind === "back" ? "Voltou a dormir" : "Cochilo"}</strong> ·{" "}
                    {clock(s.start_at)}–{clock(s.end_at)}
                  </span>
                  <span
                    className={`shrink-0 tabular-nums font-bold ${a.tone === "alert" ? "text-rose-500" : a.tone === "warn" ? "text-amber-600 dark:text-amber-400" : ""}`}
                  >
                    {fmtMin(segMinutes(s))}
                  </span>
                  <button
                    type="button"
                    aria-label="Excluir registro"
                    onClick={() => onRemove(s)}
                    className="grid size-7 shrink-0 place-items-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 size={13} />
                  </button>
                </li>
              );
            })
          )}
        </ul>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex h-9 items-center justify-center gap-2 border border-border text-[13px] font-bold hover:bg-muted"
        >
          <Coffee size={15} /> Registrar cochilo ou volta a dormir
        </button>
      </div>
      <div className="border border-border bg-muted/30 p-3 text-xs leading-relaxed">
        <p className="text-sm font-bold">O que a pesquisa diz</p>
        <ul className="mt-1.5 grid gap-1.5">
          <li>
            <strong>Duração:</strong> 10 a 30 min melhora alerta, humor e memória. Acima de 30 min o
            corpo entra em sono profundo e o despertar costuma vir com lentidão (inércia do sono).
          </li>
          <li>
            <strong>Horário:</strong> início da tarde, por volta de 13h–15h, quando o alerta cai
            naturalmente. Depois das 15h o cochilo tende a atrasar o sono da noite.
          </li>
          <li>
            <strong>Cochilos longos:</strong> em grandes estudos, cochilos habituais acima de 60 min
            aparecem associados a mais risco cardiovascular e de mortalidade. Até 30 min não
            mostraram esse risco. É associação, não prova de causa.
          </li>
          <li>
            <strong>Voltar a dormir:</strong> acordar e retomar logo é normal. Ficar muito tempo
            acordado no meio do sono fragmenta a noite e reduz o descanso.
          </li>
          <li>
            <strong>Sinal de alerta:</strong> precisar de cochilo todo dia sem motivo claro pode
            indicar sono ruim à noite, efeito de remédio ou distúrbio do sono. Vale conversar com o
            médico. Quem tem insônia deve evitar cochilos.
          </li>
        </ul>
        <p className="mt-2 text-[10px] text-muted-foreground">
          Fontes: Mayo Clinic; NIOSH/CDC; Sleep (2015) e Sleep Medicine Reviews (2024), metanálises
          de coortes; Brooks & Lack, Sleep (2006).
        </p>
      </div>
    </div>
  );
}
