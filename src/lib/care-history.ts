/** Patient history presentation only. No database record is modified here. */
import {
  beverageCategory,
  foodCategory,
  isBeverageKind,
  isFoodKind,
} from "./care-intake-categories";

export type HistoryGroup = "liquidos" | "refeicoes" | "cuidados" | "ajustes";
export type HistoryStatus =
  | "confirmado"
  | "registrado"
  | "nao_confirmado"
  | "nao_bebi"
  | "corrigido"
  | "reprogramado"
  | "excluido"
  | "nao_cumprido"
  | "cancelado"
  | "meta_atingida"
  | "meta_nao_atingida";
export type HistoryEntry = {
  id: string;
  /** Underlying scheduled task, if present; used for audited record corrections. */
  taskId?: string;
  /** Exact hydration source row for correcting amounts without changing timestamps. */
  waterEntryId?: string;
  group: HistoryGroup;
  subtype: string;
  status: HistoryStatus;
  title: string;
  description?: string;
  scheduledAt?: string;
  occurredAt: string;
  amountMl?: number;
  automatic?: boolean;
  /** Registro de consumo que pode ser alterado ou excluído de forma definitiva. */
  record?: { kind: "water" | "beverage" | "meal"; id: string; value?: string };
};
export type ChecklistRow = {
  id: string;
  category: string;
  title: string;
  scheduled_at: string;
  completed_at: string | null;
};
export type WaterRow = {
  id: string;
  task_id: string | null;
  amount_ml: number;
  recorded_at: string;
};
export type MealRow = { task_id: string; description: string };
export type DrinkRow = {
  id: string;
  kind: string;
  name: string;
  amount_ml: number;
  notes?: string | null;
  consumed_at: string;
};
export type ObservationRow = {
  id: string;
  observation_type: string;
  notes: string | null;
  recorded_at: string;
};
export type AuditRow = {
  id: string;
  category: string;
  event_type: string;
  source: string | null;
  details: Record<string, unknown> | null;
  task_id?: string | null;
  scheduled_at: string | null;
  happened_at: string | null;
  recorded_at: string;
};
export type WaterResponseRow = { task_id: string; response: string; recorded_at: string };
export type TaskResolutionRow = {
  task_id: string;
  status: "nao_cumprido" | "cancelado";
  reason: string;
  scheduled_at: string;
  resolved_at: string;
};
export type DailyHydrationGoalRow = {
  goal_date: string;
  target_ml: number;
  consumed_ml: number;
  status: "em_andamento" | "atingida" | "nao_atingida";
  closed_at: string | null;
  updated_at: string;
};
export type HistorySources = {
  checklist: ChecklistRow[];
  water: WaterRow[];
  meals: MealRow[];
  drinks: DrinkRow[];
  observations: ObservationRow[];
  audit: AuditRow[];
  responses: WaterResponseRow[];
  resolutions?: TaskResolutionRow[];
  dailyGoals?: DailyHydrationGoalRow[];
};

const acreFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Rio_Branco",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const acreDay = (timestamp: string) => acreFormatter.format(new Date(timestamp));
const text = (value: unknown, fallback = "") =>
  typeof value === "string" && value.trim() ? value.trim() : fallback;
const rec = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};
const describeEntry = (o: Record<string, unknown>) =>
  text(o.description) ||
  text(o.title) ||
  text(o.name) ||
  (Number(o.amount_ml) > 0 ? `${Number(o.amount_ml)} ml` : "");
