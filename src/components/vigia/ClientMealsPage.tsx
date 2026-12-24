/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Search, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { careReminderState, reminderClock, type ReminderTask } from "@/lib/care-reminders";
import { clientSectionHashes } from "@/lib/client-pages";
import { mergeItems } from "@/lib/day-plate";
import { usePlatformStart } from "@/lib/platform-start";
import { AreaMonthReport } from "./AreaMonthReport";
import { ClientQuickIntake } from "./ClientQuickIntake";
import { useDailyNutrition } from "./DailyNutritionPanel";
import { DayDetailDialog } from "./DayDetailDialog";
import { DayLookup } from "./DayLookup";
import { FoodPhoto } from "./FoodPhoto";
import { MealsToday } from "./MealsToday";
import { NutritionBoard } from "./NutritionBoard";
import { PillTabs } from "./PillTabs";
import { PlateHero } from "./PlateHero";
import { Pane } from "./WindowDeck";

type PatientCare = ReminderTask & { patient_id: string };

type Props = {
  patientId: string;
  ownerId: string;
  meals: PatientCare[];
  resolved?: Record<string, string>;
  revision: number;
  now?: number;
  onView: (task: PatientCare) => void;
  onConfirm: (task: PatientCare) => void;
  onDelete: (task: PatientCare) => void;
  onRecorded: () => void;
};

