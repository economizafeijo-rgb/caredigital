import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, PencilLine, ShieldCheck, Trash2, X, type LucideIcon } from "lucide-react";
import { LiveScene, type SceneKind } from "./LiveScene";
import { StagePhoto } from "./LiveStage";

type Item = { label: string; value: number; color: string };
type Area = {
  key: string;
  label: string;
  /** Cena animada da área; sem cena, a janela usa só o ícone com o anel que se desenha. */
  scene?: SceneKind | "run";
  color: string;
  level?: number;
  items?: Item[];
  /** Encontra no texto a quantidade que merece destaque (250 ml, 80,4 kg…). */
  amount?: RegExp;
};

const AREAS = {
  agua: {
    key: "agua",
    label: "Hidratação",
    scene: "liquid",
    color: "#38bdf8",
    level: 0.5,
    amount: /\d[\d.,]*\s?(?:ml|litros?|l)\b/i,
  },
  peso: {
    key: "peso",
    label: "Peso",
    scene: "scale",
    color: "#c084fc",
    level: 0.55,
    amount: /\d[\d.,]*\s?kg\b/i,
  },
  sono: {
    key: "sono",
    label: "Sono",
    scene: "sky",
    color: "#a5b4fc",
    level: 0.8,
    amount: /\d+\s?h(?:\s?\d+(?:\s?min)?)?\b/i,
  },
  atividade: {
    key: "atividade",
    label: "Atividade",
    scene: "run",
    color: "#fb923c",
    level: 0.6,
    amount: /\d[\d.,]*\s?(?:km|min(?:utos)?)\b/i,
  },
  remedio: {
    key: "remedio",
    label: "Medicação",
    scene: "pills",
    color: "#fb7185",
    level: 0.6,
    items: [{ label: "tomada", value: 5, color: "#fb7185" }],
    amount: /\d[\d.,]*\s?(?:mg|mcg|ml|gotas|comprimidos?|cápsulas?)\b/i,
  },
  suplemento: {
    key: "suplemento",
    label: "Suplementos",
    scene: "pills",
    color: "#c084fc",
    level: 0.6,
    items: [{ label: "tomada", value: 5, color: "#c084fc" }],
    amount: /\d[\d.,]*\s?(?:mg|mcg|g|ui|ml|cápsulas?)\b/i,
  },
  comida: {
    key: "comida",
    label: "Alimentação",
    scene: "food",
    color: "#fbbf24",
    level: 0.6,
    items: [
      { label: "Proteína", value: 5, color: "#fb7185" },
      { label: "Carboidrato", value: 6, color: "#fbbf24" },
      { label: "Gordura", value: 4, color: "#a5b4fc" },
    ],
    amount: /\d[\d.,]*\s?(?:g|gramas|kcal)\b/i,
  },
} satisfies Record<string, Area>;
const GENERIC: Area = { key: "geral", label: "Confirmação", color: "#3fe0c8" };

const DRINKS: [RegExp, string][] = [
  [/caf[ée]|cappuccino/, "#b98352"],
  [/leite|iogurte|vitamina/, "#e2e8f0"],
  [/suco|laranja|energ[ée]tico/, "#fbbf24"],
  [/ch[áa]\b|mate/, "#a3b86c"],
  [/vinho|açaí/, "#a8476a"],
  [/cerveja|chopp?/, "#eab308"],
];

/** Descobre a área (água, peso, sono…) pelo texto da própria confirmação. */
export function confirmArea(text: string): Area {
  const t = text.toLowerCase();
  if (/sono|dormi/.test(t)) return AREAS.sono;
  if (/\bpeso\b|\bkg\b|altura/.test(t)) return AREAS.peso;
  if (/suplement/.test(t)) return AREAS.suplemento;
  if (/dose|medica|remédio|remedio|programaç/.test(t)) return AREAS.remedio;
  if (/atividade|treino|exerc|caminhada/.test(t)) return AREAS.atividade;
  if (/refei|prato|aliment|consumo|\bg de\b|\bgramas\b|cardápio|cardapio/.test(t))
    return AREAS.comida;
  if (/água|agua|\bml\b|bebida|líquido|liquido|chá|hidrat/.test(t)) {
    const drink = /água|agua/.test(t) ? undefined : DRINKS.find(([word]) => word.test(t));
    return drink ? { ...AREAS.agua, label: "Bebida", color: drink[1] } : AREAS.agua;
  }
  return GENERIC;
}

/**
 * Fundo e comportamento comuns às janelas de confirmação: Esc fecha, Tab fica dentro da janela e o
 * foco volta para onde estava. No celular ela sobe de baixo, perto do polegar.
 */
