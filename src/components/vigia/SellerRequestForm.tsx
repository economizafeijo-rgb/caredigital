import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Send } from "lucide-react";
import { SEGMENTS } from "@/lib/marketplace";
import { submitSellerRequest } from "@/lib/admin-stores";
import { NiceSelect } from "./NiceSelect";

const field =
  "mt-1 block h-10 w-full rounded-[0.625rem] border border-input bg-surface px-3 text-sm font-normal";

/**
 * Quem quer vender na NextVita envia uma solicitação. A administração avalia,
 * cria a loja com o e-mail e a senha de acesso e coloca a loja no ar.
 * Duas etapas curtas: contato e, depois, o negócio.
 */
export function SellerRequestForm({ loginHint = false }: { loginHint?: boolean }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState({
    businessName: "",
    ownerName: "",
    email: "",
    phone: "",
    segment: "outros",
    city: "Feijó",
    address: "",
    message: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    if (f.phone.replace(/\D/g, "").length < 10)
      return setErr("Informe o WhatsApp com DDD, por exemplo 68 99999-0000.");
    if (step === 0) return setStep(1);
    setBusy(true);
    try {
      await submitSellerRequest(f);
      setSent(true);
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Não foi possível enviar agora.");
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <section
        role="status"
        className="grid flex-1 place-content-center justify-items-center gap-3 py-8 text-center"
      >
        <CheckCircle2 size={36} className="text-emerald-600 dark:text-emerald-400" />
        <h2 className="text-xl font-extrabold">Solicitação enviada</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Nossa equipe vai avaliar e falar com você pelo WhatsApp ou e-mail informado. Quando a loja
          for aprovada, você recebe o e-mail e a senha para entrar no painel do lojista.
        </p>
      </section>
    );

  return (
    <section aria-labelledby="seller-request-title" className="flex flex-1 flex-col">
      <h2 id="seller-request-title" className="text-lg font-extrabold tracking-tight">
        Quero vender na NextVita
      </h2>
      <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
        {step === 0
          ? "Etapa 1 de 2. Não precisa criar conta agora."
          : "Etapa 2 de 2. A equipe avalia e envia o acesso."}
      </p>
      <div aria-hidden="true" className="mt-2.5 grid grid-cols-2 gap-1.5">
        {[0, 1].map((n) => (
          <i
            key={n}
            className={`h-1 rounded-full transition-colors duration-300 ${n <= step ? "bg-primary" : "bg-muted"}`}
          />
        ))}
      </div>
      <form onSubmit={submit} className="mt-3 flex flex-1 flex-col gap-3">
        <div key={step} className="nv-auth-in grid grid-cols-2 gap-2.5">
          {step === 0 ? (
            <>
              <label className="col-span-2 text-[13px] font-semibold">
                Nome da loja ou do negócio
                <input
                  autoComplete="off"
                  className={field}
                  value={f.businessName}
                  onChange={(e) => setF({ ...f, businessName: e.target.value })}
                  maxLength={80}
                  required
                />
              </label>
              <label className="col-span-2 text-[13px] font-semibold">
                Seu nome
                <input
                  autoComplete="off"
                  className={field}
                  value={f.ownerName}
                  onChange={(e) => setF({ ...f, ownerName: e.target.value })}
                  maxLength={80}
                  required
                />
              </label>
              <label className="col-span-2 text-[13px] font-semibold">
                E-mail
                <input
                  type="email"
                  autoComplete="email"
                  className={field}
                  value={f.email}
                  onChange={(e) => setF({ ...f, email: e.target.value })}
                  required
                />
              </label>
              <label className="col-span-2 text-[13px] font-semibold">
                WhatsApp (com DDD)
                <input
                  autoComplete="off"
                  inputMode="tel"
                  className={field}
                  value={f.phone}
                  onChange={(e) => setF({ ...f, phone: e.target.value })}
                  placeholder="68 99999-0000"
                  required
                />
              </label>
            </>
          ) : (
            <>
              <div className="text-[13px] font-semibold">
                O que você vende
                <NiceSelect
                  className="mt-1"
                  ariaLabel="Segmento"
                  value={f.segment}
                  onChange={(v) => setF({ ...f, segment: v })}
                  options={SEGMENTS.map((s) => ({ value: s.key, label: s.label }))}
                />
              </div>
              <label className="text-[13px] font-semibold">
                Cidade
                <input
                  autoComplete="off"
                  className={field}
                  value={f.city}
                  onChange={(e) => setF({ ...f, city: e.target.value })}
                  required
                />
              </label>
              <label className="text-[13px] font-semibold col-span-2">
                Endereço da loja (opcional)
                <input
                  autoComplete="off"
                  className={field}
                  value={f.address}
                  onChange={(e) => setF({ ...f, address: e.target.value })}
                  maxLength={200}
                />
              </label>
              <label className="text-[13px] font-semibold col-span-2">
                Seus produtos (opcional)
                <textarea
                  className="mt-1 block min-h-16 w-full rounded-[0.625rem] border border-input bg-surface px-3 py-2 text-sm font-normal"
                  value={f.message}
                  onChange={(e) => setF({ ...f, message: e.target.value })}
                  maxLength={1000}
                />
              </label>
            </>
          )}
          {err && (
            <p
              role="alert"
              className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300 col-span-2"
            >
              {err}
            </p>
          )}
        </div>
        <div className="mt-1 grid gap-2">
          <div className="flex gap-2">
            {step === 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setErr("");
                  setStep(0);
                }}
                className="nv-btn nv-btn-line"
              >
                <ArrowLeft size={16} aria-hidden="true" /> Voltar
              </button>
            )}
            <button type="submit" disabled={busy} className="nv-btn nv-btn-main flex-1">
              {step === 0 ? (
                <>
                  Continuar <ArrowRight size={16} aria-hidden="true" />
                </>
              ) : (
                <>
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  Enviar solicitação
                </>
              )}
            </button>
          </div>
          {loginHint && (
            <p className="text-center text-[13px] text-muted-foreground">
              Já tem uma loja?{" "}
              <a href="/entrar" className="font-semibold text-primary hover:underline">
                Entrar no painel
              </a>
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
