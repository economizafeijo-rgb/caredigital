/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { Coffee, Milk, Moon, Waves, type LucideIcon } from "lucide-react";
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

type Extras = { pee: number; sleepH: number | null; caffeine: number; lactose: number };

/** Números de hoje que não cabem nos cartões grandes: micção, sono, cafeína e lactose. */
function useExtras(patientId: string, ownerId: string, revision: number) {
  const [data, setData] = useState<Extras | null>(null);
  useEffect(() => {
    let active = true;
    const today = dayKey(new Date());
    const from = new Date(today + "T00:00:00-05:00").toISOString();
    const sinceSleep = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    const own = (t: string) =>
      db.from(t).select("*").eq("patient_id", patientId).eq("owner_id", ownerId);
    void Promise.all([
      own("care_urination_logs").gte("at", from).limit(500),
      db
        .from("care_sleep_logs")
        .select("bed_at,wake_at,sleep_date")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("sleep_date", sinceSleep)
        .order("sleep_date", { ascending: false })
        .limit(1),
      own("care_caffeine_logs").gte("at", from).limit(500),
      db
        .from("care_client_beverages")
        .select("name,kind,amount_ml")
        .eq("patient_id", patientId)
        .gte("consumed_at", from)
        .limit(500),
      own("care_lactose_logs").gte("at", from).limit(500),
    ]).then(
      ([u, sl, cf, bv, lc]: any[]) => {
        if (!active) return;
        const s = sl?.data?.[0];
        const h = s ? (Date.parse(s.wake_at) - Date.parse(s.bed_at)) / 3_600_000 : null;
        const logged = (cf?.data ?? []).reduce((a: number, r: any) => a + (Number(r.mg) || 0), 0);
        const auto = (bv?.data ?? []).reduce(
          (a: number, r: any) =>
            a + (detectCaffeine(r.name ?? "", Number(r.amount_ml) || 0, r.kind)?.mg ?? 0),
          0,
        );
        setData({
          pee: u?.data?.length ?? 0,
          sleepH: h && h > 0 && h <= 16 ? h : null,
          caffeine: Math.round(logged + auto),
          lactose: lc?.data?.length ?? 0,
        });
      },
      () => active && setData({ pee: 0, sleepH: null, caffeine: 0, lactose: 0 }),
    );
    return () => {
      active = false;
    };
  }, [patientId, ownerId, revision]);
  return data;
}

type Tile = {
  key: string;
  label: string;
  icon: LucideIcon;
  color: string;
  value: string;
  note: string;
  pct: number | null;
};

export function DayExtras({
  patientId,
  ownerId,
  revision,
  onOpen,
}: {
  patientId: string;
  ownerId: string;
  revision: number;
  onOpen: (key: string) => void;
}) {
  const d = useExtras(patientId, ownerId, revision);
  const h = d?.sleepH;
  const tiles: Tile[] = [
    {
      key: "miccao",
      label: "Micção",
      icon: Waves,
      color: "#38bdf8",
      value: d ? `${d.pee} ${d.pee === 1 ? "ida" : "idas"}` : "—",
      note: d && d.pee > 0 ? "hoje · normal 4 a 8" : "nenhuma registrada",
      pct: d ? Math.min(100, Math.round((d.pee / 6) * 100)) : null,
    },
    {
      key: "sono",
      label: "Sono",
      icon: Moon,
      color: "#a78bfa",
      value: h ? `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, "0")}` : "—",
      note: h ? "última noite · ideal 7 a 9h" : "sem registro recente",
      pct: h ? Math.min(100, Math.round((h / 8) * 100)) : null,
    },
    {
      key: "cafeina",
      label: "Cafeína",
      icon: Coffee,
      color: "#d97706",
      value: d ? `${d.caffeine} mg` : "—",
      note: `limite ${DEFAULT_LIMIT_MG} mg`,
      pct: d ? Math.min(100, Math.round((d.caffeine / DEFAULT_LIMIT_MG) * 100)) : null,
    },
    {
      key: "lactose",
      label: "Lactose",
      icon: Milk,
      color: "#f472b6",
      value: d ? `${d.lactose} ${d.lactose === 1 ? "sintoma" : "sintomas"}` : "—",
      note: d && d.lactose > 0 ? "registrados hoje" : "nenhum sintoma hoje",
      pct: null,
    },
  ];
  return (
    <div className="grid grid-cols-2 border-t border-white/10 xl:grid-cols-4 lg:col-span-2">
      {tiles.map((t, i) => (
        <button
          key={t.key}
          type="button"
          onClick={() => onOpen(t.key)}
          aria-label={`${t.label}: abrir detalhes`}
          className={`flex min-w-0 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[.05] ${i % 2 === 0 ? "border-r border-white/10" : "xl:border-r xl:border-white/10"} ${i > 1 ? "max-xl:border-t max-xl:border-white/10" : ""} last:border-r-0`}
        >
          <span
            className="grid size-8 shrink-0 place-items-center rounded-lg text-white"
            style={{ background: t.color }}
          >
            <t.icon size={14} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">{t.label}</span>
              <span className="font-display text-sm font-extrabold tabular-nums">{t.value}</span>
            </span>
            {t.pct !== null && (
              <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/10">
                <i
                  className="block h-full rounded-full"
                  style={{ width: `${t.pct}%`, background: t.color }}
                />
              </span>
            )}
            <span className="mt-1 block truncate text-[11px] text-slate-400">{t.note}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
