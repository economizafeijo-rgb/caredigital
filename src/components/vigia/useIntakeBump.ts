import { useEffect, useState } from "react";

/** Muda a cada refeição ou bebida registrada, editada ou excluída em qualquer área. */
export function useIntakeBump() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const bump = () => setN((v) => v + 1);
    window.addEventListener("nv-intake-changed", bump);
    return () => window.removeEventListener("nv-intake-changed", bump);
  }, []);
  return n;
}
