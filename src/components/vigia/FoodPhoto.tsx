import { foodPhoto } from "@/lib/food-photo";
import { FoodThumb } from "./FoodArt";

/** Foto real do alimento; sem foto na biblioteca, usa a ilustração dele. */
export function FoodPhoto({ name, className = "size-10" }: { name: string; className?: string }) {
  const src = foodPhoto(name);
  if (!src) return <FoodThumb text={name} className={className} />;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      className={`shrink-0 rounded-xl object-cover ${className}`}
    />
  );
}
