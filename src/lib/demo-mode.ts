/* eslint-disable @typescript-eslint/no-explicit-any */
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
  const { data, error } = await (supabase as any).rpc("care_demo_enter", {
    p_code: code,
    p_peek: true,
  });
  if (error || data?.error)
    return {
      ok: false as const,
      error: String(data?.error ?? "Não foi possível conferir o código."),
    };
  return {
    ok: true as const,
    expiresAt: Date.parse(data.expires_at),
    sessionMinutes: Number(data.session_minutes) || 20,
  };
}

/** Entra na demonstração: o banco confere o código e devolve um acesso novo à conta de exemplo. */
export async function startDemo(code: string) {
  // Marca a demonstração ANTES de trocar de conta: assim o vigia de sessão não confunde a troca
  // com "conta aberta em outro aparelho" e não derruba o visitante.
  writeDemo({ code, until: Date.now() + 5 * 60_000, linkExpires: Date.now() + 5 * 60_000 });
  await quietSignOut();
  const { data, error } = await (supabase as any).rpc("care_demo_enter", { p_code: code });
  if (error || data?.error || !data?.password) {
    clearDemo();
    return {
      ok: false as const,
      error: String(data?.error ?? error?.message ?? "Não foi possível abrir."),
    };
  }
  const login = await supabase.auth.signInWithPassword({
    email: data.email,
    password: data.password,
  });
  if (login.error) {
    clearDemo();
    return { ok: false as const, error: login.error.message };
  }
  const until = Math.min(
    Date.now() + (Number(data.session_minutes) || 20) * 60_000,
    Date.parse(data.expires_at),
  );
  const s: DemoSession = { code, until, linkExpires: Date.parse(data.expires_at) };
  writeDemo(s);
  installDemoGuard();
  return { ok: true as const, session: s };
}

export async function endDemo() {
  await quietSignOut();
  clearDemo();
}

function writeDemo(s: DemoSession) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* sem armazenamento: a sessão segue até fechar o app */
  }
}

/** Sai sem disparar o aviso de "outro dispositivo" (é uma saída pedida, não uma expulsão). */
async function quietSignOut() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  try {
    window.sessionStorage.setItem("nv-manual-signout", "1");
  } catch {
    /* sem armazenamento */
  }
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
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
