/**
 * Encaixe em tela única. Quando o conteúdo passa da altura disponível, os blocos com título
 * viram faixas retráteis e só ficam abertos os que cabem. Se tudo já cabe, nada muda.
 * Só mexe em atributos `data-fit*` e variáveis CSS: a árvore continua sendo do React.
 */
const BAR = 44;
const MIN_FOLD = 92;
const MIN_OPEN = 168;
const MAX_FOLDS = 8;
/** Ordem de uso: o bloco tocado por último tem prioridade para ficar aberto. */
const recent = new WeakMap<Element, number>();
let clock = 0;
/** No celular a página já rola: lá o encaixe só recolhe blocos, sem rolagem dentro de rolagem. */
let inner = true;

const px = (v: string) => Number.parseFloat(v) || 0;
const NOT_FOLD =
  "ul,ol,li,dl,table,label,button,a,form,fieldset,svg,img,canvas,video,input,select,textarea,p,nav,header,[role=tablist],[role=group],[role=radiogroup],[role=toolbar],[role=img],[role=status],[role=alert],[data-nofold]";

/** Título da faixa: o que o bloco já anuncia, sem inventar texto. */
export function foldTitle(el: HTMLElement): string {
  const own = el.dataset.foldTitle ?? el.getAttribute("aria-label");
  const ref = el.getAttribute("aria-labelledby");
  const text =
    own ||
    (ref && document.getElementById(ref)?.textContent) ||
    el.querySelector("h2,h3,h4,legend")?.textContent ||
    "";
  return text.replace(/\s+/g, " ").trim();
}

function flow(el: HTMLElement): HTMLElement[] {
  return [...el.children].flatMap((c) => {
    if (!(c instanceof HTMLElement || c instanceof SVGElement)) return [];
    const s = getComputedStyle(c);
    if (s.display === "contents") return flow(c as HTMLElement);
    if (s.display === "none" || s.position === "absolute" || s.position === "fixed") return [];
    return c.getBoundingClientRect().height > 0 ? [c as HTMLElement] : [];
  });
}
/** Altura do conteúdo, sem o esticamento que grades e flex dão ao bloco. */
function natural(el: HTMLElement, kids = flow(el)) {
  const box = el.getBoundingClientRect();
  if (!kids.length || el instanceof SVGElement) return box.height;
  const s = getComputedStyle(el);
  const bottom = Math.max(
    ...kids.map((k) => k.getBoundingClientRect().bottom + px(getComputedStyle(k).marginBottom)),
  );
  return bottom - box.top + el.scrollTop + px(s.paddingBottom) + px(s.borderBottomWidth);
}
const height = (el: HTMLElement) => el.getBoundingClientRect().height;

function close(el: HTMLElement) {
  el.dataset.fit = "closed";
}
function open(el: HTMLElement) {
  el.dataset.fit = "open";
}
/** Encolhe o gráfico na proporção. Devolve se coube. */
function scale(el: HTMLElement, svg: Element, room: number, fits: () => boolean) {
  const box = svg.getBoundingClientRect();
  if (room / box.height < 0.55) return false;
  el.dataset.fitScale = "";
  el.style.setProperty("--fit-w", `${Math.floor((box.width * room) / box.height)}px`);
  if (fits()) return true;
  delete el.dataset.fitScale;
  return false;
}
/** Último recurso: reduz um pouco; se ainda não couber, a rolagem fica só dentro do bloco. */
function scroll(el: HTMLElement, budget: number) {
  if (!inner || el instanceof SVGElement) return;
  const total = natural(el);
  if (budget / total >= 0.8) {
    for (const z of [0.95, 0.9, 0.86]) {
      el.style.setProperty("--fit-z", String(z));
      el.dataset.fitZoom = "";
      if (natural(el) <= budget + 2) return;
    }
    delete el.dataset.fitZoom;
  }
  el.dataset.fitScroll = "";
  el.style.setProperty("--fit-h", `${Math.max(120, Math.floor(budget))}px`);
}

