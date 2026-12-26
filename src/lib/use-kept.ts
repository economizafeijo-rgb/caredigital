import { useCallback, useState } from "react";

/**
 * Seleção de gráfico: passar o mouse só espia, tocar fixa. Sem o mouse por cima, vale o que foi
 * fixado. Tocar de novo no item fixado solta.
 */
export function useKept<T extends string | number>() {
  const [peek, setPeek] = useState<T | null>(null);
  const [kept, setKept] = useState<T | null>(null);
  const toggle = useCallback((v: T) => setKept((cur) => (cur === v ? null : v)), []);
  return { value: peek ?? kept, peek: setPeek, kept, keep: setKept, toggle };
}
