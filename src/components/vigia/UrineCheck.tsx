import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Eye,
  ExternalLink,
  Pencil,
  Stethoscope,
  Sunrise,
} from "lucide-react";
import { acreDateKey, acreTimeLabel } from "@/lib/acre-time";
import {
  TONE_LABEL,
  URINE_COLORS,
  URINE_SIGNS,
  URINE_SOURCES,
  colorOf,
  firstOfMorning,
  readUrine,
  readUrineNote,
  type UrineColorId,
  type UrineReading,
  type UrineSignId,
  type UrineTone,
} from "@/lib/urine-guide";
import { VOLUME_LABEL, type UrinationLog, type UrineVolume } from "@/lib/urination";
import { Fold, useCompact } from "./Fold";
import { RealObject } from "./objects/RealObject";

const TONE_ICON: Record<UrineTone, typeof Eye> = {
  ok: CheckCircle2,
  info: Eye,
  warn: Stethoscope,
  alert: AlertTriangle,
};

/** Altura do líquido no frasco: pelos ml quando informados, senão por pouco, moderado ou muito. */
// eslint-disable-next-line react-refresh/only-export-components
export function jarLevel(volume: UrineVolume, ml?: number | null) {
  if (ml) return Math.min(0.85, Math.max(0.12, (ml / 600) * 0.85));
  return { pouco: 0.25, moderado: 0.5, muito: 0.78 }[volume];
}

/** Frasco coletor com a cor escolhida e a indicação do que pode ser, ligada ao líquido. */
export function UrineJar({
  color,
  reading,
  active = 0,
  onPick,
  empty = "Sem registro",
  amount,
  level,
}: {
  color: UrineColorId | null;
  reading: UrineReading | null;
  active?: number;
  onPick?: (i: number) => void;
  empty?: string;
  /** Quantidade registrada: aparece mesmo sem cor marcada. */
  amount?: string;
  level?: number;
}) {
  const c = colorOf(color);
  const f = reading?.findings[active] ?? reading?.findings[0];
  const at = f ? reading!.findings.indexOf(f) : 0;
  const many = (reading?.findings.length ?? 0) > 1;
  const Icon = reading ? TONE_ICON[reading.tone] : Droplets;
  return (
    <div className="nv-urine-jar" data-tone={reading?.tone}>
      <RealObject
        kind="jar"
        level={level ?? (c ? 0.72 : 0)}
        // Sem cor marcada o líquido fica neutro, para não sugerir uma cor.
        color={c?.hex ?? "#c3cfd8"}
        text="amostra"
        label={`Frasco com urina ${c ? c.label.toLowerCase() : "sem cor marcada"}`}
        className="nv-urine-canvas"
      />
      <i
        aria-hidden="true"
        className="nv-urine-lead"
        style={{ "--urine": c?.hex ?? "transparent" } as React.CSSProperties}
      />
      <button
        type="button"
        className="nv-urine-tag"
        disabled={!many || !onPick}
        onClick={() => onPick?.((at + 1) % reading!.findings.length)}
        aria-live="polite"
      >
        <span className="nv-urine-tag-color">
          {[c?.label, f || c ? amount : null].filter(Boolean).join(" · ") ||
            (amount ? "Quantidade" : "Primeira da manhã")}
        </span>
        {f ? (
          <>
            <b>
              <small>Pode ser</small>
              {f.title}
            </b>
            <span className="nv-urine-tone">
              <Icon size={13} aria-hidden="true" /> {TONE_LABEL[reading!.tone]}
            </span>
            {many && onPick && (
              <span className="nv-urine-more">
                {at + 1} de {reading!.findings.length} · tocar para a próxima
              </span>
            )}
          </>
        ) : (
          <b>{amount ?? empty}</b>
        )}
      </button>
    </div>
  );
}

