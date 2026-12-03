/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Check, Clock, Copy, Link2, Plus, Power, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useDialog } from "@/lib/dialog";

type DemoLink = {
  id: string;
  code: string;
  label: string;
  created_at: string;
  expires_at: string;
  session_minutes: number;
  active: boolean;
  opens: number;
  last_open_at: string | null;
};

const db = supabase as unknown as { from: (t: string) => any };
const SITE = "https://www.nextvita.life";
const tz = "America/Rio_Branco";
const when = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
// Sem letras e números que se confundem (O/0, I/1).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => ALPHABET[n % ALPHABET.length]).join(
    "",
  );
const urlOf = (code: string) => `${SITE}/demo/${code}`;

/** Painel do administrador: criar, copiar, prorrogar, desativar e apagar links de demonstração. */
export function AdminDemoLinks() {
  const dialog = useDialog();
  const [rows, setRows] = useState<DemoLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [label, setLabel] = useState("");
  const [validity, setValidity] = useState(60);
  const [session, setSession] = useState(20);
  const [copied, setCopied] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const r = await db
      .from("care_demo_links")
      .select("id,code,label,created_at,expires_at,session_minutes,active,opens,last_open_at")
      .order("created_at", { ascending: false })
      .limit(100);
    setLoading(false);
    if (r.error) {
      setError(
        /relation|does not exist|schema cache/i.test(r.error.message)
          ? "A tabela de demonstração ainda não existe no banco. Aplique a migração 20261203180000_demo_links.sql no Supabase."
          : r.error.message,
      );
      return;
    }
    setError("");
    setRows(r.data ?? []);
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [load]);

  async function create() {
    const code = newCode();
    const r = await db.from("care_demo_links").insert({
      code,
      label: label.trim().slice(0, 80),
      expires_at: new Date(Date.now() + validity * 60_000).toISOString(),
      session_minutes: session,
    });
    if (r.error) return dialog.notify(`Não foi possível criar: ${r.error.message}`, "danger");
    setLabel("");
    await load();
    void copy(code);
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(urlOf(code));
      setCopied(code);
      window.setTimeout(() => setCopied((c) => (c === code ? null : c)), 2500);
    } catch {
      void dialog.prompt("Copie o link", "Selecione e copie o link abaixo.", "", urlOf(code));
    }
  }

  async function patch(id: string, values: Partial<DemoLink>) {
    const r = await db.from("care_demo_links").update(values).eq("id", id);
    if (r.error) return dialog.notify(`Não foi possível salvar: ${r.error.message}`, "danger");
    await load();
  }

  async function extend(l: DemoLink, minutes: number) {
    const base = Math.max(Date.now(), Date.parse(l.expires_at));
    await patch(l.id, {
      expires_at: new Date(base + minutes * 60_000).toISOString(),
      active: true,
    });
  }

  async function remove(l: DemoLink) {
    const ok = await dialog.confirm(
      `Apagar o link ${l.code}?`,
      "Quem tiver esse link não consegue mais entrar. Não dá para desfazer.",
      true,
      "Apagar",
    );
    if (!ok) return;
    const r = await db.from("care_demo_links").delete().eq("id", l.id);
    if (r.error) return dialog.notify(`Não foi possível apagar: ${r.error.message}`, "danger");
    await load();
  }

  const field = "mt-1 block h-9 w-full border border-border bg-surface px-2.5 text-sm";

  return (
    <section className="grid gap-3" aria-label="Links de demonstração">
      <div className="border border-border bg-card p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Link2 size={16} /> Novo link de demonstração
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Quem abrir o link vê a apresentação do NextVita (Feijó/AC, Franc Denis) e entra sem senha
          num paciente de exemplo. Nada do que a pessoa fizer é gravado, e os dados de exemplo são
          refeitos a cada 20 minutos.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] sm:items-end">
          <label className="text-xs font-semibold">
            Para quem (opcional)
            <input
              className={field}
              value={label}
              maxLength={80}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex.: Secretaria de Saúde de Tarauacá"
            />
          </label>
          <label className="text-xs font-semibold">
            Link vale por
            <select
              className={field}
              value={validity}
              onChange={(e) => setValidity(Number(e.target.value))}
            >
              {[30, 60, 120, 240, 1440, 4320, 10080].map((m) => (
                <option key={m} value={m}>
                  {m < 60
                    ? `${m} min`
                    : m < 1440
                      ? `${m / 60} h`
                      : `${m / 1440} ${m === 1440 ? "dia" : "dias"}`}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold">
            Cada visita dura
            <select
              className={field}
              value={session}
              onChange={(e) => setSession(Number(e.target.value))}
            >
              {[10, 15, 20, 30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void create()}
            className="inline-flex h-9 items-center justify-center gap-1.5 bg-primary px-4 text-sm font-bold text-primary-foreground hover:brightness-110"
          >
            <Plus size={15} /> Criar e copiar
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          {error}
        </p>
      )}

      <div className="border border-border bg-card">
        <p className="border-b border-border px-4 py-2 text-xs font-semibold text-muted-foreground">
          {loading ? "Carregando…" : `${rows.length} ${rows.length === 1 ? "link" : "links"}`}
        </p>
        {!loading && !rows.length && !error && (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhum link ainda. Crie o primeiro acima.
          </p>
        )}
        <ul className="divide-y divide-border">
          {rows.map((l) => {
            const exp = Date.parse(l.expires_at);
            const expired = exp <= now;
            const status = !l.active ? "Desativado" : expired ? "Expirado" : "No ar";
            const tone = !l.active
              ? "bg-muted text-muted-foreground"
              : expired
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300";
            const mins = Math.round((exp - now) / 60_000);
            return (
              <li
                key={l.id}
                className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <b className="font-mono text-base tracking-wider">{l.code}</b>
                    <span className={`px-2 py-0.5 text-[11px] font-bold ${tone}`}>{status}</span>
                    {l.label && <span className="truncate text-sm">{l.label}</span>}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{urlOf(l.code)}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} />
                      {expired
                        ? `expirou ${when(l.expires_at)}`
                        : `vale até ${when(l.expires_at)} (${mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, "0")}`})`}
                    </span>
                    <span>visita de {l.session_minutes} min</span>
                    <span>
                      {l.opens} {l.opens === 1 ? "entrada" : "entradas"}
                      {l.last_open_at ? ` · última ${when(l.last_open_at)}` : ""}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copy(l.code)}
                    className="inline-flex h-8 items-center gap-1 border border-border px-2.5 text-xs font-semibold hover:bg-muted"
                  >
                    {copied === l.code ? <Check size={13} /> : <Copy size={13} />}
                    {copied === l.code ? "Copiado" : "Copiar link"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void extend(l, 60)}
                    className="inline-flex h-8 items-center gap-1 border border-border px-2.5 text-xs font-semibold hover:bg-muted"
                  >
                    <Clock size={13} /> +60 min
                  </button>
                  <select
                    aria-label="Duração de cada visita"
                    value={l.session_minutes}
                    onChange={(e) => void patch(l.id, { session_minutes: Number(e.target.value) })}
                    className="h-8 border border-border bg-surface px-1.5 text-xs"
                  >
                    {[10, 15, 20, 30, 45, 60].map((m) => (
                      <option key={m} value={m}>
                        visita {m} min
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void patch(l.id, { active: !l.active })}
                    className="inline-flex h-8 items-center gap-1 border border-border px-2.5 text-xs font-semibold hover:bg-muted"
                  >
                    <Power size={13} /> {l.active ? "Desativar" : "Ativar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(l)}
                    aria-label={`Apagar o link ${l.code}`}
                    className="inline-flex h-8 items-center gap-1 border border-border px-2.5 text-xs font-semibold text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
