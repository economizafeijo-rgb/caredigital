import { useState } from "react";
import type { TeaGuide } from "@/lib/tea-guide";

const TABS = ["Preparo", "Como tomar", "Não usar", "Cuidados"] as const;

/** Para que serve, como preparar, quanto tomar e quem não deve usar um chá medicinal. */
export function TeaGuideCard({ guide }: { guide: TeaGuide }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Preparo");
  const list = "grid gap-1 pl-5";
  return (
    <section
      data-nofold
      aria-label={`Guia do chá: ${guide.name}`}
      className="grid gap-2 text-[13px] leading-snug"
    >
      <p>
        <b className="block text-[15px]">{guide.use}</b>
        <span className="opacity-80">{guide.evidence}</span>
      </p>
      <p className="border-l-4 border-rose-500 bg-rose-500/10 px-2.5 py-1.5 font-semibold">
        {guide.warning}
      </p>
      <div role="group" aria-label="Assunto do guia" className="grid grid-cols-4 gap-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={`h-9 whitespace-nowrap rounded-lg text-xs font-bold transition-colors ${tab === t ? "bg-lime-600 text-white dark:bg-lime-400 dark:text-black" : "bg-current/10 hover:bg-current/15"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="min-h-[11.5rem] sm:min-h-[6.5rem]">
        {tab === "Preparo" && (
          <ol className={`${list} list-decimal`}>
            {guide.prepare.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        )}
        {(tab === "Como tomar" || tab === "Não usar") && (
          <ul className={`${list} list-disc`}>
            {(tab === "Não usar" ? guide.avoid : guide.dose).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
        {tab === "Cuidados" && (
          <div className="grid gap-1.5 sm:grid-cols-3 sm:gap-4">
            <p>{guide.mix}</p>
            <p>{guide.effects}</p>
            <p>{guide.doctor}</p>
          </div>
        )}
      </div>
      <p className="text-[11px] opacity-80">
        Fontes:{" "}
        {guide.sources.map((s, i) => (
          <span key={s.url}>
            {i > 0 && " · "}
            <a href={s.url} target="_blank" rel="noreferrer" className="underline">
              {s.label}
            </a>
          </span>
        ))}
      </p>
    </section>
  );
}
