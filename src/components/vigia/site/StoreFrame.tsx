import type { ReactNode } from "react";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import type { MenuArt } from "../MenuIcon";
import { ArtRow } from "./kit";

export type StoreSort = "relevancia" | "menor" | "desconto";

type Props = {
  onBack: () => void;
  logo: ReactNode;
  name: string;
  verified?: boolean;
  meta: string;
  about?: string | null;
  /** Foto de capa enviada pela loja. */
  cover?: string | null;
  status?: { open: boolean; text: string };
  facts: { icon: MenuArt; title: string; text: string }[];
  note?: ReactNode;
  actions: ReactNode;
  cats: { key: string; label: string; n: number }[];
  cat: string;
  onCat: (key: string) => void;
  sort: StoreSort;
  onSort: (sort: StoreSort) => void;
  children: ReactNode;
};

/** Interior de uma loja: dados e categorias numa coluna fixa, capa e produtos ao lado. */
export function StoreFrame(p: Props) {
  const total = p.cats[0]?.n ?? 0;
  const current = p.cats.find((c) => c.key === p.cat) ?? p.cats[0];
  return (
    <div className="grid min-w-0 items-start gap-2.5 max-md:px-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside
        aria-label={`Sobre a loja ${p.name}`}
        className="grid min-w-0 gap-3 rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-0"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={p.onBack}
            className="inline-flex min-h-8 items-center gap-1.5 text-[13px] font-semibold text-primary"
          >
            <ArrowLeft size={15} aria-hidden="true" /> Loja NextVita
          </button>
          {p.note}
        </div>
        <div className="flex min-w-0 items-center gap-3">
          {p.logo}
          <div className="min-w-0">
            <h1 className="flex items-center gap-1.5 font-display text-lg font-extrabold leading-tight tracking-tight">
              <span className="min-w-0 break-words">{p.name}</span>
              {p.verified && (
                <BadgeCheck
                  size={17}
                  className="shrink-0 text-primary"
                  aria-label="Loja verificada"
                />
              )}
            </h1>
            <p className="text-[13px] text-muted-foreground">{p.meta}</p>
          </div>
        </div>
        {p.status && (
          <p className="flex items-center gap-2 text-[13px]">
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${p.status.open ? "bg-emerald-500" : "bg-amber-500"}`}
            />
            <strong className="shrink-0">
              {p.status.open ? "Aberta agora" : "Fechada no momento"}
            </strong>
            <span className="min-w-0 truncate text-muted-foreground" title={p.status.text}>
              {p.status.text}
            </span>
          </p>
        )}
        {p.about && (
          <p className="line-clamp-3 text-[13px] leading-snug text-muted-foreground">{p.about}</p>
        )}
        <div className="relative flex gap-1.5">{p.actions}</div>
        <ul className="grid grid-cols-2 gap-2.5 border-t border-border pt-3 md:max-lg:grid-cols-4 lg:grid-cols-1">
          {p.facts.map((f) => (
            <li key={f.title + f.text} className="min-w-0">
              <ArtRow icon={f.icon} title={f.title} text={f.text} size={36} />
            </li>
          ))}
        </ul>
        {p.cats.length > 2 && (
          <div
            role="group"
            aria-label="Categorias"
            className="-mx-1 grid gap-0.5 border-t border-border pt-2 max-lg:hidden"
          >
            {p.cats.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={p.cat === c.key}
                onClick={() => p.onCat(c.key)}
                className={`flex h-9 items-center justify-between rounded-lg px-2.5 text-[13px] font-semibold transition-colors ${p.cat === c.key ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
              >
                <span className="truncate">{c.label}</span>
                <span className="tabular-nums">{c.n}</span>
              </button>
            ))}
          </div>
        )}
      </aside>

      <div className="grid min-w-0 gap-2.5">
        {p.cover && (
          <img
            src={p.cover}
            alt=""
            className="h-24 w-full rounded-2xl bg-muted object-cover sm:h-36 xl:h-40"
          />
        )}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Categorias"
            className={`flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none] lg:hidden ${p.cats.length > 2 ? "" : "hidden"}`}
          >
            {p.cats.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={p.cat === c.key}
                onClick={() => p.onCat(c.key)}
                className={`h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold ${p.cat === c.key ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card text-muted-foreground"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <h2
            className={`font-display text-lg font-extrabold tracking-tight ${p.cats.length > 2 ? "max-lg:sr-only" : ""}`}
          >
            {current && current.key !== "todos" ? current.label : "Produtos"}{" "}
            <span className="text-sm font-semibold tabular-nums text-muted-foreground">
              {current?.n ?? total}
            </span>
          </h2>
          <label className="flex shrink-0 items-center gap-2 text-[13px] text-muted-foreground">
            <span className="max-sm:sr-only">Ordenar</span>
            <select
              value={p.sort}
              onChange={(e) => p.onSort(e.target.value as StoreSort)}
              className="h-9 rounded-lg border border-input bg-card px-2.5 text-[13px] font-semibold text-foreground"
            >
              <option value="relevancia">Relevância</option>
              <option value="menor">Menor preço</option>
              <option value="desconto">Maior desconto</option>
            </select>
          </label>
        </div>
        {p.children}
      </div>
    </div>
  );
}

/** Grade de produtos: com poucos itens, os cartões crescem e ocupam a largura toda. */
export const productGrid = (n: number) =>
  `grid grid-cols-2 gap-2.5 ${n <= 4 ? "sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] [&_.nv-prod-pic]:sm:h-56" : "sm:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] [&_.nv-prod-pic]:sm:h-40"} [&_.nv-prod-pic]:h-36`;
