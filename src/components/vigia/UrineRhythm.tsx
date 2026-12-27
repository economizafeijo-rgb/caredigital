import { useEffect, useId, useMemo, useRef, useState } from "react";
import { GlassWater, Info, Lightbulb, Plus } from "lucide-react";
import { acreAddDays, acreDateKey, acreTimeLabel } from "@/lib/acre-time";
import {
  MEDICAL_NOTE,
  VOLUME_LABEL,
  type Insight,
  type UrinationLog,
  type pacingPlan,
} from "@/lib/urination";
import {
  gapText,
  hourAt,
  niceMax,
  nextTrip,
  toTrips,
  usualCurve,
  usualDay,
} from "@/lib/urine-diary";

const DAYS = 14;
const DROP = "M12 2C12 2 4.5 10.6 4.5 15.4a7.5 7.5 0 0 0 15 0C19.5 10.6 12 2 12 2Z";
const PARTS = ["Madrugada", "Manhã", "Tarde", "Noite"];
/** 3,5 vira "3 a 4": ninguém vai meia vez ao banheiro. */
const about = (v: number) => {
  const f = Math.floor(v);
  return v - f > 0.25 && v - f < 0.75 ? `${f} a ${f + 1}` : String(Math.round(v));
};
const nightText = (v: number) => {
  if (v < 0.05) return "Nenhuma durante a noite.";
  if (v >= 0.67) return `À noite, cerca de ${Math.round(v)}.`;
  return `À noite, 1 a cada ${Math.round(1 / v)} dias.`;
};
const idas = (n: number, text = String(n)) => `${text} ${n === 1 ? "ida" : "idas"}`;

/** Gota que enche conforme chega a hora da próxima ida. */
function FillDrop({ part }: { part: number }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" width="50" height="50" aria-hidden="true">
      <clipPath id={id}>
        <path d={DROP} />
      </clipPath>
      <path d={DROP} fill="#f59e0b" opacity="0.2" />
      <g clipPath={`url(#${id})`}>
        <rect
          x="0"
          y={23 - 21 * part}
          width="24"
          height="24"
          fill="#f59e0b"
          className="nv-rit-fill"
        />
      </g>
      <path d={DROP} fill="none" stroke="#f59e0b" strokeWidth="1.3" />
    </svg>
  );
}

