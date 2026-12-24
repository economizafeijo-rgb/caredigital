import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { watchFit } from "@/lib/fit-window";

/** Evento para abrir a aba que contém um elemento antes de rolar até ele. */
export const REVEAL_EVENT = "nv-reveal";

const LIVE_TAB = "Painel vivo";

/** Celular: o que sobra da tela abaixo do topo da área, descontada a barra de navegação. */
const phoneRoom = (view: HTMLElement) => {
  const page = view.closest<HTMLElement>("#care-content");
  const top = view.getBoundingClientRect().top + (page?.scrollTop ?? 0);
  return Math.max(340, window.innerHeight - top - 84);
};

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
  companion,
  children,
}: {
  id: string;
  label: string;
  /** Bloco da aba "Painel vivo"; numa área sem abas, entra embaixo do conteúdo. */
  companion?: () => ReactNode;
  children: ReactNode;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  const register = useCallback((entry: Entry) => {
    setEntries((prev) => [...prev, entry].sort(byPosition));
    return () => setEntries((prev) => prev.filter((e) => e !== entry));
  }, []);

  const hasCompanion = Boolean(companion);
  const tabs = useMemo(() => {
    const own = [...new Set(entries.flatMap((e) => e.tab.split("|")))];
    return hasCompanion ? [...own, LIVE_TAB] : own;
  }, [entries, hasCompanion]);
  const active = chosen && tabs.includes(chosen) ? chosen : (tabs[0] ?? null);
  const live = hasCompanion && active === LIVE_TAB && tabs.length > 1;
  const value = useMemo(() => ({ active, register }), [active, register]);

  const show = useCallback((tab: string) => {
    setChosen(tab);
    if (body.current) body.current.scrollTop = 0;
    const scroller = root.current?.closest("#care-content");
    if (scroller) scroller.scrollTop = 0;
  }, []);

  // Aba só com faixas fechadas ficaria quase vazia: abre os blocos dela enquanto houver espaço.
  useEffect(() => {
    const view = body.current;
    const inner = content.current;
    if (!view || !inner || live) return undefined;
    const tried = new Set<Element>();
    let timer = 0;
    const next = () => {
      const room = window.innerWidth >= 1024 ? view.clientHeight : phoneRoom(view);
      if (tried.size >= 4 || inner.offsetHeight >= room * 0.5) return;
      const bar = [
        ...inner.querySelectorAll<HTMLElement>(
          '[data-retract="closed"] > button[aria-expanded="false"],[data-retract="closed"] > div > button[aria-expanded="false"]',
        ),
      ].find((b) => !tried.has(b) && b.getClientRects().length > 0);
      if (!bar) return;
      tried.add(bar);
      bar.click();
      timer = window.setTimeout(next, 120);
    };
    timer = window.setTimeout(next, 160);
    return () => window.clearTimeout(timer);
  }, [active, live]);

  // Tela única: o que não couber na janela vira faixa retrátil. No celular a página ainda rola,
  // então a conta usa a altura da tela.
  useLayoutEffect(() => {
    const view = body.current;
    const inner = content.current;
    if (!view || !inner) return undefined;
    const wide = () => window.innerWidth >= 1024;
    return watchFit(inner, () => (wide() ? view.clientHeight : phoneRoom(view)), wide);
  }, [active]);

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
        <div ref={body} className="nv-deck-body">
          <div ref={content} className="nv-deck-content">
            {children}
          </div>
          {companion && (live || tabs.length < 2) ? (
            <div className="nv-deck-fill">{companion()}</div>
          ) : null}
        </div>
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
