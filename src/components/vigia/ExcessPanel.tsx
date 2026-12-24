import { useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, HeartPulse, LifeBuoy, Scale, ShieldCheck } from "lucide-react";
import { intakesFor, valueIn } from "@/lib/consumed";
import { EXCESS, excessesOf, isOver, type Excess, type ExcessKey } from "@/lib/excess";
import { useCountUp } from "@/lib/use-count-up";
import { short, weekday } from "./area-metrics";
import { IntakeCard, IntakeStrip } from "./IntakeViews";
import { LiveWeight } from "./LiveWeight";
import { RealObject, type ObjectKind } from "./objects/RealObject";
import { useBodyLive, type BodyLiveData } from "./useBodyLive";

const OBJECT: Record<ExcessKey, ObjectKind> = {
  sal: "salt",
  acucar: "sugar",
  carbo: "bread",
  gordura: "oil",
  alcool: "wine",
  cafeina: "mug",
  lactose: "milk",
  calorias: "apple",
};
const ORDER = Object.keys(EXCESS) as ExcessKey[];
const WINDOW = 14;
const say = (e: Excess, v = e.value) =>
  `${v.toLocaleString("pt-BR", { maximumFractionDigits: EXCESS[e.key].digits ?? 0 })} ${EXCESS[e.key].unit}`;
const state = (e: Excess) => (isOver(e) ? "over" : e.pct >= 0.75 ? "near" : "ok");
const pctText = (e: Excess) => `${Math.round(e.pct * 100)}%`;

