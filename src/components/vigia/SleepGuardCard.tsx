import { ink } from "@/lib/ink";
import { AlertTriangle, BedDouble, CheckCircle2, Clock, Coffee, Moon, Wine } from "lucide-react";
import { acreTimeLabel } from "@/lib/acre-time";
import { HALF_LIFE_H, fmtHour, residualMg, type CaffeineLog } from "@/lib/caffeine";

/** Quanto de cafeína pode restar no sangue na hora de deitar sem atrapalhar o sono (referência usual). */
const SAFE_AT_BED_MG = 25;
const DOSE_COFFEE_MG = 80; // 1 xícara de café coado (~150 ml)

type Alcohol = { id: string; at: string; label: string; g: number };

const hourOf = (iso: string | number) => {
  const [h, m] = acreTimeLabel(iso).split(":").map(Number);
  return h + m / 60;
};

/** Alerta de sono: cafeína prevista na hora de dormir, quanto ainda dá para tomar agora, horário
 *  limite e outras bebidas do dia que atrapalham o sono (álcool, energético, chá preto/mate). */
export function SleepGuardCard({
  todayLogs,
  alcohol,
  bedHour,
  dayLeftMg,
}: {
  todayLogs: CaffeineLog[];
  alcohol: Alcohol[];
  bedHour: number;
  dayLeftMg: number;
}) {
  const now = Date.now();
  const nowH = hourOf(now);
  const bedH = bedHour >= 24 ? bedHour - 24 : bedHour;
  let hoursToBed = bedHour - nowH;
  if (hoursToBed < 0) hoursToBed += 24;
  const bedMs = now + hoursToBed * 3_600_000;
  const atBed = Math.round(residualMg(todayLogs, bedMs));
  const nowMg = Math.round(residualMg(todayLogs, now));
  const factor = Math.pow(0.5, hoursToBed / HALF_LIFE_H);
  const roomForSleep = Math.max(0, (SAFE_AT_BED_MG - atBed) / factor);
  const canNow = Math.max(0, Math.round(Math.min(roomForSleep, dayLeftMg)));
  // Horário limite para 1 xícara de café: a dose cai a 25 mg até a hora de deitar.
  const cutoffH = bedHour - HALF_LIFE_H * Math.log2(DOSE_COFFEE_MG / SAFE_AT_BED_MG);
  const pastCutoff = hoursToBed < bedHour - cutoffH;
  const cups = canNow / DOSE_COFFEE_MG;

  const level: "ok" | "warn" | "risk" =
    atBed > 50 ? "risk" : atBed > SAFE_AT_BED_MG || pastCutoff ? "warn" : "ok";
  const tone = {
    ok: { c: "#34d399", bg: "rgba(52,211,153,.10)", t: "Sono protegido", I: CheckCircle2 },
    warn: { c: "#f5b544", bg: "rgba(245,181,68,.10)", t: "Atenção com o sono", I: AlertTriangle },
    risk: {
      c: "#f08a8a",
      bg: "rgba(240,138,138,.10)",
      t: "Seu sono pode ser afetado",
      I: AlertTriangle,
    },
  }[level];

  // Outras bebidas do dia que mexem com o sono.
  const lateAlcohol = alcohol.filter((a) => hourOf(a.at) >= 16 || hourOf(a.at) < 4);
  const alcoholG = Math.round(alcohol.reduce((s, a) => s + a.g, 0));
  const stimulants = todayLogs.filter((l) =>
    /energ[eé]tico|red ?bull|monster|mate|chá preto|chá verde|guaran[aá] em p[oó]|pr[eé].?treino|coca|refri/i.test(
      l.source,
    ),
  );
  const lateCaffeine = todayLogs.filter((l) => hourOf(l.at) >= cutoffH % 24 && hourOf(l.at) >= 12);

  const pctBed = Math.min(100, (atBed / 100) * 100);
  const safePct = (SAFE_AT_BED_MG / 100) * 100;

  return (
    <section
      aria-label="Alerta de sono"
      className="min-w-0 overflow-hidden rounded-3xl border p-4"
      style={{
        borderColor: `${tone.c}55`,
        background: `linear-gradient(135deg, ${tone.bg}, transparent 70%)`,
      }}
    >
      <header className="flex items-center gap-2.5">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-2xl"
          style={{ background: `${tone.c}22`, color: tone.c }}
        >
          <tone.I size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-muted-foreground">Cafeína e sono hoje</p>
          <h3 className="text-[15px] font-extrabold leading-tight" style={{ color: ink(tone.c) }}>
            {tone.t}
          </h3>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11.5px] font-semibold">
          <BedDouble size={13} /> deita ~{fmtHour(bedH)}
        </span>
      </header>

      {/* Régua: cafeína prevista no sangue na hora de deitar x faixa segura */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between text-[12px]">
          <span className="font-semibold">Cafeína prevista ao deitar</span>
          <b className="tabular-nums" style={{ color: ink(tone.c) }}>
            {atBed} mg
          </b>
        </div>
        <div className="relative h-2.5 rounded-full bg-muted">
          <i
            className="absolute inset-y-0 left-0 rounded-l-full bg-emerald-400/25"
            style={{ width: `${safePct}%` }}
          />
          <i
            className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700"
            style={{ width: `${Math.max(2, pctBed)}%`, background: tone.c }}
          />
          <span
            className="absolute -top-1 h-[18px] w-0.5 rounded bg-foreground/70"
            style={{ left: `${safePct}%` }}
            aria-hidden="true"
          />
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
          <i className="inline-block h-2 w-3 rounded-sm bg-emerald-400/40" /> faixa segura: até{" "}
          {SAFE_AT_BED_MG} mg no sangue ao deitar
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-muted/50 px-2 py-2.5">
          <dt className="text-[10.5px] font-semibold text-muted-foreground">No corpo agora</dt>
          <dd className="text-lg font-extrabold tabular-nums">{nowMg} mg</dd>
        </div>
        <div className="rounded-2xl bg-muted/50 px-2 py-2.5">
          <dt className="text-[10.5px] font-semibold text-muted-foreground">Ainda pode tomar</dt>
          <dd
            className="text-lg font-extrabold tabular-nums"
            style={{ color: ink(canNow ? "#34d399" : tone.c) }}
          >
            {canNow} mg
          </dd>
        </div>
        <div className="rounded-2xl bg-muted/50 px-2 py-2.5">
          <dt className="text-[10.5px] font-semibold text-muted-foreground">Último café</dt>
          <dd className="text-lg font-extrabold tabular-nums">
            até {fmtHour(((cutoffH % 24) + 24) % 24)}
          </dd>
        </div>
      </dl>

      <ul className="mt-3 grid gap-1.5 text-[12.5px]">
        <li className="flex items-start gap-2">
          <Coffee size={15} className="mt-0.5 shrink-0 text-amber-500" />
          <span>
            {canNow >= 20
              ? `Agora cabe cerca de ${cups >= 1 ? `${cups.toFixed(1).replace(".", ",")} xícara${cups >= 1.5 ? "s" : ""}` : "meia xícara"} de café (${canNow} mg) sem atrapalhar o sono.`
              : pastCutoff
                ? `Já passou do horário: qualquer café agora ainda estará no sangue quando você deitar (a cafeína cai pela metade a cada ${HALF_LIFE_H} h).`
                : "Você já chegou ao limite de hoje para dormir bem. Prefira água, chás sem cafeína (camomila, erva-doce) ou café descafeinado."}
          </span>
        </li>
        {lateCaffeine.length > 0 && (
          <li className="flex items-start gap-2">
            <Clock size={15} className="mt-0.5 shrink-0" style={{ color: ink(tone.c) }} />
            <span>
              Cafeína depois do horário limite:{" "}
              <b>{lateCaffeine.map((l) => `${l.source} às ${acreTimeLabel(l.at)}`).join(", ")}</b>.
            </span>
          </li>
        )}
        {stimulants.length > 0 && (
          <li className="flex items-start gap-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-500" />
            <span>
              Também contam como cafeína:{" "}
              <b>{[...new Set(stimulants.map((s) => s.source))].join(", ")}</b> (energético,
              refrigerante de cola, chá preto ou mate).
            </span>
          </li>
        )}
        {alcoholG > 0 && (
          <li className="flex items-start gap-2">
            <Wine size={15} className="mt-0.5 shrink-0 text-rose-400" />
            <span>
              Álcool hoje: <b>{alcoholG} g</b>
              {lateAlcohol.length > 0 ? " (à noite)" : ""}. Ele ajuda a pegar no sono, mas deixa o
              sono mais leve e faz acordar mais na madrugada.
            </span>
          </li>
        )}
        <li className="flex items-start gap-2 text-muted-foreground">
          <Moon size={15} className="mt-0.5 shrink-0" />
          <span>Evite muito líquido nas 2 horas antes de deitar para não acordar para urinar.</span>
        </li>
      </ul>
    </section>
  );
}
