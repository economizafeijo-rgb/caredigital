import { useEffect, useState } from "react";
import { Activity, Droplets, HeartPulse, Pill, Utensils, type LucideIcon } from "lucide-react";

export type AuthStatus = "idle" | "busy" | "error" | "success";

/** Uma foto por cuidado. `at` é o ponto da foto que não pode ser cortado. */
const CARES: { name: string; text: string; photo: string; at: string; icon: LucideIcon }[] = [
  {
    name: "Rotina",
    text: "Sua saúde inteira em um só lugar, no celular e no computador.",
    photo: "/images/gate-paciente.webp",
    at: "58% 30%",
    icon: HeartPulse,
  },
  {
    name: "Água",
    text: "Cada copo registrado soma na meta do dia.",
    photo: "/images/abertura/hidratacao.webp",
    at: "50% 55%",
    icon: Droplets,
  },
  {
    name: "Refeições",
    text: "Monte o prato e veja calorias e nutrientes na hora.",
    photo: "/images/abertura/alimentacao.webp",
    at: "50% 45%",
    icon: Utensils,
  },
  {
    name: "Remédios",
    text: "Aviso na hora de cada dose e histórico do que foi tomado.",
    photo: "/images/abertura/medicacao.webp",
    at: "50% 40%",
    icon: Pill,
  },
  {
    name: "Movimento",
    text: "Treinos com percurso, tempo e distância.",
    photo: "/images/abertura/treino.webp",
    at: "60% 50%",
    icon: Activity,
  },
];
const EVERY_MS = 6500;

/** Lado visual do acesso: fotos do que a pessoa acompanha no app. Troca sozinha até alguém escolher. */
export function AuthStage() {
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(true);
  /** Só baixa a foto quando ela vai aparecer. */
  const [seen, setSeen] = useState([0]);

  useEffect(() => {
    if (!auto || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setAt((n) => (n + 1) % CARES.length);
    }, EVERY_MS);
    return () => window.clearInterval(id);
  }, [auto]);
  useEffect(() => {
    setSeen((s) => [...new Set([...s, at, (at + 1) % CARES.length])]);
  }, [at]);

  const care = CARES[at];
  return (
    <aside className="nv-auth-stage nv-dark" aria-label="O que você acompanha no NextVita">
      {CARES.map((c, i) =>
        seen.includes(i) ? (
          <img
            key={c.name}
            src={c.photo}
            alt=""
            data-on={i === at || undefined}
            style={{ objectPosition: c.at }}
          />
        ) : null,
      )}
      <div className="nv-auth-say">
        <div key={care.name} className="nv-auth-in">
          <h2>{care.name}</h2>
          <p>{care.text}</p>
        </div>
        <div role="group" aria-label="Escolher o cuidado" className="nv-auth-picks">
          {CARES.map(({ name, icon: Icon }, i) => (
            <button
              key={name}
              type="button"
              aria-current={i === at ? "true" : undefined}
              onClick={() => {
                setAuto(false);
                setAt(i);
              }}
            >
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              {name}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
