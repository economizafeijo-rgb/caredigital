import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { nextCampaignTeaser } from "@/lib/store-promos";

/** Blocos de campanha da loja (Black Friday, Natal), exibidos na página inicial. */

export function useTicker(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

/** Aviso da próxima campanha (Natal) durante a Black Friday, discreto e no mesmo padrão da página. */
export function CampaignTeaser() {
  const teaser = nextCampaignTeaser();
  if (!teaser) return null;
  return (
    <aside
      aria-label={`Em breve: ${teaser.name}`}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-card px-4 py-3"
    >
      <Gift size={20} aria-hidden="true" className="shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-sm">
        <strong className="font-bold">{teaser.name}.</strong>{" "}
        <span className="text-muted-foreground">{teaser.text}</span>
      </p>
      <span className="text-[13px] font-semibold text-muted-foreground">{teaser.when}</span>
    </aside>
  );
}