/** Cada coisa que pesa na saúde, em objetos reais que enchem conforme o dia, contra o limite da pessoa. */
export function ExcessPanel({ body }: { body: BodyLiveData | null }) {
  const [day, setDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<ExcessKey | null>(null);
  const [item, setItem] = useState<string | null>(null);
  const [tab, setTab] = useState<"origem" | "dias">("origem");
  if (!body) return <div className="nv-ex h-80 animate-pulse" aria-busy="true" />;
  const days = body.days.slice(-WINDOW);
  const last = days.length - 1;
  const found = days.findIndex((d) => d.day === day);
  const at = found < 0 ? last : found;
  const d = days[at];
  const all = days.map((x) => excessesOf(x, body.targets, body.limits));
  // Só aparece o que a pessoa consumiu nesses dias.
  const used = ORDER.filter((k) => all.some((r) => r.some((e) => e.key === k && e.value > 0)));
  if (!used.length)
    return (
      <section className="nv-ex nv-lw-empty" aria-label="Excessos do dia">
        <ShieldCheck size={30} aria-hidden="true" />
        <h3>Nada para vigiar ainda</h3>
        <p>
          Registre refeições e bebidas. Sal, açúcar, carboidrato, álcool e cafeína aparecem aqui,
          cada um contra o seu limite.
        </p>
      </section>
    );
  const today = all[at];
  const over = today.filter(isOver);
  const key =
    picked && used.includes(picked) ? picked : (today.find((e) => e.value > 0)?.key ?? used[0]);
  const e = today.find((x) => x.key === key) as Excess;
  const info = EXCESS[key];
  const eaten = intakesFor(d, info.focus).sort(
    (a, b) => valueIn(info.focus, b) - valueIn(info.focus, a),
  );
  const opened = eaten.find((x) => x.id === item) ?? null;
  const go = (i: number) => {
    setItem(null);
    setDay(days[i].day);
  };
  const history = all.map((r) => r.find((x) => x.key === key) as Excess);
  const top = Math.max(1.15, ...history.map((x) => x.pct));
  return (
    <section
      className="nv-ex"
      aria-label="Excessos do dia"
      data-fit-list=""
      style={{ "--c": info.color } as CSSProperties}
    >
      <header className="nv-ex-head">
        <div>
          <h3>
            {over.length === 0
              ? "Tudo dentro do limite"
              : over.length === 1
                ? `${EXCESS[over[0].key].label} passou do limite`
                : `${over.length} itens passaram do limite`}
          </h3>
          <p>Toque em um objeto para ver o que ele faz no corpo.</p>
        </div>
        <div className="nv-ex-step" role="group" aria-label="Dia mostrado">
          <button type="button" aria-label="Dia anterior" disabled={!at} onClick={() => go(at - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span aria-live="polite">
            {at === last ? "Hoje" : `${weekday(d.day)}, ${short(d.day)}`}
          </span>
          <button
            type="button"
            aria-label="Dia seguinte"
            disabled={at === last}
            onClick={() => go(at + 1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <ul className="nv-ex-shelf" style={{ "--n": used.length } as CSSProperties}>
        {used.map((k) => {
          const x = today.find((y) => y.key === k) as Excess;
          return (
            <li key={k} data-state={state(x)}>
              <button
                type="button"
                aria-pressed={k === key}
                aria-label={`${EXCESS[k].label}: ${say(x)}, ${pctText(x)} do limite`}
                onClick={() => {
                  setItem(null);
                  setPicked(k);
                }}
              >
                <RealObject
                  kind={OBJECT[k]}
                  level={Math.min(1, x.pct)}
                  color={EXCESS[k].color}
                  label=""
                  className="nv-ex-mini"
                />
                <b>{EXCESS[k].short ?? EXCESS[k].label}</b>
                <i aria-hidden="true">
                  <span style={{ transform: `scaleX(${Math.min(1, x.pct)})` }} />
                </i>
                <small>{pctText(x)}</small>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="nv-ex-main" data-state={state(e)}>
        <RealObject
          key={key}
          kind={OBJECT[key]}
          level={Math.min(1, e.pct)}
          color={info.color}
          at={0.35}
          label={`${info.label}: ${pctText(e)} do limite. Arraste para girar, toque para interagir.`}
          className="nv-ex-big"
        />
        <div className="nv-ex-read">
          <Amount e={e} />
          <Gauge pct={e.pct} />
          <ul className="nv-ex-organs" aria-label="Onde o corpo sente">
            {info.organs.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
          <dl>
            <div>
              <dt>
                <HeartPulse size={15} aria-hidden="true" /> No corpo
              </dt>
              <dd>{info.now}</dd>
            </div>
            <div>
              <dt>
                <Scale size={15} aria-hidden="true" /> No peso
              </dt>
              <dd>{info.scale}</dd>
            </div>
            {state(e) !== "ok" && (
              <div data-help="">
                <dt>
                  <LifeBuoy size={15} aria-hidden="true" /> O que fazer
                </dt>
                <dd>{info.help}</dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      <div className="nv-lw-seg" data-wide="" role="group" aria-label="Detalhes do item">
        <button type="button" aria-pressed={tab === "origem"} onClick={() => setTab("origem")}>
          De onde veio
        </button>
        <button type="button" aria-pressed={tab === "dias"} onClick={() => setTab("dias")}>
          Últimos {WINDOW} dias
        </button>
      </div>
      {tab === "origem" && !eaten.length && (
        <p className="nv-lw-note">Nenhum registro com {info.label.toLowerCase()} neste dia.</p>
      )}
      {tab === "origem" && eaten.length > 0 && (
        <div className="nv-ex-from">
          {opened && <IntakeCard x={opened} onClose={() => setItem(null)} />}
          <IntakeStrip
            list={eaten}
            focus={info.focus}
            active={item}
            onPick={(id) => setItem(id === item ? null : id)}
          />
        </div>
      )}

      {tab === "dias" && (
        <div className="nv-ex-days">
          <div>
            <hr style={{ bottom: `${(1 / top) * 100}%` }} />
            {history.map((x, i) => (
              <button
                key={days[i].day}
                type="button"
                aria-pressed={i === at}
                aria-label={`${weekday(days[i].day)}, ${short(days[i].day)}: ${say(x)}, ${pctText(x)} do limite`}
                title={`${short(days[i].day)}: ${say(x)}`}
                data-state={state(x)}
                onClick={() => go(i)}
              >
                <i style={{ height: `${Math.max(x.value > 0 ? 5 : 2, (x.pct / top) * 100)}%` }} />
              </button>
            ))}
          </div>
          <p>A linha é o limite do dia. Toque numa barra para voltar àquele dia.</p>
        </div>
      )}
      <p className="nv-lw-note">
        Limites gerais da OMS e valores do seu perfil, estimados pelos alimentos registrados. Não
        substitui orientação de saúde.
      </p>
    </section>
  );
}

function Amount({ e }: { e: Excess }) {
  const shown = useCountUp(e.value);
  return (
    <p className="nv-ex-amount">
      <span>{EXCESS[e.key].label}</span>
      <strong>{say(e, shown)}</strong>
      <small>
        {isOver(e)
          ? `${say(e, e.value - e.limit)} acima do limite de ${say(e, e.limit)}`
          : `limite de ${say(e, e.limit)} por dia`}
      </small>
    </p>
  );
}
/** Régua de 0 a 200%: o traço do meio é o limite. */
function Gauge({ pct }: { pct: number }) {
  return (
    <div className="nv-ex-gauge" aria-hidden="true">
      <i style={{ transform: `scaleX(${Math.min(1, pct / 2)})` }} />
      <b />
    </div>
  );
}

/** Peso ao vivo e excessos, lado a lado, com a mesma leitura do dia. */
export function BodyLivePanels({
  patientId,
  ownerId,
  only,
  onRegister,
}: {
  patientId: string;
  ownerId: string;
  only?: "excessos";
  onRegister?: () => void;
}) {
  const { body, failed } = useBodyLive(patientId, ownerId);
  if (failed && !body)
    return (
      <p role="status" className="rounded-2xl border border-border bg-card p-4 text-sm">
        Não foi possível calcular agora. Verifique a conexão; tento de novo no próximo registro.
      </p>
    );
  if (only) return <ExcessPanel body={body} />;
  return (
    <div className="nv-bodylive">
      <LiveWeight body={body} onRegister={onRegister} />
      <ExcessPanel body={body} />
    </div>
  );
}
