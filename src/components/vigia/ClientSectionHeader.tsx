import type { ReactNode } from "react";
import { useCountUp } from "@/lib/use-count-up";
import { AREA_METRICS, METRICS, fmt, objectText, useAreaDays } from "./area-metrics";
import type { SceneKey } from "@/lib/care-now";
import { RealObject, type ObjectKind } from "./objects/RealObject";
import { UserRound } from "lucide-react";
import { clientSectionLabels, type ClientSection } from "@/lib/client-pages";
import { clientSectionTheme } from "@/lib/client-section-theme";
import { AnimatedLock } from "./AnimatedLock";
import { ClientQuickIntake } from "./ClientQuickIntake";
import { ExportPlanButton } from "./ExportPlanButton";
import { LiveModeButton } from "./LiveMode";
import { QuickRegisterFab } from "./QuickRegisterFab";

type Props = {
  area: ClientSection;
  title: string;
  subtitle: ReactNode;
  patientId: string;
  ownerId: string;
  heightCm: number | null;
  name: string;
  profileLocked: boolean;
  waterTarget: number | null;
  revision: number;
  onRecorded: () => void;
  onProfile: () => void;
  extraTools?: ReactNode;
};

const tool = "nv-hero-tool";

/** Objeto de cada área e a medida que ele mostra. Sem medida diária, o objeto fica só como peça viva. */
const HERO: Record<ClientSection, { object: ObjectKind; metric: boolean }> = {
  hoje: { object: "rings", metric: true },
  agenda: { object: "clock", metric: true },
  historico: { object: "clock", metric: false },
  medicacao: { object: "pills", metric: true },
  suplementos: { object: "supplement", metric: true },
  hidratacao: { object: "glass", metric: true },
  alimentacao: { object: "meal", metric: true },
  cardapios: { object: "meal", metric: true },
  atividade: { object: "dumbbell", metric: true },
  batimentos: { object: "heart", metric: false },
  peso: { object: "scale", metric: true },
  medidas: { object: "mannequin", metric: false },
  sono: { object: "moon", metric: true },
  integrado: { object: "glass", metric: true },
  miccao: { object: "jar", metric: true },
  cafeina: { object: "mug", metric: true },
  lactose: { object: "milk", metric: true },
  alcool: { object: "wine", metric: true },
  sintomas: { object: "thermometer", metric: false },
  indicadores: { object: "rings", metric: true },
};

/** O número da área hoje, a meta e a comparação com a média de 14 dias. */
function useHeroStat(
  area: ClientSection,
  patientId: string,
  ownerId: string,
  waterTarget: number | null,
  revision: number,
) {
  const { days } = useAreaDays(patientId, ownerId, waterTarget, revision);
  const key = AREA_METRICS[area][0];
  const m = METRICS[key];
  const all = (days ?? []).map((d) => m.get(d));
  const known = all.filter((v): v is number => v !== null);
  const today = days?.[days.length - 1] ?? null;
  // Peso não é diário: vale a última pesagem.
  const value = key === "peso" ? (known[known.length - 1] ?? null) : (all[all.length - 1] ?? null);
  const goal = today ? (m.goal?.(today) ?? null) : null;
  const before = all.slice(0, -1).filter((v): v is number => v !== null);
  const avg = before.length ? before.reduce((a, b) => a + b, 0) / before.length : null;
  const level =
    value === null
      ? 0
      : today && m.fill
        ? m.fill(today)
        : goal
          ? value / goal
          : value / Math.max(...known, 1);
  let note = "";
  if (!days) note = "Lendo os seus registros…";
  else if (goal && value !== null)
    note =
      value >= goal
        ? `Meta de ${fmt(goal, m)} batida`
        : `Faltam ${fmt(goal - value, m)} para a meta`;
  else if (goal) note = `Meta de ${fmt(goal, m)}`;
  else if (avg !== null) note = `Média de 14 dias: ${fmt(avg, m)}`;
  else note = "O primeiro registro aparece aqui";
  return {
    tint: (today && m.tint?.(today)) ?? m.color,
    key,
    m,
    value,
    goal,
    level,
    note,
    text: objectText(key, m, today, value),
  };
}

/**
 * Faixa do topo de cada área: o objeto vivo, o número de hoje e o botão de registro.
 * Na primeira aba ela aparece inteira no celular; nas outras encolhe para uma linha (CSS `.nv-hero`).
 */
