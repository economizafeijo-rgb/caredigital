import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "@tanstack/react-router";
import {
  AlarmClock,
  Bell,
  BellOff,
  Check,
  ClipboardList,
  MessageCircle,
  Play,
  TimerReset,
  TriangleAlert,
  Trophy,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  ALERT_SERVICES,
  clearAlertLog,
  onAlert,
  playService,
  SERVICE_KEYS,
  setAlertPrefs,
  snoozeAlert,
  soundOf,
  useAlertLog,
  useAlertPrefs,
  type AlertService,
  type CareAlert,
} from "@/lib/alerts";
import { OPEN_AREA, openArea } from "@/lib/care-now";
import { clientSectionHashes, type ClientSection } from "@/lib/client-pages";
import { MenuIcon, type MenuArt } from "./MenuIcon";
import { clockAt } from "./ToolWidget";

const ART: Partial<Record<AlertService, MenuArt>> = {
  medicacao: "medicacao",
  suplementos: "suplementos",
  hidratacao: "hidratacao",
  alimentacao: "alimentacao",
  atividade: "atividade",
  sono: "sono",
  agenda: "agenda",
};
const ICON = {
  cozinha: AlarmClock,
  limite: TriangleAlert,
  meta: Trophy,
  mensagem: MessageCircle,
  pedido: ClipboardList,
} as const;
function ServiceIcon({ service, size = 22 }: { service: AlertService; size?: number }) {
  const art = ART[service];
  if (art) return <MenuIcon name={art} size={size} color="currentColor" />;
  const Icon = ICON[service as keyof typeof ICON] ?? Bell;
  return <Icon size={Math.round(size * 0.8)} aria-hidden="true" />;
}
const SHOW_MS = 14_000;

/** Avisos na tela: um cartão pequeno e um fio de luz na cor do serviço, por cima de qualquer tela. */
function Toasts({ client }: { client: boolean }) {
  const [list, setList] = useState<CareAlert[]>([]);
  const [held, setHeld] = useState(false);
  const prefs = useAlertPrefs();
  const visual = useRef(prefs.visual);
  visual.current = prefs.visual;
  useEffect(
    () =>
      onAlert(
        (a) => visual.current && setList((l) => [a, ...l.filter((x) => x.id !== a.id)].slice(0, 3)),
      ),
    [],
  );
  const last = list[list.length - 1];
  useEffect(() => {
    if (!last || held) return undefined;
    const t = window.setTimeout(
      () => setList((l) => l.filter((x) => x.id !== last.id)),
      Math.max(2500, SHOW_MS - (Date.now() - last.at)),
    );
    return () => window.clearTimeout(t);
  }, [last, held]);
  if (!list.length || typeof document === "undefined") return null;
  const drop = (id: string) => setList((l) => l.filter((x) => x.id !== id));
  return createPortal(
    <>
      <i
        key={list[0].id}
        aria-hidden="true"
        className="nv-al-glow"
        style={{ "--sc": ALERT_SERVICES[list[0].service].color } as CSSProperties}
      />
      <div
        className="nv-al"
        role="status"
        aria-live="polite"
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
      >
        {list.map((a) => {
          const s = ALERT_SERVICES[a.service];
          return (
            <article key={a.id} style={{ "--sc": s.color } as CSSProperties}>
              <span className="nv-al-icon" data-service={a.service}>
                <ServiceIcon service={a.service} />
              </span>
              <div>
                <strong>{a.title}</strong>
                {a.detail && <p>{a.detail}</p>}
                <footer>
                  {s.area && client && (
                    <button
                      type="button"
                      data-main=""
                      onClick={() => {
                        drop(a.id);
                        openArea(s.area as ClientSection);
                      }}
                    >
                      {a.action ?? "Registrar"}
                    </button>
                  )}
                  {a.service !== "limite" && (
                    <button
                      type="button"
                      onClick={() => {
                        drop(a.id);
                        snoozeAlert(a, 10);
                      }}
                    >
                      <TimerReset size={14} aria-hidden="true" /> 10 min
                    </button>
                  )}
                </footer>
              </div>
              <button type="button" aria-label="Fechar aviso" onClick={() => drop(a.id)}>
                <X size={16} />
              </button>
            </article>
          );
        })}
      </div>
    </>,
    document.body,
  );
}

