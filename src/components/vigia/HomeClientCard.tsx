import { AreaPulse } from "./AreaPulse";
import { NO_PULSE } from "./area-metrics";
import { WidgetBoard } from "./WidgetBoard";
import { useWidgets } from "./widgets";
import { waterGoal } from "@/lib/care-now";
import { CARE_CHANGED_EVENT, watchCareWrites } from "@/lib/care-sync";
import { Pane, WindowDeck } from "./WindowDeck";
import { SmartMetricsDashboard } from "@/components/vigia/SmartMetricsDashboard";
import { DayTimeline } from "./OverviewCommandCenter";
import { OverviewInsights } from "./OverviewInsights";
import { BodyNowPanel } from "./BodyNowPanel";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Droplets,
  History,
  LayoutDashboard,
  LockKeyhole,
  Pill,
  Sparkles,
  Target,
  UtensilsCrossed,
  BookOpen,
  UserRound,
  AlertTriangle,
  Trash2,
  X,
  Activity,
  Clock3,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PatientActivityHistory } from "./PatientActivityHistory";
import { ClientHydrationTab } from "./ClientHydrationTab";
import { ClientMobileNav } from "./ClientMobileNav";
import { SectionInsights, isInsightSection } from "./SectionInsights";
import { ClientSleepPage } from "./ClientSleepPage";
import { ClientUrinationPage } from "./ClientUrinationPage";
import { ClientHealthHub } from "./ClientHealthHub";
import { ClientLactosePage } from "./ClientLactosePage";
import { ClientAlcoholPage } from "./ClientAlcoholPage";
import { ClientSymptomsPage } from "./ClientSymptomsPage";
import { ClientCaffeinePage } from "./ClientCaffeinePage";
import { ClientHeartRate } from "./ClientHeartRate";
import { ClientBodyMeasures } from "./ClientBodyMeasures";
import { ClientDayPlanner } from "./ClientDayPlanner";
import { ClientMealsPage } from "./ClientMealsPage";
import { ClientDietGuide } from "./ClientDietGuide";
import { ClientNutritionStudio } from "./ClientNutritionStudio";
import { ClientActivityPage } from "./ClientActivityPage";
import {
  clientSectionFromHash,
  clientSectionHashes,
  clientSectionLabels,
  type ClientSection,
} from "@/lib/client-pages";
import { ClientBeverageTracker } from "./ClientBeverageTracker";
import { ClientQuickIntake } from "./ClientQuickIntake";
import { ClientSectionHeader } from "./ClientSectionHeader";
import { AnimatedLock } from "./AnimatedLock";
import { QuickRegisterFab } from "./QuickRegisterFab";
import { CareTaskRecordModal } from "./CareTaskRecordModal";
import { CareReminderBeacon } from "./CareReminderBeacon";
import { CareRecentHistory } from "./CareRecentHistory";
import { ClientHealthProfile } from "./ClientHealthProfile";
import { ClientOverviewIndicators } from "./ClientOverviewIndicators";
import { TodayGoalsCard } from "./TodayGoalsCard";
import { Retractable, RetractAllBar } from "./Retractable";
import { BodyLivePanels } from "./ExcessPanel";
import { NutritionGuardWatcher } from "./NutritionGuard";
import { GoalFxProvider } from "./GoalFx";
import { acreDateKey } from "@/lib/acre-time";
import { WeatherKeeper, dayTempStats, feel, useHourlyTemps } from "@/lib/weather";
import { CaffeineProfileKeeper } from "./useHealthLimits";
import { GoalWatcher } from "./GoalWatcher";
import { EvolutionHub } from "./EvolutionHub";
import { ClientWeightPage } from "./ClientWeightPage";
import { ClientMedicationManager } from "./ClientMedicationManager";
import { CareTimer, toneForCategory } from "./CareTimer";
import { ClientSupplementCenter } from "./ClientSupplementCenter";
import { clientSectionOrder, clientSectionTheme } from "@/lib/client-section-theme";
import { HydrationPeriodHistory } from "./HydrationPeriodHistory";
import {
  canConfirmCare,
  careScheduleBlockMessage,
  getCareScheduleState,
} from "@/lib/care-schedule";
import { patientDateSummary } from "@/lib/patient-date-profile";
import { ClientOnboardingGate, ProfileRequired } from "./ClientOnboarding";
import { ExportPlanButton } from "./ExportPlanButton";

type Client = {
  id: string;
  owner_id: string;
  full_name: string;
  birth_date: string | null;
  status: string;
  care_goal: string | null;
  height_cm: number | null;
  weight_kg: number | null;
};
type OverviewHealthProfile = {
  sex?: string | null;
  age: number | null;
  activityMinutes: number;
  weightKg: number | null;
  objective: string | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  kcal: number | null;
};
type Task = {
  id: string;
  patient_id: string;
  title: string;
  category: string;
  scheduled_at: string;
  completed_at: string | null;
};
const db = supabase as unknown as { from: (table: string) => any; auth: typeof supabase.auth };
const tz = "America/Rio_Branco";
const dayInAcre = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
const dateInAcre = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    weekday: "long",
    day: "2-digit",
    month: "long",
  }).format(d);
const timeInAcre = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(
    new Date(iso),
  );
function LiveCareCountdown({ scheduledAt }: { scheduledAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const id = window.setInterval(update, 1000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", update);
    };
  }, []);
  const ms = Math.max(0, Date.parse(scheduledAt) - now);
  const seconds = Math.ceil(ms / 1000);
  const display = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
  return (
    <span
      className="mt-1 block text-[11px] font-semibold text-primary"
      aria-label="Tempo restante para o próximo cuidado"
    >
      {seconds ? "Faltam " + display : "Horário previsto já chegou"}
    </span>
  );
}

const categoryInfo: Record<string, { label: string; icon: typeof Pill }> = {
  medicacao: { label: "Medicação", icon: Pill },
  hidratacao: { label: "Hidratação", icon: Droplets },
  refeicao: { label: "Refeição", icon: UtensilsCrossed },
};