/** A progressão do dia: uma linha que sobe a cada ida, ao lado do costume. */
export function UrineRhythm({
  logs,
  insight,
  plan,
  goalMl,
  liquidMl,
  onNew,
}: {
  logs: UrinationLog[];
  insight: Insight;
  plan: ReturnType<typeof pacingPlan>;
  goalMl: number;
  liquidMl: number;
  onNew: () => void;
}) {
  const today = acreDateKey();
  const now = Date.now();
  const nowH = hourAt(now);
  const trips = useMemo(() => {
    const from = acreAddDays(today, 1 - DAYS);
    return toTrips(logs).filter((t) => t.day >= from);
  }, [logs, today]);
  const [unit, setUnit] = useState<"idas" | "ml">("idas");
  const [picked, setPicked] = useState<string | null>(null);
  const [cup, setCup] = useState<number | null>(null);
  const mine = trips.filter((t) => t.day === today);
  const next = nextTrip(trips, now);
  const usual = usualDay(trips, today, nowH);

  const box = useRef<HTMLDivElement>(null);
  const [{ w, h }, setSize] = useState({ w: 800, h: 180 });
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width || 800, h: e.contentRect.height || 180 }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const curve = useMemo(() => usualCurve(trips, today, unit), [trips, today, unit]);
  let sum = 0;
  const steps = mine.map((t, i) => {
    const from = sum;
    sum += unit === "ml" ? (t.ml ?? 0) : 1;
    return { t, i, from, to: sum, hour: hourAt(t.t) };
  });
  const show = (v: number) =>
    unit === "ml" ? `${Math.round(v).toLocaleString("pt-BR")} ml` : idas(Math.round(v));
  const high = Math.max(sum, curve?.[24] ?? 0);
  const top = unit === "ml" ? niceMax(Math.max(high, 500)) : Math.max(4, Math.ceil(high));
  const each =
    unit === "ml" ? top / ([3, 5, 4].find((n) => (top / n) % 50 === 0) ?? 4) : Math.ceil(top / 5);
  const ticks = Array.from({ length: Math.floor(top / each) + 1 }, (_, i) => i * each);
  const L = unit === "ml" ? 40 : 22;
  const R = 12;
  const T = 26;
  const B = 20;
  const x = (hour: number) => L + (hour / 24) * (w - L - R);
  const y = (v: number) => h - B - (v / top) * (h - T - B);
  const line = `M${x(0)},${y(0)}${steps.map((s) => `H${x(s.hour)}V${y(s.to)}`).join("")}H${x(nowH)}`;
  const usualNow = curve
    ? curve[Math.floor(nowH)] +
      (curve[Math.min(24, Math.floor(nowH) + 1)] - curve[Math.floor(nowH)]) * (nowH % 1)
    : null;
  const sel = steps.find((s) => s.t.id === picked);
  const wide = w > 560;
  const near = (hour: number) => x(hour) - L < (wide ? 110 : 50);
  const labelY = (s: { hour: number; to: number }) => y(s.to) + (near(s.hour) ? -6 : 1);
  // Rótulos em degraus muito baixos ou colados: ficam só os que cabem.
  let lastY = Infinity;
  const labels = new Set(
    steps
      .filter((s) => {
        const at = labelY(s);
        const ok = lastY - at >= 15;
        if (ok) lastY = at;
        return ok;
      })
      .map((s) => s.t.id),
  );
  const noMl = unit === "ml" ? mine.filter((t) => t.ml === null).length : 0;
  const wait = next ? next.at - now : 0;

  const cups = plan
    ? Array.from(
        { length: Math.min(plan.cups, 12) },
        (_, i) => now + (i + 1) * plan.everyMin * 60_000,
      )
    : [];
  const cupAt = cup !== null ? cups[cup] : undefined;
  const pick = (id: string) => setPicked(picked === id ? null : id);

  return (
    <section className="nv-rit" aria-label="Ritmo da micção">
      <div className="nv-rit-top">
        <article className="nv-rit-next">
          <FillDrop part={next?.progress ?? 0} />
          <h3>Próxima ida provável</h3>
          <strong>
            {next
              ? next.late
                ? "A qualquer momento"
                : `Perto das ${acreTimeLabel(next.at)}`
              : "—"}
          </strong>
          <p>
            {next
              ? `${next.late ? "" : `Em ${gapText(wait)}. `}Última às ${acreTimeLabel(next.last)}; costuma levar ${gapText(next.typical)}.`
              : "Aparece com registros recentes e pelo menos 5 intervalos."}
          </p>
        </article>
        <article>
          <h3>Hoje, até agora</h3>
          <strong>{idas(mine.length)}</strong>
          <p>
            {usual
              ? `A esta hora, o seu costume é ${about(usual.byNow)}.`
              : "Com 3 dias de registro, comparo com o seu costume."}
          </p>
        </article>
        <article>
          <h3>Seu costume</h3>
          <strong>{usual ? `${about(usual.perDay)} por dia` : "—"}</strong>
          <p>{usual ? nightText(usual.night) : "Ainda em formação."}</p>
        </article>
      </div>

      <div className="nv-rit-day" data-nofold>
        <div className="nv-rit-head">
          <div>
            <h3>Progressão de hoje</h3>
            <p aria-live="polite">
              {sel ? (
                <>
                  <b>
                    {sel.i + 1}ª ida, às {acreTimeLabel(sel.t.t)}:
                  </b>{" "}
                  {sel.t.ml
                    ? `${sel.t.ml} ml`
                    : `volume ${VOLUME_LABEL[sel.t.log.volume].toLowerCase()}`}
                  {sel.t.gap ? `, ${gapText(sel.t.gap)} depois da anterior` : ""}
                  {unit === "ml" ? `. Total até ali: ${show(sel.to)}` : ""}.
                </>
              ) : mine.length ? (
                <>
                  A linha sobe a cada ida. Agora você está em <b>{show(sum)}</b>
                  {usualNow !== null &&
                    `; a esta hora o costume é ${unit === "ml" ? show(usualNow) : about(usualNow)}`}
                  .{noMl > 0 && ` ${idas(noMl)} sem ml não ${noMl === 1 ? "entra" : "entram"}.`}
                </>
              ) : (
                "Nenhuma ida hoje ainda. A linha sobe a cada registro."
              )}
            </p>
          </div>
          <div className="nv-rit-unit" role="group" aria-label="O que somar">
            {(["idas", "ml"] as const).map((u) => (
              <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}>
                {u === "idas" ? "Idas" : "Volume"}
              </button>
            ))}
          </div>
          <button type="button" className="nv-rit-new" onClick={onNew}>
            <Plus size={16} aria-hidden="true" /> Registrar
          </button>
        </div>

        <div ref={box} className="nv-rit-plot">
          <svg width={w} height={h} role="group" aria-label={`Progressão de hoje: ${show(sum)}`}>
            {PARTS.map((name, i) => (
              <g key={name}>
                {i % 2 === 0 && (
                  <rect
                    x={x(i * 6)}
                    y={0}
                    width={x(6) - x(0)}
                    height={h - B}
                    className="nv-rit-band"
                  />
                )}
                <text x={x(i * 6 + 3)} y={13} textAnchor="middle" className="nv-rit-part">
                  {name}
                </text>
              </g>
            ))}
            {ticks.map((v) => (
              <g key={v}>
                <line x1={x(0)} x2={x(24)} y1={y(v)} y2={y(v)} className="nv-rit-grid" />
                <text x={L - 6} y={y(v) + 4} textAnchor="end">
                  {v.toLocaleString("pt-BR")}
                </text>
              </g>
            ))}
            {[0, 3, 6, 9, 12, 15, 18, 21, 24].map(
              (hr) =>
                Math.abs(x(hr) - x(nowH)) > 56 && (
                  <text
                    key={hr}
                    x={x(hr)}
                    y={h - 4}
                    textAnchor={hr === 0 ? "start" : hr === 24 ? "end" : "middle"}
                  >
                    {hr}h
                  </text>
                ),
            )}
            {curve && (
              <>
                <path
                  d={curve.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")}
                  className="nv-rit-usual"
                />
              </>
            )}
            <path d={`${line}V${y(0)}Z`} className="nv-rit-area" />
            <path d={line} className="nv-rit-line" />
            <line x1={x(nowH)} x2={x(nowH)} y1={20} y2={h - B} className="nv-rit-now" />
            {curve && (
              <text
                x={x(24) - 2}
                y={y(curve[24]) + (!wide || y(curve[24]) < 46 ? 17 : -7)}
                textAnchor="end"
                className="nv-rit-tag"
              >
                {wide ? "seu costume" : "costume"}
              </text>
            )}
            <circle cx={x(nowH)} cy={y(sum)} r="4.5" className="nv-rit-here" />
            <g transform={`translate(${Math.max(L + 42, Math.min(w - 42, x(nowH)))},${h - 9})`}>
              <rect x={-41} y={-9} width={82} height={17} rx={8.5} className="nv-rit-pill" />
              <text y={4} textAnchor="middle" className="nv-rit-pilltext">
                agora {acreTimeLabel(now)}
              </text>
            </g>
            {steps.map((s) => {
              const on = s.t.id === picked;
              const sx = x(s.hour);
              const sy = y(s.to);
              const right = near(s.hour);
              const vol = s.t.ml ? `${s.t.ml} ml` : VOLUME_LABEL[s.t.log.volume].toLowerCase();
              return (
                <g
                  key={s.t.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={on}
                  aria-label={`${s.i + 1}ª ida, ${acreTimeLabel(s.t.t)}, ${vol}`}
                  className="nv-rit-step"
                  onClick={() => pick(s.t.id)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    pick(s.t.id);
                  }}
                >
                  <circle cx={sx} cy={sy} r="17" fill="transparent" />
                  <g transform={`translate(${sx - 11},${sy - 13}) scale(0.92)`}>
                    <path d={DROP} />
                    <text x="12" y="19.5" textAnchor="middle">
                      {s.i + 1}
                    </text>
                  </g>
                  {(on ||
                    (!sel && labels.has(s.t.id)) ||
                    (sel && labels.has(s.t.id) && Math.abs(y(sel.to) - sy) >= 15)) && (
                    <text
                      x={right ? sx + 13 : sx - 13}
                      y={labelY(s)}
                      textAnchor={right ? "start" : "end"}
                      className="nv-rit-label"
                    >
                      <tspan>{acreTimeLabel(s.t.t)}</tspan>
                      {wide && <tspan className="nv-rit-vol"> · {vol}</tspan>}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="nv-rit-foot">
        <article data-tone={insight.tone}>
          <h3>
            <Lightbulb size={15} aria-hidden="true" /> {insight.title}
          </h3>
          <p>{insight.text}</p>
        </article>
        <article>
          <h3>
            <GlassWater size={15} aria-hidden="true" />
            {plan
              ? `Faltam ${plan.remainingMl.toLocaleString("pt-BR")} ml de água`
              : "Água até o fim do dia"}
            {plan && (
              <b aria-live="polite">
                {cupAt
                  ? `Copo ${cup! + 1}: ${plan.cupMl} ml às ${acreTimeLabel(cupAt)}`
                  : `${plan.cups} copos de ${plan.cupMl} ml até ${plan.stopAt}`}
              </b>
            )}
          </h3>
          {plan ? (
            <div className="nv-rit-cups" role="group" aria-label="Copos sugeridos">
              {cups.map((t, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={cup === i}
                  onClick={() => setCup(cup === i ? null : i)}
                  aria-label={`Copo ${i + 1}, às ${acreTimeLabel(t)}`}
                >
                  <i aria-hidden="true" />
                  {acreTimeLabel(t)}
                </button>
              ))}
            </div>
          ) : (
            <p>
              {!goalMl
                ? "Defina a sua meta de água para receber a sugestão de copos."
                : liquidMl >= goalMl
                  ? `Meta batida: ${liquidMl.toLocaleString("pt-BR")} de ${goalMl.toLocaleString("pt-BR")} ml. Beba só se tiver sede.`
                  : `Faltaram ${(goalMl - liquidMl).toLocaleString("pt-BR")} ml, mas já está perto de dormir. Não precisa compensar agora.`}
            </p>
          )}
        </article>
      </div>
      <p className="nv-rit-note">
        <Info size={12} aria-hidden="true" /> {MEDICAL_NOTE}
      </p>
    </section>
  );
}
