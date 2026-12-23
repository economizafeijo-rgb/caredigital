import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { RETRACT_ALL_EVENT } from "./Retractable";

/**
 * Seção retrátil das páginas públicas. O título abre e fecha; a escolha fica lembrada no aparelho.
 * Sem escolha salva vale o padrão: aberta no computador e, no celular, só quando `openOnMobile`.
 * O padrão é resolvido no CSS (.nv-fold), então a página não pula ao carregar.
 */
export function HomeFold({
  id,
  title,
  sub,
  anchors = [],
  action,
  openOnMobile = false,
  children,
}: {
  id: string;
  title: string;
  sub?: ReactNode;
  /** Âncoras (#...) que abrem esta seção. */
  anchors?: string[];
  action?: ReactNode;
  openOnMobile?: boolean;
  children: ReactNode;
}) {
  const key = `nv-fold-${id}`;
  const [open, setOpen] = useState<boolean | null>(null);
  const [wide, setWide] = useState(true);
  const bodyId = useId();
  const titleId = useId();
  const hashes = anchors.join("|");

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    try {
      const v = localStorage.getItem(key);
      if (v !== null) setOpen(v === "1");
    } catch {
      /* sem armazenamento */
    }
    return () => mq.removeEventListener("change", sync);
  }, [key]);

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash.slice(1);
      if (h && hashes.split("|").includes(h)) setOpen(true);
    };
    const onAll = (e: Event) => setOpen(Boolean((e as CustomEvent<boolean>).detail));
    onHash();
    window.addEventListener("hashchange", onHash);
    window.addEventListener(RETRACT_ALL_EVENT, onAll);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener(RETRACT_ALL_EVENT, onAll);
    };
  }, [hashes]);

  const shown = open ?? (wide || openOnMobile);
  const toggle = () => {
    setOpen(!shown);
    try {
      localStorage.setItem(key, shown ? "0" : "1");
    } catch {
      /* só não lembra */
    }
  };

  return (
    <section
      id={anchors[0]}
      aria-labelledby={titleId}
      data-open={open === null ? (openOnMobile ? "auto-open" : "auto") : open ? "open" : "closed"}
      className="nv-fold min-w-0 scroll-mt-4"
    >
      {anchors.slice(1).map((a) => (
        <span key={a} id={a} aria-hidden="true" className="block scroll-mt-4" />
      ))}
      <div className="flex items-center gap-3 border-t border-border py-3 sm:py-4">
        <h2 id={titleId} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={shown}
            aria-controls={bodyId}
            onClick={toggle}
            className="group flex w-full min-w-0 items-center gap-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg font-extrabold leading-tight tracking-tight sm:text-2xl">
                {title}
              </span>
              {sub && (
                <span className="mt-0.5 block text-[13px] font-normal leading-snug text-muted-foreground sm:text-sm">
                  {sub}
                </span>
              )}
            </span>
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors group-hover:text-foreground"
            >
              <ChevronDown size={17} className="nv-fold-chev" />
            </span>
          </button>
        </h2>
        {action}
      </div>
      <div id={bodyId} className="nv-fold-body" inert={!shown}>
        <div className="min-h-0 min-w-0 overflow-hidden">
          <div className="pb-4 sm:pb-6">{children}</div>
        </div>
      </div>
    </section>
  );
}
