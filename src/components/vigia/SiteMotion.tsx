import { useEffect, useLayoutEffect, useRef } from "react";
import { canAnimate, enter, rememberPhoto } from "@/lib/motion";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Blocos que entram ao rolar. Listas de cartões entram item a item. */
const BLOCKS =
  "#care-content :is(section, article, footer, details, .nv-shelf > *, [data-reveal])";
const GLOW = ".nv-prod, [data-glow]";

/** Só os blocos menores que a tela, sem repetir um bloco dentro de outro. */
function blocksIn(root: ParentNode) {
  const max = window.innerHeight * 0.95;
  const picked = new Set<Element>();
  for (const el of root.querySelectorAll(BLOCKS)) {
    const h = (el as HTMLElement).offsetHeight;
    if (!h || h > max) continue;
    let up = el.parentElement;
    while (up && !picked.has(up)) up = up.parentElement;
    if (!up) picked.add(el);
  }
  return [...picked];
}

/**
 * Movimento do site e do painel em um lugar só: entrada ao rolar, troca de página e luz nos cartões.
 * Nada é escondido antes da hora: sem JavaScript, ou com movimento reduzido, a página já está completa.
 */
export function SiteMotion({ view }: { view: string }) {
  const first = useRef(true);

  useIsoLayoutEffect(() => {
    const initial = first.current;
    first.current = false;
    const main = document.getElementById("care-content");
    if (!main || !canAnimate() || typeof IntersectionObserver === "undefined") return undefined;
    const known = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        let i = 0;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          enter(e.target, Math.min(i++, 6) * 45);
        }
      },
      { root: main },
    );
    /** O que já está à vista não pisca; o que está abaixo espera a rolagem. */
    const scan = (animateVisible: boolean) => {
      const box = main.getBoundingClientRect();
      let i = 0;
      for (const el of blocksIn(main)) {
        if (known.has(el)) continue;
        known.add(el);
        const top = el.getBoundingClientRect().top;
        if (top >= box.bottom) io.observe(el);
        else if (animateVisible) enter(el, Math.min(i++, 8) * 40);
      }
    };
    scan(!initial);
    // Dados e telas carregados depois também entram na lista, sem animar o que já apareceu.
    let timer = 0;
    const mo = new MutationObserver(() => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        scan(false);
      }, 250);
    });
    mo.observe(main, { childList: true, subtree: true });
    return () => {
      window.clearTimeout(timer);
      mo.disconnect();
      io.disconnect();
    };
  }, [view]);

  useEffect(() => {
    const down = (e: Event) =>
      rememberPhoto((e.target as Element | null)?.closest?.(".nv-prod") ?? null);
    const saved = () => navigator.vibrate?.(12);
    document.addEventListener("click", down, true);
    window.addEventListener("nv-intake-changed", saved);
    let raf = 0;
    const move = (e: PointerEvent) => {
      if (raf || e.pointerType !== "mouse") return;
      const card = (e.target as Element | null)?.closest?.<HTMLElement>(GLOW);
      if (!card) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - r.left}px`);
        card.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
    };
    if (canAnimate()) document.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("click", down, true);
      window.removeEventListener("nv-intake-changed", saved);
      document.removeEventListener("pointermove", move);
    };
  }, []);
  return null;
}