function fit(el: HTMLElement, budget: number, depth = 0): void {
  const kids = flow(el);
  const total = natural(el, kids);
  if (total <= budget + 1) return;
  if (depth > 12 || !kids.length || el.matches("ul,ol,dl,table,[data-fit-list]"))
    return scroll(el, budget);
  /** Entrega a sobra ao maior filho. */
  const give = (k: HTMLElement) => {
    const room = budget - (total - height(k));
    if (k instanceof SVGElement) {
      const lone = kids.length === 1;
      if (!scale(lone ? el : k, k, room, () => natural(el) <= budget + 2)) scroll(el, budget);
    } else if (room >= Math.min(MIN_OPEN, height(k) * 0.8)) fit(k, room, depth + 1);
    else scroll(el, budget);
  };
  if (kids.length === 1) return give(kids[0]);

  const boxes = kids.map((k) => k.getBoundingClientRect());
  const stacked = boxes.every((b, i) => i === 0 || b.top >= boxes[i - 1].bottom - 1);
  const sameRow =
    !stacked && Math.max(...boxes.map((b) => b.top)) < Math.min(...boxes.map((b) => b.bottom));
  if (sameRow) {
    if (kids.length > 4) return scroll(el, budget);
    const s = getComputedStyle(el);
    const room = budget - px(s.paddingTop) - px(s.paddingBottom) - px(s.borderTopWidth) * 2;
    kids.forEach((k) => fit(k, room, depth + 1));
    return;
  }

  const folds = kids.filter(
    (k, i) => boxes[i].height >= MIN_FOLD && !k.matches(NOT_FOLD) && foldTitle(k),
  );
  if (folds.length > MAX_FOLDS || (!stacked && folds.length < 2)) return scroll(el, budget);
  // Um só bloco grande: o espaço que sobra é dele.
  if (folds.length < 2)
    return give(folds[0] ?? kids[boxes.indexOf([...boxes].sort((a, b) => b.height - a.height)[0])]);

  el.dataset.fitRow = "";
  folds.forEach((f) => {
    f.dataset.fitTitle = foldTitle(f);
    close(f);
  });
  const order = [...folds].sort((a, b) => (recent.get(b) ?? 0) - (recent.get(a) ?? 0));
  let opened = 0;
  for (const f of order) {
    open(f);
    const now = natural(el);
    if (now <= budget + 1) opened++;
    else if (!opened) {
      fit(f, Math.max(MIN_OPEN, budget - (now - natural(f))), depth + 1);
      opened++;
    } else close(f);
  }

  // A parte sem título (uma lista, por exemplo) também precisa caber no que sobrou.
  const rest = kids.filter((k) => !folds.includes(k) && !k.matches("[data-nofold]"));
  const big = rest.sort((a, b) => height(b) - height(a))[0];
  const room = () => budget - (natural(el) - height(big));
  if (!big || height(big) < MIN_OPEN || natural(el) <= budget + 1) return;
  // No celular a página rola: o primeiro bloco continua aberto, com as ações dele à mão.
  if (!inner) return;
  if (room() < 110) folds.forEach((f) => !recent.has(f) && close(f));
  if (room() >= 110) fit(big, room(), depth + 1);
}

function clear(root: HTMLElement) {
  [
    root,
    ...root.querySelectorAll<HTMLElement>(
      "[data-fit],[data-fit-scroll],[data-fit-scale],[data-fit-zoom],[data-fit-row]",
    ),
  ].forEach((el) => {
    delete el.dataset.fit;
    delete el.dataset.fitScroll;
    delete el.dataset.fitScale;
    delete el.dataset.fitZoom;
    delete el.dataset.fitRow;
    el.style.removeProperty("--fit-h");
    el.style.removeProperty("--fit-z");
    el.style.removeProperty("--fit-w");
  });
}

/** Faixas fechadas se comportam como botões; ao abrir, o bloco volta a ser o que era. */
function access(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("[data-fit-bar]").forEach((el) => {
    if (el.dataset.fit === "closed") return;
    delete el.dataset.fitBar;
    el.removeAttribute("tabindex");
    el.removeAttribute("aria-expanded");
    if (el.dataset.fitRole) el.setAttribute("role", el.dataset.fitRole);
    else el.removeAttribute("role");
    delete el.dataset.fitRole;
    if (el.dataset.fitLabel === "") el.removeAttribute("aria-label");
    delete el.dataset.fitLabel;
  });
  root.querySelectorAll<HTMLElement>('[data-fit="closed"]:not([data-fit-bar])').forEach((el) => {
    el.dataset.fitBar = "";
    el.dataset.fitRole = el.getAttribute("role") ?? "";
    if (!el.hasAttribute("aria-label")) {
      el.dataset.fitLabel = "";
      el.setAttribute("aria-label", el.dataset.fitTitle ?? "");
    }
    el.setAttribute("role", "button");
    el.setAttribute("aria-expanded", "false");
    el.tabIndex = 0;
  });
}

