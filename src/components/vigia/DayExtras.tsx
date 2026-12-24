import { ink } from "@/lib/ink";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import {
  Wine,
  Activity as ActivityIcon,
  Coffee,
  Milk,
  MoonStar,
  Plus,
  Toilet,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { LACTOSE_THRESHOLDS } from "@/lib/intake-detect";
import { useIntakeRecords } from "./useIntakeRecords";
import { DEFAULT_LIMIT_MG } from "@/lib/caffeine";

const db = supabase as unknown as { from: (t: string) => any };
const tz = "America/Rio_Branco";
const dayKey = (d: Date | string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(d));
const weekday = (key: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short" })
    .format(new Date(key + "T12:00:00Z"))
    .replace(".", "");
const nfl = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const hm = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

type Week = {
  sleep: number[];
  pee: number[];
  caffeine: number[];
  /** Lactose ingerida (g) por dia. */
  lactose: number[];
  /** Sintomas de lactose por dia. */
  symptoms: number[];
  /** Álcool puro (g) por dia. */
  alcohol: number[];
  /** Cerveja (ml) por dia, para contar em latas. */
  beerMl?: number[];
};

/** Últimos 7 dias de sono, micção, cafeína e lactose (hoje é o último). */
export function useExtrasWeek(patientId: string, ownerId: string, revision: number) {
  const [base, setBase] = useState<{ keys: string[]; week: Week } | null>(null);
  // Cafeína e lactose vêm da mesma leitura das páginas de cada área: bebidas, refeições, porções e anotações.
  const intake = useIntakeRecords(patientId, ownerId, 8);
  useEffect(() => {
    let active = true;
    const keys = Array.from({ length: 7 }, (_, i) =>
      dayKey(new Date(Date.now() - (6 - i) * 86_400_000)),
    );
    const from = new Date(keys[0] + "T00:00:00-05:00").toISOString();
    const own = (t: string, cols: string, col: string) =>
      db
        .from(t)
        .select(cols)
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte(col, from)
        .limit(2000);
    const bucket = (rows: { at: string; v: number }[]) =>
      keys.map((k) => rows.filter((r) => dayKey(r.at) === k).reduce((a, r) => a + r.v, 0));
    void Promise.all([
      own("care_urination_logs", "at", "at"),
      db
        .from("care_sleep_logs")
        .select("bed_at,wake_at,sleep_date")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("sleep_date", keys[0])
        .limit(30),
      own("care_caffeine_logs", "at,mg", "at"),
      db
        .from("care_client_beverages")
        .select("name,kind,amount_ml,consumed_at")
        .eq("patient_id", patientId)
        .gte("consumed_at", from)
        .limit(2000),
      own("care_lactose_logs", "at", "at"),
      // Volta a dormir soma na noite (tabela opcional: sem ela, conta só a noite principal).
      db
        .from("care_sleep_segments")
        .select("sleep_date,kind,start_at,end_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("sleep_date", keys[0])
        .limit(200),
    ]).then(
      ([u, sl, cf, bv, lc, sg]: any[]) => {
        if (!active) return;
        const segs = sg?.error ? [] : (sg?.data ?? []);
        const sleep = keys.map((k) => {
          const l = (sl?.data ?? []).find((x: any) => x.sleep_date === k);
          const main = l ? (Date.parse(l.wake_at) - Date.parse(l.bed_at)) / 3_600_000 : 0;
          if (!(main > 0 && main <= 16)) return 0;
          const back = segs
            .filter((x: any) => x.sleep_date === k && x.kind === "back")
            .reduce(
              (t: number, x: any) =>
                t + (Date.parse(x.end_at) - Date.parse(x.start_at)) / 3_600_000,
              0,
            );
          return main + back;
        });
        setBase({
          keys,
          week: {
            sleep,
            pee: bucket((u?.data ?? []).map((r: any) => ({ at: r.at, v: 1 }))),
            caffeine: [],
            lactose: [],
            alcohol: [],
            symptoms: bucket((lc?.data ?? []).map((r: any) => ({ at: r.at, v: 1 }))),
          },
        });
      },
      () =>
        active &&
        setBase({
          keys,
          week: { sleep: [], pee: [], caffeine: [], lactose: [], symptoms: [], alcohol: [] },
        }),
    );
    return () => {
      active = false;
    };
  }, [patientId, ownerId, revision]);
  return useMemo(() => {
    if (!base) return null;
    const sum = (rows: { at: string; v: number }[]) =>
      base.keys.map((k) => rows.filter((r) => dayKey(r.at) === k).reduce((a, r) => a + r.v, 0));
    return {
      keys: base.keys,
      week: {
        ...base.week,
        caffeine: sum(intake.caffeine.map((r) => ({ at: r.at, v: r.mg }))).map(Math.round),
        lactose: sum(intake.lactose.map((r) => ({ at: r.at, v: r.g }))).map(
          (v) => Math.round(v * 10) / 10,
        ),
        alcohol: sum(intake.alcohol.map((r) => ({ at: r.at, v: r.g }))).map(Math.round),
        beerMl: sum(
          intake.alcohol
            .filter((r) => /cerveja/i.test(r.label))
            .map((r) => ({ at: r.at, v: Number(r.ml) || 0 })),
        ),
      },
    };
  }, [base, intake.caffeine, intake.lactose, intake.alcohol]);
}

export type ExtrasData = ReturnType<typeof useExtrasWeek>;

/** Foto discreta ao fundo do cartão: não muda o tamanho, só dá contexto. */
export function CellPhoto({ src, position = "center" }: { src: string; position?: string }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <img
        src={src}
        alt=""
        loading="lazy"
        className="size-full object-cover opacity-[.16] saturate-[.8]"
        style={{ objectPosition: position }}
      />
      <span className="nv-cell-fade absolute inset-0 bg-gradient-to-t from-[#16202a] via-[#16202a]/70 to-transparent" />
    </span>
  );
}

/** Sono em destaque no painel do dia: cartão grande, igual aos de Água e Refeições. */
export function SleepCell({
  data,
  onOpen,
  className = "",
}: {
  data: ExtrasData;
  onOpen: () => void;
  className?: string;
}) {
  const days = data?.week.sleep ?? [];
  const keys = data?.keys ?? [];
  const last = days[6] || days[5] || 0;
  const has = days.some((v) => v > 0);
  const pct = last ? Math.min(100, Math.round((last / 8) * 100)) : null;
  const peak = Math.max(...days, 8);
  const color = "#818cf8";
  const tone = !last
    ? ""
    : last < 6
      ? "curto"
      : last < 7
        ? "abaixo do ideal"
        : last <= 9
          ? "no ideal"
          : "longo";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={has ? "Sono: abrir detalhes" : "Sono: registrar noite"}
      className={`group relative flex min-w-0 flex-col gap-2 overflow-hidden p-3 text-left sm:gap-2 sm:p-3.5 transition-colors hover:bg-white/[.05] ${className}`}
    >
      <CellPhoto src="/images/show-sono.webp" position="50% 35%" />
      <span className="relative flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-slate-300">
        <span
          className="grid size-6 shrink-0 place-items-center rounded-lg text-white"
          style={{ background: color }}
        >
          <MoonStar size={13} />
        </span>
        Sono
        {tone && (
          <span
            className={`ml-auto min-w-0 truncate text-[length:11px] font-bold ${tone === "no ideal" ? "text-emerald-300" : "text-amber-300"}`}
          >
            {tone}
          </span>
        )}
      </span>
      {has ? (
        <>
          <span className="relative flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="whitespace-nowrap font-display text-[clamp(1rem,1.5vw,1.25rem)] font-extrabold leading-none tabular-nums">
              {last ? hm(last) : "—"}
            </span>
            <span className="text-[11px] text-slate-400">meta 8h</span>
          </span>
          {pct !== null && (
            <span className="relative flex items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <i
                  className="block h-full rounded-full"
                  style={{ width: `${pct}%`, background: color }}
                />
              </span>
              <span className="w-10 text-right text-[11px] font-bold tabular-nums">{pct}%</span>
            </span>
          )}
          <span
            className="relative mt-auto flex h-7 items-end gap-1 sm:h-8"
            role="img"
            aria-label="Sono nos últimos 7 dias"
          >
            {days.map((v, j) => (
              <i
                key={keys[j] ?? j}
                title={`${weekday(keys[j] ?? "")}: ${v ? hm(v) : "sem registro"}`}
                className="flex-1 rounded-t-[4px]"
                style={
                  v
                    ? {
                        height: `${Math.max(8, (v / peak) * 100)}%`,
                        background:
                          j === (days[6] ? 6 : 5)
                            ? color
                            : `color-mix(in srgb, ${color} 40%, transparent)`,
                      }
                    : // Dia sem registro: só um traço, para não parecer uma noite curta.
                      { height: "3px", background: "rgba(255,255,255,.12)" }
                }
              />
            ))}
          </span>
        </>
      ) : (
        <span className="relative flex flex-1 flex-col gap-2">
          <span className="text-xs text-slate-400">
            Nenhuma noite registrada nos últimos 7 dias
          </span>
          <span
            className="relative mt-auto inline-flex h-8 w-fit items-center gap-1 rounded-full px-3 text-[11px] font-bold text-white transition group-hover:brightness-110"
            style={{ background: color }}
          >
            <Plus size={12} /> Registrar noite
          </span>
        </span>
      )}
    </button>
  );
}

type Tile = {
  key: string;
  label: string;
  icon: LucideIcon;
  color: string;
  days: number[];
  value: string;
  sub: string;
  pct: number | null;
  /** Cor da barra de hoje quando passa do limite. */
  alert?: boolean;
  fmt: (v: number) => string;
  empty: string;
  photo?: string;
  photoPos?: string;
};

/** Sono, micção, cafeína e lactose em destaque, no mesmo formato dos cartões grandes do painel. */
export function DayExtras({
  data: d,
  activity,
  onOpen,
}: {
  data: ExtrasData;
  /** Registros de atividade por dia (7 dias), vindos do painel. */
  activity: number[];
  onOpen: (key: string) => void;
}) {
  const w = d?.week;
  const keys = d?.keys ?? [];
  const act = activity[6] ?? 0;
  const pee = w?.pee[6] ?? 0;
  const caf = w?.caffeine[6] ?? 0;
  const lac = w?.lactose[6] ?? 0;
  const sym = w?.symptoms[6] ?? 0;
  const alc = w?.alcohol?.[6] ?? 0;
  // Como no painel do Álcool: cerveja contada em latas de 350 ml, não em "doses" de 10 g.
  const cans = Math.round(((w?.beerMl?.[6] ?? 0) / 350) * 2) / 2;
  const tiles: Tile[] = [
    {
      key: "miccao",
      label: "Micção",
      icon: Toilet,
      color: "#38bdf8",
      days: w?.pee ?? [],
      value: `${pee} ${pee === 1 ? "ida" : "idas"}`,
      sub: "hoje · normal 4 a 8 por dia",
      pct: Math.min(100, Math.round((pee / 6) * 100)),
      fmt: (v) => `${v} idas`,
      empty: "Registrar micção",
      photo: "/images/card-miccao.webp",
      photoPos: "50% 80%",
    },
    {
      key: "cafeina",
      label: "Cafeína",
      icon: Coffee,
      color: "#f59e0b",
      days: w?.caffeine ?? [],
      value: `${caf} mg`,
      sub: `hoje · limite ${DEFAULT_LIMIT_MG} mg`,
      pct: Math.min(100, Math.round((caf / DEFAULT_LIMIT_MG) * 100)),
      alert: caf > DEFAULT_LIMIT_MG,
      fmt: (v) => `${v} mg`,
      empty: "Registrar cafeína",
      photo: "/images/card-cafeina.webp",
      photoPos: "50% 72%",
    },
    {
      key: "lactose",
      label: "Lactose",
      icon: Milk,
      color: "#f472b6",
      days: w?.lactose ?? [],
      value: `${nfl(lac)} g`,
      sub: `hoje · referência ${LACTOSE_THRESHOLDS.dayOk} g${sym ? ` · ${sym} ${sym === 1 ? "sintoma" : "sintomas"}` : ""}`,
      pct: Math.min(100, Math.round((lac / LACTOSE_THRESHOLDS.dayOk) * 100)),
      alert: lac > LACTOSE_THRESHOLDS.dayHigh,
      fmt: (v) => `${nfl(v)} g`,
      empty: "Ver lactose",
      photo: "/images/card-lactose.webp",
      photoPos: "30% 70%",
    },
    {
      key: "alcool",
      label: "Álcool",
      icon: Wine,
      color: "#a78bfa",
      days: w?.alcohol ?? [],
      value: `${alc} g`,
      sub:
        cans > 0
          ? `hoje · ${nfl(cans)} ${cans > 1 ? "latas" : "lata"} de cerveja · limite 20 g`
          : `hoje · limite 20 g (2 doses)`,
      pct: Math.min(100, Math.round((alc / 20) * 100)),
      alert: alc > 20,
      fmt: (v) => `${v} g`,
      empty: "Ver álcool",
      photo: "/images/show-sono.webp",
      photoPos: "50% 50%",
    },
    {
      key: "atividade",
      label: "Atividade",
      icon: ActivityIcon,
      color: "#fb923c",
      days: activity,
      value: `${act} ${act === 1 ? "registro" : "registros"}`,
      sub: "hoje · meta 1 treino",
      pct: Math.min(100, act * 100),
      fmt: (v) => `${v} registros`,
      empty: "Registrar treino",
      photo: "/images/show-treinos.webp",
    },
  ];
  return (
    <div className="grid grid-cols-2 border-t border-white/10 lg:col-span-2 xl:grid-cols-5">
      {tiles.map((t, i) => {
        const peak = Math.max(...t.days, 1);
        const has = t.days.some((v) => v > 0);
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onOpen(t.key)}
            aria-label={`${t.label}: abrir detalhes`}
            className={`group relative flex min-w-0 flex-col gap-1.5 overflow-hidden p-3 text-left sm:gap-1.5 sm:p-3.5 transition-colors hover:bg-white/[.05] ${i % 2 === 0 ? "border-r border-white/10" : "xl:border-r xl:border-white/10"} ${i > 1 ? "max-xl:border-t max-xl:border-white/10" : ""} last:border-r-0 ${
              // Número ímpar de cartões: o último ocupa as duas colunas (sem buraco vazio ao lado).
              tiles.length % 2 === 1 && i === tiles.length - 1
                ? "max-xl:col-span-2 max-xl:border-r-0"
                : ""
            }`}
          >
            {t.photo && <CellPhoto src={t.photo} position={t.photoPos} />}
            <span className="relative flex items-center gap-2 text-xs font-semibold text-slate-300">
              <span
                className="grid size-7 place-items-center rounded-lg text-white"
                style={{ background: t.color }}
              >
                <t.icon size={13} />
              </span>
              {t.label}
            </span>
            <span className="relative flex flex-wrap items-baseline justify-between gap-x-2">
              <span
                className="whitespace-nowrap font-display text-[clamp(1rem,1.5vw,1.25rem)] font-extrabold leading-none tabular-nums"
                style={t.alert ? { color: "#f87171" } : undefined}
              >
                {t.value}
              </span>
            </span>
            {t.pct !== null && (
              <span className="relative flex items-center gap-2">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                  <i
                    className="block h-full rounded-full transition-[width] duration-700"
                    style={{ width: `${t.pct}%`, background: t.alert ? "var(--nv-red)" : t.color }}
                  />
                </span>
                <span className="w-10 shrink-0 whitespace-nowrap text-right text-[11px] font-bold tabular-nums">
                  {t.pct}%
                </span>
              </span>
            )}
            <span className="relative text-[11px] text-slate-400">{t.sub}</span>
            {has ? (
              <span
                className="relative mt-auto flex h-9 items-end gap-1"
                role="img"
                aria-label={`${t.label} nos últimos 7 dias`}
              >
                {t.days.map((v, j) => (
                  <i
                    key={keys[j] ?? j}
                    title={`${weekday(keys[j] ?? "")}: ${t.fmt(v)}`}
                    className="flex-1 rounded-t-[4px]"
                    style={{
                      height: `${Math.max(8, (v / peak) * 100)}%`,
                      background:
                        j === 6 ? t.color : `color-mix(in srgb, ${t.color} 32%, transparent)`,
                    }}
                  />
                ))}
              </span>
            ) : (
              <span
                className="relative mt-auto inline-flex h-8 w-fit items-center rounded-full px-3 text-[11px] font-bold text-white transition group-hover:brightness-110"
                style={{ background: ink(t.color) }}
              >
                + {t.empty}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
