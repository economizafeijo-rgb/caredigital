import { useEffect, useRef } from "react";
import { canAnimate } from "@/lib/motion";

/** "1.263 kcal", "7,5 h": separa o primeiro número do resto do texto. */
export function splitNumber(text: string) {
  const m = /^(\D*?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(.*)$/s.exec(text);
  // Horas ("8h00"), datas e frações não são quantidades: ficam como estão.
  if (!m || /^\s*(?:[h:/]|de\s)/.test(m[4])) return null;
  const decimals = m[3]?.length ?? 0;
  return {
    before: m[1],
    value: Number(m[2].replace(/\./g, "") + (decimals ? `.${m[3]}` : "")),
    decimals,
    after: m[4],
  };
}

/** Número que sobe até o valor quando aparece e acompanha as mudanças. O texto final é sempre o recebido. */
export function CountText({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  useEffect(() => {
    const el = ref.current;
    const parts = splitNumber(children);
    if (!el || !parts || !canAnimate() || typeof IntersectionObserver === "undefined") return;
    let raf = 0;
    const a = last.current;
    const run = () => {
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / 700));
        const v = a + (parts.value - a) * (1 - Math.pow(1 - t, 3));
        last.current = v;
        el.dataset.now =
          parts.before +
          v.toLocaleString("pt-BR", {
            minimumFractionDigits: parts.decimals,
            maximumFractionDigits: parts.decimals,
          }) +
          parts.after;
        if (t < 1) raf = requestAnimationFrame(tick);
        else delete el.dataset.now;
      };
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      run();
    });
    io.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      delete el.dataset.now;
    };
  }, [children]);
  return (
    <span ref={ref} className="nv-count">
      <span>{children}</span>
    </span>
  );
}
