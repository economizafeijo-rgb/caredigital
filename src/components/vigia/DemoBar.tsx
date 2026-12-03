import { useEffect, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { MessageCircle, PlayCircle } from "lucide-react";
import { DEMO_EMAIL, endDemo, installDemoGuard, readDemo, type DemoSession } from "@/lib/demo-mode";
import { supabase } from "@/integrations/supabase/client";
import { STORE_WHATSAPP } from "@/lib/store";

/**
 * Faixa do modo demonstração: tempo que falta, aviso quando algo não é salvo e,
 * ao acabar o tempo, volta para a tela de abertura do link (dá para entrar de novo se ele valer).
 */
export function DemoBar() {
  const [demo, setDemo] = useState<DemoSession | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [blocked, setBlocked] = useState(false);
  const [notice, setNotice] = useState(
    "Modo demonstração: dá para ver e tocar em tudo, mas nada é salvo.",
  );
  const pathname = useRouterState({ select: (st) => st.location.pathname });
  const navigate = useNavigate();

  // Conta de demonstração aberta sem a marca (outro aparelho, versão antiga): marca na hora.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user.email?.toLowerCase() !== DEMO_EMAIL || readDemo()) return;
      const until = Date.now() + 20 * 60_000;
      try {
        window.localStorage.setItem(
          "nv-demo-session",
          JSON.stringify({ code: "", until, linkExpires: until }),
        );
      } catch {
        /* sem armazenamento */
      }
      installDemoGuard();
      setDemo(readDemo());
    });
  }, [pathname]);

  // Desliga visualmente (apagado e sem clique) tudo o que levaria para fora do app.
  useEffect(() => {
    if (!demo) {
      document
        .querySelectorAll("[data-demo-off]")
        .forEach((el) => el.removeAttribute("data-demo-off"));
      return;
    }
    const mark = () => {
      document.querySelectorAll<HTMLElement>("a[href], button").forEach((el) => {
        if (el.closest("[data-demo-exit]")) return;
        let off = false;
        if (el.tagName === "A") {
          const href = el.getAttribute("href") ?? "";
          if (href && !href.startsWith("#")) {
            try {
              const u = new URL(href, window.location.href);
              off =
                u.origin === window.location.origin && !/^\/(cliente|demo)(\/|$)/.test(u.pathname);
            } catch {
              off = false;
            }
          }
        } else {
          const label = `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("title") ?? ""} ${el.textContent ?? ""}`;
          off = /\b(sair|logout|encerrar sess)/i.test(label);
        }
        if (off) el.setAttribute("data-demo-off", "");
        else el.removeAttribute("data-demo-off");
      });
    };
    mark();
    const mo = new MutationObserver(mark);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [demo, pathname]);

  // Na demonstração a pessoa só navega dentro do app do cliente: Início, login, admin etc. voltam para ele.
  useEffect(() => {
    if (!readDemo()) return;
    if (!/^\/(cliente|demo)(\/|$)/.test(pathname)) void navigate({ to: "/cliente", replace: true });
  }, [pathname, navigate]);

  // Bloqueia, antes do clique acontecer, links para fora do app e botões de sair da conta.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!readDemo()) return;
      const el = (e.target as HTMLElement | null)?.closest("a,button") as HTMLElement | null;
      if (!el || el.closest("[data-demo-exit]")) return;
      let stop = false;
      if (el.tagName === "A") {
        const href = el.getAttribute("href") ?? "";
        if (href && !href.startsWith("#")) {
          try {
            const u = new URL(href, window.location.href);
            const external = u.origin !== window.location.origin;
            if (!external && !/^\/(cliente|demo)(\/|$)/.test(u.pathname)) stop = true;
          } catch {
            /* link estranho: deixa o navegador decidir */
          }
        }
      }
      const label = `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("title") ?? ""} ${el.textContent ?? ""}`;
      if (/\b(sair|logout|encerrar sess)/i.test(label)) stop = true;
      if (stop) {
        e.preventDefault();
        e.stopPropagation();
        setNotice(
          "Na demonstração você navega só pelo app. Para sair, use o botão Sair desta faixa.",
        );
        setBlocked(true);
        window.setTimeout(() => setBlocked(false), 3500);
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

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
      setNotice("Modo demonstração: dá para ver e tocar em tudo, mas nada é salvo.");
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
    void endDemo().then(() => window.location.replace(code ? `/demo/${code}` : "/"));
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
          data-demo-exit
          target="_blank"
          rel="noopener noreferrer"
          className="hidden h-7 items-center gap-1 bg-white/20 px-2 hover:bg-white/30 sm:inline-flex"
        >
          <MessageCircle size={12} /> Quero na minha cidade
        </a>
        <button
          type="button"
          data-demo-exit
          onClick={() =>
            void endDemo().then(() =>
              window.location.replace(demo.code ? `/demo/${demo.code}` : "/"),
            )
          }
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
          {notice}
        </div>
      )}
    </>
  );
}