type MealDetail = { task_id: string; description: string; recorded_at: string | null };
export function ClientMealsPage({
  patientId,
  ownerId,
  meals,
  resolved = {},
  revision,
  now = Date.now(),
  onView,
  onConfirm,
  onDelete,
  onRecorded,
}: Props) {
  const nutrition = useDailyNutrition(patientId, ownerId, revision);
  const platformStart = usePlatformStart(patientId, ownerId);
  const [lookupDay, setLookupDay] = useState<string | null>(null);
  const [intakeSignal, setIntakeSignal] = useState(0);
  const [details, setDetails] = useState<MealDetail[]>([]);
  const [detailsError, setDetailsError] = useState(false);
  const [filter, setFilter] = useState<"todos" | "confirmados" | "pendentes">("todos");
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!patientId || !ownerId) return;
    let active = true;
    void (async () => {
      const result = await (supabase as any)
        .from("care_meal_details")
        .select("task_id,description,recorded_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .limit(120);
      if (active) {
        setDetails(result.error ? [] : (result.data ?? []));
        setDetailsError(Boolean(result.error));
      }
    })();
    return () => {
      active = false;
    };
  }, [patientId, ownerId, revision]);
  const byTask = useMemo(() => new Map(details.map((m) => [m.task_id, m])), [details]);
  const filtered = useMemo(
    () =>
      meals
        .filter((meal) => {
          if (filter === "confirmados" && !meal.completed_at) return false;
          if (filter === "pendentes" && meal.completed_at) return false;
          const mealDetail = byTask.get(meal.id);
          const haystack = (meal.title + " " + (mealDetail?.description ?? "")).toLocaleLowerCase(
            "pt-BR",
          );
          return !query.trim() || haystack.includes(query.trim().toLocaleLowerCase("pt-BR"));
        })
        .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at)),
    [meals, byTask, filter, query],
  );
  const register = () => setIntakeSignal((v) => v + 1);

  return (
    <div className="care-page-meals flex min-w-0 flex-col gap-5 pb-2">
      <Pane tab="Hoje">
        <PlateHero
          data={nutrition}
          actions={
            <ClientQuickIntake
              patientId={patientId}
              mode="food"
              openSignal={intakeSignal}
              onRecorded={onRecorded}
            />
          }
        />
        <MealsToday data={nutrition} onRegister={register} />
        <div className="flex flex-wrap items-stretch gap-3">
          <Link
            to="/cliente"
            hash={clientSectionHashes.cardapios}
            className="group flex min-w-0 flex-1 basis-72 items-center gap-3 rounded-2xl border border-border bg-card p-2 pr-4 transition-colors hover:border-foreground/25"
          >
            <FoodPhoto name="Salada" className="size-14" />
            <span className="min-w-0 flex-1">
              <strong className="block text-sm">Dietas e cardápios para o seu objetivo</strong>
              <span className="block text-[13px] text-muted-foreground">
                Emagrecimento, gastrite, diabetes, massa magra e mais
              </span>
            </span>
            <ChevronRight
              size={18}
              aria-hidden="true"
              className="shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
            />
          </Link>
          <div className="grid min-w-0 flex-1 basis-72 [&>label]:h-full [&>label]:!rounded-2xl [&>label]:px-4">
            <DayLookup
              min={platformStart}
              onPick={setLookupDay}
              label="Ver refeições de outro dia"
            />
          </div>
        </div>
      </Pane>
      <DayDetailDialog
        patientId={patientId}
        ownerId={ownerId}
        day={lookupDay}
        minDay={platformStart}
        onClose={() => setLookupDay(null)}
      />
      <Pane tab="Nutrição">
        <NutritionBoard
          data={nutrition}
          patientId={patientId}
          ownerId={ownerId}
          revision={revision}
        />
      </Pane>
      {/* Refeições programadas pela equipe: a aba só aparece quando existem. */}
      <Pane tab="Programadas">
        {meals.length > 0 && (
          <section aria-label="Refeições programadas" className="grid min-w-0 gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PillTabs
                value={filter}
                onChange={setFilter}
                label="Situação"
                className="[&_button]:!h-9 [&_button]:!text-[13px]"
                options={[
                  { value: "todos", label: "Todas" },
                  { value: "confirmados", label: "Confirmadas" },
                  { value: "pendentes", label: "Pendentes" },
                ]}
              />
              <label className="relative block min-w-0 flex-1 basis-52 sm:max-w-72">
                <Search
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  autoComplete="off"
                  type="search"
                  aria-label="Buscar refeição ou alimento"
                  className="h-10 w-full !rounded-xl border border-border bg-card !pl-9 pr-3 text-sm text-foreground"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar alimento ou refeição"
                />
              </label>
            </div>
            {detailsError && (
              <p role="status" className="rounded-xl bg-amber-500/10 px-3 py-2 text-[13px]">
                A agenda foi carregada, mas as descrições das refeições não estão disponíveis no
                momento.
              </p>
            )}
            {filtered.length ? (
              <ul className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {filtered.map((meal) => (
                  <PlannedMeal
                    key={meal.id}
                    meal={meal}
                    description={byTask.get(meal.id)?.description ?? ""}
                    response={resolved[meal.id]}
                    now={now}
                    onView={onView}
                    onConfirm={onConfirm}
                    onDelete={onDelete}
                  />
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Nenhuma refeição com esse filtro.
              </p>
            )}
          </section>
        )}
      </Pane>
      <Pane tab="Mês">
        <AreaMonthReport patientId={patientId} ownerId={ownerId} area="alimentacao" flat />
        <TopFoods patientId={patientId} ownerId={ownerId} revision={revision} />
      </Pane>
    </div>
  );
}

/** Refeição marcada pela equipe: horário, situação e o que foi comido. */
function PlannedMeal({
  meal,
  description,
  response,
  now,
  onView,
  onConfirm,
  onDelete,
}: {
  meal: PatientCare;
  description: string;
  response?: string;
  now: number;
} & Pick<Props, "onView" | "onConfirm" | "onDelete">) {
  const status = careReminderState(meal, now);
  const done = Boolean(meal.completed_at);
  const situation = done
    ? `Confirmada às ${reminderClock(meal.completed_at!)}`
    : response === "cancelado"
      ? "Cancelada"
      : response === "nao_cumprido"
        ? "Não comi"
        : status === "unconfirmed"
          ? "Sem confirmação no prazo"
          : status === "due"
            ? "Pode registrar agora"
            : "Aguardando horário";
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-3">
      <div className="flex min-w-0 gap-3">
        <FoodPhoto name={description || meal.title} className="size-16" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold tabular-nums text-muted-foreground">
            {reminderClock(meal.scheduled_at)}
          </p>
          <h3 className="text-sm font-bold leading-snug">{meal.title}</h3>
          <p className="mt-0.5 line-clamp-2 text-[13px] text-muted-foreground">
            {description || (done ? "Descrição não informada." : "Ainda sem registro.")}
          </p>
        </div>
      </div>
      <p className="flex items-center gap-2 text-[13px] font-medium">
        <i
          className={`size-2 rounded-full ${done ? "bg-emerald-500" : response ? "bg-foreground/40" : status === "waiting" ? "bg-sky-500" : "bg-amber-500"}`}
        />
        {situation}
      </p>
      <div className="mt-auto flex gap-2">
        {!done && !response && status !== "waiting" && (
          <button
            type="button"
            onClick={() => onConfirm(meal)}
            className="h-10 flex-1 rounded-xl bg-primary px-3 text-[13px] font-bold text-primary-foreground hover:brightness-110"
          >
            Registrar
          </button>
        )}
        <button
          type="button"
          onClick={() => onView(meal)}
          className="h-10 flex-1 rounded-xl border border-border px-3 text-[13px] font-bold hover:bg-muted"
        >
          Ver detalhes
        </button>
        <button
          type="button"
          onClick={() => onDelete(meal)}
          title="Excluir com confirmação e registro de auditoria"
          aria-label={`Excluir ${meal.title}`}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-destructive hover:bg-destructive/10"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </li>
  );
}

/** Os alimentos mais repetidos dos últimos 30 dias. */
function TopFoods(props: { patientId: string; ownerId: string; revision: number }) {
  const data = useDailyNutrition(props.patientId, props.ownerId, props.revision, 30);
  const [by, setBy] = useState<"times" | "kcal">("times");
  const top = useMemo(() => {
    const value = (i: ReturnType<typeof mergeItems>[number]) =>
      by === "times" ? i.times : i.n.kcal;
    return mergeItems(data.entries)
      .sort((a, b) => value(b) - value(a))
      .slice(0, 12);
  }, [data.entries, by]);
  if (!data.loaded || !top.length) return null;
  return (
    <section aria-label="O que mais apareceu no prato" className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold">O que mais apareceu no prato</h3>
          <p className="text-[13px] text-muted-foreground">Últimos 30 dias</p>
        </div>
        <PillTabs
          value={by}
          onChange={setBy}
          label="Ordenar por"
          options={[
            { value: "times", label: "Mais vezes" },
            { value: "kcal", label: "Mais calorias" },
          ]}
        />
      </div>
      <ol className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {top.map((f) => (
          <li key={f.key} className="min-w-0">
            <FoodPhoto name={f.name} className="aspect-square !h-auto !w-full !rounded-2xl" />
            <p className="mt-1.5 truncate text-[13px] font-semibold">{f.name}</p>
            <p className="text-xs tabular-nums text-muted-foreground">
              {by === "times"
                ? `${f.times} ${f.times === 1 ? "vez" : "vezes"}`
                : `${Math.round(f.n.kcal).toLocaleString("pt-BR")} kcal`}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