export function DialogFrame({
  onClose,
  role = "dialog",
  z = 12000,
  children,
  ...aria
}: {
  /** Sem função, a janela não fecha por Esc (gravação em andamento). */
  onClose?: () => void;
  role?: "dialog" | "alertdialog";
  z?: number;
  children: ReactNode;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [before] = useState(() =>
    typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null),
  );
  useEffect(() => {
    // Campo de texto primeiro; sem ele, o botão indicado.
    const box = root.current;
    (
      box?.querySelector<HTMLElement>("input") ?? box?.querySelector<HTMLElement>("[data-focus]")
    )?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // A janela de baixo não pode fechar junto.
        e.stopImmediatePropagation();
        close.current?.();
        return;
      }
      if (e.key !== "Tab" || !root.current) return;
      const stops = [
        ...root.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, select, a"),
      ];
      const first = stops[0];
      const last = stops[stops.length - 1];
      const inside = root.current.contains(document.activeElement);
      if (e.shiftKey ? !inside || document.activeElement === first : !inside) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [before]);
  return (
    <div
      ref={root}
      role={role}
      aria-modal="true"
      data-nofit=""
      {...aria}
      className="nv-dlg"
      style={{ maxWidth: "100vw", zIndex: z }}
    >
      {children}
    </div>
  );
}

/** Os dois botões de toda confirmação, sempre no mesmo lugar e tamanho. */
export function ConfirmActions({
  label,
  danger = false,
  busy = false,
  onCancel,
  onConfirm,
}: {
  label: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="nv-dlg-actions">
      {/* Ao excluir, o foco começa em Cancelar: um Enter apressado não apaga nada. */}
      <button type="button" data-focus={danger || undefined} disabled={busy} onClick={onCancel}>
        Cancelar
      </button>
      <button
        type="button"
        data-focus={!danger || undefined}
        disabled={busy}
        onClick={onConfirm}
        data-tone={danger ? "danger" : "primary"}
      >
        {danger ? (
          <Trash2 size={17} aria-hidden="true" />
        ) : (
          <Check size={18} strokeWidth={2.6} aria-hidden="true" />
        )}
        {busy ? "Salvando…" : label}
      </button>
    </div>
  );
}

/**
 * Cartão de confirmação. Registros de saúde trazem a cena viva da área com a quantidade em
 * destaque; as demais confirmações usam um ícone cujo anel se desenha ao abrir.
 */
export function ConfirmCard({
  title,
  lines,
  area = GENERIC,
  danger = false,
  edit = false,
  onClose,
  children,
  footer,
  titleId,
}: {
  title: string;
  lines: ReactNode[];
  area?: Area;
  danger?: boolean;
  /** Janela que pede um texto ou valor. */
  edit?: boolean;
  onClose?: () => void;
  children?: ReactNode;
  footer: ReactNode;
  titleId?: string;
}) {
  // A cena parte do vazio e enche; ao excluir, faz o contrário.
  const [level, setLevel] = useState(danger ? (area.level ?? 0) : 0);
  useEffect(() => {
    const t = window.setTimeout(() => setLevel(danger ? 0 : (area.level ?? 0)), danger ? 420 : 60);
    return () => window.clearTimeout(t);
  }, [danger, area.level]);
  const text = lines.filter((l): l is string => typeof l === "string").join(" ");
  const amount = area.amount?.exec(text)?.[0];
  const Icon: LucideIcon = danger ? Trash2 : edit ? PencilLine : ShieldCheck;
  const tone = danger ? "var(--destructive)" : "var(--primary)";
  return (
    <div className="nv-dlg-card" style={{ "--tone": tone } as CSSProperties}>
      {area.scene && (
        <div className="nv-dlg-scene nv-dark">
          {area.scene === "run" ? (
            <StagePhoto kind="run" />
          ) : (
            <LiveScene
              kind={area.scene}
              value={level}
              color={area.color}
              items={area.items}
              label={`Animação de ${area.label.toLowerCase()}`}
              intro={!danger}
              className={area.scene === "scale" ? "!left-auto right-0 !w-[62%]" : ""}
            />
          )}
          <div className="nv-dlg-amount">
            <span>{area.label}</span>
            {amount && <strong>{amount}</strong>}
          </div>
        </div>
      )}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="nv-dlg-x"
          data-scene={Boolean(area.scene)}
        >
          <X size={17} aria-hidden="true" />
        </button>
      )}
      <div className="nv-dlg-body">
        {!area.scene && (
          <span className="nv-dlg-icon" aria-hidden="true">
            <svg viewBox="0 0 56 56">
              <circle cx="28" cy="28" r="26" pathLength="1" />
            </svg>
            <Icon size={22} />
          </span>
        )}
        <h2 id={titleId}>{title}</h2>
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        {children}
        {footer}
      </div>
    </div>
  );
}
