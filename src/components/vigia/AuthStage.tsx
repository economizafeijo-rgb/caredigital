import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { RealObject, type ObjectKind } from "./objects/RealObject";

export type AuthStatus = "idle" | "busy" | "error" | "success";

const TITLES: Record<string, string> = {
  login: "Bom ter você de volta",
  signup: "Comece a cuidar da sua rotina",
  forgot: "Vamos recuperar o seu acesso",
  reset: "Uma senha nova e pronto",
};
/** Um objeto por cuidado: o escolhido fica em destaque e enche conforme o formulário avança. */
const CARES: { object: ObjectKind; name: string; text: string; color: string }[] = [
  {
    object: "glass",
    name: "Água",
    text: "Cada copo registrado soma na meta do dia.",
    color: "#38bdf8",
  },
  { object: "pills", name: "Remédios", text: "Aviso na hora de cada dose.", color: "#fb7185" },
  {
    object: "heart",
    name: "Coração",
    text: "Batimentos ao vivo com o seu sensor.",
    color: "#e11d48",
  },
  {
    object: "moon",
    name: "Sono",
    text: "Horas dormidas e regularidade das noites.",
    color: "#a5b4fc",
  },
  { object: "scale", name: "Peso", text: "Cada pesagem no gráfico até a meta.", color: "#3fe0c8" },
];

/** Lado visual do acesso: os objetos do app, para girar e tocar. */
export function AuthStage({
  mode,
  progress,
  status,
}: {
  mode: string;
  /** 0 a 1: quanto do formulário já está válido. */
  progress: number;
  status: AuthStatus;
}) {
  const [at, setAt] = useState(0);
  const care = CARES[at];
  const level = status === "success" ? 1 : 0.3 + progress * 0.65;
  const caption =
    status === "success"
      ? "Acesso liberado. Abrindo o seu painel."
      : status === "busy"
        ? "Validando o seu acesso…"
        : "Seus dados são individuais e protegidos.";
  return (
    <aside className="nv-auth-stage nv-dark">
      <div className="nv-auth-say">
        <h2>{TITLES[mode] ?? TITLES.login}</h2>
        <p key={care.name} className="nv-auth-in">
          <b>{care.name}.</b> {care.text}
        </p>
      </div>
      <div className="nv-auth-object">
        <RealObject
          key={care.object}
          kind={care.object}
          level={level}
          color={care.color}
          text={care.object === "pills" ? "3/5" : care.object === "scale" ? "72.4" : undefined}
          label={`${care.name}: arraste para girar, toque para interagir`}
        />
      </div>
      <div role="group" aria-label="O que você acompanha no app" className="nv-auth-picks">
        {CARES.map((c, i) => (
          <button
            key={c.name}
            type="button"
            aria-current={i === at ? "true" : undefined}
            onClick={() => setAt(i)}
          >
            {c.name}
          </button>
        ))}
      </div>
      <p className="nv-auth-safe" aria-live="polite">
        <ShieldCheck size={16} aria-hidden="true" /> {caption}
      </p>
    </aside>
  );
}