function SoundPanel() {
  const p = useAlertPrefs();
  const [ask, setAsk] = useState(
    () => typeof Notification !== "undefined" && Notification.permission === "default",
  );
  const Speaker = !p.on || p.volume === 0 ? VolumeX : p.volume < 0.5 ? Volume1 : Volume2;
  return (
    <div className="nv-alp-sounds">
      <div className="nv-alp-vol">
        <button
          type="button"
          role="switch"
          aria-checked={p.on}
          onClick={() => setAlertPrefs({ on: !p.on })}
          aria-label="Sons ligados"
        >
          <Speaker size={18} />
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(p.volume * 100)}
          disabled={!p.on}
          aria-label="Volume dos avisos"
          style={{ "--v": `${p.volume * 100}%` } as CSSProperties}
          onChange={(e) => setAlertPrefs({ volume: Number(e.target.value) / 100 })}
          onPointerUp={() => playService("agenda", true)}
        />
        <span>{Math.round(p.volume * 100)}%</span>
      </div>
      <ul>
        {SERVICE_KEYS.map((k) => {
          const s = ALERT_SERVICES[k];
          const on = soundOf(k, p);
          return (
            <li key={k} style={{ "--sc": s.color } as CSSProperties}>
              <button type="button" onClick={() => playService(k, true)} title="Ouvir">
                <span className="nv-al-icon">
                  <ServiceIcon service={k} size={20} />
                </span>
                <span>
                  <b>{s.label}</b>
                  <small>{s.sound}</small>
                </span>
                <Play size={14} aria-hidden="true" />
                <span className="sr-only">Ouvir o som de {s.label}</span>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                disabled={!p.on}
                aria-label={`Som de ${s.label}`}
                onClick={() => setAlertPrefs({ mute: { ...p.mute, [k]: !p.mute[k] } })}
                className="nv-switch"
              >
                <i />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="nv-alp-row">
        <span>
          <b>Aviso na tela</b>
          <small>Cartão discreto na cor do serviço</small>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={p.visual}
          aria-label="Aviso na tela"
          onClick={() => setAlertPrefs({ visual: !p.visual })}
          className="nv-switch"
        >
          <i />
        </button>
      </div>
      {ask && (
        <button
          type="button"
          className="nv-alp-perm"
          onClick={() => void Notification.requestPermission().then(() => setAsk(false))}
        >
          <Bell size={15} aria-hidden="true" /> Avisar também com o app em segundo plano
        </button>
      )}
    </div>
  );
}

function Today({ client, onClose }: { client: boolean; onClose: () => void }) {
  const log = useAlertLog();
  if (!log.length)
    return (
      <p className="nv-alp-none">
        <Check size={20} aria-hidden="true" /> Nenhum aviso nas últimas 24 horas.
      </p>
    );
  return (
    <>
      <ul className="nv-alp-log">
        {log.map((a) => {
          const s = ALERT_SERVICES[a.service];
          const area = client ? s.area : undefined;
          return (
            <li key={a.id} style={{ "--sc": s.color } as CSSProperties}>
              <button
                type="button"
                disabled={!area}
                onClick={() => {
                  if (!area) return;
                  onClose();
                  openArea(area);
                }}
              >
                <span className="nv-al-icon">
                  <ServiceIcon service={a.service} size={20} />
                </span>
                <span>
                  <b>{a.title}</b>
                  <small>{a.detail ?? s.label}</small>
                </span>
                <time>{clockAt(a.at)}</time>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="nv-alp-perm" onClick={clearAlertLog}>
        Limpar avisos
      </button>
    </>
  );
}

/** Sino da barra do topo: avisos do dia e sons de cada serviço, em qualquer tela. */
export function AlertCenter({ client, className }: { client: boolean; className: string }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"avisos" | "sons">("sons");
  const [seen, setSeen] = useState(() => Date.now());
  const p = useAlertPrefs();
  const log = useAlertLog();
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const fresh = log.filter((a) => a.at > seen).length;
  useEffect(() => {
    const go = (e: Event) =>
      void navigate({
        to: "/cliente",
        hash: clientSectionHashes[(e as CustomEvent<ClientSection>).detail],
      });
    window.addEventListener(OPEN_AREA, go);
    return () => window.removeEventListener(OPEN_AREA, go);
  }, [navigate]);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e: Event) =>
      !box.current?.contains(e.target as Node) &&
      !(e.target as HTMLElement).closest?.(".nv-alp") &&
      setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className={`${className} relative`}
        aria-label={fresh ? `Avisos e sons, ${fresh} novos` : "Avisos e sons"}
        aria-expanded={open}
        title="Avisos e sons"
        onClick={() => {
          setTab(fresh || log.length ? "avisos" : "sons");
          setSeen(Date.now());
          setOpen(!open);
        }}
      >
        {p.on ? (
          <Bell className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
        ) : (
          <BellOff className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
        )}
        {fresh > 0 && (
          <span key={fresh} className="nv-al-dot nv-heart-pop">
            {fresh}
          </span>
        )}
      </button>
      {open &&
        createPortal(
          <section aria-label="Avisos e sons" className="nv-alp nv-pop">
            <header>
              <div role="tablist" aria-label="Avisos e sons">
                {(["avisos", "sons"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                  >
                    {t === "avisos" ? "Avisos" : "Sons por serviço"}
                  </button>
                ))}
              </div>
              <button type="button" aria-label="Fechar" onClick={() => setOpen(false)}>
                <X size={17} />
              </button>
            </header>
            <div className="nv-alp-body">
              {tab === "sons" ? (
                <SoundPanel />
              ) : (
                <Today client={client} onClose={() => setOpen(false)} />
              )}
            </div>
          </section>,
          document.body,
        )}
      <Toasts client={client} />
    </div>
  );
}
