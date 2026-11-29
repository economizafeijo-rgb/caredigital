import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { acreDateAtTime, acreDateKey, acreTimeLabel, formatAcreDateOnly } from "@/lib/acre-time";

export function useNow(interval = 1000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), interval);
    return () => clearInterval(t);
  }, [interval]);
  return now;
}

export function secondsUntil(now: Date, hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const target = acreDateAtTime(
    acreDateKey(now),
    `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
  );
  return Math.floor((target.getTime() - now.getTime()) / 1000);
}

export function fmtDuration(sec: number) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [h, m, r].map((n) => String(n).padStart(2, "0")).join(":");
}

export function fmtClock(d: Date | null) {
  if (!d) return "--:-- · --";
  const time = acreTimeLabel(d);
  const date = formatAcreDateOnly(acreDateKey(d), { day: "2-digit", month: "short" }).replace(
    ".",
    "",
  );
  return `${time} · ${date}`;
}

type Variant = "dark" | "primary" | "ghost" | "glass" | "danger" | "light";
const variants: Record<Variant, string> = {
  dark: "bg-primary text-primary-foreground shadow-sm hover:brightness-110",
  primary: "bg-primary text-primary-foreground shadow-sm hover:brightness-110",
  ghost: "border border-border bg-surface text-foreground hover:border-primary/40 hover:bg-accent",
  glass: "border border-white/30 bg-white/10 font-bold text-white backdrop-blur hover:bg-white/20",
  danger: "bg-destructive/10 text-destructive hover:bg-destructive/15",
  light: "bg-white font-extrabold text-slate-900 shadow-lg hover:-translate-y-0.5",
};

export function btnClass(variant: Variant = "dark", size: "sm" | "lg" = "sm", className?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50",
    size === "sm"
      ? "min-h-10 rounded-lg px-3 py-2 text-sm"
      : "min-h-11 rounded-xl px-5 py-3 text-sm",
    variants[variant],
    className,
  );
}

/** Shared surface with Panel: card, border and shadow. */
export const cardClass = "panel rounded-3xl";
export const tileClass = "panel rounded-2xl";
/** Same surface without Panel padding, for media that must bleed to the edge. */
export const cardFrame = "rounded-3xl border border-border bg-card shadow-card";

export function Btn({
  variant = "dark",
  size = "sm",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "lg" }) {
  return <button {...props} className={btnClass(variant, size, className)} />;
}

const tones = {
  primary: "bg-primary/10 text-primary",
  warning: "bg-warning/15 text-warning",
  success: "bg-success/10 text-success",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-foreground/5 text-muted-foreground",
} as const;
export type ToneKey = keyof typeof tones;

export function Tag({
  tone = "muted",
  children,
  className,
}: {
  tone?: ToneKey;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function IconBox({
  tone = "primary",
  children,
  round,
}: {
  tone?: ToneKey;
  children: ReactNode;
  round?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid size-10 shrink-0 place-items-center font-display",
        round ? "rounded-full" : "rounded-lg",
        tones[tone],
      )}
    >
      {children}
    </div>
  );
}

export const kindTone = (k: string): ToneKey =>
  k === "Natural" ? "success" : k === "Suplemento" ? "warning" : "primary";

export function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div>
        <div className="label-mono text-primary">{eyebrow}</div>
        <h1 className="mt-0.5 text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
  delay: _delay = 0,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <div className={cn("panel", className)}>
      {(title || action) && (
        <div className="mb-2.5 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-bold tracking-tight">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label-mono mb-1.5 block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function SelectField({
  value,
  onValueChange,
  options,
  placeholder = "Selecione uma opção",
  className,
  disabled,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Select
      value={value}
      onValueChange={onValueChange}
      {...(disabled === undefined ? {} : { disabled })}
    >
      <SelectTrigger
        className={cn("field flex items-center justify-between gap-3 text-left", className)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h3 className="text-lg font-bold tracking-tight">{title}</h3>
          <button
            onClick={onClose}
            className="label-mono text-muted-foreground hover:text-foreground"
          >
            Fechar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
