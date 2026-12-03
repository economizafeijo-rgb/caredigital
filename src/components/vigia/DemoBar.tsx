import { useEffect, useState } from "react";
import { MessageCircle, PlayCircle } from "lucide-react";
import { endDemo, installDemoGuard, readDemo, type DemoSession } from "@/lib/demo-mode";
import { STORE_WHATSAPP } from "@/lib/store";

/**
 * Faixa do modo demonstração: tempo que falta, aviso quando algo não é salvo e,
 * ao acabar o tempo, volta para a tela de abertura do link (dá para entrar de novo se ele valer).
 */
export function DemoBar() {
  const [demo, setDemo] = useState<DemoSession | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const s = readDemo();
    if (s) installDemoGuard();
    setDemo(s);
    const id = window.setInterval(() => {
      setNow(Date.now());
      setDemo(readDemo());
    }, 1000);
    let hide: number | undefined;
    const onBlocked = () => {
      setBlocked(true);
      window.clearTimeout(hide);
      hide = window.setTimeout(() => setBlocked(false), 3500);
    };
    window.addEventListener("nv-demo-blocked", onBlocked);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(hide);
      window.removeEventListener("nv-demo-blocked", onBlocked);
    };
  }, []);

  useEffect(() => {
    if (!demo || now < demo.until) return;
    const code = demo.code;
    void endDemo().then(() => window.location.replace(`/demo/${code}`));
  }, [demo, now]);

  if (!demo) return null;
  const left = Math.max(0, demo.until - now);
  const mm = String(Math.floor(left / 60_000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  const wa = `https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(
    "Olá, Franc! Estou vendo a demonstração do NextVita e quero conversar sobre levar o projeto para a minha cidade.",
  )}`;

  return (
    <>
      <div
        role="status"
        className="fixed bottom-24 left-1/2 z-[90] flex h-9 -translate-x-1/2 items-center gap-2 whitespace-nowrap bg-gradient-to-r from-cyan-600 to-emerald-600 pl-3 pr-1 text-xs font-semibold text-white shadow-lg lg:bottom-4"
      >
        <PlayCircle size={14} aria-hidden="true" />
        <span>
          Modo demonstração · termina em{" "}
          <b className="tabular-nums">
            {mm}:{ss}
          </b>
        </span>
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden h-7 items-center gap-1 bg-white/20 px-2 hover:bg-white/30 sm:inline-flex"
        >
          <MessageCircle size={12} /> Quero na minha cidade
        </a>
        <button
          type="button"
          onClick={() => void endDemo().then(() => window.location.replace(`/demo/${demo.code}`))}
          className="h-7 bg-black/20 px-2 hover:bg-black/30"
        >
          Sair
        </button>
      </div>
      {blocked && (
        <div
          role="alert"
          className="fixed inset-x-0 bottom-36 z-[90] lg:bottom-16 mx-auto w-fit max-w-[92vw] border border-amber-300/40 bg-[#1f1a0a] px-4 py-2 text-center text-sm font-semibold text-amber-200 shadow-lg"
        >
          Modo demonstração: dá para ver e tocar em tudo, mas nada é salvo.
        </div>
      )}
    </>
  );
}
