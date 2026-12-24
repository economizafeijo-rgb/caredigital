/** Abas de período em pílula: trilho cinza suave e aba ativa em destaque (estilo app de saúde). */
export function PillTabs<T extends string | number>({
  value,
  options,
  onChange,
  label = "Período",
  className = "",
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-muted p-0.5 [scrollbar-width:none] ${className}`}
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={(e) => {
            onChange(o.value);
            e.currentTarget.scrollIntoView?.({ inline: "nearest", block: "nearest" });
          }}
          className={`h-7 shrink-0 whitespace-nowrap rounded-full px-3 text-[11.5px] font-bold transition-colors ${
            value === o.value
              ? "bg-card text-foreground shadow-sm ring-1 ring-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
