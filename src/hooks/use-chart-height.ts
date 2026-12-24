import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};
/** Em computador com tela baixa o gráfico acompanha a altura; no resto, fica como foi pensado. */
export const chartFactor = (w: number, h: number) =>
  w < 1024 ? 1 : Math.round(Math.min(1, Math.max(0.62, (h - 260) / 600)) * 100) / 100;

export function useChartHeight(base: number) {
  const f = useSyncExternalStore(
    subscribe,
    () => chartFactor(window.innerWidth, window.innerHeight),
    () => 1,
  );
  return Math.round(base * f);
}
