import type { ReactNode } from "react";

/** Cartão de insight: ícone e tema, frase de leitura clara, destaque numérico e "valor de referência". */
export function InsightCard({
  icon,
  theme,
  title,
  headline,
  value,
  unit,
  pct,
  reference,
}: {
  icon: ReactNode;
  theme: string;
  title: string;
  headline: string;
  value: string;
  unit?: string;
  /** 0 a 100: posição do valor dentro da barra. */
  pct?: number;
  reference: string;
}) {
  return (
    <article className="min-w-0 rounded-2xl border border-border bg-card p-4 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2 max-sm:!p-3">
      <header className="flex items-center gap-2.5">
        <span
          className="grid size-8 shrink-0 place-items-center rounded-full text-white"
          style={{ background: theme }}
          aria-hidden="true"
        >
          {icon}
        </span>
        <h4 className="text-sm font-semibold text-muted-foreground">{title}</h4>
      </header>
      <p className="mt-3 text-[15px] max-sm:col-span-2 max-sm:mt-0 max-sm:!text-sm max-sm:font-medium font-semibold leading-snug text-foreground">
        {headline}
      </p>
      <p className="mt-3 text-3xl max-sm:col-start-2 max-sm:row-start-1 max-sm:mt-0 max-sm:whitespace-nowrap max-sm:text-2xl font-extrabold tabular-nums leading-none">
        {value}
        {unit && <span className="ml-1 text-sm font-semibold text-muted-foreground">{unit}</span>}
      </p>
      {pct !== undefined && (
        <div
          className="mt-2.5 h-2.5 max-sm:col-span-2 max-sm:mt-0 max-sm:h-2 overflow-hidden rounded-full bg-muted"
          aria-hidden="true"
        >
          <i
            className="block h-full rounded-full"
            style={{ width: `${Math.max(4, Math.min(100, pct))}%`, background: theme }}
          />
        </div>
      )}
      <p className="mt-3 text-[12px] max-sm:col-span-2 max-sm:mt-0 leading-snug text-muted-foreground">
        Valor de referência: {reference}
      </p>
    </article>
  );
}
