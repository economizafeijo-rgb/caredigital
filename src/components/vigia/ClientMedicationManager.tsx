import { Pane } from "./WindowDeck";
import { Retractable } from "./Retractable";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { NiceSelect } from "./NiceSelect";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  History,
  Pencil,
  Pill,
  Plus,
  Search,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { MissedDoseRegularizer } from "./MissedDoseRegularizer";
import { supabase } from "@/integrations/supabase/client";
import { acreAddDays, acreDateKey, acreDateTimeInput, acreTimeLabel } from "@/lib/acre-time";
import { useDialog } from "@/lib/dialog";
import { ensureUnlocked } from "@/lib/record-lock";
import { RecordInfo } from "./RecordInfo";
import { NextUpClock } from "./NextUpClock";
import { ExportPlanButton } from "./ExportPlanButton";
import { KineticsChart } from "./KineticsChart";
import { DRUGS, SUPPLEMENTS, findCompound, type DosePoint } from "@/lib/drug-kinetics";
import { supplementBenefits } from "@/lib/supplement-benefits";

export type ClientMedication = {
  id: string;
  name: string;
  category: string;
  dose: string;
  times: string[];
  instructions: string | null;
  active: boolean;
  created_at?: string | null;
};
type Intake = {
  medication_id: string;
  taken_on: string;
  slot: string;
  taken_at?: string | null;
  /** Quantas unidades (2 comprimidos, 20 gotas). Sem a coluna no banco, vale 1. */
  quantity?: number | null;
  unit?: string | null;
};
/** Unidades para o campo "Quantidade" do registro de dose. */
const DOSE_UNITS = ["comprimido", "cápsula", "gota", "ml", "sachê", "aplicação", "dose"];
const unitLabel = (u: string | null | undefined, q: number) =>
  !u ? "" : q === 1 || u === "ml" ? u : u.endsWith("ão") ? u.replace(/ão$/, "ões") : `${u}s`;
const fmtQty = (q: number) => q.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
type LibraryMed = { name: string; dose: string; times: string[]; use: string; tip: string };
type Category = { key: string; label: string; image: string; gradient: string; meds: LibraryMed[] };

/** Biblioteca educativa: apresentações comuns no Brasil. A dose e o horário corretos são os da receita. */
export const medicationLibrary: Category[] = [
  {
    key: "dor",
    label: "Dor e febre",
    image: "/images/med-dor.webp",
    gradient: "from-rose-600 to-orange-500",
    meds: [
      {
        name: "Dipirona",
        dose: "500 mg",
        times: ["08:00", "14:00", "20:00"],
        use: "Dor e febre",
        tip: "Respeite o intervalo mínimo de 6 horas.",
      },
      {
        name: "Paracetamol",
        dose: "750 mg",
        times: ["08:00", "16:00", "00:00"],
        use: "Dor e febre",
        tip: "Não ultrapasse a dose diária indicada; cuidado com o fígado.",
      },
      {
        name: "Ibuprofeno",
        dose: "400 mg",
        times: ["08:00", "16:00"],
        use: "Dor e inflamação",
        tip: "Tome após as refeições para proteger o estômago.",
      },
    ],
  },
  {
    key: "estomago",
    label: "Estômago e digestão",
    image: "/images/med-estomago.webp",
    gradient: "from-emerald-600 to-teal-500",
    meds: [
      {
        name: "Omeprazol",
        dose: "20 mg",
        times: ["07:00"],
        use: "Gastrite e refluxo",
        tip: "Em jejum, 30 minutos antes do café da manhã.",
      },
      {
        name: "Lansoprazol",
        dose: "30 mg",
        times: ["07:00"],
        use: "Gastrite e úlcera",
        tip: "Em jejum, antes do café da manhã.",
      },
      {
        name: "Domperidona",
        dose: "10 mg",
        times: ["07:30", "11:30", "18:30"],
        use: "Náusea e digestão lenta",
        tip: "15 a 30 minutos antes das refeições.",
      },
    ],
  },
  {
    key: "coracao",
    label: "Pressão e coração",
    image: "/images/med-coracao.webp",
    gradient: "from-sky-600 to-indigo-500",
    meds: [
      {
        name: "Losartana",
        dose: "50 mg",
        times: ["08:00"],
        use: "Pressão alta",
        tip: "Tome sempre no mesmo horário.",
      },
      {
        name: "Hidroclorotiazida",
        dose: "25 mg",
        times: ["08:00"],
        use: "Pressão alta (diurético)",
        tip: "Prefira pela manhã para não interromper o sono.",
      },
      {
        name: "Sinvastatina",
        dose: "20 mg",
        times: ["21:00"],
        use: "Colesterol",
        tip: "Costuma ser tomada à noite.",
      },
    ],
  },
  {
    key: "diabetes",
    label: "Diabetes",
    image: "/images/caredigital-medicamentos.webp",
    gradient: "from-violet-600 to-fuchsia-500",
    meds: [
      {
        name: "Metformina",
        dose: "850 mg",
        times: ["08:00", "20:00"],
        use: "Diabetes tipo 2",
        tip: "Junto ou logo após as refeições.",
      },
      {
        name: "Glibenclamida",
        dose: "5 mg",
        times: ["07:30"],
        use: "Diabetes tipo 2",
        tip: "Antes do café da manhã; não pule refeições.",
      },
    ],
  },
  {
    key: "alergia",
    label: "Alergia e respiração",
    image: "/images/med-alergia.webp",
    gradient: "from-amber-500 to-orange-500",
    meds: [
      {
        name: "Loratadina",
        dose: "10 mg",
        times: ["08:00"],
        use: "Alergia e rinite",
        tip: "Uma vez ao dia; causa pouca sonolência.",
      },
      {
        name: "Dexclorfeniramina",
        dose: "2 mg",
        times: ["08:00", "16:00", "22:00"],
        use: "Alergia",
        tip: "Pode dar sono: evite dirigir.",
      },
    ],
  },
  {
    key: "antibiotico",
    label: "Antibióticos",
    image: "/images/med-antibiotico.webp",
    gradient: "from-pink-600 to-rose-500",
    meds: [
      {
        name: "Amoxicilina",
        dose: "500 mg",
        times: ["06:00", "14:00", "22:00"],
        use: "Infecções bacterianas",
        tip: "Complete todos os dias do tratamento, mesmo se melhorar.",
      },
      {
        name: "Azitromicina",
        dose: "500 mg",
        times: ["08:00"],
        use: "Infecções bacterianas",
        tip: "Uma vez ao dia, pelo número de dias da receita.",
      },
    ],
  },
  {
    key: "suplementos",
    label: "Suplementos",
    image: "/images/med-coracao.webp",
    gradient: "from-emerald-600 to-teal-500",
    meds: [
      {
        name: "Magnésio (glicinato)",
        dose: "300 mg",
        times: ["21:00"],
        use: "Músculos, sono e redução do cansaço",
        tip: "Prefira à noite; o excesso pode soltar o intestino. Limite de suplemento: 350 mg/dia.",
      },
      {
        name: "Magnésio + vitamina B6",
        dose: "300 mg",
        times: ["21:00"],
        use: "Músculos, sono e cansaço",
        tip: "Não some com outro magnésio sem orientação.",
      },
      {
        name: "Vitamina D3",
        dose: "2000 UI",
        times: ["08:00"],
        use: "Ossos, imunidade e músculos",
        tip: "Tome com a refeição que tem gordura.",
      },
      {
        name: "Ômega 3",
        dose: "1000 mg",
        times: ["12:00"],
        use: "Coração e triglicerídeos",
        tip: "Com a refeição, para reduzir o refluxo de gosto.",
      },
      {
        name: "Creatina",
        dose: "3 g",
        times: ["08:00"],
        use: "Força e desempenho no treino",
        tip: "Todo dia, também nos dias sem treino; beba água.",
      },
    ],
  },
  {
    key: "elemento_x",
    label: "Elemento X",
    image: "/images/med-dor.webp",
    gradient: "from-violet-600 to-indigo-500",
    meds: ["5", "10", "20"].map((mg) => ({
      name: "Elemento X",
      dose: `${mg} mg`,
      times: ["20:00"],
      use: "Comprimido de uso sob demanda",
      tip: "Tome só na dose da receita, no máximo uma vez ao dia, e registre o horário real.",
    })),
  },
];
const categoryOf = (key: string) => medicationLibrary.find((c) => c.key === key);

