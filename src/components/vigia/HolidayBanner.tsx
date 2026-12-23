import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";

/** Aviso de fim de ano em uma linha: aparece de 15/11 a 06/01 e pode ser fechado (lembra por ano). */
function inSeason(d = new Date()) {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return (m === 11 && day >= 15) || m === 12 || (m === 1 && day <= 6);
}

export function HolidayBanner() {
  const now = new Date();
  const key = `nv-holiday-closed-${now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    let closed = false;
    try {
      closed = localStorage.getItem(key) === "1";
    } catch {
      /* sem armazenamento */
    }
    setShow(inSeason() && !closed);
  }, [key]);
  if (!show) return null;

  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* só não lembra */
    }
  };

  return (
    <section
      aria-label="Boas festas"
      className="flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-border bg-card pr-1.5"
    >
      <img
        src="/images/natal-ceia.webp"
        alt=""
        className="h-9 w-12 shrink-0 object-cover object-right sm:w-28"
      />
      <p className="min-w-0 flex-1 truncate text-[13px]">
        <strong className="font-bold">Boas festas.</strong>{" "}
        <span className="text-muted-foreground max-sm:hidden">
          Monte um prato equilibrado e mantenha a água e o sono em dia.
        </span>
      </p>
      <Link
        to="/dietas"
        className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline"
      >
        Ceia equilibrada <ArrowRight size={15} aria-hidden="true" />
      </Link>
      <button
        type="button"
        onClick={close}
        aria-label="Fechar aviso de boas festas"
        className="nv-tiny grid size-8 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X size={16} />
      </button>
    </section>
  );
}
