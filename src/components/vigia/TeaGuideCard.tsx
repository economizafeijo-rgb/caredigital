import type { TeaGuide } from "@/lib/tea-guide";

/** Para que serve, como preparar, quanto tomar e quem não deve usar um chá medicinal. */
export function TeaGuideCard({ guide }: { guide: TeaGuide }) {
  const box = "border border-white/10 bg-white/[.04] p-4";
  const title = "mb-1.5 text-sm font-bold";
  return (
    <section aria-label={`Guia do chá: ${guide.name}`} className="grid gap-3 text-sm leading-snug">
      <div className="border border-lime-400/40 bg-lime-400/10 p-4">
        <h5 className={title}>Para que serve</h5>
        <p className="text-base font-semibold">{guide.use}</p>
        <p className="mt-1 text-white/70">{guide.evidence}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div className={box}>
          <h5 className={title}>Como preparar</h5>
          <ol className="grid list-decimal gap-1 pl-4 text-white/80">
            {guide.prepare.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </div>
        <div className={box}>
          <h5 className={title}>Como tomar</h5>
          <ul className="grid list-disc gap-1 pl-4 text-white/80">
            {guide.dose.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
        <div className="border border-rose-400/50 bg-rose-400/10 p-4">
          <h5 className={title}>Quem não deve usar</h5>
          <ul className="grid list-disc gap-1 pl-4 text-white/85">
            {guide.avoid.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {[
          ["Remédios e álcool", guide.mix],
          ["O que pode sentir", guide.effects],
          ["Quando procurar o médico", guide.doctor],
        ].map(([t, text]) => (
          <div key={t} className={box}>
            <h5 className={title}>{t}</h5>
            <p className="text-white/80">{text}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-white/60">
        Fontes:{" "}
        {guide.sources.map((s, i) => (
          <span key={s.url}>
            {i > 0 && " · "}
            <a href={s.url} target="_blank" rel="noreferrer" className="underline">
              {s.label}
            </a>
          </span>
        ))}
        . Informação educativa.
      </p>
    </section>
  );
}
