import { FoodPhoto } from "./FoodPhoto";

/** Até três fotos lado a lado, a primeira em destaque. */
export function FoodCover({ names }: { names: string[] }) {
  const list = names.slice(0, 3);
  return (
    <span
      className="grid size-full gap-0.5"
      style={{
        gridTemplateColumns: list.length > 1 ? "1.7fr 1fr" : "1fr",
        gridTemplateRows: list.length > 2 ? "1fr 1fr" : "1fr",
      }}
    >
      {list.map((name, i) => (
        <span
          key={i}
          className="min-h-0 min-w-0 overflow-hidden"
          style={i === 0 && list.length > 2 ? { gridRow: "span 2" } : undefined}
        >
          <FoodPhoto
            name={name}
            className="size-full !rounded-none transition-transform duration-500 ease-out group-hover:scale-[1.06] motion-reduce:transform-none"
          />
        </span>
      ))}
    </span>
  );
}
