/**
 * Sistema único de avisos da NextVita: um som próprio por tipo de serviço, gerado no aparelho
 * (sem baixar áudio), e o aviso discreto que aparece em qualquer tela.
 */
import type { ClientSection } from "./client-pages";
import { useSyncExternalStore } from "react";

export type AlertService =
  | "medicacao"
  | "suplementos"
  | "hidratacao"
  | "alimentacao"
  | "atividade"
  | "sono"
  | "cozinha"
  | "agenda"
  | "limite"
  | "meta"
  | "mensagem"
  | "pedido";

export const ALERT_SERVICES: Record<
  AlertService,
  { label: string; sound: string; color: string; area?: ClientSection }
> = {
  medicacao: { label: "Medicação", sound: "Sino claro", color: "#fb7185", area: "medicacao" },
  suplementos: {
    label: "Suplementos",
    sound: "Marimba",
    color: "#c084fc",
    area: "suplementos",
  },
  hidratacao: {
    label: "Hidratação",
    sound: "Gotas de água",
    color: "#38bdf8",
    area: "hidratacao",
  },
  alimentacao: {
    label: "Alimentação",
    sound: "Toque de taça",
    color: "#fbbf24",
    area: "alimentacao",
  },
  atividade: { label: "Atividade", sound: "Tambor e pulso", color: "#fb923c", area: "atividade" },
  sono: { label: "Sono", sound: "Caixinha de música", color: "#a5b4fc", area: "sono" },
  cozinha: { label: "Cozinha e timer", sound: "Timer de cozinha", color: "#f97316" },
  agenda: { label: "Agenda", sound: "Dois toques", color: "#3fe0c8", area: "agenda" },
  limite: {
    label: "Limite de saúde",
    sound: "Alerta grave",
    color: "#f87171",
    area: "alimentacao",
  },
  meta: { label: "Meta atingida", sound: "Acorde de vitória", color: "#34d399" },
  mensagem: { label: "Mensagens", sound: "Bolha", color: "#60a5fa" },
  pedido: { label: "Pedidos da loja", sound: "Caixa registradora", color: "#f3a847" },
};
export const SERVICE_KEYS = Object.keys(ALERT_SERVICES) as AlertService[];

/* ── Preferências ── */
export type AlertPrefs = {
  on: boolean;
  volume: number;
  visual: boolean;
  mute: Partial<Record<AlertService, boolean>>;
};
const PREFS_KEY = "nv-alert-prefs";
const DEFAULTS: AlertPrefs = { on: true, volume: 0.7, visual: true, mute: {} };

export function cleanPrefs(raw: unknown): AlertPrefs {
  if (!raw || typeof raw !== "object") return DEFAULTS;
  const r = raw as Partial<AlertPrefs>;
  const mute: AlertPrefs["mute"] = {};
  for (const k of SERVICE_KEYS) if (r.mute?.[k] === true) mute[k] = true;
  const volume = Number(r.volume);
  return {
    on: r.on !== false,
    visual: r.visual !== false,
    volume: Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : DEFAULTS.volume,
    mute,
  };
}
let prefs: AlertPrefs | null = null;
const watchers = new Set<() => void>();
export function alertPrefs(): AlertPrefs {
  if (prefs || typeof window === "undefined") return prefs ?? DEFAULTS;
  try {
    const saved = window.localStorage.getItem(PREFS_KEY);
    // Quem já tinha silenciado os relógios continua em silêncio.
    prefs = saved
      ? cleanPrefs(JSON.parse(saved))
      : { ...DEFAULTS, on: window.localStorage.getItem("nv-alert-sound") !== "off" };
  } catch {
    prefs = DEFAULTS;
  }
  return prefs;
}
export function setAlertPrefs(change: Partial<AlertPrefs>) {
  prefs = cleanPrefs({ ...alertPrefs(), ...change });
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  watchers.forEach((f) => f());
}
const watch = (f: () => void) => {
  watchers.add(f);
  return () => {
    watchers.delete(f);
  };
};
export const useAlertPrefs = () => useSyncExternalStore(watch, alertPrefs, () => DEFAULTS);

/* ── Motor de áudio ── */
let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
/** Aviso que tocou antes do primeiro toque na página: sai assim que o navegador libera o áudio. */
let waiting: { service: AlertService; at: number } | null = null;

