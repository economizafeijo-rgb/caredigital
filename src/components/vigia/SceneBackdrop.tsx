import type { SceneKey } from "@/lib/care-now";

/** Foto de fundo de cada serviço: a cena nunca fica sobre um vazio. */
const PHOTO: Record<SceneKey, [src: string, position?: string]> = {
  metas: ["show-metricas", "70% 40%"],
  agua: ["caredigital-hidratacao", "50% 40%"],
  bebidas: ["caredigital-hidratacao", "20% 60%"],
  calorias: ["caredigital-alimentacao"],
  proteina: ["painel-cardapios"],
  carbo: ["caredigital-biblioteca"],
  gordura: ["caredigital-biblioteca", "80% 70%"],
  sodio: ["caredigital-biblioteca", "20% 50%"],
  acucar: ["painel-cardapios", "20% 30%"],
  medicacao: ["caredigital-medicamentos"],
  suplementos: ["show-suplementos", "50% 60%"],
  sono: ["show-sono"],
  atividade: ["cenas/corrida"],
  distancia: ["cenas/trilha-caminhada"],
  peso: ["show-peso"],
  miccao: ["card-miccao", "50% 35%"],
  cafeina: ["card-cafeina", "50% 62%"],
  lactose: ["card-lactose", "50% 60%"],
  alcool: ["natal-ceia", "40% 50%"],
  batimentos: ["show-treinos"],
  medidas: ["show-treinos", "60% 50%"],
  sintomas: ["caredigital-historico"],
  agenda: ["painel-agenda", "20% 50%"],
  historico: ["show-metricas"],
};

/** Só o cenário aparece nítido; atrás de pratos e objetos a foto fica fora de foco. */
const SHARP = new Set<SceneKey>([
  "agua",
  "bebidas",
  "cafeina",
  "miccao",
  "atividade",
  "distancia",
  "batimentos",
]);

/** Fica atrás da cena; o véu na cor do painel mantém textos e números legíveis nos dois modos. */
export function SceneBackdrop({ scene }: { scene: SceneKey }) {
  const [src, position = "50% 50%"] = PHOTO[scene];
  return (
    <div key={scene} className="nv-back" data-soft={!SHARP.has(scene)} aria-hidden="true">
      <img
        src={`/images/${src}.webp`}
        alt=""
        decoding="async"
        draggable={false}
        style={{ objectPosition: position }}
      />
    </div>
  );
}
