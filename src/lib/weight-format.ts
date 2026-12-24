import { signed } from "./weight-variation";

export const kgText = (value: number, digits = 1) =>
  value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

const MONTHS = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const MONTHS_LONG =
  "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(
    " ",
  );
/** "2026-12-08" → "8 dez 2026". */
export const dayText = (iso: string, year = true) =>
  `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}${year ? ` ${iso.slice(0, 4)}` : ""}`;
/** "2026-12" → "dezembro de 2026". */
export const monthText = (key: string) =>
  `${MONTHS_LONG[Number(key.slice(5, 7)) - 1]} de ${key.slice(0, 4)}`;
export const monthShort = (key: string) =>
  `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`;
/** "2026-12-08" → "08/12/2026". */
export const dateText = (iso: string) => iso.split("-").reverse().join("/");

/** "0,4 kg a menos", "1,2 kg a mais" ou "sem mudança". */
export const changeText = (delta: number, digits = 1) =>
  Number(Math.abs(delta).toFixed(digits)) === 0
    ? "sem mudança"
    : `${kgText(Math.abs(delta), digits)} kg ${delta < 0 ? "a menos" : "a mais"}`;

export { signed };
