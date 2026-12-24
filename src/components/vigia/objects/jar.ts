/** Cada traço do frasco vale 200 ml: a escala mostra o total urinado no dia. */
export const JAR_STEP_ML = 200;
/** Nível em que o líquido encosta no traço dos ml informados. */
export const jarLevel = (ml: number) =>
  ml <= 0
    ? 0
    : Math.max(0.01, Math.min(1, ((0.077 + (0.164 * ml) / JAR_STEP_ML) / 1.6 - 0.06) / 0.86));
