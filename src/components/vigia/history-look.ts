import { Activity, Droplets, Pill, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import type { HistoryEntry, HistoryGroup, HistoryStatus } from "@/lib/care-history";
import { getCareIntakeIcon } from "./CareIntakePicker";

export const statusLabel: Record<HistoryStatus, string> = {
  confirmado: "Confirmado",
  registrado: "Registrado",
  nao_confirmado: "Não confirmado",
  nao_bebi: "Não bebi",
  corrigido: "Corrigido",
  reprogramado: "Reprogramado",
  excluido: "Excluído",
  meta_atingida: "Meta atingida",
  meta_nao_atingida: "Meta não atingida",
  nao_cumprido: "Não realizado",
  cancelado: "Cancelado",
};
export const typeIcon = (entry: HistoryEntry) => {
  if (entry.group === "liquidos") return getCareIntakeIcon(entry.subtype) ?? Droplets;
  if (entry.group === "refeicoes") return getCareIntakeIcon(entry.subtype) ?? UtensilsCrossed;
  if (entry.group === "ajustes") return SlidersHorizontal;
  if (entry.subtype === "medicacao") return Pill;
  return Activity;
};
/** Identidade visual de cada categoria: cor, degradê e foto do painel de detalhes. */
export const LOOK: Record<"todos" | HistoryGroup, { label: string; color: string; img: string }> = {
  todos: {
    label: "Todos",
    color: "#6366f1",
    img: "/images/hero-metricas.webp",
  },
  liquidos: {
    label: "Líquidos",
    color: "#0284c7",
    img: "/images/hero-hidratacao.webp",
  },
  refeicoes: {
    label: "Refeições",
    color: "#059669",
    img: "/images/hero-alimentacao.webp",
  },
  cuidados: {
    label: "Cuidados",
    color: "#d97706",
    img: "/images/hero-medicamentos.webp",
  },
  ajustes: {
    label: "Ajustes",
    color: "#7c3aed",
    img: "/images/show-metricas.webp",
  },
};
