import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Check, Info, LockKeyhole, LockKeyholeOpen, X } from "lucide-react";
import {
  ConfirmActions,
  ConfirmCard,
  confirmArea,
  DialogFrame,
} from "@/components/vigia/ConfirmCard";

type DialogRequest = {
  id: number;
  kind: "confirm" | "prompt" | "unlock";
  title: string;
  message: string;
  danger?: boolean;
  confirmLabel?: string;
  placeholder?: string;
  initial?: string;
  secret?: boolean;
  resolve: (value: boolean | string | null) => void;
};
const DialogContext = createContext<{
  confirm: (
    title: string,
    message: string,
    danger?: boolean,
    confirmLabel?: string,
  ) => Promise<boolean>;
  prompt: (
    title: string,
    message: string,
    placeholder?: string,
    initial?: string,
    secret?: boolean,
  ) => Promise<string | null>;
  /** Trava contra toque sem querer: só libera segurando o botão. */
  unlock: (title: string, message: string) => Promise<boolean>;
  /** Aviso rápido de confirmação (registro salvo, alterado, excluído…). */
  notify: (message: string, tone?: NoticeTone) => void;
} | null>(null);
type NoticeTone = "success" | "danger" | "info";
type Notice = { id: number; message: string; tone: NoticeTone };
export function useDialog() {
  const value = useContext(DialogContext);
  if (!value) throw new Error("useDialog must be used inside DialogProvider");
  return value;
}
export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const notify = (message: string, tone: NoticeTone = "success") => {
    const id = Date.now() + Math.random();
    setNotices((list) => [...list.slice(-2), { id, message, tone }]);
  };
  const confirm = (title: string, message: string, danger = false, confirmLabel?: string) =>
    new Promise<boolean>((resolve) =>
      setRequest({
        id: Date.now() + Math.random(),
        kind: "confirm",
        title,
        message,
        danger,
        confirmLabel,
        resolve: (value) => resolve(Boolean(value)),
      }),
    );
  const unlock = (title: string, message: string) =>
    new Promise<boolean>((resolve) =>
      setRequest({
        id: Date.now() + Math.random(),
        kind: "unlock",
        title,
        message,
        resolve: (value) => resolve(value === true),
      }),
    );
  const prompt = (title: string, message: string, placeholder = "", initial = "", secret = false) =>
    new Promise<string | null>((resolve) =>
      setRequest({
        id: Date.now() + Math.random(),
        kind: "prompt",
        title,
        message,
        placeholder,
        initial,
        secret,
        resolve: (value) => resolve(typeof value === "string" ? value : null),
      }),
    );
  const close = (value: boolean | string | null) => {
    request?.resolve(value);
    setRequest(null);
  };
  return (
    <DialogContext.Provider value={{ confirm, prompt, unlock, notify }}>
      {children}
      <NoticeStack
        notices={notices}
        dismiss={(id) => setNotices((list) => list.filter((n) => n.id !== id))}
      />
      {request && <DialogOverlay key={request.id} request={request} close={close} />}
    </DialogContext.Provider>
  );
}
function NoticeStack({ notices, dismiss }: { notices: Notice[]; dismiss: (id: number) => void }) {
  return (
    <div className="nv-toasts" role="status" aria-live="polite">
      {notices.map((n) => (
        <NoticeItem key={n.id} notice={n} dismiss={dismiss} />
      ))}
    </div>
  );
}
function NoticeItem({ notice, dismiss }: { notice: Notice; dismiss: (id: number) => void }) {
  useEffect(() => {
    const t = window.setTimeout(() => dismiss(notice.id), 4200);
    return () => window.clearTimeout(t);
  }, [notice.id, dismiss]);
  return (
    <div className="nv-toast" data-tone={notice.tone}>
      <span className="nv-toast-icon" aria-hidden="true">
        {notice.tone === "danger" ? (
          <AlertTriangle size={17} />
        ) : notice.tone === "info" ? (
          <Info size={17} />
        ) : (
          <Check size={17} strokeWidth={3} className="nv-toast-check" />
        )}
      </span>
      <span className="min-w-0 flex-1">{notice.message}</span>
      <button type="button" onClick={() => dismiss(notice.id)} aria-label="Fechar aviso">
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
function DialogOverlay({
  request,
  close,
}: {
  request: DialogRequest;
  close: (value: boolean | string | null) => void;
}) {
  const [value, setValue] = useState(request.initial ?? "");
  const ask = request.kind === "prompt";
  const danger = Boolean(request.danger);
  return (
    <DialogFrame onClose={() => close(null)} aria-labelledby="nextvita-dialog-title">
      <ConfirmCard
        titleId="nextvita-dialog-title"
        title={request.title}
        lines={[request.message]}
        area={ask ? undefined : confirmArea(`${request.title} ${request.message}`)}
        danger={danger}
        edit={ask}
        onClose={() => close(null)}
        footer={
          request.kind === "unlock" ? (
            <HoldToUnlock onCancel={() => close(null)} onUnlock={() => close(true)} />
          ) : (
            <ConfirmActions
              label={request.confirmLabel ?? (ask ? "Confirmar" : danger ? "Excluir" : "Continuar")}
              danger={danger}
              onCancel={() => close(null)}
              onConfirm={() => close(ask ? value : true)}
            />
          )
        }
      >
        {ask && (
          <input
            onFocus={(e) => e.currentTarget.select()}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              close(value);
            }}
            placeholder={request.placeholder}
            aria-label={request.placeholder || request.title}
            type={request.secret ? "password" : "text"}
            inputMode={request.secret ? "numeric" : undefined}
            autoComplete="off"
            className="field mt-4 w-full"
          />
        )}
      </ConfirmCard>
    </DialogFrame>
  );
}

const HOLD_MS = 900;
/** Botão que precisa ficar pressionado para liberar; soltar antes volta ao começo. */
function HoldToUnlock({ onCancel, onUnlock }: { onCancel: () => void; onUnlock: () => void }) {
  const [state, setState] = useState<"idle" | "holding" | "open">("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const release = () => {
    setState("open");
    timer.current = window.setTimeout(onUnlock, 260);
  };
  const start = () => {
    if (state !== "idle") return;
    setState("holding");
    timer.current = window.setTimeout(release, HOLD_MS);
  };
  const stop = () => {
    if (state !== "holding") return;
    window.clearTimeout(timer.current);
    setState("idle");
  };
  const isKey = (e: React.KeyboardEvent) => e.key === "Enter" || e.key === " ";
  return (
    <div className="nv-dlg-actions">
      <button type="button" data-focus onClick={onCancel}>
        Cancelar
      </button>
      <button
        type="button"
        data-tone="primary"
        data-hold={state}
        className="nv-hold"
        style={{ "--hold": `${HOLD_MS}ms` } as React.CSSProperties}
        onPointerDown={(e) => !e.button && start()}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!isKey(e)) return;
          e.preventDefault();
          if (!e.repeat) start();
        }}
        onKeyUp={(e) => {
          if (!isKey(e)) return;
          e.preventDefault();
          stop();
        }}
        onBlur={stop}
        // Leitores de tela acionam sem ponteiro nem tecla: aí a própria ação já é deliberada.
        onClick={(e) => e.detail === 0 && state === "idle" && release()}
      >
        {state === "open" ? (
          <LockKeyholeOpen size={17} aria-hidden="true" />
        ) : (
          <LockKeyhole size={17} aria-hidden="true" />
        )}
        {state === "open" ? "Liberado" : "Segure para editar"}
      </button>
    </div>
  );
}