/** Texto legível para eventos de auditoria (alterado, excluído, registrado…), com o que foi consumido. */
const auditText = (eventType: string, details: Record<string, unknown>) => {
  if (eventType === "intake_edited") {
    const after = describeEntry(rec(details.after));
    const before = describeEntry(rec(details.before));
    return after
      ? `Alterado para: ${after}${before && before !== after ? ` (antes: ${before})` : ""}`
      : "Registro alterado";
  }
  if (eventType === "intake_deleted") {
    const gone = describeEntry(rec(details.deleted));
    return gone ? `Excluído: ${gone}` : "Registro excluído";
  }
  const own = describeEntry(details);
  if (own) return own;
  const items = Array.isArray(details.items) ? details.items.map(String).join(", ") : "";
  if (items) return items;
  const label = eventType.replace(/_/g, " ").trim();
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : "Registro do prontuário";
};
const quantity = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;
const clock = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
const drinkType = (kind: string) => (isBeverageKind(kind) ? kind : "outra");
const groupOf = (category: string): HistoryGroup =>
  category === "hidratacao" ? "liquidos" : category === "refeicao" ? "refeicoes" : "cuidados";
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function assembleCareHistory(sources: HistorySources, now = Date.now()): HistoryEntry[] {
  const events: HistoryEntry[] = [];
  const checklist = new Map(sources.checklist.map((row) => [row.id, row]));
  const waterByTask = new Map(
    sources.water.filter((item) => item.task_id).map((item) => [item.task_id!, item]),
  );
  const mealByTask = new Map(sources.meals.map((item) => [item.task_id, item]));
  const skipByTask = new Map(
    sources.responses
      .filter((item) => item.response === "not_drunk")
      .map((item) => [item.task_id, item]),
  );
  const decisionByTask = new Map((sources.resolutions ?? []).map((row) => [row.task_id, row]));
  const today = acreDay(new Date(now).toISOString());

  for (const task of sources.checklist) {
    const water = waterByTask.get(task.id);
    const description = mealByTask.get(task.id)?.description;
    const group = groupOf(task.category);
    const isWater = task.category === "hidratacao";
    const skipped = skipByTask.get(task.id);
    const resolution = decisionByTask.get(task.id);
    if (task.completed_at) {
      events.push({
        id: "task-" + task.id,
        taskId: task.id,
        waterEntryId: water?.id,
        record: water ? { kind: "water", id: water.id } : undefined,
        group,
        subtype: isWater
          ? "agua"
          : task.category === "refeicao"
            ? /lanche|ceia/i.test(task.title)
              ? "lanche"
              : "refeicao"
            : task.category,
        status: "confirmado",
        title: isWater && water ? "Água · " + water.amount_ml + " ml" : task.title,
        description:
          description ||
          (isWater
            ? water
              ? "Consumo de água confirmado na agenda."
              : "Hidratação confirmada; volume não vinculado ao registro."
            : "Confirmação registrada no sistema."),
        amountMl: isWater ? water?.amount_ml : undefined,
        scheduledAt: task.scheduled_at,
        occurredAt: task.completed_at,
      });
    } else if (resolution) {
      events.push({
        id: "resolved-" + task.id,
        taskId: task.id,
        group,
        subtype: isWater ? "agua" : task.category,
        status: resolution.status,
        title:
          (resolution.status === "cancelado" ? "Cancelado · " : "Não realizado · ") + task.title,
        description:
          (resolution.reason ? "Motivo informado: " + resolution.reason + ". " : "") +
          "Resposta declarada pelo cliente, registrada no horário real." +
          (task.category === "medicacao" ? " Não altera a prescrição." : ""),
        scheduledAt: resolution.scheduled_at,
        occurredAt: resolution.resolved_at,
      });
    } else if (skipped) {
      events.push({
        id: "skip-" + task.id,
        taskId: task.id,
        group: "liquidos",
        subtype: "agua",
        status: "nao_bebi",
        title: "Água · não bebi",
        description: "Resposta registrada para o horário previsto.",
        scheduledAt: task.scheduled_at,
        occurredAt: skipped.recorded_at,
      });
    } else if (acreDay(task.scheduled_at) < today) {
      events.push({
        id: "pending-" + task.id,
        taskId: task.id,
        group,
        subtype: isWater
          ? "agua"
          : task.category === "refeicao"
            ? /lanche|ceia/i.test(task.title)
              ? "lanche"
              : "refeicao"
            : task.category,
        status: "nao_confirmado",
        title: task.title,
        description:
          "Sem confirmação registrada para esse horário. Isso não comprova que o cuidado deixou de acontecer.",
        scheduledAt: task.scheduled_at,
        occurredAt: task.scheduled_at,
      });
    }
  }
  for (const water of sources.water) {
    // Task-linked hydration appears once, enriched with the actual ml above.
    if (water.task_id && checklist.has(water.task_id)) continue;
    events.push({
      id: "water-" + water.id,
      taskId: water.task_id ?? undefined,
      waterEntryId: water.id,
      record: { kind: "water", id: water.id },
      group: "liquidos",
      subtype: "agua",
      status: "registrado",
      title: "Água · " + water.amount_ml + " ml",
      description: water.task_id
        ? "Consumo de água associado a uma confirmação anterior."
        : "Água registrada fora da programação.",
      amountMl: water.amount_ml,
      occurredAt: water.recorded_at,
    });
  }
  for (const drink of sources.drinks) {
    const kind = drinkType(drink.kind);
    const label = beverageCategory(kind)?.label ?? "Bebida";
    events.push({
      id: "drink-" + drink.id,
      record: { kind: "beverage", id: drink.id, value: text(drink.name, label) },
      group: "liquidos",
      subtype: kind,
      status: "registrado",
      title: label + " · " + drink.amount_ml + " ml",
      description: [text(drink.name), text(drink.notes)].filter(Boolean).join(" · "),
      amountMl: drink.amount_ml,
      occurredAt: drink.consumed_at,
    });
  }
  for (const obs of sources.observations) {
    events.push({
      id: "observation-" + obs.id,
      group: "cuidados",
      subtype: "observacao",
      status: "registrado",
      title: text(obs.observation_type, "Observação"),
      description: text(obs.notes),
      occurredAt: obs.recorded_at,
    });
  }

  // One outcome per Acre date. In-progress goals do not appear as failures.
  for (const day of sources.dailyGoals ?? []) {
    if (day.status === "em_andamento") continue;
    const reached = day.status === "atingida";
    // O dia de hoje ainda está em andamento: "não atingida" só aparece depois que o dia fecha.
    if (!reached && day.goal_date >= today) continue;
    const rest = Math.max(0, day.target_ml - day.consumed_ml);
    const formattedDate = day.goal_date.split("-").reverse().join("/");
    events.push({
      id: "goal-" + day.goal_date,
      group: "liquidos",
      subtype: "meta_diaria",
      status: reached ? "meta_atingida" : "meta_nao_atingida",
      title: reached ? "Meta diária de água atingida" : "Meta diária de água não atingida",
      description: `${day.consumed_ml.toLocaleString("pt-BR")} de ${day.target_ml.toLocaleString("pt-BR")} ml · ${formattedDate}${reached ? " · meta alcançada" : ` · faltaram ${rest.toLocaleString("pt-BR")} ml`}. A janela diária encerra às 23h (Acre).`,
      occurredAt: day.closed_at ?? day.updated_at,
    });
  }

  const reflow = new Map<string, { events: AuditRow[]; category: string; recordedAt: string }>();
  for (const item of sources.audit) {
    const details = item.details ?? {};
    const kind = text(details.kind);
    if (item.event_type === "confirmed") continue; // Already represented by checklist.
    // Alterar um registro o atualiza no lugar e excluir o apaga: nenhum dos dois vira um registro novo.
    if (
      [
        "intake_edited",
        "intake_deleted",
        "food_portion_edited",
        "food_portion_deleted",
        "meal_deleted",
      ].includes(item.event_type)
    )
      continue;
    if (item.event_type === "care_not_completed" || item.event_type === "care_cancelled") continue; // Current decision is represented by resolution row.
    if (item.source === "client_unscheduled_intake") {
      if (!isFoodKind(kind)) continue; // Water and drinks come from their source tables.
      events.push({
        id: "manual-meal-" + item.id,
        record: { kind: "meal", id: item.id, value: text(details.description) },
        group: "refeicoes",
        subtype: kind,
        status: "registrado",
        title: foodCategory(kind)?.label ?? "Refeição extra",
        description: text(details.description, "Alimentos informados pelo paciente"),
        occurredAt: item.recorded_at,
      });
      continue;
    }
    if (item.event_type === "rescheduled") {
      const key = item.source + "|" + item.category + "|" + item.recorded_at.slice(0, 19);
      const batch = reflow.get(key);
      if (batch) batch.events.push(item);
      else
        reflow.set(key, { events: [item], category: item.category, recordedAt: item.recorded_at });
      continue;
    }
    if (item.event_type === "care_resolution_reset") {
      events.push({
        id: "reset-" + item.id,
        group: "ajustes",
        subtype: "correcao",
        status: "corrigido",
        title: "Decisão de cuidado desfeita",
        description:
          "Decisão anterior: " +
          (text(details.previous_resolution) === "cancelado" ? "Cancelado" : "Não realizado") +
          ". O cuidado voltou a permitir registro.",
        occurredAt: item.recorded_at,
        scheduledAt: item.scheduled_at ?? undefined,
      });
      continue;
    }
    if (item.event_type === "water_decision_changed") {
      const prev = text(details.previous_decision);
      const next = text(details.new_decision);
      // A resposta inicial "Não bebi" já aparece na tabela de respostas.
      if (prev === "unanswered" && next === "not_drunk") continue;
      const action =
        next === "drank" ? "Bebi" : next === "reset_not_drunk" ? "Sem resposta" : "Não bebi";
      events.push({
        id: "water-decision-" + item.id,
        group: "ajustes",
        subtype: "correcao",
        status: "corrigido",
        title: "Resposta de hidratação corrigida",
        description: `Resposta anterior: ${prev === "not_drunk" ? "Não bebi" : "Sem resposta"} · novo estado: ${action}${next === "drank" ? " · " + String(details.amount_ml ?? "—") + " ml" : ""}. Correção registrada no horário real.`,
        occurredAt: item.recorded_at,
        scheduledAt: item.scheduled_at ?? undefined,
      });
      continue;
    }
    if (item.event_type === "water_volume_corrected") {
      events.push({
        id: "correction-" + item.id,
        group: "ajustes",
        subtype: "correcao",
        status: "corrigido",
        title: "Volume de água corrigido",
        description:
          String(details.previous_ml ?? "—") +
          " ml → " +
          String(details.corrected_ml ?? "—") +
          " ml. O horário original foi preservado.",
        occurredAt: item.recorded_at,
        automatic: false,
      });
      continue;
    }
    if (item.event_type === "deleted") {
      events.push({
        id: "deletion-" + item.id,
        group: "ajustes",
        subtype: "exclusao",
        status: "excluido",
        title: "Refeição excluída",
        description: text(details.title, "Exclusão registrada no prontuário."),
        occurredAt: item.recorded_at,
      });
      continue;
    }
    if (item.event_type === "patient_report") {
      events.push({
        id: "report-" + item.id,
        group: "cuidados",
        subtype: "medicacao",
        status: "registrado",
        title: "Relato de medicação",
        description: "Informação relatada pelo paciente; não equivale à confirmação de dose.",
        occurredAt: item.recorded_at,
        scheduledAt: item.scheduled_at ?? undefined,
      });
      continue;
    }
    if (item.source === "historical_reconstruction") {
      const evidence = text(details.evidence);
      const dateMatch = evidence.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}))?/);
      const localTime = text(details.local_time, dateMatch?.[4] ?? "");
      const evidenceDate = dateMatch
        ? dateMatch[3] + "-" + dateMatch[2] + "-" + dateMatch[1]
        : null;
      const occurredAt =
        item.happened_at ??
        (evidenceDate && localTime
          ? evidenceDate + "T" + localTime + ":00-05:00"
          : item.recorded_at);
      const items = Array.isArray(details.items)
        ? details.items.filter((value): value is string => typeof value === "string")
        : [];
      const titleByType: Record<string, string> = {
        snapshot_tratamento: "Resumo do tratamento",
        conferencia_confirmada: "Conferência de medicamento",
        refeicao_confirmada: "Refeição reconstruída",
        lanche_extra_registrado: "Lanche extra reconstruído",
        snapshot_dashboard: "Resumo do painel",
        snapshot_metas: "Resumo de metas",
        medicacao_programada: "Medicação programada na captura",
        cuidado_programado: "Cuidado programado na captura",
        refeicao_programada: "Refeição programada na captura",
      };
      const summaryByType: Record<string, string> = {
        snapshot_tratamento: [
          text(details.blister),
          text(details.progress),
          details.progress_percent ? String(details.progress_percent) : "",
          details.doses_confirmed ? String(details.doses_confirmed) + " doses confirmadas" : "",
          details.tablets_confirmed
            ? String(details.tablets_confirmed) + " comprimidos confirmados"
            : "",
          text(details.morning_dose),
          text(details.night_dose),
        ]
          .filter(Boolean)
          .join(" · "),
        snapshot_dashboard: [
          text(
            details.hydration_display,
            details.hydration_ml != null ? String(details.hydration_ml) + " ml de hidratação" : "",
          ),
          details.meals_confirmed ? String(details.meals_confirmed) + " refeições confirmadas" : "",
          details.care_items_completed
            ? String(details.care_items_completed) + " cuidados concluídos"
            : "",
          details.medication_doses_confirmed
            ? String(details.medication_doses_confirmed) + " doses de medicação"
            : "",
          details.completion_percent != null
            ? String(details.completion_percent) + "% de conclusão"
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
        snapshot_metas: [
          details.nutrition_kcal != null ? String(details.nutrition_kcal) + " kcal" : "",
          details.protein_g != null ? String(details.protein_g) + " g de proteína" : "",
          details.hydration_ml != null ? String(details.hydration_ml) + " ml de hidratação" : "",
        ]
          .filter(Boolean)
          .join(" · "),
        refeicao_confirmada: [text(details.meal), items.join(", ")].filter(Boolean).join(": "),
        lanche_extra_registrado: [text(details.meal), items.join(", "), text(details.quantity)]
          .filter(Boolean)
          .join(" · "),
      };
      const summary =
        summaryByType[item.event_type] || text(details.description) || text(details.title);
      const status = details.status === "programado_na_captura" ? "nao_confirmado" : "registrado";
      const group: HistoryGroup =
        item.category === "hidratacao"
          ? "liquidos"
          : item.category === "refeicao"
            ? "refeicoes"
            : "cuidados";
      const subtype =
        item.category === "hidratacao"
          ? "agua"
          : item.category === "refeicao"
            ? item.event_type === "lanche_extra_registrado"
              ? "lanche"
              : "refeicao"
            : "medicacao";
      const provenance = evidence ? "Fonte: " + evidence + ". " : "";
      const note =
        details.status === "programado_na_captura"
          ? "Programado na captura; não há confirmação de execução."
          : "Reconstruído de captura histórica.";
      events.push({
        id: "reconstructed-" + item.id,
        group,
        subtype,
        status,
        title:
          titleByType[item.event_type] ??
          text(details.description, "Registro histórico reconstruído"),
        description: [summary, provenance + note].filter(Boolean).join(" · "),
        occurredAt,
        scheduledAt: item.scheduled_at ?? undefined,
      });
      continue;
    }
    events.push({
      id: "audit-" + item.id,
      group: groupOf(item.category),
      subtype: item.category,
      status: "registrado",
      title: text(
        item.event_type === "intake_edited" || item.event_type === "intake_deleted"
          ? ""
          : details.title,
        (item.event_type === "intake_edited"
          ? "Alteração de "
          : item.event_type === "intake_deleted"
            ? "Exclusão de "
            : "Registro de ") +
          (item.category === "hidratacao"
            ? "hidratação"
            : item.category === "refeicao"
              ? "refeição"
              : "cuidado"),
      ),
      description: auditText(String(item.event_type ?? ""), details),
      occurredAt: item.recorded_at,
      scheduledAt: item.scheduled_at ?? undefined,
    });
  }
  for (const [key, batch] of reflow) {
    const count = batch.events.length;
    const name =
      batch.category === "hidratacao"
        ? "hidratação"
        : batch.category === "refeicao"
          ? "refeições"
          : "cuidados";
    const before = batch.events
      .map((item) => text(item.details?.previous_scheduled_at))
      .filter(Boolean);
    const after = batch.events.map((item) => text(item.details?.next_scheduled_at)).filter(Boolean);
    const sample =
      before[0] && after[0] ? " Exemplo: " + clock(before[0]) + " → " + clock(after[0]) + "." : "";
    events.push({
      id: "reschedule-" + key,
      group: "ajustes",
      subtype: "reprogramacao",
      status: "reprogramado",
      title: count + " " + (count === 1 ? "horário ajustado" : "horários ajustados") + " · " + name,
      description: "Reorganização automática da agenda, não é novo consumo." + sample,
      occurredAt: batch.recordedAt,
      automatic: true,
    });
  }
  return events.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}