export function ClientSectionHeader({
  area,
  title,
  subtitle,
  patientId,
  ownerId,
  heightCm,
  name,
  profileLocked,
  waterTarget,
  revision,
  onRecorded,
  onProfile,
  extraTools,
}: Props) {
  const theme = clientSectionTheme[area];
  const hero = HERO[area];
  const stat = useHeroStat(area, patientId, ownerId, waterTarget, revision);
  const shown = useCountUp(stat.value ?? 0);
  const hasStat = hero.metric;
  const pct = Math.round(Math.min(1, stat.level) * 100);
  return (
    <header data-area={area} className="nv-hero nv-area-head nv-dark nv-flip text-white">
      <img
        key={area}
        src={theme.image}
        alt=""
        aria-hidden="true"
        width={1400}
        height={600}
        decoding="async"
        style={{ objectPosition: theme.position }}
        className="nv-hero-photo-bg"
      />
      <div aria-hidden="true" className="nv-hero-shade" />

      <div
        className="nv-hero-object"
        data-scene={
          hero.metric && area !== "agenda"
            ? stat.key
            : area === "hoje"
              ? "metas"
              : (area as SceneKey)
        }
        title="Ver animação em tela cheia"
      >
        <RealObject
          kind={hero.object}
          level={hasStat ? stat.level : 0.5}
          color={area === "sintomas" ? "#e11d48" : stat.tint}
          text={stat.text}
          at={0.35}
          label={`${title}: ${stat.value === null ? "sem registro hoje" : fmt(stat.value, stat.m)}. Arraste para girar, toque para abrir em tela cheia.`}
        />
      </div>

      <div className={`nv-hero-title ${area === "hoje" ? "" : "max-sm:sr-only"}`}>
        <h1>{title}</h1>
        <div className="nv-hero-sub">{subtitle}</div>
      </div>

      {hasStat ? (
        <div className={`nv-hero-stat ${area === "hoje" ? "max-sm:!hidden" : ""}`}>
          <p>{stat.m.label}</p>
          <strong>{stat.value === null ? "Sem registro" : fmt(shown, stat.m)}</strong>
          <span
            role="img"
            aria-label={stat.goal ? `${pct}% da meta` : undefined}
            className="nv-hero-bar"
            hidden={!stat.goal}
          >
            <i style={{ width: `${pct}%`, background: stat.m.color }} />
          </span>
          <em>{stat.note}</em>
        </div>
      ) : (
        <div className="nv-hero-stat nv-hero-pitch sm:!hidden">
          <strong className="!text-lg !leading-tight">{clientSectionLabels[area].tagline}</strong>
          <em className="!whitespace-normal">{subtitle}</em>
        </div>
      )}

      {/* Registro da área. Alimentação e Hidratação já têm o botão principal dentro da própria página. */}
      <fieldset
        disabled={profileLocked}
        title={profileLocked ? "Complete o cadastro para registrar" : undefined}
        className="nv-day-actions nv-hero-actions"
      >
        {area === "hoje" && (
          <ClientQuickIntake
            patientId={patientId}
            mode="water"
            label="Água"
            onRecorded={onRecorded}
          />
        )}
        {area === "hoje" && (
          <ClientQuickIntake
            patientId={patientId}
            mode="food"
            label="Refeição"
            onRecorded={onRecorded}
          />
        )}
        {area === "hoje" && (
          <ClientQuickIntake
            patientId={patientId}
            mode="drink"
            label="Bebida"
            onRecorded={onRecorded}
          />
        )}
        {profileLocked && (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 text-xs font-semibold text-white/80">
            <AnimatedLock
              size={15}
              label="Registros bloqueados até completar o cadastro"
              className="!text-amber-300"
            />
            Registros bloqueados
          </span>
        )}
        {!profileLocked && area !== "alimentacao" && (
          <QuickRegisterFab patientId={patientId} area={area} onRecorded={onRecorded} />
        )}
      </fieldset>

      <div className="nv-hero-tools">
        <ExportPlanButton
          patientId={patientId}
          ownerId={ownerId}
          label="PDF"
          className={`${tool} nv-hero-first`}
        />
        <fieldset disabled={profileLocked} className="contents disabled:opacity-60">
          <LiveModeButton
            className={`${tool} nv-hero-live`}
            patientId={patientId}
            ownerId={ownerId}
            heightCm={heightCm}
            name={name}
          />
          <button
            type="button"
            onClick={onProfile}
            aria-label="Meu perfil"
            title="Meu perfil"
            className={`${tool} nv-hero-first`}
          >
            <UserRound size={17} aria-hidden="true" />
            <span className="sm:hidden">Perfil</span>
          </button>
          {extraTools}
        </fieldset>
      </div>
    </header>
  );
}
