import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { LogoMark } from "./Logo";

const KEY = "nv-intro-seen";
/** Instante (ms) em que os painéis começam a se abrir; igual a `--ab-out` no CSS. */
const EXIT = 3000;

/** Roda antes da pintura: quem já viu a abertura nesta sessão não a vê de novo. */
export const introGate = `try{if(sessionStorage.getItem('${KEY}'))document.documentElement.setAttribute('data-intro-seen','')}catch(e){}`;

const panels = [
  { key: "alimentacao", label: "Alimentação" },
  { key: "hidratacao", label: "Hidratação" },
  { key: "treino", label: "Treinos" },
  { key: "medicacao", label: "Medicação" },
];

/**
 * Página de abertura, uma vez por sessão: painéis com fotos da rotina entram, a marca aparece
 * e tudo se abre para o site. Já vem no HTML e a linha do tempo é toda CSS: num aparelho lento
 * ela segue sozinha, sem esperar o JavaScript.
 */
export function SiteIntro() {
  const [on, setOn] = useState(true);
  const root = useRef<HTMLDivElement>(null);

  /** Adianta a linha do tempo até a saída. */
  const leave = () =>
    root.current?.getAnimations({ subtree: true }).forEach((a) => {
      if (a instanceof CSSAnimation && Number(a.currentTime) < EXIT) a.currentTime = EXIT;
    });

  useEffect(() => {
    if (!root.current) return;
    const seen = document.documentElement.hasAttribute("data-intro-seen");
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* sem storage: mostra de novo na próxima visita */
    }
    if (seen || getComputedStyle(root.current).visibility === "hidden") {
      setOn(false);
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      leave();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [on]);

  if (!on) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Abertura do NextVita"
      ref={root}
      onClick={leave}
      onAnimationEnd={(e) =>
        e.target === e.currentTarget && !e.nativeEvent.pseudoElement && setOn(false)
      }
      className="nv-ab"
    >
      <div className="nv-ab-brand">
        <div className="nv-ab-mark">
          <LogoMark size={64} />
        </div>
        <p className="nv-ab-name">
          <span>
            Next<b>Vita</b>
          </span>
        </p>
        <p className="nv-ab-tag">Sua rotina de saúde, em um só lugar</p>
        <button type="button" className="nv-ab-go">
          Entrar <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
      {panels.map((p) => (
        <figure key={p.key} className="nv-ab-panel">
          <div>
            <img src={`/images/abertura/${p.key}.webp`} alt="" fetchPriority="high" />
            <figcaption>{p.label}</figcaption>
          </div>
        </figure>
      ))}
    </div>
  );
}
