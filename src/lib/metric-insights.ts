/**
 * Leitura automática de uma série diária (hidratação, peso, calorias, sono...): resume o que
 * aconteceu no período com média, melhor e pior dia, tendência e maior variação.
 * São contas simples sobre os registros; não são diagnóstico.
 */
export type SeriesInsight = {
  n: number;
  avg: number;
  max: { label: string; value: number };
  min: { label: string; value: number };
  first: number;
  last: number;
  delta: number;
  trend: "subindo" | "descendo" | "estável";
  /** Variação média entre dias seguidos, em % da média (quanto mais alto, mais irregular). */
  irregularity: number;
  jump: { from: string; to: string; diff: number } | null;
  atGoal: number | null;
};

export function analyzeSeries(
  labels: string[],
  values: number[],
  goal?: number,
): SeriesInsight | null {
  const n = values.length;
  if (!n) return null;
  const avg = values.reduce((a, b) => a + b, 0) / n;
  let maxI = 0;
  let minI = 0;
  values.forEach((v, i) => {
    if (v > values[maxI]) maxI = i;
    if (v < values[minI]) minI = i;
  });
  const third = Math.max(1, Math.floor(n / 3));
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  const early = mean(values.slice(0, third));
  const late = mean(values.slice(n - third));
  const base = Math.abs(early) || 1;
  const change = (late - early) / base;
  const trend = n < 3 || Math.abs(change) < 0.05 ? "estável" : change > 0 ? "subindo" : "descendo";
  let jump: SeriesInsight["jump"] = null;
  let sumAbs = 0;
  for (let i = 1; i < n; i++) {
    const d = values[i] - values[i - 1];
    sumAbs += Math.abs(d);
    if (!jump || Math.abs(d) > Math.abs(jump.diff))
      jump = { from: labels[i - 1], to: labels[i], diff: d };
  }
  return {
    n,
    avg,
    max: { label: labels[maxI], value: values[maxI] },
    min: { label: labels[minI], value: values[minI] },
    first: values[0],
    last: values[n - 1],
    delta: values[n - 1] - values[0],
    trend,
    irregularity: n > 1 && avg ? (sumAbs / (n - 1) / Math.abs(avg)) * 100 : 0,
    jump,
    atGoal: goal ? values.filter((v) => v >= goal).length : null,
  };
}
