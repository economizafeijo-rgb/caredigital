import { useEffect } from "react";
import type { SceneKey } from "@/lib/care-now";

/** Foto de fundo de cada serviço: a cena nunca fica sobre um vazio. */
const PHOTO: Record<SceneKey, [src: string, position?: string]> = {
  metas: ["show-metricas", "70% 40%"],
  agua: ["fundo/agua", "50% 40%"],
  bebidas: ["alimentos/suco"],
  calorias: ["fundo/calorias"],
  proteina: ["alimentos/frango"],
  carbo: ["alimentos/pao"],
  gordura: ["alimentos/abacate"],
  sodio: ["alimentos/pipoca"],
  acucar: ["alimentos/bolochocolate"],
  medicacao: ["fundo/medicacao"],
  suplementos: ["show-suplementos", "50% 60%"],
  sono: ["show-sono"],
  atividade: ["cenas/corrida"],
  distancia: ["fundo/distancia"],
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
  "cafeina",
  "miccao",
  "atividade",
  "distancia",
  "batimentos",
]);

/** Deixa as fotos prontas: ao trocar de serviço a imagem nova aparece na hora. */
export function usePhotosReady() {
  useEffect(() => {
    const t = window.setTimeout(() => {
      for (const src of new Set(Object.values(PHOTO).map((p) => p[0])))
        new Image().src = `/images/${src}.webp`;
    }, 600);
    return () => window.clearTimeout(t);
  }, []);
}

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
