import { useState } from "react";
import { X } from "lucide-react";
import { FoodThumb } from "./FoodArt";
import type { PlateItem } from "./PlateBuilder";

const nf = (n: number) => Math.round(n).toLocaleString("pt-BR");

/** Posição de cada alimento no prato (em % do prato), por quantidade de itens. */
const spots: [number, number][][] = [
  [[50, 50]],
  [
    [33, 50],
    [67, 50],
  ],
  [
    [33, 38],
    [67, 38],
    [50, 68],
  ],
  [
    [34, 34],
    [66, 34],
    [34, 66],
    [66, 66],
  ],
  [
    [50, 27],
    [73, 45],
    [64, 71],
    [36, 71],
    [27, 45],
  ],
  [
    [50, 25],
    [72, 38],
    [72, 63],
    [50, 76],
    [28, 63],
    [28, 38],
  ],
  [
    [50, 50],
    [50, 23],
    [74, 37],
    [74, 64],
    [50, 77],
    [26, 64],
    [26, 37],
  ],
];
const bases = [66, 43, 40, 37, 34, 32, 30];

/**
 * Prato ao vivo: cada alimento entra com a própria foto, no tamanho da porção.
 * Aceita alimentos arrastados da lista; tocar num deles mostra o que é e permite tirar.
 */
export function LivePlate({
  items,
  onDropText,
  onRemove,
}: {
  items: PlateItem[];
  onDropText: (text: string) => void;
  onRemove: (item: PlateItem) => void;
}) {
  const [over, setOver] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const keyOf = (item: PlateItem) => `${item.food.id}-${item.idx}-${item.j}`;
  const active = items.find((item) => keyOf(item) === picked) ?? null;
  // Os sete maiores vão ao prato; os demais seguem na lista logo abaixo.
  const shown = [...items].sort((a, b) => b.food.grams - a.food.grams).slice(0, 7);
  const layout = spots[Math.max(0, shown.length - 1)];
  const base = bases[Math.max(0, shown.length - 1)];
  const heaviest = Math.max(1, ...shown.map((item) => item.food.grams));

  return (
    <div className="nv-pl">
      <div
        className="nv-pl-dish"
        data-over={over || undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const text = e.dataTransfer.getData("text/x-nv-food");
          if (text) onDropText(text);
        }}
      >
        {shown.map((item, i) => {
          const name = item.food.name.split(",")[0];
          const size = base * (0.78 + 0.22 * Math.sqrt(item.food.grams / heaviest));
          return (
            <button
              key={keyOf(item)}
              type="button"
              aria-label={`No prato: ${name}, ${nf(item.food.grams)} g`}
              aria-current={picked === keyOf(item) ? "true" : undefined}
              onClick={() => setPicked(picked === keyOf(item) ? null : keyOf(item))}
              style={{ left: `${layout[i][0]}%`, top: `${layout[i][1]}%`, width: `${size}%` }}
            >
              <FoodThumb text={item.food.name} className="size-full" />
            </button>
          );
        })}
        {!items.length && (
          <p>
            Toque num alimento
            <span className="hidden lg:inline"> ou arraste até aqui</span>
          </p>
        )}
      </div>
      {active ? (
        <p className="nv-pl-cap">
          <span>
            <strong>{active.food.name.split(",")[0]}</strong> {nf(active.food.grams)} g ·{" "}
            {nf(active.food.nutrients.kcal)} kcal · {nf(active.food.nutrients.protein)} g de
            proteína
          </span>
          <button
            type="button"
            onClick={() => {
              onRemove(active);
              setPicked(null);
            }}
          >
            <X size={14} aria-hidden="true" /> Tirar
          </button>
        </p>
      ) : null}
    </div>
  );
}
