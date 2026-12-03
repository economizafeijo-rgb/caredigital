import { supabase } from "@/integrations/supabase/client";

/** Modo demonstração: sessão curta, sem senha e sem gravar nada. */
export const DEMO_EMAIL = "demo@nextvita.life";
const KEY = "nv-demo-session";

export type DemoSession = { code: string; until: number; linkExpires: number };

export function readDemo(): DemoSession | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as DemoSession;
    return s && typeof s.until === "number" ? s : null;
  } catch {
    return null;
  }
}

export function clearDemo() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* sem armazenamento: nada a limpar */
  }
}

/** Confere o código sem entrar (para a tela de abertura dizer se o link vale). */
export async function peekDemo(code: string) {
  const { data, error } = await supabase.functions.invoke("demo-login", {
    body: { code, peek: true },
  });
  if (error || data?.error)
    return { ok: false as const, error: await errorText(error, data, "Código inválido.") };
  return {
    ok: true as const,
    expiresAt: Date.parse(data.expires_at),
    sessionMinutes: Number(data.session_minutes) || 20,
  };
}

/** Entra na demonstração: o servidor devolve um token de uso único e o navegador abre a sessão. */
export async function startDemo(code: string) {
  const { data, error } = await supabase.functions.invoke("demo-login", { body: { code } });
  if (error || data?.error || !data?.token_hash)
    return { ok: false as const, error: await errorText(error, data, "Não foi possível abrir.") };
  await supabase.auth.signOut().catch(() => undefined);
  const v = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: "magiclink" });
  if (v.error) return { ok: false as const, error: v.error.message };
  const until = Math.min(
    Date.now() + (Number(data.session_minutes) || 20) * 60_000,
    Date.parse(data.expires_at),
  );
  const s: DemoSession = { code, until, linkExpires: Date.parse(data.expires_at) };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* sem armazenamento: a sessão segue até fechar o app */
  }
  installDemoGuard();
  return { ok: true as const, session: s };
}

export async function endDemo() {
  clearDemo();
  await supabase.auth.signOut().catch(() => undefined);
}

async function errorText(error: unknown, data: any, fallback: string) {
  if (data?.error) return String(data.error);
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const body = await ctx.json();
      if (body?.error) return String(body.error);
    } catch {
      /* resposta sem JSON */
    }
  }
  return fallback;
}

/* ------------------------------------------------------------------ */
/* Bloqueio de gravação no navegador (o banco também bloqueia).        */
/* ------------------------------------------------------------------ */

const WRITE_RPC =
  /\/rpc\/[a-z_]*(log|save|update|delete|add|set|create|confirm|record|register|start|snooze|insert|upsert|remove|mark|reflow|toggle|claim|accept|reject|cancel|complete|send|book|pay|order|reset|apply|submit|edit|link|grant|revoke|end_|finish|import|move|rename|replace|swap|skip|undo)/i;
let installed = false;

/** Em modo demonstração, toda gravação volta com aviso, sem chegar ao servidor. */
export function installDemoGuard() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const demo = readDemo();
    if (demo) {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = (
        init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")
      ).toUpperCase();
      const isWrite =
        method !== "GET" &&
        method !== "HEAD" &&
        ((/\/rest\/v1\//.test(url) && (!/\/rpc\//.test(url) || WRITE_RPC.test(url))) ||
          /\/storage\/v1\/object/.test(url) ||
          (/\/functions\/v1\//.test(url) && !/demo-login/.test(url)));
      if (isWrite) {
        window.dispatchEvent(new Event("nv-demo-blocked"));
        return new Response(
          JSON.stringify({
            message: "Modo demonstração: nada é salvo.",
            code: "demo",
            details: null,
            hint: null,
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        );
      }
    }
    return original(input as RequestInfo, init);
  };
}
