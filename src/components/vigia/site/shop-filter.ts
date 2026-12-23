import type { StoreCategory } from "@/lib/store";

export type ShopFilter = StoreCategory | "todos" | "promocoes";
const EVT = "nv-shop-filter";

/** Abre a vitrine da home já no departamento escolhido. */
export function openShop(filter: ShopFilter) {
  window.dispatchEvent(new CustomEvent<ShopFilter>(EVT, { detail: filter }));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document
    .getElementById("ofertas")
    ?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}

export function onShopFilter(cb: (f: ShopFilter) => void) {
  const on = (e: Event) => cb((e as CustomEvent<ShopFilter>).detail);
  window.addEventListener(EVT, on);
  return () => window.removeEventListener(EVT, on);
}
