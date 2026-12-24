/* eslint-disable @typescript-eslint/no-explicit-any */
import { Pane } from "./WindowDeck";
import { useMemo, useState } from "react";
import { Coffee, Info, Lock, Moon, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useEffect } from "react";
import { acreDateKey, acreTimeLabel } from "@/lib/acre-time";
import {
  CAFFEINE_NOTE,
  curfewHour,
  fmtHour,
  residualMg,
  sleepCorrelation,
  totalMg,
  totalMl,
  type CaffeineLog,
} from "@/lib/caffeine";
import { Collapsible } from "./HealthBits";
import { useDialog } from "@/lib/dialog";
import { useRecordLock } from "./useRecordLock";
import { useCareLogs } from "./useCareLogs";
import { TempChip } from "./TempChip";
import { useHourlyTemps } from "@/lib/weather";
import { useIntakeRecords } from "./useIntakeRecords";
import { useHealthLimits } from "./useHealthLimits";
import { CaffeineDayChart } from "./CaffeineDayChart";
import { ClientHealthHub } from "./ClientHealthHub";
import { IntakeStage, trialsFor } from "./IntakeStage";
import { SleepGuardCard } from "./SleepGuardCard";

const COLS = "id,at,source,ml,mg";

const CAFFEINE_TRIALS = trialsFor("cafeina");

