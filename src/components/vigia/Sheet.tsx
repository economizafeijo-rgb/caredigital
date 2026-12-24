import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/** Janela sobre a página: sobe do rodapé no celular e fica centrada no computador. */
export function Sheet({
  title,
  subtitle,
  width = 520,
  onClose,
  footer,
  over = false,
  children,
}: {
  title: string;
  subtitle?: string;
  width?: number;
  onClose: () => void;
  footer?: ReactNode;
  /** Por cima do painel ao vivo, que ocupa a tela toda. */
  over?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    // Um aviso aberto por cima (confirmação) responde ao Esc antes desta janela.
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && !document.querySelector('[role="alertdialog"]') && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div
      className={`fixed inset-0 ${over ? "z-[520]" : "z-[150]"} grid grid-cols-[minmax(0,1fr)] items-end justify-items-center bg-black/65 sm:items-center sm:p-4`}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ maxWidth: width }}
        className="nv-sheet-up flex max-h-[92dvh] w-full min-w-0 flex-col overflow-hidden rounded-t-3xl border border-border bg-card text-card-foreground shadow-2xl sm:rounded-3xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 px-4 pb-1.5 pt-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-tight">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-muted-foreground">{subtitle}</p>}
          </div>
          <button
            type="button"
            autoFocus
            aria-label="Fechar"
            onClick={onClose}
            className="-mr-1.5 -mt-0.5 grid size-9 max-sm:size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 pt-1 sm:px-5">{children}</div>
        {footer && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-4 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] [&>:is(button,a)]:h-10 sm:px-5">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
