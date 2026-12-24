import { Expand } from "lucide-react";
import { sceneOpen, type SceneKey } from "@/lib/care-now";
import { enterFullscreen, exitFullscreen, isFullscreen } from "@/lib/fullscreen";

let entered = false;
/** Abre a animação do serviço em tela cheia. Precisa sair direto do toque para o navegador aceitar. */
export function openScene(key: SceneKey, day?: string) {
  if (sceneOpen.get()) return;
  sceneOpen.set({ key, day });
  if (isFullscreen()) return;
  void enterFullscreen().then((ok) => {
    entered = ok;
    // Fechou antes de o navegador terminar de abrir: desfaz.
    if (ok && !sceneOpen.get()) closeScene();
  });
}
/** Só sai da tela cheia do navegador quando foi a cena que entrou nela. */
export function closeScene() {
  sceneOpen.set(null);
  if (!entered) return;
  entered = false;
  void exitFullscreen();
}

export function SceneButton({
  scene,
  day,
  className = "",
}: {
  scene: SceneKey;
  day?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label="Ver animação em tela cheia"
      title="Ver em tela cheia"
      onClick={() => openScene(scene, day)}
      className={`nv-scene-btn ${className}`}
    >
      <Expand size={16} aria-hidden="true" />
    </button>
  );
}
