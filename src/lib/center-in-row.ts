/** Centraliza o botão escolhido na faixa que desliza, sem mexer na rolagem da página. Use como `ref`. */
export function centerInRow(el: HTMLElement | null) {
  if (!el) return undefined;
  const center = () => {
    const row = el.parentElement;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const a = el.getBoundingClientRect();
    const b = row.getBoundingClientRect();
    row.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
  };
  // A aba pode ainda estar escondida quando o botão nasce.
  const t = window.setTimeout(center, 80);
  return () => window.clearTimeout(t);
}
