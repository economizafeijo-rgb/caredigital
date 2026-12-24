import { useEffect, useMemo, useState } from "react";
import { Info, Wine } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { IntakeStage, trialsFor } from "./IntakeStage";
import { AlcoholPanel } from "./AlcoholPanel";
import { AlcoholQuickAdd } from "./AlcoholQuickAdd";
import { useDailyNutrition } from "./DailyNutritionPanel";
import { useIntakeRecords } from "./useIntakeRecords";

const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
const DAY = 86_400_000;
const DOSE_G = 10; // 1 dose padrão = ~10 g de álcool puro
const LIMIT_G = 20; // até 2 doses/dia (referência de baixo risco)

const TIPS = [
  "Uma dose padrão tem cerca de 10 g de álcool: uma lata de cerveja (350 ml), uma taça pequena de vinho (100 ml) ou uma dose de destilado (30 ml).",
  "O fígado elimina em média 0,15 g/L por hora. Café, banho frio ou água não aceleram: só o tempo.",
  "Beba um copo de água entre as doses e coma antes: a comida atrasa a absorção e reduz o pico.",
  "Álcool atrapalha o sono profundo, desidrata e eleva a pressão. Evite perto da hora de dormir.",
  "Misturar com remédios (analgésicos, antibióticos, calmantes) pode ser perigoso. Pergunte ao médico ou farmacêutico.",
  "Dirigir depois de beber é crime. Pela Lei Seca, qualquer quantidade já é infração.",
];

const ALCOHOL_TRIALS = trialsFor("alcool");

