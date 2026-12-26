import { useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

const QUERY = "(max-width: 767px), (max-height: 640px)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** Tela de celular, em pé ou deitada: o formulário vira barras retráteis para caber inteiro. */
export function useCompact() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/** Barra retrátil: mostra o resumo do que foi marcado e abre uma por vez. */
export function Fold({
  id,
  open,
  onOpen,
  title,
  hint,
  tone,
  children,
}: {
  id: string;
  open: string | null;
  onOpen: (id: string | null) => void;
  title: string;
  hint?: string;
  tone?: string;
  children: ReactNode;
}) {
  const on = open === id;
  return (
    <section className="nv-fold" data-open={on}>
      <button
        type="button"
        aria-expanded={on}
        aria-controls={`fold-${id}`}
        onClick={() => onOpen(on ? null : id)}
      >
        <b>{title}</b>
        <span data-tone={tone}>{hint}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {on && (
        <div id={`fold-${id}`} className="nv-fold-body">
          {children}
        </div>
      )}
    </section>
  );
}
