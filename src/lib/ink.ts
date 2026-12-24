/** Cor de dado usada em texto. No modo claro ela escurece até ficar legível no fundo branco
 *  (`--ink`, em styles.css); no escuro e nos painéis escuros sai como veio. */
export function ink(color: string): string;
export function ink(color: string | null | undefined): string | undefined;
export function ink(color: string | null | undefined) {
  return color ? `color-mix(in srgb, ${color} var(--ink, 100%), #0b1220)` : undefined;
}