export function unlockAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      const soft = ctx.createDynamicsCompressor();
      bus = ctx.createGain();
      bus.connect(soft).connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}
if (typeof window !== "undefined") {
  const free = () => {
    unlockAudio();
    if (!waiting) return;
    const { service, at } = waiting;
    waiting = null;
    if (Date.now() - at < 60_000) window.setTimeout(() => playService(service), 60);
  };
  window.addEventListener("pointerdown", free, { passive: true });
  window.addEventListener("keydown", free);
}

type Note = {
  f: number;
  at: number;
  /** Duração até sumir (s). */
  d: number;
  v?: number;
  type?: OscillatorType;
  /** Frequência final, para notas que deslizam. */
  to?: number;
  /** Tempo de subida (s): curto é percussão, longo é suave. */
  up?: number;
};
/** Sino, taça e marimba nascem dos parciais de cada material, não de um bipe só. */
const partials = (f: number, at: number, d: number, set: [number, number, number][], v = 0.3) =>
  set.map(([mult, vol, len]): Note => ({ f: f * mult, at, d: d * len, v: v * vol }));
const BELL: [number, number, number][] = [
  [1, 1, 1],
  [2.0, 0.55, 0.7],
  [2.99, 0.28, 0.45],
  [4.21, 0.14, 0.28],
];
const GLASS: [number, number, number][] = [
  [1, 1, 1],
  [2.32, 0.5, 0.75],
  [4.25, 0.3, 0.45],
  [6.63, 0.12, 0.25],
];
const WOOD: [number, number, number][] = [
  [1, 1, 1],
  [3.93, 0.34, 0.3],
  [9.2, 0.1, 0.12],
];
const drop = (f: number, at: number): Note[] => [
  { f, to: f * 2.3, at, d: 0.13, v: 0.34, up: 0.004 },
  { f: f * 1.5, to: f * 2.9, at: at + 0.05, d: 0.09, v: 0.12, up: 0.004 },
];

export const VOICES: Record<AlertService, Note[]> = {
  medicacao: [
    ...partials(659.25, 0, 1.5, BELL),
    ...partials(987.77, 0.24, 1.8, BELL),
    ...partials(659.25, 1.2, 1.2, BELL, 0.2),
    ...partials(987.77, 1.44, 1.6, BELL, 0.2),
  ],
  suplementos: [523.25, 659.25, 783.99, 1046.5].flatMap((f, i) =>
    partials(f, i * 0.13, 0.5, WOOD, 0.4),
  ),
  hidratacao: [...drop(520, 0), ...drop(690, 0.24), ...drop(460, 0.42), ...drop(820, 0.74)],
  alimentacao: [
    ...partials(1244.5, 0, 1.4, GLASS, 0.24),
    ...partials(1567.98, 0.2, 1.7, GLASS, 0.24),
  ],
  atividade: [
    { f: 150, to: 52, at: 0, d: 0.2, v: 0.6, up: 0.003 },
    { f: 150, to: 52, at: 0.22, d: 0.2, v: 0.6, up: 0.003 },
    { f: 392, at: 0.44, d: 0.16, v: 0.16, type: "triangle" },
    { f: 523.25, at: 0.56, d: 0.16, v: 0.16, type: "triangle" },
    { f: 783.99, at: 0.68, d: 0.45, v: 0.2, type: "triangle" },
  ],
  sono: [783.99, 659.25, 587.33, 493.88, 392].flatMap((f, i): Note[] => [
    { f, at: i * 0.34, d: 1.5, v: 0.15, up: 0.05 },
    { f: f * 2, at: i * 0.34, d: 0.8, v: 0.04, up: 0.05 },
  ]),
  cozinha: [0, 0.75, 1.5].flatMap((start) =>
    Array.from({ length: 7 }, (_, i): Note => ({
      f: i % 2 ? 2093 : 1760,
      at: start + i * 0.062,
      d: 0.08,
      v: 0.2,
      type: "triangle",
    })),
  ),
  agenda: [
    { f: 587.33, at: 0, d: 0.35, v: 0.24, up: 0.012 },
    { f: 880, at: 0.17, d: 0.6, v: 0.24, up: 0.012 },
  ],
  limite: [0, 0.34, 0.68].flatMap((at): Note[] => [
    { f: 329.63, at, d: 0.17, v: 0.3, type: "triangle" },
    { f: 246.94, at: at + 0.16, d: 0.2, v: 0.32, type: "triangle" },
  ]),
  meta: [
    ...[523.25, 659.25, 783.99].map((f, i): Note => ({
      f,
      at: i * 0.1,
      d: 0.3,
      v: 0.18,
      type: "triangle",
    })),
    ...[523.25, 659.25, 783.99, 1046.5].map((f): Note => ({ f, at: 0.34, d: 1.4, v: 0.13 })),
  ],
  mensagem: [
    { f: 420, to: 880, at: 0, d: 0.1, v: 0.32, up: 0.006 },
    { f: 620, to: 1240, at: 0.12, d: 0.12, v: 0.28, up: 0.006 },
  ],
  pedido: [
    { f: 2600, at: 0, d: 0.05, v: 0.12, type: "square" },
    { f: 1900, at: 0.07, d: 0.05, v: 0.1, type: "square" },
    ...partials(1318.51, 0.17, 1.1, BELL, 0.24),
    ...partials(1760, 0.24, 1.2, BELL, 0.22),
  ],
};

