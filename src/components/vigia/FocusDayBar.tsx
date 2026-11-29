import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";

const longDate = (key: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(key + "T12:00:00Z"));
const addDays = (key: string, n: number) =>
  new Date(Date.parse(key + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Faixa de "dia em análise": deixa claro qual data está na tela, com setas, calendário e saída.
 * Use sempre que a pessoa escolher um dia específico.
 */
export function FocusDayBar({
  day,
  max,
  min,
  detail = "hora a hora",
  onChange,
  onClose,
  closeLabel = "Voltar ao período",
}: {
  day: string;
  max?: string;
  min?: string;
  detail?: string;
  onChange: (day: string) => void;
  onClose?: () => void;
  closeLabel?: string;
}) {
  const prev = addDays(day, -1);
  const next = addDays(day, 1);
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border border-primary/40 border-l-4 border-l-primary bg-primary/10 px-3 py-2"
    >
      <span className="grid size-9 shrink-0 place-items-center bg-primary text-primary-foreground">
        <CalendarDays size={18} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-[10.5px] font-bold uppercase tracking-wide text-primary">
          Analisando o dia
        </span>
        <strong className="block truncate text-[15px] first-letter:uppercase">
          {longDate(day)}
        </strong>
        <span className="block text-[11px] text-muted-foreground">{detail}</span>
      </span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Dia anterior"
          disabled={!!min && prev < min}
          onClick={() => onChange(prev)}
          className="grid size-8 place-items-center border border-border bg-card hover:bg-muted disabled:opacity-40"
        >
          <ChevronLeft size={16} />
        </button>
        <input
          autoComplete="off"
          type="date"
          aria-label="Escolher outro dia"
          value={day}
          max={max}
          min={min}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="h-8 border border-border bg-card px-1.5 text-xs"
        />
        <button
          type="button"
          aria-label="Próximo dia"
          disabled={!!max && next > max}
          onClick={() => onChange(next)}
          className="grid size-8 place-items-center border border-border bg-card hover:bg-muted disabled:opacity-40"
        >
          <ChevronRight size={16} />
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="ml-1 inline-flex h-8 items-center gap-1 border border-primary/50 px-2.5 text-xs font-bold text-primary hover:bg-primary/15"
          >
            <X size={13} /> {closeLabel}
          </button>
        )}
      </span>
    </div>
  );
}
