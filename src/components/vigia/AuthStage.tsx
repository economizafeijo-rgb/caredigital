import { BellRing, ChartNoAxesCombined, ShieldCheck, Store } from "lucide-react";
import { LiveScene } from "./LiveScene";

export type AuthStatus = "idle" | "busy" | "error" | "success";

const TITLES: Record<string, string> = {
  login: "Bom ter você de volta.",
  signup: "Comece a cuidar da sua rotina hoje.",
  forgot: "Vamos recuperar o seu acesso.",
  reset: "Uma senha nova e pronto.",
};
const points = [
  { icon: BellRing, text: "Lembretes de remédio, água e refeições no horário certo" },
  { icon: ChartNoAxesCombined, text: "Sono, peso e treinos em gráficos fáceis de ler" },
  { icon: Store, text: "Lojas de Feijó para pedir pelo app" },
];

/** Lado visual do acesso: a noite no lago. A lua sobe conforme o formulário é preenchido. */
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
  const caption =
    status === "success"
      ? "Acesso liberado. Abrindo o seu painel."
      : status === "busy"
        ? "Validando o seu acesso…"
        : "Seus dados são individuais e protegidos.";
  return (
    <aside className="nv-dark relative isolate min-h-44 overflow-hidden bg-[#070d14] text-white lg:min-h-0">
      <LiveScene
        kind="sky"
        value={status === "success" ? 1 : progress}
        color="#3f9f86"
        label="Lua sobre um lago à noite"
        className="-z-10"
      />
      <span className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-[#050a12] via-[#050a12]/60 to-transparent max-lg:hidden" />
      <div className="pointer-events-none flex h-full flex-col justify-between p-5 lg:p-9">
        <p className="max-w-[13ch] text-balance font-display text-[1.65rem] font-bold leading-[1.1] tracking-tight [text-shadow:0_1px_12px_rgb(4_8_14/.6)] lg:text-[2.5rem]">
          {TITLES[mode] ?? TITLES.login}
        </p>
        <div className="max-lg:hidden">
          <ul className="grid gap-3">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[14px] text-white/90">
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                {text}
              </li>
            ))}
          </ul>
          <p
            role="status"
            className="mt-6 flex items-center gap-2 border-t border-white/15 pt-4 text-[13px] text-white/75"
          >
            <ShieldCheck size={16} aria-hidden="true" /> {caption}
          </p>
        </div>
      </div>
    </aside>
  );
}
