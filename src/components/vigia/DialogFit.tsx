import { useEffect } from "react";
import { watchFit } from "@/lib/fit-window";

const DIALOG = '[role="dialog"], [role="alertdialog"]';

function scrollerOf(dialog: HTMLElement) {
  const all = [dialog, ...dialog.querySelectorAll<HTMLElement>("*")].filter((el) =>
    /auto|scroll/.test(getComputedStyle(el).overflowY),
  );
  return all.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0];
}

/** Janelas em tela única: o que não couber vira faixa retrátil, em vez de rolagem longa. */
export function DialogFit() {
  useEffect(() => {
    const active = new Map<HTMLElement, () => void>();
    const scan = () => {
      for (const [el, stop] of active)
        if (!el.isConnected) {
          stop();
          active.delete(el);
        }
      document.querySelectorAll<HTMLElement>(DIALOG).forEach((d) => {
        if (active.has(d) || d.dataset.ghost !== undefined || d.matches("[data-nofit]")) return;
        const box = scrollerOf(d);
        if (!box) return;
        active.set(
          d,
          watchFit(box, () => box.clientHeight),
        );
      });
    };
    scan();
    const watch = new MutationObserver(scan);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      active.forEach((stop) => stop());
    };
  }, []);
  return null;
}
