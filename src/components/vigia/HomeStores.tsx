import { Link } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck } from "lucide-react";
import { products, vendors } from "@/lib/store";
import { segmentLabel } from "@/lib/marketplace";
import { useLiveStores } from "./LiveStores";
import { StoreLed } from "./store/StoreLed";
import { SecHead } from "./site/kit";

const STOP = new Set(["de", "da", "do", "das", "dos", "e", "&"]);
const initialsOf = (name: string) => {
  const w = name
    .replace(/[^\p{L}\p{N}\s&]/gu, "")
    .split(/\s+/)
    .filter((x) => x && !STOP.has(x.toLowerCase()));
  const two = w.length > 1 ? w[0][0] + w[1][0] : (w[0] ?? "?").slice(0, 2);
  return two.toUpperCase();
};

type StoreCard = {
  key: string;
  name: string;
  slug: string;
  logo?: string | null;
  meta: string;
  open?: boolean;
  verified?: boolean;
  count: number;
  thumbs: string[];
};

/** Lojas parceiras: os cartões dividem a largura toda e, quando são muitos, deslizam. */
export function HomeStores() {
  const { vendors: live, products: liveProducts } = useLiveStores();
  const hasLive = live.length > 0;
  const stores: StoreCard[] = hasLive
    ? live.map((v) => {
        const mine = liveProducts.filter((p) => p.vendor.id === v.id);
        return {
          key: v.id,
          name: v.name,
          slug: v.slug,
          logo: v.logo_url,
          meta: `${segmentLabel(v.segment)}, ${v.city.replace(", AC", "")}`,
          open: !!v.is_open,
          verified: !!v.verified,
          count: mine.length,
          thumbs: mine
            .map((p) => p.image_url)
            .filter((x): x is string => !!x)
            .slice(0, 3),
        };
      })
    : vendors.slice(0, 8).map((v) => ({
        key: v.id,
        name: v.name,
        slug: v.id,
        meta: `${v.sector}, ${v.city.replace(", AC", "")}`,
        count: 0,
        thumbs: products
          .filter((p) => p.vendorId === v.id)
          .slice(0, 3)
          .map((p) => p.img),
      }));
  return (
    <section aria-labelledby="lojas-title" className="flex h-full min-w-0 flex-col">
      <SecHead
        id="lojas-title"
        title="Lojas parceiras"
        sub={
          hasLive
            ? "Abra a vitrine e compre direto da loja."
            : "Exemplos de como as lojas aparecem na plataforma."
        }
      >
        <Link to="/nossos-parceiros" className="nv-btn nv-btn-line !h-9 !px-3 !text-[13px]">
          Ver todas <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </SecHead>
      <ul className="grid min-h-0 flex-1 snap-x auto-cols-[minmax(15.5rem,1fr)] grid-flow-col gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {stores.map((s) => (
          <li key={s.key} className="min-w-0 snap-start">
            <Link
              to="/loja"
              search={{ loja: s.slug } as never}
              aria-label={`Visitar a loja ${s.name}`}
              className="nv-prod h-full gap-2.5 p-2.5"
            >
              <span className="flex items-center gap-2.5">
                <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted text-sm font-bold">
                  {s.logo ? (
                    <img
                      src={s.logo}
                      alt=""
                      loading="lazy"
                      onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                      className="size-full bg-white object-contain p-0.5"
                    />
                  ) : (
                    initialsOf(s.name)
                  )}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <strong className="flex items-center gap-1 text-[15px] font-bold">
                    <span className="truncate">{s.name}</span>
                    {s.verified && (
                      <BadgeCheck
                        size={15}
                        className="shrink-0 text-primary"
                        aria-label="Loja verificada"
                      />
                    )}
                  </strong>
                  <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                    {s.meta}
                  </span>
                </span>
              </span>
              {s.thumbs.length > 0 && (
                <span className="grid min-h-[7rem] flex-1 auto-cols-fr grid-flow-col gap-1.5">
                  {s.thumbs.map((t, k) => (
                    <span
                      key={k}
                      className="relative block overflow-hidden rounded-[var(--radius)] bg-[#e9edea]"
                    >
                      <img
                        src={t}
                        alt=""
                        loading="lazy"
                        className="absolute inset-0 size-full object-cover"
                      />
                    </span>
                  ))}
                </span>
              )}
              <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                {s.open !== undefined && (
                  <>
                    <StoreLed open={s.open} />
                    {s.open ? "Aberta" : "Fechada"}
                  </>
                )}
                {s.count > 0 && (
                  <span className={s.open !== undefined ? "border-l border-border pl-1.5" : ""}>
                    {s.count} {s.count === 1 ? "produto" : "produtos"}
                  </span>
                )}
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 font-semibold text-primary">
                  Entrar <ArrowRight size={15} aria-hidden="true" />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
