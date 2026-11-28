/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState, type ReactNode } from "react";
import {
  Activity as ActivityIcon,
  Coffee,
  Milk,
  MoonStar,
  Plus,
  Toilet,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { detectCaffeine } from "@/lib/intake-detect";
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
const hm = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

type Week = { sleep: number[]; pee: number[]; caffeine: number[]; lactose: number[] };

/** Últimos 7 dias de sono, micção, cafeína e lactose (hoje é o último). */
export function useExtrasWeek(patientId: string, ownerId: string, revision: number) {
  const [data, setData] = useState<{ keys: string[]; week: Week } | null>(null);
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
    ]).then(
      ([u, sl, cf, bv, lc]: any[]) => {
        if (!active) return;
        const sleep = keys.map((k) => {
          const l = (sl?.data ?? []).find((x: any) => x.sleep_date === k);
          const h = l ? (Date.parse(l.wake_at) - Date.parse(l.bed_at)) / 3_600_000 : 0;
          return h > 0 && h <= 16 ? h : 0;
        });
        setData({
          keys,
          week: {
            sleep,
            pee: bucket((u?.data ?? []).map((r: any) => ({ at: r.at, v: 1 }))),
            caffeine: bucket([
              ...(cf?.data ?? []).map((r: any) => ({ at: r.at, v: Number(r.mg) || 0 })),
              ...(bv?.data ?? []).map((r: any) => ({
                at: r.consumed_at,
                v: detectCaffeine(r.name ?? "", Number(r.amount_ml) || 0, r.kind)?.mg ?? 0,
              })),
            ]).map(Math.round),
            lactose: bucket((lc?.data ?? []).map((r: any) => ({ at: r.at, v: 1 }))),
          },
        });
      },
      () => active && setData({ keys, week: { sleep: [], pee: [], caffeine: [], lactose: [] } }),
    );
    return () => {
      active = false;
    };
  }, [patientId, ownerId, revision]);
  return data;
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
      <span className="absolute inset-0 bg-gradient-to-t from-[#0b1230] via-[#0b1230]/70 to-transparent" />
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
      className={`group relative flex min-w-0 flex-col gap-2.5 overflow-hidden p-4 text-left transition-colors hover:bg-white/[.05] ${className}`}
    >
      <CellPhoto src="/images/show-sono.webp" position="50% 35%" />
      <span className="relative flex items-center gap-2 text-xs font-semibold text-slate-300">
        <span
          className="grid size-7 place-items-center rounded-lg text-white"
          style={{ background: color }}
        >
          <MoonStar size={13} />
        </span>
        Sono
        {tone && (
          <span
            className={`ml-auto text-[11px] font-bold ${tone === "no ideal" ? "text-emerald-300" : "text-amber-300"}`}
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
            className="relative mt-auto flex h-10 items-end gap-1"
            role="img"
            aria-label="Sono nos últimos 7 dias"
          >
            {days.map((v, j) => (
              <i
                key={keys[j] ?? j}
                title={`${weekday(keys[j] ?? "")}: ${v ? hm(v) : "sem registro"}`}
                className="flex-1 rounded-t-[4px]"
                style={{
                  height: `${Math.max(8, (v / peak) * 100)}%`,
                  background: j === 6 ? color : `color-mix(in srgb, ${color} 32%, transparent)`,
                }}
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

/** Xícara de café com vapor, desenhada em traço. */
function CoffeeArt() {
  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-auto"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        className="nv-steam"
        d="M44 30c-6-7 6-11 0-19M60 30c-6-7 6-11 0-19M76 30c-6-7 6-11 0-19"
      />
      <path
        d="M24 44h70v22a33 33 0 0 1-33 33h-4a33 33 0 0 1-33-33z"
        fill="currentColor"
        fillOpacity=".18"
      />
      <path d="M94 52h6a12 12 0 0 1 0 24h-8" />
      <path d="M14 108h92" />
    </svg>
  );
}

/** Garrafa e copo de leite, desenhados em traço. */
function MilkArt() {
  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-auto"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M32 12h22v12l8 14v68H24V38l8-14z" />
      <path d="M24 60h38v46H24z" fill="currentColor" fillOpacity=".2" stroke="none" />
      <path d="M32 24h22" />
      <path d="M74 54h30l-4 52H78z" />
      <path d="M76 74h26l-2 32H78z" fill="currentColor" fillOpacity=".2" stroke="none" />
    </svg>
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
  /** Ilustração própria (quando não há foto que combine). */
  art?: ReactNode;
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
      photo: "/images/hero-hidratacao.webp",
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
      art: <CoffeeArt />,
    },
    {
      key: "lactose",
      label: "Lactose",
      icon: Milk,
      color: "#f472b6",
      days: w?.lactose ?? [],
      value: `${lac} ${lac === 1 ? "sintoma" : "sintomas"}`,
      sub: lac ? "registrados hoje" : "nenhum sintoma hoje",
      pct: null,
      fmt: (v) => `${v} sintomas`,
      empty: "Registrar sintoma",
      art: <MilkArt />,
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
    <div className="grid grid-cols-2 border-t border-white/10 lg:col-span-2 xl:grid-cols-4">
      {tiles.map((t, i) => {
        const peak = Math.max(...t.days, 1);
        const has = t.days.some((v) => v > 0);
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onOpen(t.key)}
            aria-label={`${t.label}: abrir detalhes`}
            className={`group relative flex min-w-0 flex-col gap-2 overflow-hidden p-4 text-left transition-colors hover:bg-white/[.05] ${i % 2 === 0 ? "border-r border-white/10" : "xl:border-r xl:border-white/10"} ${i > 1 ? "max-xl:border-t max-xl:border-white/10" : ""} last:border-r-0`}
          >
            {t.photo && <CellPhoto src={t.photo} />}
            {t.art && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-3 right-2 h-[115%] opacity-[.22]"
                style={{ color: t.color }}
              >
                {t.art}
              </span>
            )}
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
                    style={{ width: `${t.pct}%`, background: t.alert ? "#ef4444" : t.color }}
                  />
                </span>
                <span className="w-9 text-right text-[11px] font-bold tabular-nums">{t.pct}%</span>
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
                style={{ background: t.color }}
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
