import { ArrowDownRight, ArrowRight, ArrowUpRight, GitCompareArrows } from "lucide-react";
import { acreDateKey } from "@/lib/acre-time";

/** Soma os registros de um dia (horário do Acre). */
export function sumDay<T extends { at: string }>(list: T[], day: string, val: (x: T) => number) {
  return list.reduce((t, x) => (acreDateKey(new Date(x.at)) === day ? t + (val(x) || 0) : t), 0);
}

type Row = {
  label: string;
  unit: string;
  color: string;
  get: (day: string) => number;
  digits?: number;
  /** "good": subir é bom (verde); "bad": subir é ruim (âmbar). Sem isso, neutro. */
  more?: "good" | "bad";
};

const short = (k: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  })
    .format(new Date(k + "T12:00:00Z"))
    .replace(".", "");
const fmt = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });

/** Comparativo lado a lado: o dia em análise contra outro dia (padrão: o dia anterior). */
export function DayCompare({
  a,
  b,
  max,
  rows,
  onPickB,
}: {
  a: string;
  b: string;
  max: string;
  rows: Row[];
  onPickB: (day: string) => void;
}) {
  const prev = new Date(Date.parse(a + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);
  return (
    <section aria-label="Comparar dias" className="border border-border bg-card">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-1.5">
        <GitCompareArrows size={15} className="text-primary" aria-hidden="true" />
        <strong className="text-[13px]">Comparar</strong>
        <span className="text-xs text-muted-foreground">
          {short(a)} com {b === prev ? "o dia anterior" : "outro dia"}
        </span>
        <label className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
          Comparar com
          <input
            autoComplete="off"
            type="date"
            value={b}
            max={max}
            onChange={(e) => e.target.value && e.target.value !== a && onPickB(e.target.value)}
            className="h-7 border border-border bg-background px-1 text-xs text-foreground"
          />
        </label>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[19rem] text-xs">
          <thead>
            <tr className="text-[10.5px] text-muted-foreground">
              <th className="px-3 py-1 text-left font-semibold">Indicador</th>
              <th className="px-2 py-1 text-right font-bold text-primary">{short(a)}</th>
              <th className="px-2 py-1 text-right font-semibold">{short(b)}</th>
              <th className="px-3 py-1 text-right font-semibold">Diferença</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => {
              const va = r.get(a);
              const vb = r.get(b);
              const diff = va - vb;
              const pct = vb ? Math.round((diff / vb) * 100) : null;
              const up = diff > 0.0001,
                down = diff < -0.0001;
              const tone =
                !up && !down
                  ? "text-muted-foreground"
                  : r.more === "good"
                    ? up
                      ? "text-emerald-500"
                      : "text-amber-500"
                    : r.more === "bad"
                      ? up
                        ? "text-amber-500"
                        : "text-emerald-500"
                      : "text-foreground";
              const Icon = up ? ArrowUpRight : down ? ArrowDownRight : ArrowRight;
              const u = r.unit ? ` ${r.unit}` : "";
              return (
                <tr key={r.label}>
                  <td className="px-3 py-1.5">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <i className="size-2 rounded-[2px]" style={{ background: r.color }} />
                      {r.label}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-right font-extrabold tabular-nums">
                    {va ? `${fmt(va, r.digits)}${u}` : "—"}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">
                    {vb ? `${fmt(vb, r.digits)}${u}` : "—"}
                  </td>
                  <td className={`px-3 py-1.5 text-right font-bold tabular-nums ${tone}`}>
                    <span className="inline-flex items-center gap-0.5">
                      <Icon size={13} aria-hidden="true" />
                      {up || down
                        ? `${up ? "+" : "−"}${fmt(Math.abs(diff), r.digits)}${u}`
                        : "igual"}
                      {pct !== null && (up || down) && (
                        <span className="ml-1 text-[10px] font-semibold opacity-80">
                          ({up ? "+" : "−"}
                          {Math.abs(pct)}%)
                        </span>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