export function UrineColorPicker({
  value,
  onChange,
  names = false,
}: {
  value: UrineColorId | null;
  onChange: (c: UrineColorId | null) => void;
  /** Mostra o nome embaixo de cada cor. */
  names?: boolean;
}) {
  return (
    <div className="nv-urine-colors" data-names={names} role="group" aria-label="Cor da urina">
      {URINE_COLORS.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={value === c.id}
          aria-label={c.label}
          title={c.label}
          onClick={() => onChange(value === c.id ? null : c.id)}
          style={{ "--urine": c.hex } as React.CSSProperties}
        >
          {names && <span>{c.label}</span>}
        </button>
      ))}
    </div>
  );
}

const GROUPS = [
  ["dor", "Dor e jato"],
  ["corpo", "No corpo"],
  ["explica", "O que pode explicar"],
] as const;

export function UrineSignPicker({
  value,
  onChange,
  tabs = false,
}: {
  value: UrineSignId[];
  onChange: (s: UrineSignId[]) => void;
  /** No celular mostra um grupo por vez, para a lista não empurrar o resto da janela. */
  tabs?: boolean;
}) {
  const [tab, setTab] = useState<(typeof GROUPS)[number][0]>("dor");
  return (
    <div className="grid gap-1.5">
      {tabs && (
        <div className="nv-urine-groups" role="group" aria-label="Tipo de sinal">
          {GROUPS.map(([g, label]) => {
            const n = URINE_SIGNS.filter((s) => s.group === g && value.includes(s.id)).length;
            return (
              <button key={g} type="button" aria-pressed={tab === g} onClick={() => setTab(g)}>
                {g === "explica" ? "Pode explicar" : label}
                {n > 0 && <i>{n}</i>}
              </button>
            );
          })}
        </div>
      )}
      {GROUPS.filter(([g]) => !tabs || g === tab).map(([g, label]) => (
        <div key={g} role="group" aria-label={label} className="nv-urine-signs">
          {!tabs && <span>{label}</span>}
          {URINE_SIGNS.filter((s) => s.group === g).map((s) => {
            const on = value.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? value.filter((x) => x !== s.id) : [...value, s.id])}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Explicação completa: a possibilidade aberta, por que ela apareceu, o que fazer e as fontes. */
export function UrineReadingView({
  reading,
  active,
  onPick,
}: {
  reading: UrineReading;
  active: number;
  onPick: (i: number) => void;
}) {
  const f = reading.findings[active] ?? reading.findings[0];
  return (
    <div className="nv-urine-reading" data-tone={reading.tone}>
      {reading.findings.length > 1 && (
        <div className="nv-urine-tabs" role="group" aria-label="O que pode ser">
          {reading.findings.map((x, i) => (
            <button key={x.id} type="button" aria-pressed={x === f} onClick={() => onPick(i)}>
              {x.title}
            </button>
          ))}
        </div>
      )}
      <p>
        {reading.findings.length === 1 && <b>{f.title}. </b>}
        {f.text}
      </p>
      <p className="nv-urine-why">Por quê: {f.because.join(", ")}.</p>
      <p className="nv-urine-do">
        <b>O que fazer:</b> {reading.action}
      </p>
      {reading.note && <p className="nv-urine-why">{reading.note}</p>}
      <details>
        <summary>É uma orientação, não um diagnóstico. Ver fontes</summary>
        <ul>
          {URINE_SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.name} <ExternalLink size={10} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/** Cartão da área: a primeira urina da manhã, com os últimos 7 dias para comparar. */
export function MorningUrine({
  logs,
  onRegister,
  onEdit,
}: {
  logs: UrinationLog[];
  onRegister: (color: UrineColorId | null) => void;
  onEdit: (log: UrinationLog, color: UrineColorId | null) => void;
}) {
  const today = acreDateKey();
  const days = useMemo(() => {
    const noon = Date.parse(`${today}T12:00:00-05:00`);
    return Array.from({ length: 7 }, (_, i) => {
      const day = acreDateKey(noon - (6 - i) * 86_400_000);
      const log = firstOfMorning(logs, day);
      const note = readUrineNote(log?.notes);
      return { day, log, note, reading: log ? readUrine(note.color, note.signs, true) : null };
    });
  }, [logs, today]);
  const [picked, setPicked] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const compact = useCompact();
  const [fold, setFold] = useState<string | null>(null);
  const sel = days.find((d) => d.day === picked) ?? days[6];
  const isToday = sel.day === today;
  const dayName = isToday ? "hoje" : sel.day.split("-").reverse().slice(0, 2).join("/");
  const c = colorOf(sel.note.color);

  return (
    <section className="nv-urine-card" aria-label="Primeira urina da manhã">
      <UrineJar
        color={sel.note.color}
        reading={sel.reading}
        active={active}
        onPick={setActive}
        empty={isToday ? "Registre ao acordar" : "Sem registro"}
        amount={
          sel.log
            ? `${VOLUME_LABEL[sel.log.volume]}${sel.log.ml ? ` · ${sel.log.ml} ml` : ""}`
            : undefined
        }
        level={sel.log ? jarLevel(sel.log.volume, sel.log.ml) : undefined}
      />
      <div className="nv-urine-info">
        <header>
          <h3>
            <Sunrise size={15} aria-hidden="true" /> Primeira urina da manhã
          </h3>
          <span>
            {sel.log
              ? `${dayName} às ${acreTimeLabel(sel.log.at)}${sel.log.ml ? ` · ${sel.log.ml} ml` : ""}`
              : `${dayName}, sem registro`}
          </span>
          {sel.log && (c || sel.reading) && (
            <button type="button" onClick={() => onEdit(sel.log!, sel.note.color)}>
              <Pencil size={12} aria-hidden="true" /> Ajustar
            </button>
          )}
        </header>
        {sel.reading && compact ? (
          <Fold
            id="manha"
            open={fold}
            onOpen={setFold}
            title="Entenda e o que fazer"
            hint={TONE_LABEL[sel.reading.tone]}
            tone={sel.reading.tone}
          >
            <UrineReadingView reading={sel.reading} active={active} onPick={setActive} />
          </Fold>
        ) : sel.reading ? (
          <UrineReadingView reading={sel.reading} active={active} onPick={setActive} />
        ) : sel.log || isToday ? (
          <div className="grid gap-1.5">
            <p className="text-[12.5px] leading-snug text-muted-foreground">
              {sel.log
                ? "A cor é opcional. Se quiser saber o que pode ser, toque na mais parecida."
                : "Registre a quantidade ao acordar. Se quiser, toque também na cor mais parecida para ver o que pode ser."}
            </p>
            <UrineColorPicker
              value={null}
              onChange={(x) => (sel.log ? onEdit(sel.log, x) : onRegister(x))}
            />
          </div>
        ) : (
          <p className="text-[12.5px] text-muted-foreground">
            Nenhuma ida entre 4h e 12h foi registrada neste dia.
          </p>
        )}
        <div className="nv-urine-week" role="group" aria-label="Primeira urina dos últimos 7 dias">
          {days.map((d) => {
            const dc = colorOf(d.note.color);
            const name = d.day.slice(8, 10) + "/" + d.day.slice(5, 7);
            return (
              <button
                key={d.day}
                type="button"
                aria-pressed={d.day === sel.day}
                aria-label={`${name}: ${dc?.label ?? (d.log ? "sem cor" : "sem registro")}`}
                title={dc?.label ?? (d.log ? "Sem cor marcada" : "Sem registro")}
                onClick={() => {
                  setPicked(d.day);
                  setActive(0);
                }}
              >
                <i
                  data-empty={!dc}
                  data-log={Boolean(d.log)}
                  style={{ "--urine": dc?.hex ?? "transparent" } as React.CSSProperties}
                />
                {d.day === today ? "Hoje" : name}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
