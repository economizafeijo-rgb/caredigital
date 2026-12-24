// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fitWindow, foldTitle, watchFit } from "./fit-window";
import { chartFactor } from "@/hooks/use-chart-height";

// jsdom não calcula layout: aqui cada bloco empilha os filhos e as folhas dizem a própria altura.
const tall = (el: Element): number => {
  const h = el as HTMLElement;
  if (h.dataset.fit === "closed") return 44;
  const own = h.dataset.h
    ? Number(h.dataset.h)
    : [...h.children].reduce((sum, c) => sum + tall(c), 0);
  return h.dataset.fitScroll !== undefined
    ? Math.min(own, Number.parseFloat(h.style.getPropertyValue("--fit-h")))
    : own;
};
const top = (el: Element): number => {
  const p = el.parentElement;
  if (!p || p === document.body) return 0;
  let y = top(p);
  for (const c of p.children) {
    if (c === el) break;
    y += tall(c);
  }
  return y;
};
const build = (html: string) => {
  document.body.innerHTML = `<div id="r">${html}</div>`;
  return document.getElementById("r") as HTMLElement;
};
const section = (title: string, h: number) =>
  `<section aria-label="${title}"><p data-h="${h}">x</p></section>`;
const state = (root: HTMLElement) =>
  [...root.children].map((c) => (c as HTMLElement).dataset.fit ?? "livre");

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const y = top(this);
    const h = tall(this);
    return {
      top: y,
      bottom: y + h,
      height: h,
      width: 600,
      left: 0,
      right: 600,
      x: 0,
      y,
    } as DOMRect;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("encaixe em tela única", () => {
  it("não mexe no que já cabe", () => {
    const r = build(section("A", 200) + section("B", 200));
    fitWindow(r, 500);
    expect(r.querySelector("[data-fit],[data-fit-scroll]")).toBeNull();
  });
  it("recolhe o que passa e o total cabe na janela", () => {
    const r = build(section("A", 300) + section("B", 300) + section("C", 100));
    fitWindow(r, 460);
    expect(state(r)).toEqual(["open", "closed", "open"]);
    expect(tall(r)).toBeLessThanOrEqual(460);
    const bar = r.children[1];
    expect(bar.getAttribute("role")).toBe("button");
    expect(bar.getAttribute("aria-expanded")).toBe("false");
  });
  it("bloco maior que a janela rola por dentro, sem estourar", () => {
    const r = build(section("A", 900) + section("B", 300));
    fitWindow(r, 500);
    expect(state(r)).toEqual(["open", "closed"]);
    expect(tall(r)).toBeLessThanOrEqual(501);
  });
  it("lista sem título ocupa só o que sobrou", () => {
    const r = build(section("A", 100) + section("B", 300) + '<ul><li data-h="600">x</li></ul>');
    fitWindow(r, 450);
    expect(state(r)).toEqual(["open", "closed", "livre"]);
    expect(tall(r)).toBeLessThanOrEqual(451);
  });
  it("campos sem título nunca são escondidos", () => {
    const r = build('<label data-h="300">Nome</label><div data-h="300">Texto</div>');
    fitWindow(r, 400);
    expect(r.querySelector('[data-fit="closed"]')).toBeNull();
  });
  it("tocar na faixa abre o bloco e devolve os atributos originais", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const r = build(section("A", 300) + section("B", 300));
    const stop = watchFit(r, () => 400);
    expect(state(r)).toEqual(["open", "closed"]);
    (r.children[1] as HTMLElement).click();
    expect(state(r)).toEqual(["closed", "open"]);
    expect(r.children[1].getAttribute("role")).toBeNull();
    expect(r.children[1].getAttribute("aria-label")).toBe("B");
    stop();
    expect(state(r)).toEqual(["livre", "livre"]);
    expect(r.children[0].hasAttribute("tabindex")).toBe(false);
  });
  it("usa o título que o bloco já tem", () => {
    const r = build('<div><h3>Metas  de cada dia</h3></div><div data-fold-title="Ritmo"></div>');
    expect(foldTitle(r.children[0] as HTMLElement)).toBe("Metas de cada dia");
    expect(foldTitle(r.children[1] as HTMLElement)).toBe("Ritmo");
  });
});

it("gráficos só encolhem em computador com tela baixa", () => {
  expect(chartFactor(390, 660)).toBe(1);
  expect(chartFactor(1366, 1000)).toBe(1);
  expect(chartFactor(1366, 657)).toBeCloseTo(0.66, 2);
  expect(chartFactor(1366, 400)).toBe(0.62);
});
