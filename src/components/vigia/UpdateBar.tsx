import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

const STYLE = /\/assets\/styles-[\w-]+\.css/;

/** Uma aba que ficou aberta não troca de versão sozinha: compara com o site e oferece atualizar. */
export function UpdateBar() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const mine = document
      .querySelector('link[rel="stylesheet"][href*="/assets/styles-"]')
      ?.getAttribute("href")
      ?.match(STYLE)?.[0];
    if (!mine || ready) return undefined;
    let last = 0;
    const check = async () => {
      if (document.hidden || Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const html = await (await fetch("/entrar", { cache: "no-store" })).text();
        const now = html.match(STYLE)?.[0];
        if (now && now !== mine) setReady(true);
      } catch {
        // Sem internet: tenta de novo na próxima vez.
      }
    };
    const t = window.setInterval(check, 3 * 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [ready]);
  if (!ready) return null;
  return (
    <div className="nv-update" role="status">
      <span>Saiu uma versão nova do NextVita.</span>
      <button type="button" onClick={() => window.location.reload()}>
        <RefreshCw size={15} aria-hidden="true" /> Atualizar
      </button>
    </div>
  );
}
