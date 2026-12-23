/** Curva única dos movimentos do site e do app: sai rápido e assenta sem quicar. */
export const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

export const canAnimate = () =>
  typeof window !== "undefined" &&
  typeof Element.prototype.animate === "function" &&
  !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Entrada discreta: o elemento surge no lugar e nada fica preso nele depois. */
export function enter(el: Element, delay = 0) {
  el.animate(
    [
      { opacity: 0, transform: "translateY(14px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 460, delay, easing: EASE, fill: "backwards" },
  );
}

const onScreen = (r: DOMRect) =>
  r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0;

/** Leva uma cópia da foto de um ponto a outro da tela, por cima de tudo. */
function fly(src: string, from: DOMRect, to: DOMRect, shrink: boolean, done: () => void) {
  const ghost = document.createElement("img");
  ghost.src = src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    objectFit: "cover",
    borderRadius: "12px",
    zIndex: "2147483000",
    pointerEvents: "none",
    transformOrigin: "0 0",
  });
  document.body.appendChild(ghost);
  const x = to.left - from.left;
  const y = to.top - from.top;
  const sx = to.width / from.width;
  const sy = to.height / from.height;
  const end = `translate(${x}px, ${y}px) scale(${sx}, ${sy})`;
  const frames: Keyframe[] = shrink
    ? [
        { transform: "none", opacity: 1 },
        // No meio do caminho a foto sobe um pouco: o trajeto vira um arco.
        {
          transform: `translate(${x * 0.55}px, ${y * 0.55 - 46}px) scale(${1 + (sx - 1) * 0.6}, ${1 + (sy - 1) * 0.6})`,
          opacity: 1,
          offset: 0.55,
        },
        { transform: end, opacity: 0.25 },
      ]
    : // Muda a medida, e não a escala: o corte da foto se ajusta sem esticar o produto.
      [from, to].map((r) => ({
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
      }));
  const run = ghost.animate(frames, { duration: shrink ? 560 : 340, easing: EASE });
  const finish = () => {
    ghost.remove();
    done();
  };
  run.onfinish = finish;
  run.oncancel = finish;
}

/** Produto adicionado: a foto vai até o carrinho visível, e ele responde. */
export function flyToCart(from: Element | null | undefined) {
  navigator.vibrate?.(12);
  if (!canAnimate()) return;
  const img = from?.closest(".nv-prod")?.querySelector("img");
  if (!img) return;
  // Um quadro depois, porque no celular o botão do carrinho nasce no primeiro item.
  requestAnimationFrame(() => {
    const target = [...document.querySelectorAll("[data-cart-target]")].find((el) =>
      onScreen(el.getBoundingClientRect()),
    );
    const a = img.getBoundingClientRect();
    if (!target || !onScreen(a)) return;
    const t = target.getBoundingClientRect();
    const size = 24;
    const spot = new DOMRect(
      t.left + (t.width - size) / 2,
      t.top + (t.height - size) / 2,
      size,
      size,
    );
    fly(img.currentSrc || img.src, a, spot, true, () => {
      target.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.16)" }, { transform: "scale(1)" }],
        { duration: 280, easing: EASE },
      );
    });
  });
}

let lastPhoto: { src: string; rect: DOMRect; at: number } | null = null;

/** Guarda a foto do cartão tocado, para a janela do produto abrir a partir dela. */
export function rememberPhoto(card: Element | null) {
  const img = card?.querySelector("img");
  lastPhoto = img
    ? { src: img.currentSrc || img.src, rect: img.getBoundingClientRect(), at: performance.now() }
    : null;
}

/** Abre a foto grande a partir da miniatura tocada há instantes. */
export function growFromPhoto(target: HTMLElement | null) {
  const from = lastPhoto;
  lastPhoto = null;
  if (!target || !from || performance.now() - from.at > 600 || !canAnimate()) return;
  // A foto já traz o movimento de abertura; a entrada própria da janela mudaria a medida final.
  const box = target.closest<HTMLElement>(".nv-pop");
  if (box) box.style.animation = "none";
  const to = target.getBoundingClientRect();
  if (!onScreen(from.rect) || !to.width || !to.height) return;
  target.style.opacity = "0";
  fly(from.src, from.rect, to, false, () => {
    target.style.opacity = "";
  });
}