export function playNotes(notes: Note[], volume = alertPrefs().volume): boolean {
  const audio = unlockAudio();
  if (!audio || !bus || audio.state !== "running") return false;
  // A curva quadrática acompanha melhor o que o ouvido percebe como "metade".
  bus.gain.setValueAtTime(Math.max(0.0001, volume * volume * 1.5), audio.currentTime);
  const zero = audio.currentTime + 0.02;
  for (const n of notes) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const t = zero + n.at;
    const up = n.up ?? 0.006;
    osc.type = n.type ?? "sine";
    osc.frequency.setValueAtTime(n.f, t);
    if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, t + n.d * 0.85);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(n.v ?? 0.25, t + up);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + up + n.d);
    osc.connect(gain).connect(bus);
    osc.start(t);
    osc.stop(t + up + n.d + 0.03);
  }
  return true;
}

export const soundOf = (service: AlertService, p = alertPrefs()) => p.on && !p.mute[service];
/** Toca o som do serviço respeitando o que a pessoa silenciou. `test` toca sempre. */
export function playService(service: AlertService, test = false) {
  if (!test && !soundOf(service)) return;
  const volume = alertPrefs().volume;
  if (playNotes(VOICES[service], test ? Math.max(0.35, volume) : volume)) return;
  if (!test) waiting = { service, at: Date.now() };
  else window.setTimeout(() => playNotes(VOICES[service], Math.max(0.35, volume)), 120);
}

/* ── Avisos ── */
export type CareAlert = {
  /** Mesmo id não avisa duas vezes, nem em outra aba. */
  id: string;
  service: AlertService;
  title: string;
  detail?: string;
  at: number;
  /** Texto do botão principal; sem ele, abre a área do serviço. */
  action?: string;
};
const FIRED_KEY = "nv-alerts-fired";
const LOG_KEY = "nv-alerts-log";
const DAY = 86_400_000;
const memory = new Set<string>();

function read<T>(key: string, empty: T): T {
  try {
    return (JSON.parse(window.localStorage.getItem(key) ?? "null") as T) ?? empty;
  } catch {
    return empty;
  }
}
function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sem armazenamento */
  }
}
/** Marca o aviso como dado. Devolve falso se ele já saiu neste aparelho. */
export function claimAlert(id: string, now = Date.now()): boolean {
  if (memory.has(id)) return false;
  const fired = read<Record<string, number>>(FIRED_KEY, {});
  memory.add(id);
  if (now - (Number(fired[id]) || 0) < DAY) return false;
  const kept = Object.fromEntries(Object.entries(fired).filter(([, t]) => now - Number(t) < DAY));
  write(FIRED_KEY, { ...kept, [id]: now });
  return true;
}
/** Um cuidado por serviço e por minuto: várias telas podem calcular o mesmo horário. */
export const dueId = (service: AlertService, when: number) =>
  `${service}:${Math.round(when / 60_000)}`;