const localKey = (id: string, kind: string) => `caredigital-medications-${kind}-${id}`;
const readLocal = <T,>(key: string): T[] => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
};
const writeLocal = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* indisponível */
  }
};

/** Valida e normaliza o cadastro; devolve a mensagem de erro ou os dados prontos. */
export function validateMedication(
  draft: Partial<ClientMedication>,
): { error: string } | { value: Omit<ClientMedication, "id"> } {
  const name = (draft.name ?? "").trim(),
    dose = (draft.dose ?? "").trim();
  const times = Array.from(
    new Set((draft.times ?? []).filter((t) => /^\d{2}:\d{2}$/.test(t))),
  ).sort();
  if (name.length < 2) return { error: "Informe o nome do medicamento." };
  if (!dose) return { error: "Informe a dose (ex.: 500 mg, 1 comprimido)." };
  if (!times.length) return { error: "Adicione pelo menos um horário." };
  if (times.length > 8) return { error: "Use no máximo 8 horários por dia." };
  return {
    value: {
      name,
      dose,
      times,
      category: draft.category ?? "outros",
      instructions: draft.instructions?.trim() || null,
      active: draft.active ?? true,
    },
  };
}

function ConfirmDialog({
  title,
  children,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-card shadow-2xl">
        <div
          className={`flex items-center gap-3 p-5 text-primary-foreground ${danger ? "bg-gradient-to-r from-rose-600 to-red-500" : "bg-primary"}`}
        >
          {danger ? <AlertTriangle size={26} /> : <CheckCircle2 size={26} />}
          <h3 className="text-lg font-bold">{title}</h3>
        </div>
        <div className="p-5 text-sm">
          {children}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-11 rounded-xl border border-border px-5 text-sm font-bold hover:bg-muted"
            >
              Cancelar
            </button>
            <button
              type="button"
              autoFocus
              onClick={onConfirm}
              className={`h-11 rounded-xl px-5 text-sm font-bold text-primary-foreground shadow-sm hover:brightness-110 ${danger ? "bg-red-600" : "bg-primary"}`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdherenceRing({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div
      className="relative size-12 shrink-0"
      role="img"
      aria-label={`${done} de ${total} doses tomadas`}
    >
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <circle cx="60" cy="60" r="52" fill="none" stroke="#ffffff1f" strokeWidth="12" />
        {total > 0 &&
          Array.from({ length: total }, (_, i) => {
            const seg = 100 / total,
              gap = total > 1 ? Math.min(3, seg * 0.25) : 0;
            return (
              <circle
                key={i}
                cx="60"
                cy="60"
                r="52"
                fill="none"
                pathLength={100}
                strokeWidth="12"
                strokeLinecap="butt"
                stroke={i < done ? "var(--color-white)" : "#ffffff30"}
                strokeDasharray={`${seg - gap} ${100 - seg + gap}`}
                strokeDashoffset={-i * seg}
                className="nv-dot-in"
                style={{ animationDelay: `${i * 70}ms`, transition: "stroke .5s" }}
              />
            );
          })}
      </svg>
      <span className="absolute inset-0 grid place-items-center text-center leading-none">
        <span>
          <strong className="block text-[13px] font-extrabold tabular-nums">{pct}%</strong>
        </span>
      </span>
    </div>
  );
}

type Dose = { med: ClientMedication; slot: string; at: number; taken: boolean };
/** Linha do dia com cada dose no seu horário: verde tomada, âmbar atrasada, rosa a tomar. */
function DoseTimeline({
  doses,
  onPick,
  bare = false,
}: {
  doses: Dose[];
  onPick: (d: Dose) => void;
  bare?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const now = Date.now();
  const dayStart = doses.length
    ? doses[0].at -
      (Number(doses[0].slot.slice(0, 2)) * 60 + Number(doses[0].slot.slice(3))) * 60_000
    : now;
  const pos = (t: number) => Math.min(100, Math.max(0, ((t - dayStart) / 86_400_000) * 100));
  const lanes = new Map<string, number>();
  const placed = doses.map((d) => {
    const k = d.slot;
    const l = lanes.get(k) ?? 0;
    lanes.set(k, l + 1);
    return { d, lane: l };
  });
  const hd = hover === null ? null : placed[hover];
  return (
    <figure className={bare ? "" : "rounded-2xl border border-border bg-card p-3 sm:p-4"}>
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="block text-sm font-bold">Doses ao longo do dia</strong>
          <span className="text-xs text-muted-foreground">
            Toque em uma dose para registrar ou desfazer
          </span>
        </span>
        <span className="flex gap-3 text-[11px] font-semibold text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-full bg-emerald-500" /> Tomada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-full bg-amber-500" /> Atrasada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-full bg-rose-500" /> A tomar
          </span>
        </span>
      </figcaption>
      <div className="relative mt-4 h-28 select-none" onPointerLeave={() => setHover(null)}>
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-muted">
          <i
            className="block h-full rounded-full bg-gradient-to-r from-rose-500/30 to-pink-400/40 transition-[width] duration-700"
            style={{ width: `${pos(now)}%` }}
          />
        </div>
        <span
          className="absolute top-1 bottom-1 w-px bg-rose-500/70"
          style={{ left: `${pos(now)}%` }}
          aria-hidden="true"
        >
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white">
            agora
          </span>
        </span>
        {placed.map(({ d, lane }, i) => {
          const late = !d.taken && d.at < now;
          return (
            <button
              key={d.med.id + d.slot}
              type="button"
              onClick={() => onPick(d)}
              onPointerEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${d.med.name} ${d.slot}: ${d.taken ? "tomada" : late ? "atrasada" : "a tomar"}`}
              className={`nv-dot-in absolute grid size-8 -translate-x-1/2 place-items-center rounded-full border-2 border-card text-white shadow-md transition-transform hover:scale-125 focus-visible:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${d.taken ? "bg-emerald-700" : late ? "bg-amber-500" : "bg-rose-500"}`}
              style={{
                left: `${pos(d.at)}%`,
                top: `calc(50% - 16px + ${(lane % 2 ? 1 : -1) * Math.ceil(lane / 2) * 26}px)`,
                animationDelay: `${150 + i * 60}ms`,
              }}
            >
              {d.taken ? <Check size={14} /> : <Pill size={13} />}
            </button>
          );
        })}
        {hd && (
          <div
            className="pointer-events-none absolute -top-2 z-10 w-44 -translate-x-1/2 -translate-y-full rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
            style={{ left: `${Math.min(88, Math.max(12, pos(hd.d.at)))}%` }}
          >
            <strong className="block truncate">{hd.d.med.name}</strong>
            {hd.d.slot} · {hd.d.med.dose}
            <span className="block text-white/70">
              {hd.d.taken ? "Tomada" : hd.d.at < now ? "Atrasada" : "A tomar"}
            </span>
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-between text-[11px] font-semibold text-muted-foreground">
        {["00h", "06h", "12h", "18h", "24h"].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
    </figure>
  );
}

/** Relógio ao vivo: mostra a hora exata que será gravada ao confirmar. */
function LiveClockLine() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const text = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "America/Rio_Branco",
  }).format(now);
  return (
    <p className="mt-2 flex items-center gap-1.5 text-sm">
      <Clock size={14} className="text-rose-500" /> Será registrada às{" "}
      <strong className="tabular-nums">{text}</strong>
    </p>
  );
}

/** Efeito no organismo: escolhe o medicamento e mostra o gráfico de concentração e efeito. */
function MedicationEffect({
  meds,
  intakes,
  doses,
  day,
  patientId,
  ownerId,
  remote,
  onChanged,
}: {
  meds: ClientMedication[];
  intakes: Intake[];
  doses: Array<{ med: ClientMedication; slot: string; at: number; taken: boolean }>;
  day: string;
  patientId: string;
  ownerId: string;
  remote: boolean;
  onChanged: () => void;
}) {
  const dbx = supabase as any;
  const dlg = useDialog();
  const field = "mt-1 block h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm";
  const [hist, setHist] = useState<Intake[]>([]);
  const [tick, setTick] = useState(0);
  const [logOpen, setLogOpen] = useState(false);
  useEffect(() => {
    const open = () => {
      setErr("");
      setWhen(acreDateTimeInput());
      setLogOpen(true);
    };
    window.addEventListener("nv-med-oneoff", open);
    return () => window.removeEventListener("nv-med-oneoff", open);
  }, []);
  const [pickOpt, setPickOpt] = useState("");
  const [customName, setCustomName] = useState("");
  const [doseText, setDoseText] = useState("");
  const [qty, setQty] = useState(1);
  const [unit, setUnit] = useState("comprimido");
  const [when, setWhen] = useState(() => acreDateTimeInput());
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const mine = useMemo(
    () =>
      meds
        .filter((m) => m.active)
        .map((m) => ({
          med: m,
          compound: findCompound(m.name, "medicamento") ?? findCompound(m.name, "suplemento"),
        }))
        .filter((x) => x.compound),
    [meds],
  );
  const [sel, setSel] = useState<string>("");
  const [explore, setExplore] = useState("dipirona");
  const allCompounds = useMemo(() => [...DRUGS, ...SUPPLEMENTS], []);
  const current = mine.find((x) => x.med.id === sel) ?? mine[0] ?? null;
  const compound = current?.compound ?? allCompounds.find((d) => d.key === explore) ?? DRUGS[0];
  const benefits = supplementBenefits[compound.key];
  const curId = current?.med.id;
  useEffect(() => {
    if (!curId) return setHist([]);
    let active = true;
    if (!remote) {
      setHist(
        readLocal<Intake>(localKey(patientId, "intakes")).filter((x) => x.medication_id === curId),
      );
      return;
    }
    const q = (cols: string) =>
      dbx
        .from("care_client_medication_intakes")
        .select(cols)
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .eq("medication_id", curId)
        .gte("taken_on", acreAddDays(day, -10))
        .order("taken_on");
    // Sem as colunas de quantidade (SQL ainda não aplicado), lê como antes.
    void q("medication_id,taken_on,slot,taken_at,quantity,unit")
      .then((r: any) => (r.error ? q("medication_id,taken_on,slot,taken_at") : r))
      .then((r: any) => active && setHist(r.data ?? []));
    return () => {
      active = false;
    };
  }, [curId, remote, patientId, ownerId, day, tick, intakes, dbx]);
  const stamp = (i: Intake) =>
    i.taken_at ? Date.parse(i.taken_at) : Date.parse(`${i.taken_on}T${i.slot}:00-05:00`);
  const options = useMemo(() => {
    const own = meds
      .filter((m) => m.active)
      .map((m) => ({ value: `m:${m.id}`, label: `${m.name} · ${m.dose}` }));
    const have = new Set(meds.map((m) => `${m.name}|${m.dose}`.toLowerCase()));
    const lib = medicationLibrary.flatMap((c) =>
      c.meds
        .filter((m) => !have.has(`${m.name}|${m.dose}`.toLowerCase()))
        .map((m) => ({ value: `l:${c.key}|${m.name}|${m.dose}`, label: `${m.name} · ${m.dose}` })),
    );
    return [{ value: "custom", label: "Outro: digitar o nome e a dose" }, ...own, ...lib];
  }, [meds]);
  const logPick =
    pickOpt ||
    (current
      ? `m:${current.med.id}`
      : (options.find((o) => o.value !== "custom")?.value ?? "custom"));
  /** Nome e dose da opção escolhida (a dose pode ser trocada no campo). */
  const picked = useMemo(() => {
    if (logPick === "custom") return { name: "", dose: "", cat: "outros" };
    if (logPick.startsWith("m:")) {
      const m = meds.find((x) => x.id === logPick.slice(2));
      return { name: m?.name ?? "", dose: m?.dose ?? "", cat: m?.category ?? "outros" };
    }
    const [cat, name, dose] = logPick.slice(2).split("|");
    return { name, dose, cat };
  }, [logPick, meds]);
  useEffect(() => setDoseText(picked.dose), [picked.dose]);

  async function saveOneOff() {
    if (saving || !logPick) return;
    const at = Date.parse(`${when}:00-05:00`);
    if (!Number.isFinite(at)) return setErr("Informe a data e o horário.");
    if (at > Date.now() + 60_000) return setErr("Informe um horário que já passou.");
    setSaving(true);
    setErr("");
    const name = (logPick === "custom" ? customName : picked.name).trim();
    const dose = doseText.trim();
    if (!name) {
      setSaving(false);
      return setErr("Informe o nome do medicamento.");
    }
    if (!dose) {
      setSaving(false);
      return setErr("Informe a dose (ex.: 500 mg, 20 gotas, 5 ml).");
    }
    if (!(qty > 0)) {
      setSaving(false);
      return setErr("Informe a quantidade.");
    }
    // Mesmo nome e dose já cadastrados: usa o que existe; senão cria (sem horários).
    const same = meds.find(
      (m) => `${m.name}|${m.dose}`.toLowerCase() === `${name}|${dose}`.toLowerCase(),
    );
    let medId =
      logPick.startsWith("m:") && dose.toLowerCase() === picked.dose.toLowerCase()
        ? logPick.slice(2)
        : (same?.id ?? "");
    if (!medId) {
      const row = {
        name,
        dose,
        times: [],
        category: picked.cat || "outros",
        instructions: null,
        active: true,
      };
      if (remote) {
        const r = await dbx
          .from("care_client_medications")
          .insert({ ...row, patient_id: patientId, owner_id: ownerId })
          .select("id")
          .single();
        if (r.error || !r.data) {
          setSaving(false);
          const m = (r.error as { message?: string } | null)?.message ?? "";
          return setErr(
            /times_check|check constraint/i.test(m)
              ? "O banco ainda não aceita medicamento sem horário. Rode o SQL de atualização e tente de novo."
              : `Não foi possível salvar${m ? `: ${m}` : ". Tente de novo."}`,
          );
        }
        medId = r.data.id;
      } else {
        medId = crypto.randomUUID();
        writeLocal(localKey(patientId, "list"), [...meds, { ...row, id: medId }]);
      }
    }
    const taken_at = new Date(at).toISOString();
    const taken_on = acreDateKey(new Date(at));
    const slot = acreTimeLabel(at);
    if (remote) {
      const base = {
        medication_id: medId,
        patient_id: patientId,
        owner_id: ownerId,
        taken_on,
        slot,
        taken_at,
      };
      let r = await dbx
        .from("care_client_medication_intakes")
        .upsert({ ...base, quantity: qty, unit }, { onConflict: "medication_id,taken_on,slot" });
      // Banco ainda sem as colunas de quantidade: salva a dose mesmo assim.
      if (r.error && /quantity|unit|column/i.test(r.error.message ?? ""))
        r = await dbx
          .from("care_client_medication_intakes")
          .upsert(base, { onConflict: "medication_id,taken_on,slot" });
      if (r.error) {
        setSaving(false);
        return setErr("Não foi possível salvar. Tente de novo.");
      }
    } else {
      writeLocal(localKey(patientId, "intakes"), [
        ...readLocal<Intake>(localKey(patientId, "intakes")),
        { medication_id: medId, taken_on, slot, taken_at, quantity: qty, unit },
      ]);
    }
    setSaving(false);
    setLogOpen(false);
    setQty(1);
    setCustomName("");
    setSel(medId);
    setTick((x) => x + 1);
    onChanged();
  }

  async function removeDose(i: Intake) {
    const ok = await dlg.confirm(
      "Apagar este registro?",
      `${current?.med.name}, ${i.taken_on.split("-").reverse().join("/")} às ${i.slot}.`,
      true,
      "Apagar",
    );
    if (!ok) return;
    if (remote)
      await dbx
        .from("care_client_medication_intakes")
        .delete()
        .eq("medication_id", i.medication_id)
        .eq("taken_on", i.taken_on)
        .eq("slot", i.slot)
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId);
    else
      writeLocal(
        localKey(patientId, "intakes"),
        readLocal<Intake>(localKey(patientId, "intakes")).filter(
          (x) =>
            !(
              x.medication_id === i.medication_id &&
              x.taken_on === i.taken_on &&
              x.slot === i.slot
            ),
        ),
      );
    setTick((x) => x + 1);
    onChanged();
  }
  const points: DosePoint[] = current
    ? [
        ...hist.map((i) => ({ at: stamp(i) })),
        ...doses
          .filter((d) => d.med.id === current.med.id && !d.taken && d.at > now)
          .map((d) => ({ at: d.at, projected: true })),
      ]
    : [];
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setErr("");
          setWhen(acreDateTimeInput());
          setLogOpen(true);
        }}
        className="mb-2 inline-flex h-9 w-full items-center justify-center gap-1.5 bg-primary text-sm font-bold text-primary-foreground hover:brightness-110"
      >
        <Plus size={15} /> Registrar dose tomada (sem programar)
      </button>
      <div className="flex flex-wrap gap-1.5">
        {mine.map(({ med }) => (
          <button
            key={med.id}
            type="button"
            onClick={() => setSel(med.id)}
            aria-pressed={current?.med.id === med.id}
            className={`h-8 border px-2.5 text-xs font-bold transition ${current?.med.id === med.id ? "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-200" : "border-border hover:bg-muted"}`}
          >
            {med.name}
          </button>
        ))}
      </div>
      {!current && (
        <label className="mt-1 block text-xs font-semibold">
          Veja como age (simulação de uma dose tomada agora)
          <select
            className="field mt-1 block h-10 w-full text-sm"
            value={explore}
            onChange={(e) => setExplore(e.target.value)}
          >
            {allCompounds.map((d) => (
              <option key={d.key} value={d.key}>
                {d.label} · {d.group}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="mb-2 mt-2 text-xs text-muted-foreground">
        {current
          ? `${current.med.name}: curva com as doses que você registrou hoje (círculos cheios) e as previstas (vazios).`
          : "Cadastre seus medicamentos para ver a curva com os seus horários reais."}
      </p>
      <KineticsChart compound={compound} doses={points} now={now} accent="#e11d48" />
      {benefits && (
        <div className="mt-2 border border-border bg-muted/30 p-2.5 text-xs">
          <p className="font-bold">Para que serve</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
            {benefits.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}
      {current && hist.length > 0 && (
        <ul className="mt-2 divide-y divide-border border border-border text-xs">
          {[...hist]
            .reverse()
            .slice(0, 8)
            .map((i) => (
              <li key={`${i.taken_on}|${i.slot}`} className="flex items-center gap-2 px-2 py-1.5">
                <span className="flex-1">
                  {i.taken_on.split("-").reverse().join("/")} às{" "}
                  <strong className="tabular-nums">
                    {i.taken_at ? acreTimeLabel(i.taken_at) : i.slot}
                  </strong>
                  <span className="text-muted-foreground">
                    {" · "}
                    {i.quantity && (i.quantity !== 1 || i.unit)
                      ? `${fmtQty(Number(i.quantity))}${i.unit ? ` ${unitLabel(i.unit, Number(i.quantity))}` : "×"} de `
                      : ""}
                    {current.med.dose}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label="Apagar registro"
                  onClick={() => void removeDose(i)}
                  className="p-1 text-muted-foreground hover:text-destructive"
                >
                  <X size={14} />
                </button>
              </li>
            ))}
        </ul>
      )}
      {logOpen && (
        <div
          className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar dose tomada"
        >
          <div className="w-full max-w-sm rounded-3xl bg-card p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Registrar dose tomada</h3>
              <button
                type="button"
                onClick={() => setLogOpen(false)}
                aria-label="Fechar"
                className="grid size-9 place-items-center rounded-lg hover:bg-muted"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Só anota o que você tomou e quando. Não cria horários nem lembretes.
            </p>
            <div className="mt-3 grid gap-3 text-sm font-semibold">
              <label>
                Medicamento e dose
                <select
                  autoComplete="off"
                  className={`${field} h-11`}
                  value={logPick}
                  onChange={(e) => setPickOpt(e.target.value)}
                >
                  {options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              {logPick === "custom" && (
                <label>
                  Nome do medicamento
                  <input
                    autoComplete="off"
                    className={field}
                    value={customName}
                    placeholder="Ex.: Dipirona"
                    onChange={(e) => setCustomName(e.target.value)}
                  />
                </label>
              )}
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-2">
                <label>
                  Dose de cada
                  <input
                    autoComplete="off"
                    className={field}
                    value={doseText}
                    placeholder="500 mg"
                    onChange={(e) => setDoseText(e.target.value)}
                  />
                </label>
                <div>
                  Quantidade
                  <div className="mt-1 flex h-11 items-stretch overflow-hidden rounded-xl border border-border bg-surface">
                    <button
                      type="button"
                      aria-label="Menos"
                      disabled={qty <= 0.5}
                      onClick={() =>
                        setQty((v) => Math.max(0.5, Math.round((v - (v <= 1 ? 0.5 : 1)) * 2) / 2))
                      }
                      className="w-9 shrink-0 text-lg hover:bg-muted disabled:opacity-40"
                    >
                      −
                    </button>
                    <input
                      inputMode="decimal"
                      aria-label="Quantidade"
                      className="w-full min-w-0 bg-transparent text-center font-bold tabular-nums"
                      value={fmtQty(qty)}
                      onChange={(e) => {
                        const v = Number(e.target.value.replace(",", "."));
                        if (Number.isFinite(v) && v >= 0) setQty(Math.min(1000, v));
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Mais"
                      onClick={() =>
                        setQty((v) => Math.min(1000, Math.round((v + (v < 1 ? 0.5 : 1)) * 2) / 2))
                      }
                      className="w-9 shrink-0 text-lg hover:bg-muted"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
              <label>
                Unidade
                <select
                  className={`${field} h-11`}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                >
                  {DOSE_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
              <p className="-mt-1 text-xs font-normal text-muted-foreground">
                Vai registrar: {fmtQty(qty)} {unitLabel(unit, qty)} de{" "}
                {(logPick === "custom" ? customName : picked.name) || "…"} {doseText || ""}
              </p>
              <label>
                Quando tomou
                <input
                  autoComplete="off"
                  type="datetime-local"
                  className={field}
                  value={when}
                  max={acreDateTimeInput()}
                  onChange={(e) => setWhen(e.target.value)}
                />
              </label>
            </div>
            {err && <p className="mt-2 text-xs font-semibold text-destructive">{err}</p>}
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveOneOff()}
              className="mt-4 h-11 w-full rounded-xl bg-primary text-sm font-bold text-primary-foreground disabled:opacity-60"
            >
              {saving ? "Salvando…" : "Registrar e ver a curva"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type Pending =
  | { kind: "save"; value: Omit<ClientMedication, "id">; id?: string }
  | { kind: "delete"; med: ClientMedication }
  | { kind: "take"; med: ClientMedication; slot: string; taken: boolean };

export function ClientMedicationManager({
  patientId,
  ownerId,
}: {
  patientId: string;
  ownerId: string;
}) {
  const [meds, setMeds] = useState<ClientMedication[]>([]);
  const [intakes, setIntakes] = useState<Intake[]>([]);
  const [remote, setRemote] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState<Partial<ClientMedication> | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [category, setCategory] = useState(medicationLibrary[0].key);
  const [libQuery, setLibQuery] = useState("");
  const [openLib, setOpenLib] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [editTake, setEditTake] = useState<{
    med: ClientMedication;
    slot: string;
    medId: string;
    time: string;
  } | null>(null);
  const dialog = useDialog();
  /** Depois de 24 h, editar ou excluir pede a senha de segurança. */
  const guard = (at: string | null | undefined) => ensureUnlocked(at, dialog.prompt, dialog.notify);
  const day = acreDateKey();
  const db = supabase as any;

  useEffect(() => {
    let active = true;
    void Promise.all([
      db
        .from("care_client_medications")
        .select("id,name,category,dose,times,instructions,active,created_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .order("created_at"),
      db
        .from("care_client_medication_intakes")
        .select("medication_id,taken_on,slot,taken_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .eq("taken_on", day),
    ]).then(([m, i]: any[]) => {
      if (!active) return;
      if (m.error || i.error) {
        setRemote(false);
        setMeds(readLocal(localKey(patientId, "list")));
        setIntakes(
          readLocal<Intake>(localKey(patientId, "intakes")).filter((x) => x.taken_on === day),
        );
      } else {
        setRemote(true);
        setMeds(m.data ?? []);
        setIntakes(i.data ?? []);
      }
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [patientId, ownerId, day, reload]);

  const doses = useMemo(() => {
    const taken = new Set(intakes.map((i) => `${i.medication_id}|${i.slot}`));
    return meds
      .filter((m) => m.active)
      .flatMap((med) =>
        med.times.map((slot) => ({
          med,
          slot,
          at: Date.parse(`${day}T${slot}:00-05:00`),
          taken: taken.has(`${med.id}|${slot}`),
        })),
      )
      .sort((a, b) => a.at - b.at);
  }, [meds, intakes, day]);
  const next = doses.find((d) => !d.taken && d.at >= Date.now() - 60 * 60_000);
  const done = doses.filter((d) => d.taken).length;
  const late = doses.filter((d) => !d.taken && d.at < Date.now()).length;

  const clock = (iso: string | null | undefined) =>
    iso
      ? new Intl.DateTimeFormat("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "America/Rio_Branco",
        }).format(Date.parse(iso))
      : "";

  /** Marcar como tomada é livre; desfazer um registro tomado passa pela trava de 24 h. */
  async function pickDose(med: ClientMedication, slot: string, taken: boolean) {
    if (taken) {
      const at = intakes.find((x) => x.medication_id === med.id && x.slot === slot)?.taken_at;
      if (!(await guard(at ?? day))) return;
    }
    setPending({ kind: "take", med, slot, taken });
  }

  async function openEditTake(med: ClientMedication, slot: string) {
    const row = intakes.find((x) => x.medication_id === med.id && x.slot === slot);
    if (!(await guard(row?.taken_at ?? day))) return;
    setMessage(null);
    setEditTake({ med, slot, medId: med.id, time: clock(row?.taken_at) || slot });
  }

  async function saveTake() {
    if (!editTake) return;
    const e = editTake;
    const newMed = meds.find((m) => m.id === e.medId);
    const when = Date.parse(`${day}T${e.time}:00-05:00`);
    if (!newMed || !Number.isFinite(when))
      return setMessage({ ok: false, text: "Escolha o medicamento e um horário válido." });
    if (when > Date.now() + 60_000)
      return setMessage({ ok: false, text: "Informe um horário que já passou." });
    const sameMed = e.medId === e.med.id;
    const toMin = (hhmm: string) => {
      const [h, m] = hhmm.split(":").map(Number);
      return h * 60 + m;
    };
    const slot = sameMed
      ? e.slot
      : newMed.times.length
        ? newMed.times.reduce((best, t) =>
            Math.abs(toMin(t) - toMin(e.time)) < Math.abs(toMin(best) - toMin(e.time)) ? t : best,
          )
        : e.time;
    if (!sameMed && intakes.some((x) => x.medication_id === newMed.id && x.slot === slot))
      return setMessage({
        ok: false,
        text: `${newMed.name} já tem dose registrada no horário das ${slot}.`,
      });
    const ok = await dialog.confirm(
      "Confirmar alteração?",
      `${e.med.name} (${e.slot}) passa a ${newMed.name} · ${newMed.dose}, tomada às ${e.time}.`,
      false,
      "Sim, alterar",
    );
    if (!ok) return;
    const iso = new Date(when).toISOString();
    const patch = { medication_id: newMed.id, slot, taken_at: iso };
    if (remote) {
      const r = await db
        .from("care_client_medication_intakes")
        .update(patch)
        .eq("medication_id", e.med.id)
        .eq("taken_on", day)
        .eq("slot", e.slot)
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .select("slot");
      if (r.error || !r.data?.length)
        return setMessage({
          ok: false,
          text: "Não foi possível alterar o registro. Tente de novo.",
        });
    } else {
      const all = readLocal<Intake>(localKey(patientId, "intakes"));
      writeLocal(
        localKey(patientId, "intakes"),
        all.map((x) =>
          x.taken_on === day && x.medication_id === e.med.id && x.slot === e.slot
            ? { ...x, ...patch }
            : x,
        ),
      );
    }
    setIntakes((prev) =>
      prev.map((x) =>
        x.medication_id === e.med.id && x.slot === e.slot && x.taken_on === day
          ? { ...x, ...patch }
          : x,
      ),
    );
    setEditTake(null);
    setMessage({ ok: true, text: `Registro alterado: ${newMed.name} às ${e.time}.` });
  }

  function requestSave() {
    if (!draft) return;
    const result = validateMedication(draft);
    if ("error" in result) return setMessage({ ok: false, text: result.error });
    setMessage(null);
    setPending({ kind: "save", value: result.value, id: draft.id });
  }

  async function confirm() {
    if (!pending) return;
    const p = pending;
    setPending(null);
    // Hora exata do clique em registrar (não a do horário previsto).
    const takenAtIso = new Date().toISOString();
    let error: unknown = null,
      text = "";
    if (p.kind === "save") {
      if (remote)
        error = (
          p.id
            ? await db.from("care_client_medications").update(p.value).eq("id", p.id)
            : await db
                .from("care_client_medications")
                .insert({ ...p.value, patient_id: patientId, owner_id: ownerId })
        ).error;
      else
        writeLocal(
          localKey(patientId, "list"),
          p.id
            ? meds.map((m) => (m.id === p.id ? { ...m, ...p.value } : m))
            : [...meds, { ...p.value, id: crypto.randomUUID() }],
        );
      text = `${p.value.name} ${p.id ? "atualizado" : "cadastrado"} com ${p.value.times.length} horário(s).`;
      setDraft(null);
    } else if (p.kind === "delete") {
      if (remote)
        error = (await db.from("care_client_medications").delete().eq("id", p.med.id)).error;
      else
        writeLocal(
          localKey(patientId, "list"),
          meds.filter((m) => m.id !== p.med.id),
        );
      text = `${p.med.name} excluído.`;
    } else {
      if (remote)
        error = (
          p.taken
            ? await db
                .from("care_client_medication_intakes")
                .delete()
                .eq("medication_id", p.med.id)
                .eq("taken_on", day)
                .eq("slot", p.slot)
            : await db.from("care_client_medication_intakes").upsert(
                {
                  medication_id: p.med.id,
                  patient_id: patientId,
                  owner_id: ownerId,
                  taken_on: day,
                  slot: p.slot,
                  taken_at: takenAtIso,
                },
                { onConflict: "medication_id,taken_on,slot", ignoreDuplicates: true },
              )
        ).error;
      // Atualiza a tela na hora: a dose aparece como tomada (ou pendente) sem esperar a nova leitura.
      if (!error)
        setIntakes((prev) =>
          p.taken
            ? prev.filter((x) => !(x.medication_id === p.med.id && x.slot === p.slot))
            : prev.some((x) => x.medication_id === p.med.id && x.slot === p.slot)
              ? prev
              : [
                  ...prev,
                  { medication_id: p.med.id, taken_on: day, slot: p.slot, taken_at: takenAtIso },
                ],
        );
      else {
        const all = readLocal<Intake>(localKey(patientId, "intakes")).filter(
          (x) => x.taken_on === day,
        );
        writeLocal(
          localKey(patientId, "intakes"),
          p.taken
            ? all.filter((x) => !(x.medication_id === p.med.id && x.slot === p.slot))
            : [
                ...all,
                { medication_id: p.med.id, taken_on: day, slot: p.slot, taken_at: takenAtIso },
              ],
        );
      }
      text = p.taken
        ? `Registro de ${p.med.name} (${p.slot}) desfeito.`
        : `${p.med.name} ${p.med.dose} das ${p.slot} registrado como tomado.`;
    }
    const reason = (error as { message?: string } | null)?.message;
    setMessage(
      error
        ? {
            ok: false,
            text: `Não foi possível concluir${reason ? `: ${reason}` : ". Tente novamente."}`,
          }
        : { ok: true, text },
    );
    setReload((v) => v + 1);
  }

  const cat = categoryOf(category)!;
  const field = "mt-1 block h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm";
  return (
    <section className="flex flex-col gap-3" aria-label="Meus medicamentos">
      {!remote && loaded && (
        <p
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm"
        >
          Modo local: seus medicamentos estão salvos neste navegador até a atualização do banco ser
          aplicada.
        </p>
      )}
      <header className="nv-dark nv-flip nv-scan relative isolate overflow-hidden border border-rose-400/30 px-2.5 py-2 text-white shadow-card">
        {!doses.length ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {/* Celular: o texto ocupa a linha inteira e os botões vão para a linha de baixo
                (antes o texto era espremido numa coluna estreita, uma sílaba por linha). */}
            <p className="w-full min-w-0 text-xs text-white/80 sm:w-auto sm:flex-1">
              <strong className="text-[13px] text-white">Nada programado hoje.</strong> Anote o que
              tomou ou programe horários.
            </p>
            <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <button
                type="button"
                data-register-target="Registrar dose"
                onClick={() => window.dispatchEvent(new Event("nv-med-oneoff"))}
                className="col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground transition hover:brightness-110 active:scale-[.97] sm:col-span-1 sm:h-8"
              >
                <Plus size={14} /> Registrar dose tomada
              </button>
              <button
                type="button"
                onClick={() => {
                  setMessage(null);
                  setDraft({ times: ["08:00"], category: "outros" });
                }}
                className="inline-flex h-9 items-center justify-center gap-1.5 border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 active:scale-[.97] sm:h-8"
              >
                Programar
              </button>
              <ExportPlanButton
                patientId={patientId}
                ownerId={ownerId}
                label="Exportar"
                className="inline-flex h-9 items-center justify-center gap-1.5 border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 active:scale-[.97] sm:h-8"
              />
            </div>
          </div>
        ) : (
          <div
            className={`grid items-center gap-x-3 gap-y-2 ${next ? "lg:grid-cols-[auto_minmax(0,1fr)_16rem]" : "grid-cols-[auto_minmax(0,1fr)]"}`}
          >
            <AdherenceRing done={done} total={doses.length} />
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight">
                <span className="text-base font-extrabold tabular-nums">{done}</span> de{" "}
                {doses.length} {doses.length === 1 ? "dose" : "doses"} hoje
                <span className="ml-1.5 text-xs font-normal text-white/70">
                  {late
                    ? `· ${late} ${late === 1 ? "atrasada" : "atrasadas"}`
                    : done === doses.length
                      ? "· tudo registrado"
                      : "· em dia"}
                </span>
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {next && (
                  <button
                    type="button"
                    data-register-target="Registrar dose"
                    onClick={() =>
                      setPending({ kind: "take", med: next.med, slot: next.slot, taken: false })
                    }
                    className="nv-bump inline-flex h-8 items-center gap-1.5 bg-primary px-3 text-xs font-bold text-primary-foreground transition hover:brightness-110 active:scale-[.97]"
                  >
                    <CheckCircle2 size={14} /> Tomei {next.med.name}
                  </button>
                )}
                <ExportPlanButton
                  patientId={patientId}
                  ownerId={ownerId}
                  label="Exportar"
                  className="inline-flex h-8 items-center gap-1.5 border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 active:scale-[.97] max-sm:hidden"
                />
              </div>
            </div>
            {next && (
              <NextUpClock
                compact
                alertKey="medicacao"
                title="Próxima dose"
                color="#f9a8d4"
                target={next.at}
                from={(() => {
                  const prev = doses.filter((d) => d.at < next.at).at(-1);
                  return prev ? prev.at : null;
                })()}
                detail={`${next.med.name} · ${next.med.dose}`}
                emptyText=""
                actionLabel="Tomei"
                onAction={() =>
                  setPending({ kind: "take", med: next.med, slot: next.slot, taken: false })
                }
              />
            )}
          </div>
        )}
      </header>

      {message && !draft && (
        <p
          role="status"
          className={`rounded-xl px-3 py-2 text-sm font-medium ${message.ok ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-destructive/10 text-destructive"}`}
        >
          {message.text}
        </p>
      )}

      <div className="grid gap-3">
        {/* Coluna principal: hoje + meus medicamentos */}
        <div className="grid min-w-0 gap-4">
          <Pane tab="Hoje">
            {doses.length > 0 && (
              <Retractable
                id="med-doses"
                eyebrow="Hoje"
                title="Doses e horários"
                accent="#f43f5e"
                summary={`${doses.filter((d) => d.taken).length} de ${doses.length} tomadas`}
              >
                <div>
                  <DoseTimeline
                    doses={doses}
                    onPick={(d) => void pickDose(d.med, d.slot, d.taken)}
                    bare
                  />
                  <h3 className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-sm font-bold">
                    <Clock size={16} className="text-rose-500" /> Horários de hoje
                  </h3>
                  <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {doses.map(({ med, slot, taken, at }, i) => (
                      <li
                        key={med.id + slot}
                        className={`nv-fade-in flex items-center gap-2.5 rounded-xl border p-2 transition-colors ${taken ? "border-emerald-500/30 bg-emerald-500/[.06]" : at < Date.now() ? "border-amber-500/40 bg-amber-500/[.06]" : "border-border hover:bg-muted/40"}`}
                        style={{ animationDelay: `${i * 40}ms` }}
                      >
                        <span className="w-12 shrink-0 text-center font-mono text-sm font-bold tabular-nums">
                          {slot}
                        </span>
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate text-sm">{med.name}</strong>
                          <span className="text-xs text-muted-foreground">
                            {med.dose}
                            {taken
                              ? ` · tomada${(() => {
                                  const t = intakes.find(
                                    (x) => x.medication_id === med.id && x.slot === slot,
                                  )?.taken_at;
                                  return t
                                    ? " às " +
                                        new Intl.DateTimeFormat("pt-BR", {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                          timeZone: "America/Rio_Branco",
                                        }).format(Date.parse(t))
                                    : "";
                                })()}`
                              : at < Date.now()
                                ? " · atrasada"
                                : ""}
                          </span>
                        </span>
                        <RecordInfo
                          title={`${med.name} · ${med.dose}`}
                          category="Medicação"
                          color="#e11d48"
                          at={
                            taken
                              ? (intakes.find((x) => x.medication_id === med.id && x.slot === slot)
                                  ?.taken_at ?? new Date(at).toISOString())
                              : new Date(at).toISOString()
                          }
                          rows={[
                            { label: "Medicamento", value: med.name },
                            { label: "Dose", value: med.dose },
                            { label: "Horário previsto", value: slot },
                            {
                              label: "Situação",
                              value: taken ? "Tomada" : at < Date.now() ? "Atrasada" : "A tomar",
                            },
                            {
                              label: "Categoria",
                              value: categoryOf(med.category)?.label ?? "Outros",
                            },
                          ]}
                          description={med.instructions}
                        />
                        {taken && (
                          <button
                            type="button"
                            onClick={() => void openEditTake(med, slot)}
                            aria-label={`Alterar registro de ${med.name} ${slot}`}
                            className="grid size-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void pickDose(med, slot, taken)}
                          aria-label={
                            taken ? `Desfazer ${med.name} ${slot}` : `Tomei ${med.name} ${slot}`
                          }
                          className={`inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition active:scale-95 ${taken ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-primary text-primary-foreground hover:brightness-110"}`}
                        >
                          {taken ? <Undo2 size={14} /> : <Check size={15} />}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </Retractable>
            )}
          </Pane>

          <Pane tab="No corpo">
            <Retractable
              id="med-efeito"
              defaultOpen={false}
              eyebrow="No corpo"
              title="Efeito no organismo"
              accent="#e11d48"
              summary="Quando começa a agir e quando sai do sangue"
            >
              <MedicationEffect
                meds={meds}
                intakes={intakes}
                doses={doses}
                day={day}
                patientId={patientId}
                ownerId={ownerId}
                remote={remote}
                onChanged={() => setReload((x) => x + 1)}
              />
            </Retractable>
          </Pane>

          <Pane tab="Cadastro">
            <Retractable
              id="med-lista"
              eyebrow="Cadastro"
              title="Meus medicamentos"
              accent="#f43f5e"
              summary={`${meds.length} cadastrados`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span />
                  <button
                    type="button"
                    onClick={() => {
                      setMessage(null);
                      setDraft({ times: ["08:00"], category: "outros" });
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground transition hover:brightness-110 active:scale-[.97]"
                  >
                    <Plus size={15} /> Adicionar
                  </button>
                </div>
                {meds.length === 0 ? (
                  <div className="mt-3 grid place-items-center rounded-2xl border border-dashed border-border px-4 py-8 text-center">
                    <span className="grid size-14 place-items-center rounded-2xl bg-rose-500/10 text-rose-600">
                      <Pill size={26} />
                    </span>
                    <p className="mt-3 font-bold">Nenhum medicamento cadastrado</p>
                    <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                      Adicione o seu com o botão acima ou escolha um na biblioteca ao lado. Depois é
                      só confirmar cada dose no horário.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-3 divide-y divide-border">
                    {meds.map((med) => {
                      const c = categoryOf(med.category);
                      return (
                        <li key={med.id} className="group flex items-center gap-3 py-2.5">
                          <span
                            className={`grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white ${c?.gradient ?? "from-slate-500 to-slate-600"}`}
                          >
                            <Pill size={17} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <strong className="block truncate text-sm">
                              {med.name}{" "}
                              <span className="font-semibold text-muted-foreground">
                                {med.dose}
                              </span>
                            </strong>
                            <span className="mt-0.5 flex flex-wrap gap-1">
                              {!med.times.length && (
                                <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground">
                                  Uso avulso
                                </span>
                              )}
                              {med.times.map((t) => (
                                <span
                                  key={t}
                                  className="rounded-md bg-rose-500/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-rose-700 dark:text-rose-300"
                                >
                                  {t}
                                </span>
                              ))}
                              <span className="text-[11px] text-muted-foreground">
                                · {c?.label ?? "Outros"}
                              </span>
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!(await guard(med.created_at))) return;
                              setMessage(null);
                              setDraft(med);
                            }}
                            aria-label={`Editar ${med.name}`}
                            className="grid size-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!(await guard(med.created_at))) return;
                              setPending({ kind: "delete", med });
                            }}
                            aria-label={`Excluir ${med.name}`}
                            className="grid size-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {meds.length > 0 && (
                  <details className="group mt-3 rounded-xl border border-border bg-muted/30 px-3 py-2">
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold">
                      <History size={15} className="text-rose-500" /> Esqueceu de confirmar doses
                      passadas?{" "}
                      <span className="ml-auto shrink-0 text-xs text-primary group-open:hidden">
                        Regularizar
                      </span>
                    </summary>
                    <div className="mt-2">
                      <MissedDoseRegularizer
                        patientId={patientId}
                        onDone={() => setReload((v) => v + 1)}
                        compact
                      />
                    </div>
                  </details>
                )}
              </div>
            </Retractable>
          </Pane>
        </div>

        {/* Biblioteca */}
        <Pane tab="Biblioteca">
          <Retractable
            id="med-biblioteca"
            defaultOpen={false}
            eyebrow="Consulta"
            title="Biblioteca"
            accent="#f59e0b"
            summary="Busque e adicione medicamentos"
            className="min-w-0 xl:sticky xl:top-2"
          >
            <aside className="min-w-0" aria-label="Biblioteca de medicamentos">
              <p className="text-xs text-muted-foreground">
                Toque em um medicamento para ver detalhes e adicionar.
              </p>
              <label className="relative mt-3 block">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  autoComplete="off"
                  type="search"
                  value={libQuery}
                  onChange={(e) => setLibQuery(e.target.value)}
                  placeholder="Buscar: dipirona, losartana…"
                  aria-label="Buscar medicamento"
                  className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-rose-400"
                />
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Categorias">
                {medicationLibrary.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    aria-pressed={category === c.key}
                    onClick={() => {
                      setCategory(c.key);
                      setLibQuery("");
                    }}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${category === c.key && !libQuery ? `bg-gradient-to-r text-white ${c.gradient}` : "bg-muted text-muted-foreground hover:text-foreground"}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <ul className="mt-3 grid gap-1.5">
                {(libQuery.trim()
                  ? medicationLibrary
                      .flatMap((c) => c.meds.map((m) => ({ m, c })))
                      .filter(({ m }) =>
                        m.name.toLowerCase().includes(libQuery.trim().toLowerCase()),
                      )
                  : cat.meds.map((m) => ({ m, c: cat }))
                ).map(({ m, c }) => {
                  const open = openLib === m.name + m.dose;
                  return (
                    <li
                      key={c.key + m.name}
                      className={`overflow-hidden rounded-xl border transition ${open ? "border-rose-400/50 bg-rose-500/[.04]" : "border-border hover:border-rose-400/30"}`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenLib(open ? null : m.name + m.dose)}
                        aria-expanded={open}
                        className="flex w-full items-center gap-2.5 p-2.5 text-left"
                      >
                        <span
                          className={`h-8 w-1.5 shrink-0 rounded-full bg-gradient-to-b ${c.gradient}`}
                        />
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate text-sm">
                            {m.name}{" "}
                            <span className="font-semibold text-muted-foreground">{m.dose}</span>
                          </strong>
                          <span className="text-xs text-muted-foreground">{m.use}</span>
                        </span>
                        <ChevronDown
                          size={16}
                          className={`shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
                        />
                      </button>
                      {open && (
                        <div className="nv-fade-in border-t border-border px-3 pb-3 pt-2 text-sm">
                          <p>{m.tip}</p>
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            Horários comuns:{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {m.times.join(" · ")}
                            </span>
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setMessage(null);
                              setDraft({
                                name: m.name,
                                dose: m.dose,
                                times: m.times,
                                category: c.key,
                                instructions: m.tip,
                              });
                            }}
                            className={`mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r text-sm font-bold text-white transition hover:brightness-110 ${c.gradient}`}
                          >
                            <Plus size={15} /> Adicionar à minha lista
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-[11px] text-muted-foreground">
                Conteúdo educativo. Use medicamentos somente com orientação médica ou farmacêutica;
                não altere doses por conta própria.
              </p>
            </aside>
          </Retractable>
        </Pane>
      </div>

      {draft && (
        <div
          className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Cadastro de medicamento"
        >
          <div className="w-full max-w-md rounded-3xl bg-card p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {draft.id ? "Editar medicamento" : "Novo medicamento"}
              </h3>
              <button
                type="button"
                onClick={() => setDraft(null)}
                aria-label="Fechar"
                className="grid size-9 place-items-center rounded-lg hover:bg-muted"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 grid gap-3 text-sm font-semibold">
              <label>
                Nome
                <input
                  autoComplete="off"
                  className={field}
                  value={draft.name ?? ""}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Ex.: Losartana"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  Dose
                  <input
                    autoComplete="off"
                    className={field}
                    value={draft.dose ?? ""}
                    onChange={(e) => setDraft({ ...draft, dose: e.target.value })}
                    placeholder="Ex.: 50 mg"
                  />
                </label>
                <label>
                  Categoria
                  <NiceSelect
                    className="mt-1 h-11"
                    ariaLabel="Categoria"
                    value={draft.category ?? "outros"}
                    onChange={(v) => setDraft({ ...draft, category: v })}
                    options={[
                      ...medicationLibrary.map((c) => ({ value: c.key, label: c.label })),
                      { value: "outros", label: "Outros" },
                    ]}
                  />
                </label>
              </div>
              <div>
                Horários
                <div className="mt-1 flex flex-wrap gap-2">
                  {(draft.times ?? []).map((t, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center rounded-xl border border-border bg-surface pl-2"
                    >
                      <input
                        autoComplete="off"
                        type="time"
                        value={t}
                        onChange={(e) => {
                          const times = [...(draft.times ?? [])];
                          times[i] = e.target.value;
                          setDraft({ ...draft, times });
                        }}
                        className="h-10 bg-transparent"
                      />
                      <button
                        type="button"
                        aria-label="Remover horário"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            times: (draft.times ?? []).filter((_, j) => j !== i),
                          })
                        }
                        className="grid size-9 place-items-center text-muted-foreground hover:text-destructive"
                      >
                        <X size={14} />
                      </button>
                    </span>
                  ))}
                  {(draft.times ?? []).length < 8 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({ ...draft, times: [...(draft.times ?? []), "12:00"] })
                      }
                      className="inline-flex h-10 items-center gap-1 rounded-xl border border-dashed border-border px-3 hover:bg-muted"
                    >
                      <Plus size={14} /> Horário
                    </button>
                  )}
                </div>
              </div>
              <label>
                Orientações
                <textarea
                  rows={2}
                  maxLength={300}
                  className="mt-1 block w-full rounded-xl border border-border bg-surface p-3"
                  value={draft.instructions ?? ""}
                  onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
                  placeholder="Ex.: em jejum, após o almoço…"
                />
              </label>
              {message && !message.ok && (
                <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-destructive">
                  {message.text}
                </p>
              )}
              <button
                type="button"
                onClick={requestSave}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-base font-bold text-primary-foreground hover:brightness-110"
              >
                <Check size={18} /> {draft.id ? "Salvar alterações" : "Cadastrar medicamento"}
              </button>
            </div>
          </div>
        </div>
      )}

      {editTake && (
        <ConfirmDialog
          title="Alterar registro da dose"
          confirmLabel="Salvar alteração"
          onConfirm={() => void saveTake()}
          onCancel={() => setEditTake(null)}
        >
          <label className="block text-xs font-semibold text-muted-foreground">
            Medicamento tomado
            <select
              value={editTake.medId}
              onChange={(ev) => setEditTake({ ...editTake, medId: ev.target.value })}
              className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              {meds
                .filter((m) => m.active || m.id === editTake.med.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.dose}
                  </option>
                ))}
            </select>
          </label>
          <label className="mt-3 block text-xs font-semibold text-muted-foreground">
            Horário em que tomou
            <input
              autoComplete="off"
              type="time"
              value={editTake.time}
              onChange={(ev) => setEditTake({ ...editTake, time: ev.target.value })}
              className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            />
          </label>
          <p className="mt-2 text-xs text-muted-foreground">
            Você vai confirmar de novo antes de salvar. Registros com mais de 24 horas pedem a senha
            de segurança.
          </p>
        </ConfirmDialog>
      )}
      {pending?.kind === "save" && (
        <ConfirmDialog
          title={pending.id ? "Confirmar alterações?" : "Confirmar cadastro?"}
          confirmLabel={pending.id ? "Sim, salvar" : "Sim, cadastrar"}
          onConfirm={() => void confirm()}
          onCancel={() => setPending(null)}
        >
          <p>
            <strong>{pending.value.name}</strong> · {pending.value.dose}
          </p>
          <p className="mt-1">
            Horários: <strong>{pending.value.times.join(", ")}</strong>
          </p>
          <p className="mt-2 text-muted-foreground">
            Confira se a dose e os horários estão iguais aos da sua receita.
          </p>
        </ConfirmDialog>
      )}
      {pending?.kind === "delete" && (
        <ConfirmDialog
          danger
          title="Excluir medicamento?"
          confirmLabel="Sim, excluir"
          onConfirm={() => void confirm()}
          onCancel={() => setPending(null)}
        >
          <p>
            <strong>{pending.med.name}</strong> ({pending.med.dose}) e todos os seus horários e
            registros de dose serão removidos. Esta ação não pode ser desfeita.
          </p>
        </ConfirmDialog>
      )}
      {pending?.kind === "take" && (
        <ConfirmDialog
          title={pending.taken ? "Desfazer registro?" : "Confirmar dose tomada?"}
          confirmLabel={pending.taken ? "Sim, desfazer" : "Sim, tomei"}
          onConfirm={() => void confirm()}
          onCancel={() => setPending(null)}
        >
          <p>
            <strong>{pending.med.name}</strong> · {pending.med.dose} · horário das{" "}
            <strong>{pending.slot}</strong>
          </p>
          {!pending.taken && <LiveClockLine />}
          <p className="mt-2 text-muted-foreground">
            {pending.taken
              ? "A dose voltará a aparecer como pendente."
              : "Confirme apenas se você realmente tomou esta dose. Não dobre doses esquecidas."}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