/** Mede e encaixa. Devolve se alguma coisa precisou ser recolhida. */
export function fitWindow(root: HTMLElement, budget: number | (() => number), innerScroll = true) {
  inner = innerScroll;
  const kept = [...root.querySelectorAll<HTMLElement>("[data-fit-scroll]")]
    .filter((el) => el.scrollTop > 0)
    .map((el) => [el, el.scrollTop] as const);
  clear(root);
  // Medir só depois de desfazer o encaixe anterior: numa janela do tamanho do conteúdo, a altura já
  // encolhida viraria o novo limite e a janela diminuiria sozinha a cada medição.
  const room = typeof budget === "function" ? budget() : budget;
  if (room > 0) fit(root, room);
  access(root);
  kept.forEach(([el, top]) => (el.scrollTop = top));
}

const REVEAL = "nv-reveal";

/** Mantém `root` encaixado enquanto a tela muda. */
export function watchFit(
  root: HTMLElement,
  budget: () => number,
  innerScroll: () => boolean = () => true,
) {
  if (typeof ResizeObserver === "undefined" || typeof MutationObserver === "undefined")
    return () => undefined;
  let frame = 0;
  let timer = 0;
  let last = 0;
  let seen = "";
  let streak = 0;
  /** Retrato do que muda o encaixe: tamanhos. Texto ou etiqueta que muda sem mexer neles não conta. */
  const shape = () =>
    [
      Math.round(root.clientWidth / 4),
      Math.round((root.parentElement?.clientHeight ?? 0) / 4),
      window.innerHeight,
      Math.round(natural(root) / 4),
      ...[...root.querySelectorAll("[data-fit-scroll]")].map((el) => el.scrollHeight >> 2),
    ].join();
  const run = () => {
    last = performance.now();
    fitWindow(root, budget, innerScroll());
    seen = shape();
  };
  /** Refaz só quando o tamanho mudou de verdade, e desiste se ficar alternando sozinho. */
  const recheck = () => {
    if (shape() === seen) return;
    streak = performance.now() - last < 700 ? streak + 1 : 0;
    if (streak > 4) return;
    run();
  };
  const soon = () => {
    if (frame || timer) return;
    const wait = Math.max(0, 140 - (performance.now() - last));
    const go = () => {
      timer = 0;
      frame = requestAnimationFrame(() => {
        frame = 0;
        recheck();
      });
    };
    if (wait) timer = window.setTimeout(go, wait);
    else go();
  };
  let used = -Infinity;
  const touch = (target: EventTarget | null) => {
    clock++;
    for (let el = target as HTMLElement | null; el && el !== root; el = el.parentElement)
      recent.set(el, clock);
  };
  const show = (bar: HTMLElement) => {
    touch(bar);
    run();
    if (!bar.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    bar.animate(
      [
        { height: `${BAR}px`, minHeight: 0, overflow: "hidden" },
        { height: `${height(bar)}px`, minHeight: 0, overflow: "hidden" },
      ],
      { duration: 260, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    );
  };
  const barOf = (e: Event) =>
    (e.target as HTMLElement).closest?.<HTMLElement>('[data-fit="closed"]') ?? null;
  const click = (e: Event) => {
    const bar = barOf(e);
    used = performance.now();
    streak = 0;
    if (!bar) return touch(e.target);
    e.preventDefault();
    e.stopPropagation();
    show(bar);
  };
  const key = (e: KeyboardEvent) => {
    const bar = barOf(e);
    if (!bar || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    show(bar);
  };
  const reveal = (e: Event) => {
    touch(e.target);
    run();
  };
  const resize = new ResizeObserver(soon);
  resize.observe(root);
  if (root.parentElement) resize.observe(root.parentElement);
  const change = new MutationObserver((all) => {
    // Gráficos e cenas se redesenham o tempo todo (etiqueta sob o mouse, animação): não mexem no encaixe.
    const list = all.filter(
      (m) =>
        !(m.target as Element).closest?.("svg,canvas,.recharts-wrapper,[aria-live],[role=slider]"),
    );
    if (!list.length) return;
    // O que nasce de um toque (um formulário, por exemplo) já aparece aberto.
    if (performance.now() - used < 1200)
      for (const m of list)
        for (const n of m.addedNodes)
          if (n instanceof HTMLElement && height(n) >= MIN_FOLD) touch(n);
    soon();
  });
  change.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden", "open", "data-retract"],
  });
  root.addEventListener("click", click, true);
  root.addEventListener("keydown", key, true);
  root.addEventListener(REVEAL, reveal);
  run();
  return () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    resize.disconnect();
    change.disconnect();
    root.removeEventListener("click", click, true);
    root.removeEventListener("keydown", key, true);
    root.removeEventListener(REVEAL, reveal);
    clear(root);
    access(root);
  };
}