/** Com o vigia global ligado, os relógios de cada tela não repetem o aviso. */
let hubs = 0;
export const careHubOn = () => hubs > 0;
export function holdCareHub() {
  hubs += 1;
  return () => {
    hubs -= 1;
  };
}

type Listener = (a: CareAlert) => void;
const listeners = new Set<Listener>();
export function onAlert(f: Listener) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
let log: CareAlert[] | null = null;
const logWatchers = new Set<() => void>();
const EMPTY: CareAlert[] = [];
export function alertLog(): CareAlert[] {
  if (typeof window === "undefined") return EMPTY;
  log ??= read<CareAlert[]>(LOG_KEY, []).filter(
    (a) => a && ALERT_SERVICES[a.service] && Date.now() - a.at < DAY,
  );
  return log;
}
function setLog(next: CareAlert[]) {
  log = next;
  write(LOG_KEY, next);
  logWatchers.forEach((f) => f());
}
export const clearAlertLog = () => setLog([]);
export const useAlertLog = () =>
  useSyncExternalStore(
    (f) => {
      logWatchers.add(f);
      return () => {
        logWatchers.delete(f);
      };
    },
    alertLog,
    () => EMPTY,
  );

const BUZZ: Partial<Record<AlertService, number[]>> = {
  medicacao: [180, 90, 180],
  limite: [240, 80, 240],
  cozinha: [120, 60, 120, 60, 120],
  hidratacao: [60, 50, 60],
  sono: [40],
};
/** Som, vibração, aviso na tela e, com o app em segundo plano, notificação do aparelho. */
export function fireAlert(a: Omit<CareAlert, "at"> & { at?: number }): boolean {
  if (typeof window === "undefined" || !claimAlert(a.id)) return false;
  const alert: CareAlert = { ...a, at: a.at ?? Date.now() };
  setLog([alert, ...alertLog()].slice(0, 30));
  playService(a.service);
  if (soundOf(a.service)) {
    try {
      navigator.vibrate?.(BUZZ[a.service] ?? [90, 60, 90]);
    } catch {
      /* sem vibração */
    }
  }
  if (document.visibilityState !== "visible") notify(alert);
  listeners.forEach((f) => f(alert));
  return true;
}
function notify(a: CareAlert) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const title = `NextVita · ${a.title}`;
    const options = {
      body: a.detail ?? ALERT_SERVICES[a.service].label,
      tag: a.id,
      icon: "/caredigital-icon.svg",
    };
    // No Android a página não pode criar a notificação sozinha: quem mostra é o app instalado.
    const worker = navigator.serviceWorker?.controller ? navigator.serviceWorker.ready : null;
    if (worker) void worker.then((r) => r.showNotification(title, options)).catch(() => undefined);
    else new Notification(title, options);
  } catch {
    /* sem notificação */
  }
}

/** Categoria da agenda → serviço do aviso. */
export const SERVICE_OF: Record<string, AlertService> = {
  medicacao: "medicacao",
  hidratacao: "hidratacao",
  refeicao: "alimentacao",
  outro: "suplementos",
};

type Snoozed = Omit<CareAlert, "at"> & { due: number };
const SNOOZE_KEY = "nv-alerts-snoozed";
/** Adia o aviso; guardado no aparelho para valer mesmo trocando de tela ou recarregando. */
export function snoozeAlert(a: Omit<CareAlert, "at">, minutes: number) {
  const due = Date.now() + minutes * 60_000;
  const id = `${a.id.replace(/~\d+$/, "")}~${Math.round(due / 1000)}`;
  const { service, title, detail, action } = a;
  write(SNOOZE_KEY, [
    ...read<Snoozed[]>(SNOOZE_KEY, []),
    { id, service, title, detail, action, due },
  ]);
}
/** Dispara os adiados que venceram; chamado pelo vigia global. */
export function flushSnoozed(now = Date.now()) {
  const all = read<Snoozed[]>(SNOOZE_KEY, []);
  const ready = all.filter((s) => s.due <= now);
  if (!ready.length) return;
  write(
    SNOOZE_KEY,
    all.filter((s) => s.due > now),
  );
  for (const { due, ...a } of ready) if (now - due < 30 * 60_000) fireAlert(a);
}