/** Área Álcool: nível no sangue agora, previsão de zerar, estágios, bebidas e histórico dos últimos dias. */
export function ClientAlcoholPage({ patientId, ownerId }: { patientId: string; ownerId: string }) {
  const nutrition = useDailyNutrition(patientId, ownerId);
  const intake = useIntakeRecords(patientId, ownerId, 30);
  const [now, setNow] = useState(() => Date.now());
  const [who, setWho] = useState<{ weightKg: number | null; sex: string | null }>({
    weightKg: null,
    sex: null,
  });
  useEffect(() => {
    // Relógio do painel: a cada 15 s e logo depois de registrar uma dose, para a dose
    // recém-salva não ficar "no futuro" e o efeito reagir na hora.
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 15_000);
    window.addEventListener("nv-intake-changed", tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("nv-intake-changed", tick);
    };
  }, []);
  useEffect(() => {
    let on = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("care_patients")
      .select("sex,weight_kg")
      .eq("id", patientId)
      .maybeSingle()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        if (on && r?.data)
          setWho({ weightKg: Number(r.data.weight_kg) || null, sex: r.data.sex ?? null });
      });
    return () => {
      on = false;
    };
  }, [patientId]);
  const start = Date.parse(acreDateKey() + "T00:00:00-05:00");

  const days = useMemo(() => {
    const keys = Array.from({ length: 14 }, (_, i) =>
      acreDateKey(new Date(start - (13 - i) * DAY + DAY / 2)),
    );
    const map = new Map(keys.map((k) => [k, 0]));
    for (const a of intake.alcohol) {
      const k = acreDateKey(new Date(a.at));
      if (map.has(k)) map.set(k, (map.get(k) ?? 0) + a.g);
    }
    return keys.map((k) => ({ k, g: Math.round((map.get(k) ?? 0) * 10) / 10 }));
  }, [intake.alcohol, start]);
  const top = Math.max(LIMIT_G * 1.5, ...days.map((d) => d.g));
  const drinkingDays = days.filter((d) => d.g > 0).length;
  const overDays = days.filter((d) => d.g > LIMIT_G).length;
  const total = days.reduce((s, d) => s + d.g, 0);
  const todayDrinks = intake.alcohol.filter((a) => acreDateKey(a.at) === acreDateKey());
  const todayG = todayDrinks.reduce((s, a) => s + a.g, 0);

  return (
    <div className="grid min-w-0 gap-3">
      <IntakeStage
        actions={<AlcoholQuickAdd patientId={patientId} />}
        title="Álcool hoje"
        kind="wine"
        color="#c084fc"
        unit="g"
        records={todayDrinks.map((a) => ({ id: a.id, at: a.at, name: a.label, value: a.g }))}
        limit={LIMIT_G}
        status={
          todayG > LIMIT_G
            ? "Acima de 2 doses. Pare por hoje e beba água."
            : todayG > 0
              ? "Intercale com água e não dirija."
              : "Nenhuma dose hoje."
        }
        trials={ALCOHOL_TRIALS}
        patientId={patientId}
        empty="Nenhuma bebida alcoólica registrada hoje. Toque numa bebida abaixo para ver quanto ela soma."
        facts={[
          { label: "Doses hoje", value: nf(todayG / DOSE_G, 1) },
          {
            label: "Volume",
            value: `${nf(
              todayDrinks.reduce((s, a) => s + (Number(a.ml) || 0), 0),
              0,
            )} ml`,
          },
          { label: "Dias com bebida em 14", value: String(drinkingDays) },
        ]}
      />
      <AlcoholPanel
        entries={nutrition.entries}
        alcohol={intake.alcohol}
        weightKg={who.weightKg}
        sex={who.sex}
        now={now}
        start={start}
      />
      <section
        aria-label="Álcool nos últimos 14 dias"
        className="border border-border bg-card p-2.5"
      >
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Wine size={14} aria-hidden className="text-violet-500" /> Últimos 14 dias
        </h3>
        <p className="text-[11px] text-muted-foreground">
          {drinkingDays
            ? `${drinkingDays} ${drinkingDays === 1 ? "dia" : "dias"} com bebida · ${nf(total / DOSE_G, 1)} doses no total · ${overDays} ${overDays === 1 ? "dia" : "dias"} acima de ${LIMIT_G} g (2 doses).`
            : "Nenhuma bebida alcoólica registrada nos últimos 14 dias."}
        </p>
        <svg
          viewBox="0 0 320 64"
          className="mt-1 block h-auto max-h-20 w-full"
          role="img"
          aria-label="Álcool puro por dia, últimos 14 dias"
        >
          <line
            x1="0"
            x2="320"
            y1={50 - (LIMIT_G / top) * 44}
            y2={50 - (LIMIT_G / top) * 44}
            stroke="var(--nv-red)"
            strokeDasharray="4 3"
          />
          <text x="2" y={50 - (LIMIT_G / top) * 44 - 3} fontSize="7.5" fill="var(--nv-red)">
            20 g · 2 doses
          </text>
          {days.map((d, i) => {
            const h = (d.g / top) * 44;
            return (
              <g key={d.k}>
                <rect
                  x={i * 23 + 3}
                  y={50 - h}
                  width="17"
                  height={Math.max(h, 0)}
                  rx="2"
                  fill={d.g > LIMIT_G ? "var(--nv-red)" : "#7c3aed"}
                >
                  <title>{`${d.k.slice(8)}/${d.k.slice(5, 7)}: ${nf(d.g, 1)} g de álcool`}</title>
                </rect>
                <text
                  x={i * 23 + 11.5}
                  y="61"
                  textAnchor="middle"
                  fontSize="7.5"
                  className="fill-muted-foreground"
                >
                  {d.k.slice(8)}
                </text>
              </g>
            );
          })}
        </svg>
      </section>
      <details className="border border-border bg-card p-2.5" aria-label="Dicas sobre álcool">
        <summary className="flex cursor-pointer select-none items-center gap-2 text-sm font-bold">
          <Info size={14} aria-hidden /> Para beber com mais segurança
        </summary>
        <ul className="mt-1.5 grid gap-1.5 text-xs text-muted-foreground">
          {TIPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
