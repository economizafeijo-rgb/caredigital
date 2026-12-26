import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Droplets,
  History,
  Pencil,
  Pill,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useDialog } from "@/lib/dialog";
import { unlockMeal } from "@/lib/meal-lock";
import { foodKinds, beverageKinds } from "@/lib/care-intake-categories";
import { DayStrip, EntryCover, EntryFacts, EntryPhoto, StatusIcon, longDay } from "./HistoryParts";
import { PillTabs } from "./PillTabs";
import { LOOK, statusLabel } from "./history-look";
import { acreCalendarDay } from "@/lib/hydration-goal";
import {
  acreDay,
  assembleCareHistory,
  filterCareHistory,
  type HistoryEntry,
  type HistoryFilter,
  type HistoryGroup,
  type HistoryPeriod,
  type HistoryStatus,
  type HistorySources,
} from "@/lib/care-history";

const acreStamp = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
const acreHour = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

const groups: { key: "todos" | HistoryGroup; label: string; icon: typeof History }[] = [
  { key: "todos", label: "Todos", icon: History },
  { key: "liquidos", label: "Líquidos", icon: Droplets },
  { key: "refeicoes", label: "Refeições", icon: UtensilsCrossed },
  { key: "cuidados", label: "Cuidados", icon: Pill },
  { key: "ajustes", label: "Ajustes", icon: SlidersHorizontal },
];
const subtypes: Record<HistoryGroup, { value: string; label: string }[]> = {
  liquidos: [
    { value: "meta_diaria", label: "Metas diárias" },
    ...beverageKinds.map((item) => ({ value: item.value, label: item.label })),
  ],
  refeicoes: foodKinds.map((item) => ({ value: item.value, label: item.label })),
  cuidados: [
    { value: "medicacao", label: "Medicações" },
    { value: "observacao", label: "Observações" },
  ],
  ajustes: [
    { value: "reprogramacao", label: "Reprogramações" },
    { value: "correcao", label: "Correções" },
    { value: "exclusao", label: "Exclusões" },
  ],
};
const defaultFilters: HistoryFilter = {
  group: "todos",
  subtype: "todos",
  status: "todos",
  period: "hoje",
  query: "",
  order: "recentes",
};
const STEP = 60;
export function PatientActivityHistory({
  patientId,
  ownerId,
  revision,
  onRecordChanged,
}: {
  patientId: string;
  ownerId: string;
  revision: number;
  onRecordChanged?: () => void;
}) {
  const dialog = useDialog();
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [filters, setFilters] = useState<HistoryFilter>(defaultFilters);
  const [limit, setLimit] = useState(STEP);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showMobileDetail, setShowMobileDetail] = useState(false);
  const [editingWater, setEditingWater] = useState(false);
  const [editAmount, setEditAmount] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [editNotice, setEditNotice] = useState("");
  const [reload, setReload] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const [partial, setPartial] = useState(false);
  const [missingSources, setMissingSources] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const db = supabase as any;
      // Scope every source to this authorized patient and its owner.
      // Fixed 30-day retrieval window; the day/period selectors only narrow it.
      const since = new Date(Date.now() - 31 * 86400000).toISOString();
      // Reconcile the 23h result before reading the dated daily-history snapshots.
      const sync = await db.rpc("care_sync_hydration_goal", { p_patient_id: patientId });
      if (!live) return;
      const [
        tasks,
        water,
        meals,
        drinks,
        observations,
        audit,
        responses,
        dailyGoals,
        resolutions,
        goalReviews,
      ] = await Promise.all([
        db
          .from("care_daily_checklist")
          .select("id,category,title,scheduled_at,completed_at")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte("scheduled_at", since)
          .order("scheduled_at", { ascending: false })
          .limit(400),
        db
          .from("care_hydration")
          .select("id,task_id,amount_ml,recorded_at")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte("recorded_at", since)
          .order("recorded_at", { ascending: false })
          .limit(300),
        db
          .from("care_meal_details")
          .select("task_id,description")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .limit(400),
        db
          .from("care_client_beverages")
          .select("id,kind,name,amount_ml,notes,consumed_at")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte("consumed_at", since)
          .order("consumed_at", { ascending: false })
          .limit(250),
        db
          .from("care_observations")
          .select("id,observation_type,notes,recorded_at")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte("recorded_at", since)
          .order("recorded_at", { ascending: false })
          .limit(200),
        db
          .from("care_activity_log")
          .select(
            "id,task_id,category,event_type,source,details,scheduled_at,happened_at,recorded_at",
          )
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte("recorded_at", since)
          .order("recorded_at", { ascending: false })
          .limit(500),
        db
          .from("care_hydration_responses")
          .select("task_id,response,recorded_at")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte("recorded_at", since)
          .order("recorded_at", { ascending: false })
          .limit(250),
        db
          .from("care_hydration_daily_goals")
          .select("goal_date,target_ml,consumed_ml,status,closed_at,updated_at")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte("goal_date", acreCalendarDay(Date.now() - 31 * 86400000))
          .order("goal_date", { ascending: false })
          .limit(90),
        db
          .from("care_task_resolutions")
          .select("task_id,status,reason,scheduled_at,resolved_at")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte("scheduled_at", since)
          .order("resolved_at", { ascending: false })
          .limit(300),
        // Observações registradas pelo sistema quando uma meta do dia não é atingida (fecham às 22h, Acre).
        db
          .from("care_goal_reviews")
          .select("id,day,observation")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .eq("status", "nao_atingida")
          .gte("day", acreCalendarDay(Date.now() - 31 * 86400000))
          .order("day", { ascending: false })
          .limit(200),
      ]);
      if (!live) return;
      if (tasks.error) {
        setProblem(
          "Não foi possível consultar o prontuário. Verifique a conexão e o acesso à conta.",
        );
        setItems([]);
        setLoading(false);
        return;
      }
      const responsesList = [
        water,
        meals,
        drinks,
        observations,
        audit,
        responses,
        dailyGoals,
        resolutions,
        sync,
      ];
      const sourceLabels = [
        "água",
        "alimentos",
        "bebidas",
        "observações",
        "eventos",
        "respostas",
        "metas",
        "decisões",
        "sincronização",
      ];
      const failed = responsesList.flatMap((response, index) =>
        response.error ? [sourceLabels[index]] : [],
      );
      setMissingSources(failed);
      setPartial(failed.length > 0);
      const raw: HistorySources = {
        checklist: tasks.data ?? [],
        water: water.data ?? [],
        meals: meals.data ?? [],
        drinks: drinks.data ?? [],
        observations: [
          ...(observations.data ?? []),
          ...(goalReviews.error
            ? []
            : (goalReviews.data ?? []).map(
                (row: { id: string; day: string; observation: string }) => ({
                  id: "meta-" + row.id,
                  observation_type: "Meta não atingida",
                  notes: row.observation,
                  recorded_at: row.day + "T22:00:00-05:00",
                }),
              )),
        ],
        audit: audit.data ?? [],
        responses: responses.data ?? [],
        resolutions: resolutions.data ?? [],
        dailyGoals: dailyGoals.data ?? [],
      };
      try {
        setItems(assembleCareHistory(raw));
        setProblem("");
      } catch {
        setProblem("Não foi possível organizar os registros. Atualize a página.");
      } finally {
        setLoading(false);
      }
    };
    void load();
    return () => {
      live = false;
    };
  }, [patientId, ownerId, revision, reload]);

  function setFilter(update: Partial<HistoryFilter>) {
    setFilters((current) => ({ ...current, ...update }));
    setLimit(STEP);
    setSelectedId(null);
    setShowMobileDetail(false);
    setEditingWater(false);
  }
  function setGroup(group: "todos" | HistoryGroup) {
    setFilter({ group, subtype: "todos", status: "todos" });
  }
  const filtered = useMemo(() => filterCareHistory(items, filters), [items, filters]);
  const dayItems = useMemo(
    () => filterCareHistory(items, { ...defaultFilters, period: filters.period }),
    [items, filters.period],
  );
  const shown = filtered.slice(0, limit);
  const availableTypes =
    filters.group === "todos"
      ? []
      : subtypes[filters.group].filter((type) =>
          dayItems.some((item) => item.group === filters.group && item.subtype === type.value),
        );
  const availableStatus = Array.from(
    new Set(
      dayItems
        .filter((item) => filters.group === "todos" || item.group === filters.group)
        .map((item) => item.status),
    ),
  );
  const isFiltered =
    filters.group !== "todos" ||
    filters.subtype !== "todos" ||
    filters.status !== "todos" ||
    Boolean(filters.query) ||
    filters.order !== "recentes";
  const selected = shown.find((entry) => entry.id === selectedId) ?? shown[0] ?? null;
  const record = selected?.record;
  const editableRecord = Boolean(
    selected && record && (selected.status === "confirmado" || selected.status === "registrado"),
  );
  // Água e bebidas mudam só o volume; refeições mudam a descrição.
  const editableWater = editableRecord && record?.kind !== "meal";
  function clearFilters() {
    setFilters((current) => ({ ...defaultFilters, period: current.period }));
    setLimit(STEP);
    setSelectedId(null);
    setShowMobileDetail(false);
    setEditingWater(false);
  }

  const kindLabel = (kind: string) =>
    kind === "meal" ? "refeição" : kind === "beverage" ? "bebida" : "água";
  async function runRecord(
    rpc: "care_update_intake_entry" | "care_delete_intake_entry",
    args: Record<string, unknown>,
    done: string,
  ) {
    setEditSaving(true);
    setEditError("");
    setEditNotice("");
    try {
      const response = await (supabase as any).rpc(rpc, args);
      if (response.error) throw response.error;
      setEditingWater(false);
      setEditNotice(done);
      dialog.notify?.(done, "success");
      setReload((value) => value + 1);
      window.dispatchEvent(new Event("nv-intake-changed"));
      onRecordChanged?.();
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente.",
      );
    } finally {
      setEditSaving(false);
    }
  }
  async function saveWaterCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editSaving || !selected || !record || !editableWater) return;
    const quantity = Number(editAmount);
    if (!Number.isInteger(quantity) || quantity < 10 || quantity > 1500) {
      setEditError("Informe um volume entre 10 e 1.500 ml.");
      return;
    }
    if (quantity === selected.amountMl) {
      setEditingWater(false);
      return;
    }
    const ok = await dialog.confirm(
      "Salvar alteração?",
      `Alterar ${kindLabel(record.kind)} de ${selected.amountMl ?? "—"} ml para ${quantity} ml? O registro é atualizado em todas as áreas.`,
      false,
      "Salvar alteração",
    );
    if (!ok) return;
    await runRecord(
      "care_update_intake_entry",
      {
        p_patient_id: patientId,
        p_entry_type: record.kind,
        p_entry_id: record.id,
        p_description: record.kind === "beverage" ? record.value || "Bebida" : null,
        p_amount_ml: quantity,
        p_consumed_at: selected.occurredAt,
      },
      "Registro alterado em todas as áreas.",
    );
  }
  async function startEdit() {
    if (!selected || !record) return;
    setEditError("");
    setEditNotice("");
    if (record.kind !== "meal") {
      setEditAmount(String(selected.amountMl ?? ""));
      setEditingWater(true);
      return;
    }
    if (!(await unlockMeal(dialog, selected.occurredAt))) return;
    const text = await dialog.prompt(
      "O que foi consumido?",
      "Ajuste a descrição da refeição. O horário continua o mesmo.",
      "",
      record.value ?? "",
    );
    if (text === null) return;
    if (text.trim().length < 3) {
      setEditError("Descreva a refeição com pelo menos 3 letras.");
      return;
    }
    if (text.trim() === (record.value ?? "").trim()) return;
    const ok = await dialog.confirm(
      "Salvar alteração?",
      `Trocar a descrição da refeição para "${text.trim()}"? O registro é atualizado em todas as áreas, sem criar outra refeição.`,
      false,
      "Salvar alteração",
    );
    if (!ok) return;
    await runRecord(
      "care_update_intake_entry",
      {
        p_patient_id: patientId,
        p_entry_type: "meal",
        p_entry_id: record.id,
        p_description: text.trim(),
        p_amount_ml: null,
        p_consumed_at: selected.occurredAt,
      },
      "Refeição alterada em todas as áreas.",
    );
  }
  async function deleteRecord() {
    if (!selected || !record || editSaving) return;
    const ok = await dialog.confirm(
      "Excluir definitivamente?",
      `${selected.title} (${acreStamp(selected.occurredAt)}) será apagado de forma definitiva e desvinculado de todas as áreas da plataforma: agenda, Meu dia, Hidratação, Alimentação, metas e gráficos. Não dá para desfazer.`,
      true,
      "Excluir definitivamente",
    );
    if (!ok) return;
    await runRecord(
      "care_delete_intake_entry",
      { p_patient_id: patientId, p_entry_type: record.kind, p_entry_id: record.id },
      "Registro excluído e desvinculado de todas as áreas.",
    );
    setSelectedId(null);
    setShowMobileDetail(false);
  }

  const single = filters.period !== "7d" && filters.period !== "30d";
  const day = filters.period === "hoje" ? acreCalendarDay(Date.now()) : filters.period;
  const pick = (entry: HistoryEntry, open = true) => {
    setSelectedId(entry.id);
    if (open) setShowMobileDetail(true);
    setEditingWater(false);
    setEditError("");
    setEditNotice("");
  };
  // No celular o detalhe toma o lugar da lista: a tela acompanha para a foto começar à vista.
  useEffect(() => {
    if (showMobileDetail && window.innerWidth < 1024)
      list.current?.parentElement?.scrollIntoView({ block: "start" });
  }, [showMobileDetail, selectedId]);
  const at = selected ? shown.indexOf(selected) : -1;
  const stepBy = (delta: number) => {
    const next = shown[at + delta];
    if (!next) return;
    pick(next, false);
    list.current
      ?.querySelector(`[data-entry="${CSS.escape(next.id)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  return (
    <section
      data-nofold
      aria-label="Histórico de consumos e cuidados"
      className="nv-hist text-foreground"
    >
      <div className="flex min-w-0 items-center gap-2">
        <DayStrip
          items={items}
          group={filters.group}
          day={single ? day : null}
          onDay={(key) =>
            setFilter({
              period: key === acreCalendarDay(Date.now()) ? "hoje" : (key as HistoryPeriod),
              subtype: "todos",
              status: "todos",
            })
          }
        />
        <PillTabs
          value={single ? "dia" : filters.period}
          onChange={(v) =>
            setFilter({
              period: v === "dia" ? "hoje" : (v as HistoryPeriod),
              subtype: "todos",
              status: "todos",
            })
          }
          label="Período"
          className="shrink-0 max-sm:hidden [&_button]:!h-9 [&_button]:!text-[13px]"
          options={[
            { value: "dia", label: "Dia" },
            { value: "7d", label: "7 dias" },
            { value: "30d", label: "30 dias" },
          ]}
        />
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div
          className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none] max-sm:w-full"
          role="group"
          aria-label="Filtrar por categoria"
        >
          {groups.map((group) => {
            const Icon = group.icon;
            const count = dayItems.filter(
              (item) => group.key === "todos" || item.group === group.key,
            ).length;
            return (
              <button
                key={group.key}
                type="button"
                aria-pressed={filters.group === group.key}
                onClick={() => setGroup(group.key)}
                className="nv-hist-cat"
                style={{ ["--g" as string]: LOOK[group.key].color }}
              >
                <Icon size={16} aria-hidden="true" />
                {group.label}
                <b className="tabular-nums">{count}</b>
              </button>
            );
          })}
        </div>
        <label className="relative min-w-0 flex-1 basis-40">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            autoComplete="off"
            type="search"
            value={filters.query}
            onChange={(event) => setFilter({ query: event.target.value })}
            placeholder="Buscar nos registros"
            aria-label="Buscar nos registros"
            className="h-10 w-full min-w-0 !rounded-xl border border-border bg-card !pl-9 pr-3 text-sm"
          />
        </label>
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-label="Mais filtros"
          title="Mais filtros"
          onClick={() => setFiltersOpen((value) => !value)}
          className={`grid size-10 shrink-0 place-items-center rounded-xl border transition-colors ${filtersOpen ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-muted"}`}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      </div>

      {filtersOpen && (
        <div className="nv-fade-in flex min-w-0 flex-wrap items-center gap-2 [&_select]:h-10 [&_select]:min-w-0 [&_select]:!rounded-xl [&_select]:border [&_select]:border-border [&_select]:bg-card [&_select]:px-3 [&_select]:text-[13px] [&_select]:font-semibold">
          <select
            aria-label="Período"
            className="sm:hidden"
            value={single ? "hoje" : filters.period}
            onChange={(event) => setFilter({ period: event.target.value as HistoryPeriod })}
          >
            <option value="hoje">Um dia</option>
            <option value="7d">7 dias</option>
            <option value="30d">30 dias</option>
          </select>
          {availableTypes.length > 0 && (
            <select
              aria-label="Tipo"
              value={filters.subtype}
              onChange={(event) => setFilter({ subtype: event.target.value })}
            >
              <option value="todos">Todos os tipos</option>
              {availableTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Situação"
            value={filters.status}
            onChange={(event) =>
              setFilter({ status: event.target.value as HistoryFilter["status"] })
            }
          >
            <option value="todos">Todas as situações</option>
            {availableStatus.map((status) => (
              <option key={status} value={status}>
                {statusLabel[status]}
              </option>
            ))}
          </select>
          <select
            aria-label="Ordem"
            value={filters.order}
            onChange={(event) => setFilter({ order: event.target.value as HistoryFilter["order"] })}
          >
            <option value="recentes">Mais recentes primeiro</option>
            <option value="antigos">Mais antigos primeiro</option>
          </select>
          {isFiltered && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-primary hover:bg-primary/10"
            >
              <RotateCcw size={15} aria-hidden="true" /> Limpar filtros
            </button>
          )}
        </div>
      )}

      {(problem || partial) && (
        <p
          role={problem ? "alert" : "status"}
          className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-[13px] ${problem ? "bg-destructive/10 text-destructive" : "bg-amber-500/12"}`}
        >
          {problem || `Alguns dados podem faltar agora: ${missingSources.join(", ")}.`}
          <button
            type="button"
            onClick={() => setReload((value) => value + 1)}
            className="font-bold underline underline-offset-4"
          >
            Tentar de novo
          </button>
        </p>
      )}

      <div className="nv-hist-body" data-open={showMobileDetail || undefined}>
        <div
          ref={list}
          aria-label="Lista de registros"
          role="group"
          aria-busy={loading}
          className="nv-hist-list"
          onKeyDown={(event) => {
            const delta = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (!delta) return;
            event.preventDefault();
            const next = shown[at + delta];
            stepBy(delta);
            if (next)
              list.current
                ?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(next.id)}"]`)
                ?.focus({ preventScroll: true });
          }}
        >
          {loading
            ? Array.from({ length: 5 }, (_, i) => (
                <span key={i} aria-hidden="true" className="nv-hist-skeleton" />
              ))
            : shown.map((entry, i) => {
                const key = acreDay(entry.occurredAt);
                const first = !single && (i === 0 || acreDay(shown[i - 1].occurredAt) !== key);
                return (
                  <div key={entry.id}>
                    {first && <p className="nv-hist-date">{longDay(key)}</p>}
                    <button
                      type="button"
                      data-entry={entry.id}
                      aria-pressed={selected?.id === entry.id}
                      onClick={() => pick(entry)}
                      className="nv-hist-row"
                      style={{ ["--g" as string]: LOOK[entry.group].color }}
                    >
                      <time dateTime={entry.occurredAt}>{acreHour(entry.occurredAt)}</time>
                      <EntryPhoto entry={entry} className="size-12" />
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm">{entry.title}</strong>
                        <span className="block truncate text-[13px] text-muted-foreground">
                          {entry.group === "refeicoes" && entry.description
                            ? entry.description
                            : entry.status === "registrado" || entry.status === "confirmado"
                              ? LOOK[entry.group].label
                              : statusLabel[entry.status]}
                        </span>
                      </span>
                      <StatusIcon status={entry.status} />
                    </button>
                  </div>
                );
              })}
          {!loading && filtered.length > shown.length && (
            <button
              type="button"
              onClick={() => setLimit((v) => v + STEP)}
              className="h-11 w-full rounded-xl bg-muted text-[13px] font-semibold"
            >
              Mostrar mais {Math.min(STEP, filtered.length - shown.length)} registros
            </button>
          )}
          {!loading && !problem && !shown.length && (
            <div className="grid h-full min-h-40 place-content-center gap-3 p-4 text-center">
              <p className="text-sm font-semibold">
                {isFiltered
                  ? "Nenhum registro com esses filtros."
                  : `Nada registrado em ${single ? longDay(day).toLowerCase() : "todo o período"}.`}
              </p>
              {isFiltered && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mx-auto h-10 rounded-xl bg-muted px-4 text-[13px] font-semibold"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          )}
        </div>

        <section aria-label="Detalhes do registro" className="nv-hist-detail">
          {selected ? (
            <>
              <EntryCover
                key={selected.id}
                entry={selected}
                onBack={() => setShowMobileDetail(false)}
              />
              <div className="nv-hist-info">
                <EntryFacts
                  entry={selected}
                  day={items.filter(
                    (item) => acreDay(item.occurredAt) === acreDay(selected.occurredAt),
                  )}
                  onPick={(entry) => pick(entry)}
                />
                {editingWater && editableWater && (
                  <form
                    onSubmit={(event) => void saveWaterCorrection(event)}
                    className="nv-fade-in grid gap-3 rounded-xl bg-muted/60 p-3"
                  >
                    <label className="grid gap-2 text-[13px] font-semibold">
                      <span className="flex items-center justify-between">
                        Quantidade correta
                        <span className="flex items-center gap-1.5">
                          <input
                            autoComplete="off"
                            type="number"
                            min={10}
                            max={1500}
                            step={1}
                            required
                            autoFocus
                            aria-label="Quantidade em ml"
                            value={editAmount}
                            onChange={(event) => setEditAmount(event.target.value)}
                            className="h-10 w-24 !rounded-xl border border-border bg-card px-3 text-right text-sm font-bold tabular-nums"
                          />
                          ml
                        </span>
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={1500}
                        step={10}
                        aria-label="Ajustar quantidade"
                        value={Number(editAmount) || 10}
                        onChange={(event) => setEditAmount(event.target.value)}
                        className="w-full accent-[var(--primary)]"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={editSaving}
                        onClick={() => {
                          setEditingWater(false);
                          setEditError("");
                        }}
                        className="h-10 rounded-xl px-4 text-[13px] font-semibold hover:bg-muted"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={editSaving}
                        className="h-10 rounded-xl bg-primary px-4 text-[13px] font-bold text-primary-foreground disabled:opacity-60"
                      >
                        {editSaving ? "Salvando…" : "Salvar"}
                      </button>
                    </div>
                  </form>
                )}
                {editError && (
                  <p role="alert" className="text-[13px] text-destructive">
                    {editError}
                  </p>
                )}
                {editNotice && !editingWater && (
                  <p role="status" className="text-[13px] font-semibold text-primary">
                    {editNotice}
                  </p>
                )}
              </div>
              <div className="nv-hist-actions">
                <button
                  type="button"
                  aria-label="Registro anterior da lista"
                  disabled={at <= 0}
                  onClick={() => stepBy(-1)}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <span className="whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
                  {at + 1} de {filtered.length}
                </span>
                <button
                  type="button"
                  aria-label="Próximo registro da lista"
                  disabled={at >= shown.length - 1}
                  onClick={() => stepBy(1)}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
                {editableRecord && (
                  <span className="ml-auto flex gap-2">
                    <button
                      type="button"
                      disabled={editSaving}
                      onClick={() => void deleteRecord()}
                      aria-label="Excluir registro"
                      title="Excluir registro"
                      className="text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={editSaving || editingWater}
                      onClick={() => void startEdit()}
                      className="!w-auto gap-1.5 whitespace-nowrap !border-transparent !bg-primary !px-4 !text-primary-foreground"
                    >
                      <Pencil size={16} aria-hidden="true" />
                      <span>Editar</span>
                    </button>
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="m-auto p-6 text-center text-sm text-muted-foreground">
              Escolha um dia com registros no calendário acima.
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
