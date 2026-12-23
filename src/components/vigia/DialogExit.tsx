import { useEffect } from "react";

const DIALOG = '[role="dialog"], [role="alertdialog"]';

/**
 * Saída suave para todas as janelas do app. Quando uma janela sai da página, uma cópia sem
 * interação se despede em 160 ms; quem fechou não espera nada para continuar.
 */
export function DialogExit() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    if (typeof Element.prototype.animate !== "function") return undefined;
    const ghosts = new Set<HTMLElement>();
    const leave = (gone: HTMLElement, parent: HTMLElement) => {
      if (gone.getElementsByTagName("*").length > 1500) return;
      const ghost = gone.cloneNode(true) as HTMLElement;
      ghost.dataset.ghost = "";
      ghost.inert = true;
      ghost.setAttribute("aria-hidden", "true");
      parent.appendChild(ghost);
      if (getComputedStyle(ghost).position !== "fixed") {
        ghost.remove();
        return;
      }
      const from = gone.querySelectorAll("canvas");
      ghost.querySelectorAll("canvas").forEach((c, i) => {
        if (from[i]?.width) c.getContext("2d")?.drawImage(from[i], 0, 0);
      });
      ghosts.add(ghost);
      const timing: KeyframeAnimationOptions = {
        duration: 160,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        fill: "forwards",
      };
      ghost.firstElementChild?.animate(
        [{ transform: "none" }, { transform: "translateY(6px) scale(0.98)" }],
        timing,
      );
      const end = () => {
        ghost.remove();
        ghosts.delete(ghost);
      };
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished.then(end, end);
    };
    const watch = new MutationObserver((list) => {
      for (const { target, removedNodes } of list)
        for (const node of removedNodes)
          if (
            node instanceof HTMLElement &&
            node.matches(DIALOG) &&
            node.dataset.ghost === undefined &&
            !node.isConnected &&
            target.isConnected
          )
            leave(node, target as HTMLElement);
    });
    watch.observe(document.body, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      ghosts.forEach((g) => g.remove());
    };
  }, []);
  return null;
}