export function HomeClientCard({ patientName }: { patientName?: string } = {}) {
  const [owner, setOwner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<Client | null>(null);
  const widgets = useWidgets(client?.id);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [resolvedStates, setResolvedStates] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [confirmationResult, setConfirmationResult] = useState<{
    success: boolean;
    title: string;
    detail: string;
  } | null>(null);
  const [locked, setLocked] = useState(false);
  const [pending, setPending] = useState<Task | null>(null);
  const [mealToDelete, setMealToDelete] = useState<Task | null>(null);
  const [amount, setAmount] = useState("200");
  const [mealDescription, setMealDescription] = useState("");
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const activeTab = clientSectionFromHash(
    useRouterState({ select: (state) => state.location.hash }),
  );
  const openSection = (section: ClientSection) => {
    void navigate({ to: "/cliente", hash: clientSectionHashes[section] });
  };
  const [tick, setTick] = useState(0);
  // Todo registro gravado em qualquer área atualiza metas, gráficos e resumos; ao voltar para o
  // app depois de um tempo, os dados de outro aparelho também entram.
  useEffect(() => {
    const stop = watchCareWrites();
    const refresh = () => setTick((value) => value + 1);
    let left = 0;
    const back = () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > 60_000) refresh();
    };
    window.addEventListener(CARE_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", back);
    return () => {
      stop();
      window.removeEventListener(CARE_CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);
  const [clock, setClock] = useState<Date | null>(null);
  const [hydrationGoal, setHydrationGoal] = useState<{
    consumed_ml?: number;
    target_ml?: number;
    status?: string;
  } | null>(null);
  const [mealRecordCount, setMealRecordCount] = useState<number | null>(null);
  const [mealRecordsLoading, setMealRecordsLoading] = useState(true);
  const [onboardingSignal, setOnboardingSignal] = useState(0);
  const [profileLocked, setProfileLocked] = useState(false);
  const [healthProfile, setHealthProfile] = useState<OverviewHealthProfile>({
    age: null,
    activityMinutes: 0,
    weightKg: null,
    objective: null,
    protein: null,
    carbs: null,
    fat: null,
    kcal: null,
  });
  const [activityCount, setActivityCount] = useState<number | null>(null);
  const [historyCategory, setHistoryCategory] = useState<
    "todos" | "hidratacao" | "refeicao" | "medicacao"
  >("todos");
  const [showHealthProfile, setShowHealthProfile] = useState(false);
  useEffect(() => {
    const open = () => setOnboardingSignal((v) => v + 1);
    window.addEventListener("nv-open-profile", open);
    return () => window.removeEventListener("nv-open-profile", open);
  }, []);
  const mealRecordDay = dayInAcre(clock ?? new Date());
  const birthSummary = client?.birth_date
    ? patientDateSummary(client.birth_date, clock ?? new Date())
    : null;
  useEffect(() => {
    const update = () => setClock(new Date());
    update();
    const timer = window.setInterval(update, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => setTick((t) => t + 1), 60000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    const loadAuth = async () => {
      const { data } = await db.auth.getUser();
      if (!active) return;
      setOwner(data.user?.id ?? null);
      setLoading(false);
    };
    void loadAuth();
    const { data: listener } = db.auth.onAuthStateChange(() => {
      if (active) void loadAuth();
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const hasClientRef = useRef(false);
  hasClientRef.current = Boolean(client);
  useEffect(() => {
    if (!owner) {
      setClient(null);
      setTasks([]);
      return;
    }
    let active = true;
    const load = async () => {
      const grants = await db
        .from("care_patient_access")
        .select("patient_id")
        .eq("user_id", owner)
        .limit(1);
      if (grants.error) {
        // Falha passageira numa atualização automática não deve cobrir a tela:
        // o aviso só aparece quando o painel ainda não conseguiu carregar nada.
        if (active && !hasClientRef.current)
          setNotice("Não foi possível verificar o vínculo de acesso.");
        return;
      }
      const assignedId = grants.data?.[0]?.patient_id;
      const res = assignedId
        ? await db
            .from("care_patients")
            .select("id,owner_id,full_name,birth_date,status,care_goal,height_cm,weight_kg")
            .eq("id", assignedId)
            .limit(1)
        : await db
            .from("care_patients")
            .select("id,owner_id,full_name,birth_date,status,care_goal,height_cm,weight_kg")
            .eq("owner_id", owner)
            .order("created_at", { ascending: true })
            .limit(1);
      if (!active) return;
      if (res.error) {
        setNotice("Não foi possível consultar o prontuário.");
        return;
      }
      const first = (res.data ?? [])[0] as Client | undefined;
      setClient(first ?? null);
      if (!first) {
        setTasks([]);
        setResolvedStates({});
        return;
      }
      const date = dayInAcre(new Date());
      const from = new Date(date + "T00:00:00-05:00").toISOString();
      const until = new Date(new Date(from).getTime() + 86400000).toISOString();
      const rows = await db
        .from("care_daily_checklist")
        .select("id,patient_id,title,category,scheduled_at,completed_at")
        .eq("owner_id", first.owner_id)
        .eq("patient_id", first.id)
        .gte("scheduled_at", from)
        .lt("scheduled_at", until)
        .in("category", ["medicacao", "hidratacao", "refeicao", "outro"])
        .order("scheduled_at", { ascending: true })
        .limit(120);
      if (!active) return;
      if (rows.error) {
        setNotice("Não foi possível carregar a agenda de hoje.");
        return;
      }
      const eligible = (rows.data ?? []).filter(
        (task: Task) =>
          task.category !== "outro" ||
          /suplement|vitamin|creatina|whey|ômega|omega|minerais|magnésio|magnesio/i.test(
            task.title,
          ),
      );
      const ids = eligible.map((task: Task) => task.id);
      const [decisions, waterAnswers] = ids.length
        ? await Promise.all([
            db
              .from("care_task_resolutions")
              .select("task_id,status")
              .eq("patient_id", first.id)
              .eq("owner_id", first.owner_id)
              .in("task_id", ids)
              .limit(120),
            db
              .from("care_hydration_responses")
              .select("task_id,response")
              .eq("patient_id", first.id)
              .eq("owner_id", first.owner_id)
              .in("task_id", ids)
              .eq("response", "not_drunk")
              .limit(120),
          ])
        : [
            { data: [], error: null },
            { data: [], error: null },
          ];
      if (!active) return;
      if (decisions.error || waterAnswers.error) {
        setNotice(
          "Não foi possível verificar todas as respostas. Consulte o prontuário antes de confirmar.",
        );
      }
      const resolutionMap: Record<string, string> = {};
      for (const record of decisions.data ?? []) resolutionMap[record.task_id] = record.status;
      for (const record of waterAnswers.data ?? []) resolutionMap[record.task_id] = "nao_bebi";
      setResolvedStates(resolutionMap);
      setTasks(eligible);
    };
    void load();
    return () => {
      active = false;
    };
  }, [owner, tick]);

  useEffect(() => {
    if (!client?.id) {
      setHydrationGoal(null);
      return;
    }
    let active = true;
    void (supabase as any).rpc("care_sync_hydration_goal", { p_patient_id: client.id }).then(
      (result: any) => {
        if (active) setHydrationGoal(result.error ? null : (result.data ?? null));
      },
      () => {
        if (active) setHydrationGoal(null);
      },
    );
    return () => {
      active = false;
    };
  }, [client?.id, client?.owner_id, tick]);

  // Metas e perfil são somente leitura nesta visão geral; a edição continua no modal Meu perfil.
  useEffect(() => {
    if (!client?.id || !client?.owner_id) {
      setHealthProfile({
        age: null,
        activityMinutes: 0,
        weightKg: null,
        objective: null,
        protein: null,
        carbs: null,
        fat: null,
        kcal: null,
      });
      return;
    }
    let active = true;
    void Promise.all([
      db
        .from("care_hydration_profiles")
        .select("age,activity_minutes,weight_kg,sex")
        .eq("patient_id", client.id)
        .eq("owner_id", client.owner_id)
        .maybeSingle(),
      db
        .from("care_nutrition_preferences")
        .select("weight_kg,objective,target_protein_g,target_carbs_g,target_fat_g,target_kcal")
        .eq("patient_id", client.id)
        .eq("owner_id", client.owner_id)
        .maybeSingle(),
    ])
      .then(([hydration, nutrition]) => {
        if (!active) return;
        const num = (value: unknown): number | null => {
          if (value === null || value === undefined || value === "") return null;
          const parsed = Number(value);
          return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
        };
        setHealthProfile({
          sex: typeof hydration.data?.sex === "string" ? hydration.data.sex : null,
          age: num(hydration.data?.age),
          activityMinutes: num(hydration.data?.activity_minutes) ?? 0,
          weightKg:
            num(nutrition.data?.weight_kg) ??
            num(hydration.data?.weight_kg) ??
            num(client.weight_kg),
          objective:
            typeof nutrition.data?.objective === "string"
              ? nutrition.data.objective
              : client.care_goal,
          protein: num(nutrition.data?.target_protein_g),
          carbs: num(nutrition.data?.target_carbs_g),
          fat: num(nutrition.data?.target_fat_g),
          kcal: num(nutrition.data?.target_kcal),
        });
      })
      .catch(() => {
        if (active)
          setHealthProfile({
            age: null,
            activityMinutes: 0,
            weightKg: client.weight_kg,
            objective: client.care_goal,
            protein: null,
            carbs: null,
            fat: null,
            kcal: null,
          });
      });
    return () => {
      active = false;
    };
  }, [client?.id, client?.owner_id, client?.weight_kg, client?.care_goal, tick]);

  // A atividade só aparece quando existe um evento real lançado no prontuário.
  useEffect(() => {
    if (!client?.id || !client?.owner_id) {
      setActivityCount(null);
      return;
    }
    let active = true;
    const from = new Date(mealRecordDay + "T00:00:00-05:00").toISOString();
    const until = new Date(new Date(from).getTime() + 86400000).toISOString();
    void db
      .from("care_activity_log")
      .select("id")
      .eq("patient_id", client.id)
      .eq("owner_id", client.owner_id)
      .eq("category", "atividade")
      .in("event_type", ["confirmed", "logged"])
      .gte("recorded_at", from)
      .lt("recorded_at", until)
      .limit(200)
      .then((result: any) => {
        if (active) setActivityCount(result.error ? null : (result.data ?? []).length);
      })
      .catch(() => {
        if (active) setActivityCount(null);
      });
    return () => {
      active = false;
    };
  }, [client?.id, client?.owner_id, mealRecordDay, tick]);

  // Conta registros alimentares reais do prontuário, sem confundir com a agenda.
  // Confirmações programadas e lançamentos avulsos vêm do mesmo histórico auditável.
  useEffect(() => {
    if (!client?.id || !client?.owner_id) {
      setMealRecordCount(0);
      setMealRecordsLoading(false);
      return;
    }
    let active = true;
    const from = new Date(mealRecordDay + "T00:00:00-05:00").toISOString();
    const until = new Date(new Date(from).getTime() + 86400000).toISOString();
    void (async () => {
      const [result, foodRows, mealRows] = await Promise.all([
        (supabase as any)
          .from("care_activity_log")
          .select("id,task_id,event_type,source,details")
          .eq("patient_id", client.id)
          .eq("owner_id", client.owner_id)
          .eq("category", "refeicao")
          .in("event_type", ["confirmed", "logged"])
          .gte("happened_at", from)
          .lt("happened_at", until)
          .limit(200),
        (supabase as any)
          .from("care_food_consumptions")
          .select("id,request_id,meal_group_id")
          .eq("patient_id", client.id)
          .eq("owner_id", client.owner_id)
          .gte("recorded_at", from)
          .lt("recorded_at", until)
          .limit(500),
        (supabase as any)
          .from("care_nutrition_meal_logs")
          .select("id,request_id")
          .eq("patient_id", client.id)
          .eq("owner_id", client.owner_id)
          .gte("recorded_at", from)
          .lt("recorded_at", until)
          .limit(500),
      ]);
      if (!active) return;
      if (result.error || foodRows.error || mealRows.error) {
        setMealRecordCount(null);
        setMealRecordsLoading(false);
        return;
      }
      const uniqueRecords = new Set<string>();
      const foodRequests = new Set(
        (foodRows.data ?? []).map((row: any) => row.request_id).filter(Boolean),
      );
      for (const row of foodRows.data ?? []) {
        const groupId = typeof row.meal_group_id === "string" ? row.meal_group_id : null;
        const requestId = typeof row.request_id === "string" ? row.request_id : null;
        uniqueRecords.add(
          groupId ? "group:" + groupId : requestId ? "request:" + requestId : "food:" + row.id,
        );
      }
      for (const row of mealRows.data ?? []) {
        if (row.request_id && foodRequests.has(row.request_id)) continue;
        uniqueRecords.add(row.request_id ? "request:" + row.request_id : "nutrition:" + row.id);
      }
      for (const row of result.data ?? []) {
        const details =
          row.details && typeof row.details === "object"
            ? (row.details as Record<string, unknown>)
            : {};
        if (row.event_type === "confirmed") {
          uniqueRecords.add(row.task_id ? "task:" + row.task_id : "log:" + row.id);
        } else if (
          row.event_type === "logged" &&
          row.source === "client_unscheduled_intake" &&
          details.superseded !== true
        ) {
          const linkedTask =
            typeof details.linked_task_id === "string" ? details.linked_task_id : null;
          uniqueRecords.add(linkedTask ? "task:" + linkedTask : "log:" + row.id);
        }
      }
      setMealRecordCount(uniqueRecords.size);
      setMealRecordsLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [client?.id, client?.owner_id, tick, mealRecordDay]);

  const completed = tasks.filter((t) => Boolean(t.completed_at)).length;
  const nextCare =
    tasks.find(
      (t) =>
        !t.completed_at &&
        !resolvedStates[t.id] &&
        Date.parse(t.scheduled_at) >= (clock?.getTime() ?? Date.now()),
    ) ??
    tasks.find(
      (t) =>
        !t.completed_at &&
        !resolvedStates[t.id] &&
        getCareScheduleState(t, clock?.getTime() ?? Date.now()) === "available",
    );
  const meals = tasks.filter((t) => t.category === "refeicao");
  const mealGuide: Record<string, string> = {
    "Café da manhã": "Aveia cozida em água ou leite sem lactose, se tolerado, com banana madura.",
    "Lanche da manhã": "Mamão ou banana madura; ajuste à sua tolerância.",
    Almoço: "Arroz, frango cozido ou grelhado sem excesso de gordura, batata e legumes cozidos.",
    "Lanche da tarde": "Batata-doce cozida ou fruta tolerada.",
    Jantar: "Sopa suave de legumes e frango desfiado, sem pimenta.",
    Ceia: "Mingau leve de aveia ou banana, conforme tolerância.",
  };

  function showTaskDetails(task: Task) {
    setDetailTask(task);
    setConfirmationResult(null);
  }

  function askConfirm(task: Task) {
    if (!owner || !client) {
      setLocked(true);
      return;
    }
    if (resolvedStates[task.id]) {
      showTaskDetails(task);
      return;
    }
    if (
      !canConfirmCare(task) &&
      !(
        task.category === "medicacao" &&
        !task.completed_at &&
        Date.now() >= Date.parse(task.scheduled_at)
      )
    ) {
      setPending(null);
      setConfirmationResult({
        success: false,
        title: "Confirmação indisponível",
        detail: careScheduleBlockMessage(task),
      });
      return;
    }
    setNotice("");
    setConfirmationResult(null);
    if (task.category === "refeicao") setMealDescription("");
    setPending(task);
  }

  async function confirm() {
    if (!pending || !owner || !client || busy) return;
    if (
      !canConfirmCare(pending) &&
      !(
        pending.category === "medicacao" &&
        !pending.completed_at &&
        Date.now() >= Date.parse(pending.scheduled_at)
      )
    ) {
      setConfirmationResult({
        success: false,
        title: "Confirmação fora do horário",
        detail: careScheduleBlockMessage(pending),
      });
      setPending(null);
      return;
    }
    if (
      pending.category === "hidratacao" &&
      (!Number.isInteger(Number(amount)) || Number(amount) < 10 || Number(amount) > 1500)
    ) {
      setNotice("Informe o volume de água realmente consumido (10 a 1.500 ml).");
      return;
    }
    if (
      pending.category === "refeicao" &&
      (mealDescription.trim().length < 3 || mealDescription.trim().length > 1000)
    ) {
      setNotice("Descreva os alimentos consumidos (3 a 1.000 caracteres).");
      return;
    }
    setBusy(true);
    try {
      const payload = pending.category === "hidratacao" ? Number(amount) : null;
      const result =
        pending.category === "refeicao"
          ? await (supabase as any).rpc("care_confirm_meal", {
              p_task_id: pending.id,
              p_description: mealDescription.trim(),
            })
          : await (supabase as any).rpc("care_confirm_task", {
              p_task_id: pending.id,
              p_water_ml: payload,
            });
      if (result.error) throw result.error;
      if (typeof result.data !== "string" || !Number.isFinite(Date.parse(result.data)))
        throw new Error("Missing server timestamp");
      const verified = await (supabase as any)
        .from("care_daily_checklist")
        .select("id,completed_at")
        .eq("id", pending.id)
        .eq("patient_id", client.id)
        .single();
      if (verified.error || !verified.data?.completed_at)
        throw new Error("Could not verify record");
      setTasks((previous) =>
        previous.map((t) =>
          t.id === pending.id ? { ...t, completed_at: verified.data.completed_at } : t,
        ),
      );
      setTick((value) => value + 1);
      const actual = new Intl.DateTimeFormat("pt-BR", {
        timeZone: tz,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(new Date(verified.data.completed_at));
      setConfirmationResult({
        success: true,
        title:
          pending.category === "medicacao"
            ? "Medicação registrada com sucesso!"
            : pending.category === "refeicao"
              ? "Refeição registrada com sucesso!"
              : "Hidratação registrada com sucesso!",
        detail: `${pending.title} · ${actual} (horário do Acre). ${pending.category === "medicacao" && Date.parse(verified.data.completed_at) >= Date.parse(pending.scheduled_at) + 900000 ? "Tomada atrasada registrada. " : ""}Data e hora reais salvas no prontuário. Próximos horários elegíveis são recalculados automaticamente.`,
      });
      setNotice("");
      setPending(null);
      setMealDescription("");
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "";
      const detail = /Care window not started/i.test(message)
        ? "O horário programado ainda não chegou. Nenhuma confirmação foi salva."
        : /Medication confirmation window expired/i.test(message)
          ? "O servidor ainda bloqueia confirmações atrasadas de medicação. Aplique a atualização mais recente do banco; depois use “Regularizar doses” na área Medicação."
          : /Care window expired|Early meal confirmation disabled/i.test(message)
            ? "O servidor conectado ainda utiliza uma regra antiga. Atualize o aplicativo e verifique se o Supabase correto está configurado."
            : /already completed/i.test(message)
              ? "Este cuidado já foi confirmado. Atualize a agenda."
              : /Water was already marked as not drunk/i.test(message)
                ? "Este horário foi registrado como Não bebi e não pode ser confirmado novamente."
                : /task unavailable|authentication|permission|denied|401|403/i.test(message)
                  ? "Sua sessão não tem acesso a este cuidado. Entre novamente e consulte seu prontuário."
                  : "O registro não pôde ser confirmado. Confira sua conexão e o histórico antes de tentar novamente.";
      setConfirmationResult({ success: false, title: "Não foi possível confirmar", detail });
      setNotice(detail);
      setTick((value) => value + 1);
    } finally {
      setBusy(false);
    }
  }

  async function deleteMeal() {
    if (!mealToDelete || !owner || !client || busy) return;
    setBusy(true);
    setConfirmationResult(null);
    try {
      const result = await (supabase as any).rpc("care_delete_meal", {
        p_task_id: mealToDelete.id,
        p_verified: true,
      });
      if (result.error) throw result.error;
      if (typeof result.data !== "string" || !Number.isFinite(Date.parse(result.data)))
        throw new Error("Invalid deletion timestamp");
      const removed = mealToDelete;
      setTasks((previous) => previous.filter((task) => task.id !== removed.id));
      setMealToDelete(null);
      setTick((value) => value + 1);
      const actual = new Intl.DateTimeFormat("pt-BR", {
        timeZone: tz,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(new Date(result.data));
      setConfirmationResult({
        success: true,
        title: "Refeição excluída com segurança",
        detail: `${removed.title} foi retirada da agenda em ${actual} (Acre). A exclusão permanece registrada no histórico de auditoria.`,
      });
    } catch {
      setConfirmationResult({
        success: false,
        title: "Não foi possível excluir a refeição",
        detail: "Nenhuma exclusão foi confirmada. Confira sua conexão ou suas permissões.",
      });
    } finally {
      setBusy(false);
    }
  }

  const medicineTasks = tasks.filter((task) => task.category === "medicacao");
  const medicineConfirmed = medicineTasks.filter((task) => Boolean(task.completed_at)).length;
  const hydrationTasks = tasks.filter((task) => task.category === "hidratacao");
  const hydrationConfirmed = hydrationTasks.filter((task) => Boolean(task.completed_at)).length;
  const mealConfirmed = tasks.filter(
    (task) => task.category === "refeicao" && Boolean(task.completed_at),
  ).length;
  const hydrationTarget = Number(hydrationGoal?.target_ml) || 0;
  const clientId = client?.id;
  useEffect(() => {
    if (clientId && hydrationGoal)
      waterGoal.set({ patientId: clientId, ml: hydrationTarget || null });
  }, [clientId, hydrationGoal, hydrationTarget]);
  const hydrationConsumed = Number(hydrationGoal?.consumed_ml) || 0;
  const hydrationPercent =
    hydrationTarget > 0
      ? Math.min(100, Math.round((hydrationConsumed / hydrationTarget) * 100))
      : hydrationTasks.length
        ? Math.round((hydrationConfirmed / hydrationTasks.length) * 100)
        : 0;
  const mealTotal = meals.length;
  const mealPercent = mealTotal ? Math.round((mealConfirmed / mealTotal) * 100) : 0;
  const medicinePercent = medicineTasks.length
    ? Math.round((medicineConfirmed / medicineTasks.length) * 100)
    : 0;
  const medicineValue = `${medicineConfirmed}/${medicineTasks.length}`;
  const sections = clientSectionOrder.map((key) => ({
    key,
    label: clientSectionTheme[key].label,
    icon: clientSectionTheme[key].icon,
  }));
  const nowMs = clock?.getTime() ?? Date.now();
  const today = dateInAcre(clock ?? new Date());
  const dayPercent = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
  const card = "rounded-2xl border border-border bg-card shadow-card";
  const companion =
    client && !NO_PULSE.has(activeTab)
      ? () => (
          <AreaPulse
            key={activeTab}
            area={activeTab}
            patientId={client.id}
            ownerId={client.owner_id}
            waterTarget={hydrationTarget || null}
            revision={tick}
          />
        )
      : undefined;
  const widgetProps = {
    patientId: client?.id ?? "",
    ownerId: client?.owner_id ?? "",
    waterTarget: hydrationTarget || null,
    revision: tick,
    layout: widgets.layout,
    change: widgets.change,
    onOpen: (area: ClientSection) => openSection(area),
  };
  const supplement = (task: Task) => task.category === "outro";

  return (
    <GoalFxProvider onOpenHistory={() => openSection("indicadores")}>
      {client && <WeatherKeeper patientId={client.id} ownerId={client.owner_id} />}
      {client && <CaffeineProfileKeeper patientId={client.id} />}
      {owner && client && (
        <GoalWatcher
          patientId={client.id}
          ownerId={client.owner_id}
          waterTarget={hydrationTarget || null}
          revision={tick}
        />
      )}
      {owner && client && (
        <NutritionGuardWatcher
          patientId={client.id}
          ownerId={client.owner_id}
          revision={tick}
          onOpen={() => openSection("alimentacao" as Parameters<typeof openSection>[0])}
        />
      )}
      <section
        aria-label="Painel de acompanhamento individual"
        className="flex min-h-full w-full flex-col gap-3"
      >
        {!loading && owner && <ClientMobileNav active={activeTab} onOpen={openSection} />}
        {loading ? (
          <p role="status" className="grid flex-1 place-items-center text-sm text-muted-foreground">
            Verificando acesso seguro…
          </p>
        ) : !owner ? (
          <div className={card + " mx-auto mt-10 max-w-md p-8 text-center"}>
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
              <LockKeyhole size={22} />
            </span>
            <h1 className="mt-4 text-lg font-bold">Acesso protegido</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Entre com sua conta para consultar seu acompanhamento e confirmar os cuidados
              realizados.
            </p>
            <Link
              to="/entrar"
              className="mt-5 inline-flex h-10 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              Entrar
            </Link>
          </div>
        ) : !client ? (
          <p
            className={
              card + " mx-auto mt-10 max-w-md p-8 text-center text-sm text-muted-foreground"
            }
          >
            Nenhum prontuário vinculado a esta conta. Confira seu acesso com o responsável.
          </p>
        ) : (
          <>
            <ClientSectionHeader
              area={activeTab}
              patientId={client.id}
              ownerId={client.owner_id}
              heightCm={client.height_cm}
              name={patientName || client.full_name}
              profileLocked={profileLocked}
              waterTarget={hydrationTarget || null}
              revision={tick}
              onRecorded={() => setTick((value) => value + 1)}
              onProfile={() => setShowHealthProfile(true)}
              extraTools={<RetractAllBar />}
              title={
                activeTab === "hoje"
                  ? `Olá, ${(patientName || client.full_name).split(" ")[0]}`
                  : clientSectionLabels[activeTab].title
              }
              subtitle={
                <>
                  {activeTab === "hoje"
                    ? tasks.length
                      ? `${today} · ${completed} de ${tasks.length} cuidados concluídos`
                      : today
                    : clientSectionLabels[activeTab].subtitle}
                  {activeTab === "hoje" && <CityWeatherChip />}
                  {birthSummary && activeTab === "hoje" && <BirthChips summary={birthSummary} />}
                </>
              }
            />

            <div className="shrink-0 empty:hidden">
              <CareReminderBeacon
                tasks={tasks}
                patientId={client.id}
                ownerId={client.owner_id}
                refreshKey={tick}
                onOpen={(alertTask) => {
                  const task = tasks.find((t) => t.id === alertTask.id);
                  if (task) showTaskDetails(task);
                }}
                onConfirm={(alertTask) => {
                  const task = tasks.find((t) => t.id === alertTask.id);
                  if (task) askConfirm(task);
                }}
                compact
              />
            </div>

            <ClientOnboardingGate
              patientId={client.id}
              fullName={client.full_name}
              openSignal={onboardingSignal}
              onStatus={setProfileLocked}
              onCompleted={() => {
                setProfileLocked(false);
                setTick((value) => value + 1);
              }}
            />
            {activeTab === "hoje" ? (
              <div
                id="care-client-tab-panel"
                data-client-page="hoje"
                className="flex flex-col gap-3 overscroll-contain lg:pr-0.5"
              >
                <WindowDeck key="hoje" id="hoje" label="Visão geral" companion={companion}>
                  <Pane tab="Painel">
                    <OverviewInsights
                      patientId={client.id}
                      ownerId={client.owner_id}
                      revision={tick}
                      waterGoal={hydrationTarget}
                      ageYears={healthProfile.age}
                      scheduled={{
                        hidratacao: hydrationTasks.length,
                        alimentacao: meals.length,
                        medicacao: medicineTasks.length,
                      }}
                      onOpen={(key) => openSection(key as Parameters<typeof openSection>[0])}
                    />
                    {tasks.length > 0 && (
                      <section
                        aria-label="Próximo cuidado"
                        className="relative shrink-0 lg:order-last nv-dark nv-flip isolate overflow-hidden rounded-2xl border border-white/10 p-4 text-white shadow-card"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold opacity-85">
                          <span>Próximo cuidado</span>
                          <span className="inline-flex items-center gap-1 normal-case tracking-normal">
                            <Clock3 size={12} /> Horário do Acre
                          </span>
                        </div>
                        {nextCare ? (
                          <>
                            <div className="mt-3">
                              <CareTimer
                                target={Date.parse(nextCare.scheduled_at)}
                                title={nextCare.title}
                                subtitle={categoryInfo[nextCare.category]?.label ?? "Suplemento"}
                                tone={toneForCategory(nextCare.category)}
                                dark
                                size="sm"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => askConfirm(nextCare)}
                              className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:brightness-110 sm:w-auto"
                            >
                              <CheckCircle2 size={16} /> Confirmar / registrar
                            </button>
                          </>
                        ) : (
                          <p className="mt-2 text-sm opacity-90">
                            Nenhum cuidado pendente para hoje. Consulte o histórico para conferir os
                            registros.
                          </p>
                        )}
                      </section>
                    )}
                  </Pane>
                  <Pane tab="Widgets">
                    <WidgetBoard {...widgetProps} />
                  </Pane>
                  <Pane tab="Agenda">
                    {tasks.length > 0 && (
                      <DayTimeline
                        tasks={tasks}
                        nowMs={nowMs}
                        onTask={(t) => showTaskDetails(t as Task)}
                      />
                    )}

                    {tasks.length > 0 && (
                      <Retractable
                        id="agenda"
                        eyebrow="Rotina"
                        title="Agenda de hoje"
                        accent="#38bdf8"
                        summary={`${tasks.length} ${tasks.length === 1 ? "cuidado" : "cuidados"} hoje`}
                        className="w-full lg:order-last"
                        action={
                          <button
                            type="button"
                            onClick={() => openSection("agenda")}
                            className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
                          >
                            Ver agenda <ArrowRight size={13} />
                          </button>
                        }
                      >
                        <ul className="-mx-1 px-1">
                          {tasks.map((task) => {
                            const info = supplement(task)
                              ? { label: "Suplemento", icon: Sparkles }
                              : (categoryInfo[task.category] ?? { label: "Cuidado", icon: Clock3 });
                            const Icon = info.icon;
                            const response = resolvedStates[task.id];
                            const done = Boolean(task.completed_at);
                            const state = getCareScheduleState(task, nowMs);
                            const isNext = task.id === nextCare?.id;
                            const status = done
                              ? "Confirmado"
                              : response === "cancelado"
                                ? "Cancelado"
                                : response === "nao_cumprido"
                                  ? "Não realizado"
                                  : response === "nao_bebi"
                                    ? "Não bebi"
                                    : isNext
                                      ? "Próximo"
                                      : state === "waiting"
                                        ? "Programado"
                                        : state === "available"
                                          ? "Registrar"
                                          : "Sem confirmação";
                            const tone = done
                              ? "text-success"
                              : response
                                ? "text-muted-foreground"
                                : isNext || state === "available"
                                  ? "text-primary"
                                  : state === "missed"
                                    ? "text-warning"
                                    : "text-muted-foreground";
                            return (
                              <li key={task.id}>
                                <button
                                  type="button"
                                  onClick={() => showTaskDetails(task)}
                                  aria-label={`${info.label} às ${timeInAcre(task.scheduled_at)}: ${task.title}. ${status}. Abrir detalhes.`}
                                  className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-muted ${isNext ? "bg-accent/60" : ""}`}
                                >
                                  <span className="w-11 shrink-0 text-[13px] font-semibold tabular-nums">
                                    {timeInAcre(task.scheduled_at)}
                                  </span>
                                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                                    <Icon size={15} />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[13px] font-medium">
                                      {task.title}
                                    </span>
                                    <span className="block truncate text-[11px] text-muted-foreground">
                                      {info.label} ·{" "}
                                      <span className={`font-semibold ${tone}`}>{status}</span>
                                    </span>
                                  </span>
                                  {done ? (
                                    <CheckCircle2 size={16} className="shrink-0 text-success" />
                                  ) : (
                                    <ChevronRight
                                      size={15}
                                      className="shrink-0 text-muted-foreground"
                                    />
                                  )}
                                </button>
                              </li>
                            );
                          })}
                          {!tasks.length && (
                            <li className="grid h-full min-h-32 place-items-center rounded-xl bg-muted p-4 text-center text-sm text-muted-foreground">
                              Nenhum cuidado programado para hoje.
                            </li>
                          )}
                        </ul>
                      </Retractable>
                    )}
                  </Pane>
                  <Pane tab="Metas">
                    <Retractable
                      id="consumo"
                      eyebrow="Hoje"
                      title="Consumo em relação às metas"
                      accent="#fb923c"
                      summary="Macros, vitaminas e atenção do dia"
                    >
                      <TodayGoalsCard
                        bare
                        patientId={client.id}
                        ownerId={client.owner_id}
                        revision={tick}
                      />
                    </Retractable>

                    <Retractable
                      id="indicadores"
                      eyebrow="Seus indicadores"
                      title="Saúde e nutrição"
                      accent="#8b5cf6"
                      summary="IMC, água, macros e energia"
                      className="care-wide-indicators shrink-0 lg:order-first lg:col-span-2"
                    >
                      <ClientOverviewIndicators
                        hideHeading
                        heightCm={client.height_cm}
                        weightKg={healthProfile.weightKg ?? client.weight_kg}
                        waterTarget={hydrationTarget || null}
                        protein={healthProfile.protein}
                        carbs={healthProfile.carbs}
                        fat={healthProfile.fat}
                        kcal={healthProfile.kcal}
                        age={healthProfile.age}
                        sex={healthProfile.sex ?? null}
                        objective={healthProfile.objective}
                        activityMinutes={healthProfile.activityMinutes}
                        onCompleteProfile={() => setOnboardingSignal((v) => v + 1)}
                      />
                    </Retractable>
                  </Pane>
                  <Pane tab="Peso e excessos">
                    <BodyLivePanels patientId={client.id} ownerId={client.owner_id} />
                  </Pane>
                  <Pane tab="Corpo agora">
                    <BodyNowPanel patientId={client.id} ownerId={client.owner_id} />
                  </Pane>
                  <Pane tab="Registros">
                    <div className="flex min-h-0 flex-col gap-3">
                      <Retractable
                        id="historico"
                        eyebrow="Registros"
                        title="Histórico recente"
                        accent="#14b8a6"
                        summary="Últimos registros de água, refeições e medicação"
                        className="w-full"
                        action={
                          <button
                            type="button"
                            onClick={() => openSection("historico")}
                            className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
                          >
                            Ver tudo <ArrowRight size={13} />
                          </button>
                        }
                      >
                        <div
                          className="mb-2 flex shrink-0 flex-wrap gap-1"
                          role="group"
                          aria-label="Filtrar histórico recente"
                        >
                          {(
                            [
                              { key: "todos", label: "Todos" },
                              { key: "hidratacao", label: "Água" },
                              { key: "refeicao", label: "Refeições" },
                              { key: "medicacao", label: "Medicação" },
                            ] as const
                          ).map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              aria-pressed={historyCategory === item.key}
                              onClick={() => setHistoryCategory(item.key)}
                              className={`h-7 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${historyCategory === item.key ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                        <div className="nv-scroll max-h-[22rem] min-h-0 overflow-y-auto overscroll-contain pr-1">
                          {historyCategory === "hidratacao" ? (
                            <HydrationPeriodHistory
                              patientId={client.id}
                              ownerId={client.owner_id}
                            />
                          ) : (
                            <CareRecentHistory
                              patientId={client.id}
                              ownerId={client.owner_id}
                              category={historyCategory}
                              compact
                            />
                          )}
                        </div>
                      </Retractable>
                    </div>
                  </Pane>
                  <Pane tab="Panorama">
                    <Retractable
                      id="panorama"
                      eyebrow="Visão geral"
                      title="Panorama das métricas"
                      accent="#6366f1"
                      summary="Todas as áreas reunidas"
                      className="shrink-0"
                    >
                      <EvolutionHub
                        patientId={client.id}
                        ownerId={client.owner_id}
                        waterTarget={hydrationTarget || null}
                        revision={tick}
                        defaultView="mes"
                      />
                    </Retractable>
                  </Pane>
                </WindowDeck>
              </div>
            ) : (
              <section
                id="care-client-tab-panel"
                data-client-page={activeTab}
                data-page={activeTab}
                aria-label={clientSectionLabels[activeTab].title}
                className={card + " min-w-0 p-3 sm:p-4"}
              >
                {profileLocked ? (
                  <ProfileRequired area={clientSectionLabels[activeTab].title.toLowerCase()} />
                ) : (
                  <WindowDeck
                    key={activeTab}
                    id={activeTab}
                    label={clientSectionLabels[activeTab].title}
                    companion={companion}
                  >
                    {activeTab === "agenda" && (
                      <Pane tab="Meu dia">
                        <ClientDayPlanner
                          patientId={client.id}
                          ownerId={client.owner_id}
                          waterTarget={hydrationTarget || null}
                          tasks={tasks}
                          resolved={resolvedStates}
                          now={nowMs}
                          revision={tick}
                          onView={showTaskDetails}
                          onConfirm={askConfirm}
                        />
                      </Pane>
                    )}
                    {activeTab === "hidratacao" && (
                      <>
                        <ClientHydrationTab
                          patientId={client.id}
                          ownerId={client.owner_id}
                          tasks={tasks}
                          revision={tick}
                          onConfirm={askConfirm}
                          onRecorded={() => setTick((value) => value + 1)}
                        />
                        <Pane tab="Chás e bebidas">
                          <ClientBeverageTracker
                            patientId={client.id}
                            ownerId={client.owner_id}
                            revision={tick}
                            onRecorded={() => setTick((value) => value + 1)}
                          />
                        </Pane>
                      </>
                    )}
                    {activeTab === "historico" && (
                      <>
                        <Pane tab="Registros">
                          <PatientActivityHistory
                            patientId={client.id}
                            ownerId={client.owner_id}
                            revision={tick}
                            onRecordChanged={() => setTick((value) => value + 1)}
                          />
                        </Pane>
                        <Pane tab="Métricas">
                          <SmartMetricsDashboard />
                        </Pane>
                      </>
                    )}
                    {activeTab === "alimentacao" && (
                      <ClientMealsPage
                        patientId={client.id}
                        ownerId={client.owner_id}
                        meals={meals}
                        resolved={resolvedStates}
                        revision={tick}
                        now={nowMs}
                        onView={showTaskDetails}
                        onConfirm={askConfirm}
                        onDelete={(meal) => {
                          const item = tasks.find((task) => task.id === meal.id);
                          if (item) {
                            setPending(null);
                            setMealToDelete(item);
                          }
                        }}
                        onRecorded={() => setTick((value) => value + 1)}
                      />
                    )}
                    {activeTab === "guia" && (
                      <ClientDietGuide
                        key={client.id}
                        patientId={client.id}
                        ownerId={client.owner_id}
                        revision={tick}
                        onLogged={() => setTick((v) => v + 1)}
                      />
                    )}
                    {activeTab === "cardapios" && (
                      <ClientNutritionStudio
                        patientId={client.id}
                        ownerId={client.owner_id}
                        onLogged={() => setTick((v) => v + 1)}
                      />
                    )}
                    {activeTab === "medicacao" && (
                      <div className="w-full">
                        <ClientMedicationManager patientId={client.id} ownerId={client.owner_id} />
                      </div>
                    )}
                    {activeTab === "atividade" && (
                      <ClientActivityPage
                        name={patientName || client.full_name}
                        patientId={client.id}
                        ownerId={client.owner_id}
                        revision={tick}
                        onRecorded={() => setTick((value) => value + 1)}
                      />
                    )}
                    {activeTab === "suplementos" && (
                      <ClientSupplementCenter
                        patientId={client.id}
                        ownerId={client.owner_id}
                        tasks={tasks}
                        onConfirm={askConfirm}
                      />
                    )}
                    {activeTab === "sono" && (
                      <ClientSleepPage patientId={client.id} ownerId={client.owner_id} />
                    )}
                    {activeTab === "integrado" && (
                      <ClientHealthHub patientId={client.id} ownerId={client.owner_id} />
                    )}
                    {activeTab === "miccao" && (
                      <ClientUrinationPage patientId={client.id} ownerId={client.owner_id} />
                    )}
                    {activeTab === "cafeina" && (
                      <ClientCaffeinePage patientId={client.id} ownerId={client.owner_id} />
                    )}
                    {activeTab === "lactose" && (
                      <ClientLactosePage patientId={client.id} ownerId={client.owner_id} />
                    )}
                    {activeTab === "alcool" && (
                      <ClientAlcoholPage patientId={client.id} ownerId={client.owner_id} />
                    )}
                    {activeTab === "sintomas" && (
                      <ClientSymptomsPage patientId={client.id} ownerId={client.owner_id} />
                    )}
                    {activeTab === "peso" && (
                      <ClientWeightPage
                        patientId={client.id}
                        ownerId={client.owner_id}
                        heightCm={client.height_cm}
                        currentWeight={healthProfile.weightKg ?? client.weight_kg}
                        ageYears={healthProfile.age}
                        onRecorded={() => setTick((value) => value + 1)}
                      />
                    )}
                    {activeTab === "batimentos" && (
                      <ClientHeartRate
                        patientId={client.id}
                        ownerId={client.owner_id}
                        ageYears={healthProfile.age}
                      />
                    )}
                    {activeTab === "medidas" && (
                      <ClientBodyMeasures
                        patientId={client.id}
                        ownerId={client.owner_id}
                        heightCm={client.height_cm}
                        sex={healthProfile.sex ?? null}
                        weightKg={healthProfile.weightKg ?? client.weight_kg}
                      />
                    )}
                    {activeTab === "indicadores" && (
                      <ClientOverviewIndicators
                        heightCm={client.height_cm}
                        weightKg={healthProfile.weightKg ?? client.weight_kg}
                        waterTarget={hydrationTarget || null}
                        protein={healthProfile.protein}
                        carbs={healthProfile.carbs}
                        fat={healthProfile.fat}
                        kcal={healthProfile.kcal}
                        patientId={client.id}
                        ownerId={client.owner_id}
                        revision={tick}
                        full
                      />
                    )}
                    {isInsightSection(activeTab) && (
                      <Pane tab="Evolução">
                        <SectionInsights
                          section={activeTab}
                          patientId={client.id}
                          ownerId={client.owner_id}
                          revision={tick}
                        />
                      </Pane>
                    )}
                  </WindowDeck>
                )}
              </section>
            )}
          </>
        )}
        {showHealthProfile && client && (
          <ClientHealthProfile
            patientId={client.id}
            ownerId={client.owner_id}
            initial={{
              weight: healthProfile.weightKg ?? client.weight_kg,
              height: client.height_cm,
              age: healthProfile.age,
              objective: healthProfile.objective,
              protein: healthProfile.protein,
              carbs: healthProfile.carbs,
              fat: healthProfile.fat,
              kcal: healthProfile.kcal,
              activityMinutes: healthProfile.activityMinutes,
            }}
            onSaved={() => setTick((value) => value + 1)}
            onClose={() => setShowHealthProfile(false)}
          />
        )}
        <CareTaskRecordModal
          task={detailTask}
          onClose={() => setDetailTask(null)}
          onSaved={() => setTick((value) => value + 1)}
          onConfirm={(record) => {
            const task = tasks.find((item) => item.id === record.id);
            if (task) askConfirm(task);
          }}
        />
        {confirmationResult &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              className="pointer-events-none fixed inset-0 z-[10010] flex items-start justify-center px-4 pt-20 sm:pt-24"
              role={confirmationResult.success ? "status" : "alert"}
              aria-live={confirmationResult.success ? "polite" : "assertive"}
            >
              <div
                className={`pointer-events-auto w-full max-w-md overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-[0_18px_55px_rgba(0,0,0,0.25)] ring-1 ring-black/5 dark:ring-white/10 ${confirmationResult.success ? "border-emerald-400/50" : "border-amber-400/60"}`}
              >
                <div
                  className={`h-1 w-full ${confirmationResult.success ? "bg-emerald-500" : "bg-amber-500"}`}
                />
                <div className="flex items-start gap-3 p-4 sm:p-5">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${confirmationResult.success ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"}`}
                  >
                    {confirmationResult.success ? (
                      <CheckCircle2 size={21} />
                    ) : (
                      <AlertTriangle size={21} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-5">{confirmationResult.title}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {confirmationResult.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmationResult(null)}
                    aria-label="Fechar mensagem"
                    className="shrink-0 rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )}
        {notice && (
          <div
            role="status"
            className="pointer-events-none fixed inset-x-3 bottom-5 z-[95] mx-auto max-w-xl"
          >
            <p className="pointer-events-auto rounded-xl border border-primary/20 bg-card px-4 py-3 text-sm text-foreground shadow-xl">
              {notice}
            </p>
          </div>
        )}
        {locked && (
          <div
            role="dialog"
            aria-label="Acesso restrito"
            className="mx-auto max-w-md rounded-2xl border border-border bg-card p-5 shadow-card"
          >
            <div className="flex items-center gap-2 font-bold">
              <LockKeyhole size={19} className="text-primary" /> Acesso necessário
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Para proteger as informações de saúde, faça login antes de visualizar ou confirmar
              atividades.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to="/entrar"
                className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                Ir para o login
              </Link>
              <button
                onClick={() => setLocked(false)}
                className="rounded-xl border border-border px-4 py-2.5 text-sm"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
        {pending?.category === "medicacao" &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm"
              role="presentation"
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="med-confirm-title"
                className="flex w-full max-w-[390px] max-h-[min(88dvh,430px)] flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
              >
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
                  <h3 id="med-confirm-title" className="flex items-center gap-2 text-sm font-bold">
                    <span className="grid size-8 place-items-center rounded-lg bg-med/10 text-med">
                      <Pill size={17} />
                    </span>{" "}
                    Tomou a medicação agora?
                  </h3>
                  <button
                    type="button"
                    aria-label="Fechar janela"
                    disabled={busy}
                    onClick={() => setPending(null)}
                    className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-muted"
                  >
                    <X size={17} />
                  </button>
                </div>
                <div className="min-h-0 space-y-2 overflow-y-auto px-3 py-2.5">
                  <div className="rounded-lg bg-muted px-2.5 py-2">
                    <p className="text-xs font-bold text-foreground">{pending.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Prevista: {timeInAcre(pending.scheduled_at)} · Acre
                    </p>
                  </div>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    Se tomou esta dose agora, confirme para registrar a hora real do servidor, mesmo
                    com atraso. Se ainda não tomou, procure orientação profissional antes de
                    decidir; não dobre a dose.
                  </p>
                </div>
                <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border bg-card px-3 py-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPending(null)}
                    className="h-9 rounded-lg border border-border text-xs font-semibold text-foreground"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      (!canConfirmCare(pending, clock?.getTime() ?? Date.now()) &&
                        (clock?.getTime() ?? Date.now()) < Date.parse(pending.scheduled_at))
                    }
                    onClick={() => void confirm()}
                    className="h-9 rounded-lg bg-primary px-2 text-xs font-bold text-primary-foreground disabled:opacity-60"
                  >
                    {busy ? "Registrando…" : "Confirmo que tomei agora"}
                  </button>
                </div>
              </section>
            </div>,
            document.body,
          )}
        {pending &&
          pending.category !== "medicacao" &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm"
              role="presentation"
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="care-confirm-title"
                className="w-full max-w-[390px] overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-2xl"
              >
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                  <h3
                    id="care-confirm-title"
                    className="flex items-center gap-2 text-sm font-extrabold text-foreground"
                  >
                    <CheckCircle2 size={20} className="text-primary" /> Confirmar cuidado realizado
                  </h3>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPending(null)}
                    aria-label="Fechar confirmação"
                    className="grid size-8 place-items-center rounded-lg hover:bg-muted"
                  >
                    <X size={17} />
                  </button>
                </div>
                <div className="space-y-3 px-4 py-3">
                  <div className="rounded-xl border border-border bg-muted/45 p-3">
                    <p className="text-sm font-bold">{pending.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Horário programado: {timeInAcre(pending.scheduled_at)} (Acre)
                    </p>
                  </div>
                  {pending.category === "refeicao" && (
                    <label className="block text-xs font-semibold text-foreground">
                      O que você comeu nesta refeição?
                      <textarea
                        rows={3}
                        maxLength={1000}
                        value={mealDescription}
                        onChange={(e) => setMealDescription(e.target.value)}
                        placeholder="Ex.: pão, ovos, fruta; informe quantidades se desejar."
                        className="mt-1.5 w-full rounded-lg border border-border bg-background p-2.5 text-sm text-foreground"
                      />
                      <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                        Descreva os alimentos realmente consumidos. Confirmação disponível apenas
                        durante os 15 minutos após o horário previsto.
                      </span>
                    </label>
                  )}
                  {pending.category === "hidratacao" && (
                    <label className="block text-xs font-bold text-foreground">
                      Volume de água realmente consumido (ml)
                      <input
                        autoComplete="off"
                        className="field mt-1.5 w-full"
                        type="number"
                        min={10}
                        max={1500}
                        step={10}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                      <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                        Confirme apenas a quantidade que você bebeu agora.
                      </span>
                    </label>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-border px-4 py-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPending(null)}
                    className="h-10 rounded-xl border border-border text-xs font-bold text-foreground"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !canConfirmCare(pending, clock?.getTime() ?? Date.now()) ||
                      (pending.category === "refeicao" && mealDescription.trim().length < 3)
                    }
                    onClick={() => void confirm()}
                    className="h-10 rounded-xl bg-primary px-2 text-xs font-extrabold text-primary-foreground disabled:opacity-60"
                  >
                    {busy ? "Registrando…" : "Confirmar agora"}
                  </button>
                </div>
              </section>
            </div>,
            document.body,
          )}
        {mealToDelete &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm"
              role="presentation"
            >
              <section
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="delete-meal-title"
                aria-describedby="delete-meal-description"
                className="w-full max-w-[410px] rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl"
              >
                <div className="flex items-center gap-2">
                  <Trash2 size={22} className="text-destructive" />
                  <h3 id="delete-meal-title" className="text-base font-extrabold">
                    Confirmar exclusão de refeição
                  </h3>
                </div>
                <p id="delete-meal-description" className="mt-3 text-sm leading-relaxed">
                  Deseja realmente excluir <strong>{mealToDelete.title}</strong>, programada para{" "}
                  {timeInAcre(mealToDelete.scheduled_at)} (Acre)? A refeição será retirada da
                  agenda, mas a data, a hora e o responsável pela exclusão permanecerão registrados
                  no histórico de auditoria.
                </p>
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setMealToDelete(null)}
                    className="rounded-xl border border-border px-3 py-2 text-xs font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void deleteMeal()}
                    className="rounded-xl bg-destructive px-3 py-2 text-xs font-bold text-destructive-foreground disabled:opacity-60"
                  >
                    {busy ? "Excluindo…" : "Sim, excluir refeição"}
                  </button>
                </div>
              </section>
            </div>,
            document.body,
          )}
      </section>
    </GoalFxProvider>
  );
}

/** Temperatura de agora em Feijó/AC, sempre visível ao lado da data (também no celular). */
function CityWeatherChip() {
  const wx = useHourlyTemps(2);
  const t = dayTempStats(wx.temps, acreDateKey());
  if (wx.now === null) return null;
  const f = feel(wx.now);
  return (
    <span
      className="ml-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold"
      style={{ background: `${f.color}22`, color: f.color }}
      title={`Feijó/AC agora: ${f.label}`}
    >
      <span aria-hidden="true">🌡</span>
      Feijó {Math.round(wx.now)} °C
      {t ? (
        <span className="font-normal opacity-80">
          {" "}
          · {Math.round(t.min)}–{Math.round(t.max)} °C hoje
        </span>
      ) : null}
    </span>
  );
}

const zodiacGlyph: Record<string, string> = {
  ÁRIES: "♈",
  TOURO: "♉",
  GÊMEOS: "♊",
  CÂNCER: "♋",
  LEÃO: "♌",
  VIRGEM: "♍",
  LIBRA: "♎",
  ESCORPIÃO: "♏",
  SAGITÁRIO: "♐",
  CAPRICÓRNIO: "♑",
  AQUÁRIO: "♒",
  PEIXES: "♓",
};
const titleCase = (v: string) =>
  v.toLocaleLowerCase("pt-BR").replace(/(^|\s)\S/g, (c) => c.toLocaleUpperCase("pt-BR"));

/** Dados de nascimento em fichas legíveis: idade, nascimento, aniversário (com contagem) e signo. */
function BirthChips({ summary }: { summary: ReturnType<typeof patientDateSummary> }) {
  const d = summary.daysToBirthday;
  const chips = [
    {
      k: "idade",
      icon: "🎂",
      label: "Idade",
      value: `${summary.age} anos`,
      more: `Nascido(a) em ${summary.date}`,
    },
    {
      k: "nasc",
      icon: "📅",
      label: "Nasceu",
      value: `${titleCase(summary.weekday)}, ${summary.date}`,
      more: `Dia da semana em que nasceu`,
    },
    {
      k: "aniv",
      icon: "🎉",
      label: "Aniversário",
      value: d === 0 ? "É hoje! 🎉" : `em ${d} ${d === 1 ? "dia" : "dias"}`,
      more: `Próximo aniversário: ${titleCase(summary.nextBirthday)}`,
      hot: d <= 7,
    },
    {
      k: "signo",
      icon: zodiacGlyph[summary.sign] ?? "✦",
      label: "Signo",
      value: titleCase(summary.sign),
      more: summary.signCusp
        ? `Nasceu na cúspide com ${titleCase(summary.signCusp)}: depende da hora de nascimento`
        : "Calculado pela posição do Sol no nascimento",
    },
  ];
  return (
    <span aria-label="Dados de nascimento" className="hidden md:inline">
      {chips.map((c) => (
        <span
          key={c.k}
          title={c.more}
          className={`group cursor-default whitespace-nowrap transition-colors hover:text-foreground ${c.hot ? "font-semibold text-amber-300" : ""}`}
        >
          <span aria-hidden="true" className="mx-1.5 opacity-40">
            ·
          </span>
          <span
            aria-hidden="true"
            className="mr-1 inline-block transition-transform group-hover:scale-125"
          >
            {c.icon}
          </span>
          {c.k === "idade" || c.k === "signo" ? "" : `${c.label} `}
          <strong className="font-semibold">{c.value}</strong>
        </span>
      ))}
    </span>
  );
}
