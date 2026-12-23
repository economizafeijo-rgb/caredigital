import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

/** Evento para abrir a aba que contém um elemento antes de rolar até ele. */
export const REVEAL_EVENT = "nv-reveal";

type Entry = { tab: string; el: HTMLElement };
type Deck = {
  active: string | null;
  register: (entry: Entry) => () => void;
};

const DeckContext = createContext<Deck | null>(null);

const byPosition = (a: Entry, b: Entry) =>
  a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

/**
 * Janela única: os blocos de uma área viram abas e só um grupo aparece por vez.
 * Cada `<Pane tab="…">` se registra sozinho, em qualquer profundidade; blocos com o mesmo nome
 * de aba aparecem juntos. O que estiver fora de um Pane fica visível em todas as abas.
 */
export function WindowDeck({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const register = useCallback((entry: Entry) => {
    setEntries((prev) => [...prev, entry].sort(byPosition));
    return () => setEntries((prev) => prev.filter((e) => e !== entry));
  }, []);

  const tabs = useMemo(() => [...new Set(entries.flatMap((e) => e.tab.split("|")))], [entries]);
  const active = chosen && tabs.includes(chosen) ? chosen : (tabs[0] ?? null);
  const value = useMemo(() => ({ active, register }), [active, register]);

  const show = useCallback((tab: string) => {
    setChosen(tab);
    const scroller = root.current?.closest("#care-content");
    if (scroller) scroller.scrollTop = 0;
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const reveal = (event: Event) => {
      const pane = (event.target as HTMLElement).closest<HTMLElement>("[data-pane]");
      const tab = pane?.dataset.pane?.split("|")[0];
      if (tab) setChosen(tab);
    };
    el.addEventListener(REVEAL_EVENT, reveal);
    return () => el.removeEventListener(REVEAL_EVENT, reveal);
  }, []);

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step || !active) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(active) + step + tabs.length) % tabs.length];
    show(next);
    list.current?.querySelectorAll<HTMLButtonElement>("button")[tabs.indexOf(next)]?.focus();
  };

  return (
    <DeckContext.Provider value={value}>
      <div ref={root} className="nv-deck">
        {tabs.length > 1 && (
          <div
            ref={list}
            role="tablist"
            aria-label={`Blocos de ${label}`}
            onKeyDown={move}
            className="nv-deck-tabs"
          >
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                id={`deck-${id}-${tabs.indexOf(tab)}`}
                aria-selected={tab === active}
                tabIndex={tab === active ? 0 : -1}
                onClick={(event) => {
                  show(tab);
                  event.currentTarget.scrollIntoView?.({ inline: "nearest", block: "nearest" });
                }}
                className="nv-deck-tab"
              >
                {tab}
              </button>
            ))}
          </div>
        )}
        <div className="nv-deck-body">{children}</div>
      </div>
    </DeckContext.Provider>
  );
}

/** Verdadeiro quando o bloco está dentro de uma janela com abas. */
export const useInDeck = () => useContext(DeckContext) !== null;

/** Grupo de conteúdo de uma aba. Fora de um `WindowDeck` é só um contêiner comum. Aceita "A|B". */
export function Pane({
  tab,
  className = "",
  children,
}: {
  tab: string;
  className?: string;
  children: ReactNode;
}) {
  const deck = useContext(DeckContext);
  const ref = useRef<HTMLDivElement>(null);
  const register = deck?.register;
  const [filled, setFilled] = useState(false);
  // Blocos condicionais: a aba só existe enquanto houver conteúdo dentro dela.
  useLayoutEffect(() => {
    setFilled((ref.current?.childElementCount ?? 0) > 0);
  });
  useLayoutEffect(() => {
    if (!register || !filled || !ref.current) return undefined;
    return register({ tab, el: ref.current });
  }, [register, tab, filled]);
  return (
    <div
      ref={ref}
      data-pane={tab}
      hidden={deck ? !tab.split("|").includes(deck.active ?? "") : undefined}
      className={`nv-pane ${className}`}
    >
      {children}
    </div>
  );
}

/** Abre a aba que contém o elemento e só então rola até ele. */
export function revealElement(el: HTMLElement, block: ScrollLogicalPosition = "center") {
  el.dispatchEvent(new CustomEvent(REVEAL_EVENT, { bubbles: true }));
  requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block }));
}
