import { useEffect, useId, useMemo, useRef, useState } from "react";
import { GlassWater, Info, Lightbulb, Moon, Plus, Sun } from "lucide-react";
import { acreAddDays, acreDateKey, acreTimeLabel } from "@/lib/acre-time";
import {
  MEDICAL_NOTE,
  VOLUME_LABEL,
  type Insight,
  type UrinationLog,
  type pacingPlan,
} from "@/lib/urination";
import { byHour, gapText, hourAt, nextTrip, toTrips, usualDay } from "@/lib/urine-diary";

const DAYS = 14;
const DROP = "M12 2C12 2 4.5 10.6 4.5 15.4a7.5 7.5 0 0 0 15 0C19.5 10.6 12 2 12 2Z";
const STARS = [
  [2, 22],
  [5, 55],
  [9, 18],
  [13, 40],
  [17, 26],
  [85, 20],
  [89, 48],
  [93, 24],
  [97, 58],
];
const at = (h: number) => `${(h / 24) * 100}%`;
const n1 = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 && v % 1 >= 0.05 ? 1 : 0 });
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

/** O dia da esquerda para a direita: em cima, as idas de hoje; embaixo, em que horas costuma ir. */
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
  const hours = useMemo(() => byHour(trips), [trips]);
  const days = useMemo(() => new Set(trips.map((t) => t.day)).size, [trips]);
  const max = Math.max(1, ...hours.map((h) => h.days));
  const [picked, setPicked] = useState<number | null>(null);
  const [cup, setCup] = useState<number | null>(null);
  const mine = trips.filter((t) => t.day === today);
  const next = nextTrip(trips, now);
  const usual = usualDay(trips, today, nowH);
  const nextH = next && !next.late && acreDateKey(next.at) === today ? hourAt(next.at) : null;

  // Horários muito próximos: some o texto, e ele volta ao tocar na gota.
  const sky = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const el = sky.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const marks = [...mine.map((t) => hourAt(t.t)), ...(nextH === null ? [] : [nextH])];
  const inset = (22 / width) * 24;
  const place = (h: number) => at(Math.max(inset, Math.min(24 - inset, h)));
  const tight = (h: number) =>
    marks.some((m) => m !== h && Math.abs(m - h) * (width / 24) < 42) || undefined;

  const sel = picked === null ? null : hours[picked];
  const selToday = sel ? mine.filter((t) => Math.floor(hourAt(t.t)) === sel.hour) : [];
  const top = [...hours].sort((a, b) => b.days - a.days || a.hour - b.hour);
  const best = top
    .filter((h) => h.days >= Math.max(2, max * 0.75))
    .slice(0, 3)
    .sort((a, b) => a.hour - b.hour);
  const diff = usual ? Math.round(mine.length - usual.byNow) : 0;
  const wait = next ? next.at - now : 0;

  const cups = plan
    ? Array.from(
        { length: Math.min(plan.cups, 12) },
        (_, i) => now + (i + 1) * plan.everyMin * 60_000,
      )
    : [];
  const cupAt = cup !== null ? cups[cup] : undefined;
  const pick = (h: number) => setPicked(picked === h ? null : h);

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
            {!usual
              ? "Com 3 dias de registro, comparo com o seu costume."
              : diff === 0
                ? "Igual ao seu costume."
                : `${Math.abs(diff)} a ${diff > 0 ? "mais" : "menos"} que o seu costume.`}
          </p>
        </article>
        <article>
          <h3>Seu costume</h3>
          <strong>{usual ? `${n1(usual.perDay)} por dia` : "—"}</strong>
          <p>
            {!usual
              ? "Ainda em formação."
              : usual.night < 0.05
                ? "Nenhuma durante a noite."
                : `${n1(usual.night)} por noite, das 22h às 6h.`}
          </p>
        </article>
      </div>

      <div className="nv-rit-day" data-nofold>
        <div className="nv-rit-head">
          <div>
            <h3>Seu dia, hora a hora</h3>
            <p aria-live="polite">
              {sel ? (
                <>
                  <b>
                    Das {sel.hour}h às {sel.hour + 1}h:
                  </b>{" "}
                  {sel.n
                    ? `você foi em ${sel.days} de ${days} dias${sel.avgMl ? `, cerca de ${sel.avgMl} ml por vez` : ""}.`
                    : "nenhuma ida registrada neste horário."}
                  {selToday.length > 0 &&
                    ` Hoje: ${selToday
                      .map(
                        (t) =>
                          `${acreTimeLabel(t.t)}, ${t.ml ? `${t.ml} ml` : VOLUME_LABEL[t.log.volume].toLowerCase()}`,
                      )
                      .join("; ")}.`}
                </>
              ) : best.length ? (
                <>
                  Você costuma ir mais{" "}
                  <b>
                    {"por volta das "}
                    {best
                      .map((h) => `${h.hour}h`)
                      .join(", ")
                      .replace(/, ([^,]*)$/, " e $1")}
                  </b>
                  . Toque numa hora para ver mais.
                </>
              ) : (
                "Registre por alguns dias para ver em que horas você costuma ir."
              )}
            </p>
          </div>
          <button type="button" onClick={onNew}>
            <Plus size={16} aria-hidden="true" /> Registrar
          </button>
        </div>

        <div className="nv-rit-plot">
          <span className="nv-rit-lane">
            Hoje <span>· cada gota é uma ida</span>
          </span>
          <div ref={sky} className="nv-rit-sky">
            {STARS.map(([x, y]) => (
              <i key={x} className="nv-rit-star" style={{ left: `${x}%`, top: `${y}%` }} />
            ))}
            {(
              [
                [3, "Madrugada", Moon],
                [9, "Manhã", Sun],
                [15, "Tarde", Sun],
                [21, "Noite", Moon],
              ] as const
            ).map(([h, name, Icon]) => (
              <span key={name} className="nv-rit-part" style={{ left: at(h) }}>
                <Icon size={11} aria-hidden="true" /> {name}
              </span>
            ))}
            <i className="nv-rit-now" style={{ left: at(nowH) }} aria-hidden="true" />
            {mine.map((t) => {
              const h = hourAt(t.t);
              return (
                <button
                  key={t.id}
                  type="button"
                  className="nv-rit-trip"
                  style={{ left: place(h) }}
                  data-tight={tight(h)}
                  aria-pressed={picked === Math.floor(h)}
                  aria-label={`Ida das ${acreTimeLabel(t.t)}, ${t.ml ? `${t.ml} ml` : VOLUME_LABEL[t.log.volume]}`}
                  onClick={() => pick(Math.floor(h))}
                >
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    <path d={DROP} fill="#fbbf24" stroke="#fff" strokeWidth="1.6" />
                  </svg>
                  <span>{acreTimeLabel(t.t)}</span>
                </button>
              );
            })}
            {nextH !== null && (
              <span
                className="nv-rit-trip"
                style={{ left: place(nextH) }}
                data-tight={tight(nextH)}
                title={`Próxima provável, perto das ${acreTimeLabel(next!.at)}`}
              >
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path
                    d={DROP}
                    fill="rgb(255 255 255 / 0.12)"
                    stroke="#fff"
                    strokeWidth="1.8"
                    strokeDasharray="3 2.4"
                  />
                </svg>
                <span>{acreTimeLabel(next!.at)}</span>
              </span>
            )}
          </div>

          <span className="nv-rit-lane mt-1.5">
            Seu costume <span>· dias com ida nesta hora, em {days || DAYS} dias</span>
          </span>
          <div className="nv-rit-bars" role="group" aria-label="Dias com ida em cada hora">
            <i className="nv-rit-now" style={{ left: at(nowH) }} aria-hidden="true" />
            {hours.map((h) => (
              <button
                key={h.hour}
                type="button"
                aria-pressed={picked === h.hour}
                aria-label={`${h.hour}h: ${h.days} de ${days} dias`}
                onClick={() => pick(h.hour)}
              >
                {h.days > 0 && (
                  <>
                    {h.days}
                    <i style={{ height: `${(h.days / max) * 78}%` }} />
                  </>
                )}
              </button>
            ))}
          </div>
          <div className="nv-rit-axis" aria-hidden="true">
            {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
              <span
                key={h}
                style={{ left: at(h), opacity: Math.abs(h - nowH) * (width / 24) < 62 ? 0 : 1 }}
                data-last={h === 24 || undefined}
              >
                {h}h
              </span>
            ))}
            <b style={{ left: at(Math.max(inset * 2.2, Math.min(24 - inset * 2.2, nowH))) }}>
              agora {acreTimeLabel(now)}
            </b>
          </div>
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