/** Um dia ("AAAA-MM-DD", no horário do Acre), hoje, ou uma janela até agora. */
export type HistoryPeriod = "hoje" | "7d" | "30d" | `${number}-${number}-${number}`;
export type HistoryFilter = {
  group: "todos" | HistoryGroup;
  subtype: string;
  status: "todos" | HistoryStatus;
  period: HistoryPeriod;
  query: string;
  order: "recentes" | "antigos";
};
export function filterCareHistory(items: HistoryEntry[], f: HistoryFilter, now = Date.now()) {
  const day =
    f.period === "hoje"
      ? acreDay(new Date(now).toISOString())
      : f.period === "7d" || f.period === "30d"
        ? null
        : f.period;
  const cutoff = now - (f.period === "7d" ? 7 : 30) * 86400000;
  const term = normalize(f.query.trim());
  return items
    .filter((item) => {
      if (f.group !== "todos" && item.group !== f.group) return false;
      if (f.subtype !== "todos" && item.subtype !== f.subtype) return false;
      if (f.status !== "todos" && item.status !== f.status) return false;
      if (day ? acreDay(item.occurredAt) !== day : Date.parse(item.occurredAt) < cutoff)
        return false;
      if (
        term &&
        !normalize(
          [item.title, item.description ?? "", item.subtype, item.status].join(" "),
        ).includes(term)
      )
        return false;
      return true;
    })
    .sort((a, b) =>
      f.order === "antigos"
        ? Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
        : Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
    );
}
