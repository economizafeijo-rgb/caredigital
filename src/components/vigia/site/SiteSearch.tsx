import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { categoryLabel, money, products } from "@/lib/store";
import { useLiveStores } from "../LiveStores";
import { openProduct } from "../StoreViews";

type Hit = { key: string; name: string; meta: string; img?: string | null; go: () => void };

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Busca do topo: produtos da vitrine, produtos das lojas parceiras e as próprias lojas. */
export function SiteSearch({ className = "" }: { className?: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const id = useId();
  const navigate = useNavigate();
  const { vendors, products: live } = useLiveStores();

  const hits = useMemo<Hit[]>(() => {
    const words = plain(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const match = (...text: (string | null | undefined)[]) => {
      const all = plain(text.filter(Boolean).join(" "));
      return words.every((w) => all.includes(w));
    };
    const visit = (slug: string) => () =>
      void navigate({ to: "/loja", search: { loja: slug } as never });
    return [
      ...vendors
        .filter((v) => match(v.name, v.city))
        .map((v) => ({
          key: `s-${v.id}`,
          name: v.name,
          meta: "Loja parceira",
          img: v.logo_url,
          go: visit(v.slug),
        })),
      ...live
        .filter((p) => match(p.name, p.vendor.name))
        .map((p) => ({
          key: `l-${p.id}`,
          name: p.name,
          meta: `${money(p.price_cents)}, ${p.vendor.name}`,
          img: p.image_url,
          go: visit(p.vendor.slug),
        })),
      ...products
        .filter((p) => match(p.name, categoryLabel[p.category]))
        .map((p) => ({
          key: p.id,
          name: p.name,
          meta: `${money(p.priceCents)}, ${categoryLabel[p.category]}`,
          img: p.img,
          go: () => openProduct(p.id),
        })),
    ].slice(0, 7);
  }, [q, vendors, live, navigate]);

  useEffect(() => setAt(0), [q]);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [open]);

  const pick = (h?: Hit) => {
    if (!h) return;
    setOpen(false);
    setQ("");
    h.go();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    if (e.key === "Enter") {
      e.preventDefault();
      pick(hits[at]);
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = hits.length;
      if (n) setAt((i) => (i + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
    }
  };
  const shown = open && q.trim().length > 0;

  return (
    <div ref={wrap} role="search" className={`relative ${className}`}>
      <Search
        size={17}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600"
      />
      <input
        type="text"
        role="combobox"
        aria-label="Buscar produtos e lojas"
        aria-expanded={shown}
        aria-controls={id}
        aria-activedescendant={shown && hits.length ? `${id}-${at}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="Buscar produtos e lojas"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        className="nv-search h-10 w-full rounded-[0.625rem] pl-10 pr-10 text-sm font-medium"
      />
      {q && (
        <button
          type="button"
          onClick={() => setQ("")}
          aria-label="Limpar busca"
          className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center text-slate-600"
        >
          <X size={16} />
        </button>
      )}
      {shown && (
        <ul
          id={id}
          role="listbox"
          aria-label="Resultados da busca"
          className="nv-pop absolute inset-x-0 top-full z-50 mt-1.5 max-h-[70dvh] overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-foreground shadow-pop"
        >
          {hits.map((h, i) => (
            <li
              key={h.key}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === at}
              onPointerEnter={() => setAt(i)}
              onClick={() => pick(h)}
              className={`flex cursor-pointer items-center gap-3 rounded-lg p-1.5 ${i === at ? "bg-muted" : ""}`}
            >
              <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-[#e9edea]">
                {h.img && <img src={h.img} alt="" className="size-full object-cover" />}
              </span>
              <span className="min-w-0 leading-tight">
                <strong className="block truncate text-sm font-semibold">{h.name}</strong>
                <span className="block truncate text-[13px] text-muted-foreground">{h.meta}</span>
              </span>
            </li>
          ))}
          {!hits.length && (
            <li className="px-3 py-4 text-center text-sm text-muted-foreground">
              Nada encontrado para “{q.trim()}”. Tente outro nome.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