export function ClientCaffeinePage({ patientId, ownerId }: { patientId: string; ownerId: string }) {
  const {
    loaded,
    remote,
    error,
    add: addRaw,
    remove: removeRaw,
  } = useCareLogs<CaffeineLog>("care_caffeine_logs", COLS, patientId, ownerId);
  const add = async (row: Parameters<typeof addRaw>[0]) => {
    const ok = await addRaw(row);
    window.dispatchEvent(new Event("nv-intake-changed"));
    return ok;
  };
  const remove = async (id: string) => {
    await removeRaw(id);
    window.dispatchEvent(new Event("nv-intake-changed"));
  };
  const auto = useIntakeRecords(patientId, ownerId, 30);
  // Soma automática: bebidas, refeições, porções e registros manuais, sem duplicar.
  const all = useMemo<CaffeineLog[]>(
    () => auto.caffeine.map((r) => ({ id: r.id, at: r.at, source: r.label, ml: r.ml, mg: r.mg })),
    [auto.caffeine],
  );
  const [sleeps, setSleeps] = useState<
    { bed_at: string; wake_at: string; quality: number; awakenings: number }[]
  >([]);
  const { limits } = useHealthLimits(patientId);
  // Limite calculado do perfil e travado: não há campo para alterar.
  const limit = limits.caffeineDayMg;
  const [custom, setCustom] = useState<{ source: string; mg: string; ml: string }>({
    source: "",
    mg: "",
    ml: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
    void (supabase as any)
      .from("care_sleep_logs")
      .select("bed_at,wake_at,quality,awakenings")
      .eq("patient_id", patientId)
      .eq("owner_id", ownerId)
      .gte("sleep_date", since)
      .then((r: any) => active && !r.error && setSleeps(r.data ?? []));
    return () => {
      active = false;
    };
  }, [patientId, ownerId]);

  const today = acreDateKey();
  const nowMs = Date.now();
  const todayLogs = useMemo(() => all.filter((l) => acreDateKey(l.at) === today), [all, today]);
  const total = totalMg(todayLogs);
  const left = Math.max(0, limit - total);
  const bedHour = useMemo(() => {
    const hs = sleeps.map((s) => {
      const p = acreTimeLabel(s.bed_at).split(":");
      const h = Number(p[0]) + Number(p[1]) / 60;
      return h < 12 ? h + 24 : h;
    });
    const avg = hs.length ? hs.reduce((a, b) => a + b, 0) / hs.length : 22;
    return avg;
  }, [sleeps]);
  const suggestMg = Math.min(100, left);
  const cutoff = curfewHour(bedHour, Math.max(suggestMg, 50));
  const nowH =
    Number(acreTimeLabel(nowMs).slice(0, 2)) + Number(acreTimeLabel(nowMs).slice(3, 5)) / 60;
  const pastCutoff = nowH > cutoff % 24 && nowH < 24 && cutoff < 24 + 1;

  const hourly = Array.from({ length: 24 }, (_, h) => {
    const at = new Date(`${today}T${String(h).padStart(2, "0")}:00:00-05:00`).getTime();
    return residualMg(todayLogs, at);
  });
  const intake = Array<number>(24).fill(0);
  for (const l of todayLogs) intake[Number(acreTimeLabel(l.at).slice(0, 2))] += l.mg;

  const wx = useHourlyTemps(8, { patientId, ownerId });
  const corr = useMemo(() => sleepCorrelation(all, sleeps), [all, sleeps]);

  async function addCustom() {
    const mg = Number(custom.mg);
    const ml = custom.ml ? Number(custom.ml) : null;
    const name = custom.source.trim() || "Outra fonte";
    if (!mg || mg < 1 || mg > 1000) return;
    setSaving(true);
    const ok = await add({
      at: new Date().toISOString(),
      source: name.slice(0, 60),
      ml,
      mg: Math.round(mg),
    });
    setSaving(false);
    if (ok) setCustom({ source: "", mg: "", ml: "" });
  }
  const fmtCmp = (v: number | null, u = "") =>
    v === null ? "–" : `${String(v).replace(".", ",")}${u}`;

  const over = total > limit;
  const peak = Math.max(50, ...hourly);
  const cw = 340;
  const ch = 150;
  const px = (h: number) => 8 + (h / 23) * (cw - 16);
  const py = (v: number) => ch - 22 - (v / peak) * (ch - 40);
  const curve = hourly
    .map((v, h) => `${h ? "L" : "M"}${px(h).toFixed(1)},${py(v).toFixed(1)}`)
    .join(" ");
  const nowHr = Math.min(23, Math.floor(nowH));

  const lock = useRecordLock();
  const dialog = useDialog();
  async function guardedRemove(r: { id: string; at: string }) {
    if (lock.isLocked(r.at) && !(await lock.unlock())) return;
    const ok = await dialog.confirm(
      "Excluir este registro?",
      "Não dá para desfazer.",
      true,
      "Excluir",
    );
    if (ok) await remove(r.id);
  }

  return (
    <section className="grid min-w-0 gap-3" aria-labelledby="cafe-title">
      <h2 id="cafe-title" className="sr-only">
        Cafeína e sono
      </h2>

      <Pane tab="Hoje">
        <IntakeStage
          title="Cafeína hoje"
          kind="mug"
          color={over ? "#f87171" : "#f0a63a"}
          unit="mg"
          records={todayLogs.map((l) => ({ id: l.id, at: l.at, name: l.source, value: l.mg }))}
          limit={limit}
          status={
            left <= 0
              ? "Você chegou ao limite de hoje; evite mais cafeína."
              : `Até ${suggestMg} mg por vez, de preferência até ${fmtHour(cutoff)}.${pastCutoff ? " Já passou desse horário: pode atrapalhar o sono." : ""}`
          }
          trials={CAFFEINE_TRIALS}
          patientId={patientId}
          empty="Nada hoje. A cafeína entra sozinha ao registrar bebidas e refeições."
          facts={[
            { label: "No organismo agora", value: `${residualMg(todayLogs, nowMs)} mg` },
            { label: "Última dose até", value: fmtHour(cutoff) },
            { label: "Volume de bebida", value: `${totalMl(todayLogs)} ml` },
          ]}
        />
        <SleepGuardCard
          todayLogs={todayLogs}
          alcohol={auto.alcohol.filter((a) => acreDateKey(a.at) === today)}
          bedHour={bedHour}
          dayLeftMg={left}
        />
      </Pane>

      <Pane tab="No corpo">
        <Collapsible
          title="Cafeína no corpo hoje"
          summary={`${residualMg(todayLogs, nowMs)} mg agora · toque no gráfico para ler cada horário`}
          icon={<Coffee size={16} />}
          defaultOpen
        >
          <CaffeineDayChart doses={all.map((l) => ({ at: l.at, mg: l.mg, label: l.source }))} />
        </Collapsible>
      </Pane>

      <ClientHealthHub patientId={patientId} ownerId={ownerId} only="cafeina" />

      <Pane tab="Registros">
        <Collapsible
          title="Registros de hoje"
          summary={`${todayLogs.length} ${todayLogs.length === 1 ? "registro" : "registros"} · ${total} mg`}
          icon={<Coffee size={16} className="text-amber-500" />}
          defaultOpen
        >
          {!todayLogs.length ? (
            <p className="text-sm text-muted-foreground">
              Nada hoje. Registre bebidas ou refeições e a cafeína entra sozinha.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {todayLogs.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-12 shrink-0 tabular-nums text-muted-foreground">
                    {acreTimeLabel(l.at)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {l.source}
                    {l.ml ? ` · ${l.ml} ml` : ""} · {l.mg} mg
                  </span>
                  <TempChip temp={wx.at(l.at)} />
                  {l.id.includes("-c-") ? (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                      automático
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label="Excluir registro"
                      onClick={() => void guardedRemove(l)}
                      className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-red-500"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Collapsible>

        <Collapsible
          title="Registrar manualmente"
          summary="Só para fontes que o app não reconhece"
          icon={<Coffee size={16} className="text-muted-foreground" />}
        >
          <div className="grid gap-2 sm:grid-cols-[1fr_6rem_6rem_auto]">
            <input
              autoComplete="off"
              aria-label="Nome da fonte"
              placeholder="Fonte"
              value={custom.source}
              onChange={(e) => setCustom({ ...custom, source: e.target.value })}
              className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
            />
            <input
              autoComplete="off"
              aria-label="Cafeína em mg"
              inputMode="numeric"
              placeholder="mg"
              value={custom.mg}
              onChange={(e) => setCustom({ ...custom, mg: e.target.value.replace(/\D/g, "") })}
              className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
            />
            <input
              autoComplete="off"
              aria-label="Volume em ml"
              inputMode="numeric"
              placeholder="ml"
              value={custom.ml}
              onChange={(e) => setCustom({ ...custom, ml: e.target.value.replace(/\D/g, "") })}
              className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
            />
            <button
              type="button"
              disabled={saving || !custom.mg}
              onClick={() => void addCustom()}
              className="h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50"
            >
              Registrar
            </button>
          </div>
          {!remote && loaded && (
            <p className="mt-2 text-xs text-muted-foreground">
              Salvo só neste aparelho por enquanto.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-500">
              {error}
            </p>
          )}
        </Collapsible>
      </Pane>

      <Pane tab="Sono e guia">
        <Collapsible
          title="Cafeína e sono"
          summary={
            corr.rows.length < 3
              ? "Precisa de 3 noites com dados"
              : corr.late.quality !== null && corr.calm.quality !== null
                ? `Qualidade ${fmtCmp(corr.late.quality)} com cafeína tarde, ${fmtCmp(corr.calm.quality)} nas demais`
                : "Comparação das suas noites"
          }
          icon={<Moon size={16} className="text-violet-500" />}
        >
          {corr.rows.length < 3 ? (
            <p className="text-sm text-muted-foreground">
              Registre cafeína e o sono por alguns dias para ver se há relação.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[22rem] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="py-1 pr-3 font-medium">Noites</th>
                      <th className="pr-3 font-medium">Nº</th>
                      <th className="pr-3 font-medium">Qualidade</th>
                      <th className="pr-3 font-medium">Horas</th>
                      <th className="font-medium">Despertares</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-border">
                      <td className="py-1.5 pr-3">Cafeína tarde ou alta</td>
                      <td className="pr-3">{corr.late.n}</td>
                      <td className="pr-3">{fmtCmp(corr.late.quality)}</td>
                      <td className="pr-3">{fmtCmp(corr.late.hours, " h")}</td>
                      <td>{fmtCmp(corr.late.awakenings)}</td>
                    </tr>
                    <tr className="border-t border-border">
                      <td className="py-1.5 pr-3">Demais noites</td>
                      <td className="pr-3">{corr.calm.n}</td>
                      <td className="pr-3">{fmtCmp(corr.calm.quality)}</td>
                      <td className="pr-3">{fmtCmp(corr.calm.hours, " h")}</td>
                      <td>{fmtCmp(corr.calm.awakenings)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[12px] text-muted-foreground">
                “Tarde ou alta” = última dose depois das 16h ou mais de 300 mg no dia. Comparação
                simples; outros fatores também afetam o sono.
              </p>
            </>
          )}
        </Collapsible>

        <Collapsible
          title="Sobre a cafeína"
          summary="Como o limite é calculado"
          icon={<Info size={16} className="text-sky-500" />}
        >
          <p className="text-[12.5px] leading-snug text-muted-foreground">{CAFFEINE_NOTE}</p>
        </Collapsible>
      </Pane>
    </section>
  );
}
