import type { CSSProperties, ReactNode } from "react";
import { MenuIcon, type MenuArt } from "../MenuIcon";
import type { StoreCategory } from "@/lib/store";

/** Ícone e cor de cada departamento da loja. */
export const departments: Record<
  StoreCategory | "promocoes" | "todos",
  { icon: MenuArt; color: string }
> = {
  todos: { icon: "destaques", color: "#e0a100" },
  promocoes: { icon: "promocoes", color: "#e0a100" },
  suplementos: { icon: "massa", color: "#e07a2f" },
  vitaminas: { icon: "medicacao", color: "#d9485f" },
  nutricao: { icon: "alimentacao", color: "#3a9d5d" },
  fitoterapicos: { icon: "ervas", color: "#2f8f4e" },
  "roupas-masculinas": { icon: "masculino", color: "#2f7fd1" },
  "roupas-femininas": { icon: "feminino", color: "#c2479a" },
  acessorios: { icon: "esporte", color: "#c98a1b" },
};

/** Fundo suave da cor informada, igual nos dois temas. */
export const wash = (color: string, pct = 16): CSSProperties => ({
  background: `color-mix(in srgb, ${color} ${pct}%, var(--card))`,
});

/** Ícone sobre um azulejo da cor da área. */
export function ArtTile({
  icon,
  color = "var(--primary)",
  size = 40,
}: {
  icon: MenuArt;
  color?: string;
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-xl"
      style={{ ...wash(color, 14), width: size, height: size }}
    >
      <MenuIcon name={icon} size={Math.round(size * 0.64)} color={color} />
    </span>
  );
}

/** Título de seção em uma linha: nome, complemento curto e ações à direita. */
export function SecHead({
  id,
  title,
  sub,
  children,
}: {
  id: string;
  title: string;
  sub?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
      <div className="min-w-0 flex-[1_1_13rem] sm:flex sm:items-baseline sm:gap-2.5">
        <h2
          id={id}
          className="shrink-0 font-display text-[1.05rem] font-extrabold tracking-tight sm:text-lg"
        >
          {title}
        </h2>
        {sub && <p className="min-w-0 text-[13px] text-muted-foreground sm:truncate">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

/** Linha com ícone 3D, título e uma frase: benefícios, passos e fatos das lojas. */
export function ArtRow({
  icon,
  color,
  title,
  text,
  size = 40,
  className = "",
}: {
  icon: MenuArt;
  color?: string;
  title: string;
  text: ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 items-center gap-3 ${className}`}>
      <ArtTile icon={icon} color={color} size={size} />
      <span className="min-w-0 leading-tight">
        <strong className="block text-sm font-bold">{title}</strong>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-muted-foreground">
          {text}
        </span>
      </span>
    </div>
  );
}
