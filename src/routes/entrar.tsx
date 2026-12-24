import { FitPage } from "@/components/vigia/FitPage";
import { endOtherSessions } from "@/components/vigia/SessionGuard";
import { AuthStage, type AuthStatus } from "@/components/vigia/AuthStage";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  LoaderCircle,
  KeyRound,
  Mail,
  Phone,
  Ruler,
  Scale,
  TriangleAlert,
  User,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { bootstrapPublicSignup } from "@/lib/public-signup-bootstrap";
import { checkStoreDevice, claimSession, storeBlockMessage } from "@/lib/store-devices";
import { getSupabaseConfigurationIssue } from "@/lib/supabase-session";
import {
  formatBrazilPhone,
  formatCpf,
  isValidBirthDate,
  isValidBrazilPhone,
  isValidCpf,
  normalizeBrazilPhone,
  normalizeCpf,
} from "@/lib/public-signup-validation";

export const Route = createFileRoute("/entrar")({
  head: () => ({ meta: [{ title: "Entrar ou criar conta grátis — NextVita" }] }),
  component: Entrar,
});

type Mode = "login" | "signup" | "forgot" | "reset";
type Notice = { type: "error" | "success"; message: string } | null;

function authErrorMessage(error: { message?: string; code?: string; status?: number }): string {
  const code = (error.code ?? "").toLowerCase();
  const raw = (error.message ?? "").toLowerCase();
  if (code === "email_not_confirmed" || raw.includes("email not confirmed"))
    return "Confirme o e-mail da conta antes de entrar. Verifique sua caixa de entrada.";
  if (code === "over_request_rate_limit" || error.status === 429)
    return "Muitas tentativas em pouco tempo. Aguarde e tente novamente.";
  if (code === "invalid_credentials" || raw.includes("invalid login credentials"))
    return "E-mail ou senha não conferem. Se você acabou de se cadastrar, use o botão para reenviar a confirmação.";
  if (raw.includes("already registered") || raw.includes("user already registered"))
    return "Este e-mail já possui uma conta. Entre ou recupere sua senha.";
  if (raw.includes("failed to fetch") || raw.includes("network"))
    return "Não foi possível conectar ao serviço de autenticação. Verifique sua conexão.";
  return "Não foi possível concluir o acesso. Tente novamente ou solicite ajuda ao administrador.";
}

function Entrar() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [cpf, setCpf] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [signupStep, setSignupStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>("idle");
  // Aparelho desconectado porque a conta entrou em outro dispositivo.
  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("reason");
    if (reason === "other-device")
      setNotice({
        type: "error",
        message:
          "Sua conta foi conectada em outro dispositivo e esta sessão foi encerrada. Por segurança, só um dispositivo fica conectado por vez. Entre novamente para continuar aqui.",
      });
    if (reason === "device-limit")
      setNotice({ type: "error", message: storeBlockMessage("limit") ?? "" });
    if (reason === "expediente")
      setNotice({ type: "error", message: storeBlockMessage("expediente") ?? "" });
    if (reason === "inactivity")
      setNotice({
        type: "error",
        message:
          "Sua sessão foi encerrada por inatividade (1 hora sem uso). Entre novamente para continuar.",
      });
  }, []);
  const configurationIssue = getSupabaseConfigurationIssue();

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setMode("reset");
        setNotice(null);
      }
    });
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hashParams.get("error_code") === "otp_expired") {
      setMode("login");
      setNotice({
        type: "error",
        message:
          "Este link de confirmação expirou. Informe seu e-mail e use o botão para reenviar uma nova confirmação.",
      });
      setNeedsConfirmation(true);
    } else if (window.location.hash.includes("type=recovery") || params.get("type") === "recovery")
      setMode("reset");
    else if (params.get("mode") === "signup") setMode("signup");
    return () => subscription.unsubscribe();
  }, []);

  async function openAuthenticatedArea(userId: string, userEmail: string) {
    if (userEmail.trim().toLowerCase() === "francdenisbr@gmail.com") {
      await navigate({ to: "/admin" });
      return;
    }
    // Quem veio de "Seja lojista" volta para lá depois de entrar.
    try {
      const back =
        window.sessionStorage.getItem("nv_after_login") ??
        window.localStorage.getItem("nv_after_login");
      window.sessionStorage.removeItem("nv_after_login");
      window.localStorage.removeItem("nv_after_login");
      if (back && /^\/[a-z0-9\-/]*$/i.test(back) && !back.startsWith("//")) {
        await navigate({ to: back as "/lojista" });
        return;
      }
    } catch {
      /* sem armazenamento */
    }
    // Conta criada pelo cadastro de lojista vai direto para o painel da loja.
    const { data: current } = await supabase.auth.getUser();
    // Dono de loja (cadastrado como lojista ou com loja transferida pelo administrador) abre o painel da loja.
    const { data: ownStore } = await (supabase as any)
      .from("care_store_vendors")
      .select("id")
      .eq("owner_id", userId)
      .limit(1);
    if (current.user?.user_metadata?.account_type === "vendor" || ownStore?.length) {
      await navigate({ to: "/lojista" });
      return;
    }
    // Atendente ou funcionário de loja: vai direto para o painel de atendimento.
    const { data: staffOf } = await (supabase as any)
      .from("care_store_staff")
      .select("id")
      .eq("user_id", userId)
      .eq("active", true)
      .limit(1);
    if (current.user?.user_metadata?.store_attendant || staffOf?.length) {
      await navigate({ to: "/lojista" });
      return;
    }
    const { data: grants, error } = await (supabase as any)
      .from("care_patient_access")
      .select("patient_id")
      .eq("user_id", userId)
      .limit(1);
    if (error) {
      setNotice({
        type: "error",
        message:
          "Login realizado, mas não foi possível consultar as permissões do prontuário. Tente atualizar a página.",
      });
      return;
    }
    if (!grants?.length) {
      setNotice({
        type: "error",
        message:
          "Login realizado, mas esta conta ainda não está vinculada a um prontuário. Solicite o acesso ao administrador.",
      });
      return;
    }
    await navigate({ to: "/cliente" });
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || configurationIssue) return;
    setBusy(true);
    setAuthStatus("busy");
    setNotice(null);
    setNeedsConfirmation(false);
    const fail = () => {
      setAuthStatus("error");
      window.setTimeout(() => setAuthStatus("idle"), 1600);
    };
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        const confirmationRequired =
          error.code === "email_not_confirmed" ||
          error.message?.toLowerCase().includes("email not confirmed") ||
          error.code === "invalid_credentials";
        setNeedsConfirmation(confirmationRequired);
        setNotice({ type: "error", message: authErrorMessage(error) });
        fail();
        return;
      }
      if (!data.user || !data.session) {
        setNotice({
          type: "error",
          message: "A autenticação não criou uma sessão. Entre novamente.",
        });
        fail();
        return;
      }
      // Dono de loja: até 3 dispositivos. Qualquer outra conta (cliente, funcionário, atendente):
      // sessão única, os outros aparelhos são desconectados na hora.
      const storeAccess = await checkStoreDevice();
      const blocked = storeBlockMessage(storeAccess);
      if (blocked) {
        await supabase.auth.signOut({ scope: "local" });
        setNotice({ type: "error", message: blocked });
        fail();
        return;
      }
      if (storeAccess !== "ok") {
        await claimSession();
        await endOtherSessions();
      }
      if (data.user.user_metadata?.nextvita_signup) await bootstrapPublicSignup(data.user);
      setAuthStatus("success");
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        await new Promise((r) => window.setTimeout(r, 700));
      await openAuthenticatedArea(data.user.id, data.user.email ?? "");
    } catch (error: any) {
      fail();
      setNotice({
        type: "error",
        message: error?.message?.includes("CPF")
          ? error.message
          : "Falha de conexão durante o login. Tente novamente.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleResendConfirmation() {
    if (resendBusy || !email.trim()) return;
    setResendBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
      });
      setNotice(
        error
          ? { type: "error", message: authErrorMessage(error) }
          : { type: "success", message: "Novo link enviado. Verifique também a caixa de spam." },
      );
      setNeedsConfirmation(false);
    } catch {
      setNotice({
        type: "error",
        message: "Não foi possível reenviar o link agora. Tente novamente.",
      });
    } finally {
      setResendBusy(false);
    }
  }

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || configurationIssue) return;
    setNotice(null);
    const normalizedCpf = normalizeCpf(cpf);
    const normalizedPhone = normalizeBrazilPhone(phone);
    const weight = Number(weightKg.replace(",", "."));
    const height = Number(heightCm.replace(",", "."));
    if (fullName.trim().length < 3)
      return setNotice({ type: "error", message: "Informe seu nome completo." });
    if (signupStep === 0) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()))
        return setNotice({ type: "error", message: "Informe um e-mail válido." });
      if (!isValidBrazilPhone(normalizedPhone))
        return setNotice({
          type: "error",
          message: "Informe um celular brasileiro válido com DDD.",
        });
      if (password.length < 8)
        return setNotice({ type: "error", message: "Use uma senha com pelo menos 8 caracteres." });
      setSignupStep(1);
      return;
    }
    if (!isValidCpf(normalizedCpf))
      return setNotice({
        type: "error",
        message: "Informe um CPF válido com os dígitos verificadores corretos.",
      });
    if (!isValidBrazilPhone(normalizedPhone))
      return setNotice({ type: "error", message: "Informe um celular brasileiro válido com DDD." });
    if (!isValidBirthDate(birthDate))
      return setNotice({
        type: "error",
        message: "Informe uma data de nascimento válida que não esteja no futuro.",
      });
    if (!Number.isFinite(weight) || weight < 20 || weight > 350)
      return setNotice({ type: "error", message: "Informe um peso entre 20 e 350 kg." });
    if (!Number.isFinite(height) || height < 100 || height > 230)
      return setNotice({ type: "error", message: "Informe uma altura entre 100 e 230 cm." });
    if (password.length < 8)
      return setNotice({ type: "error", message: "Use uma senha com pelo menos 8 caracteres." });
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/entrar?confirmed=1`,
          data: {
            account_type: "client",
            display_name: fullName.trim(),
            nextvita_signup: {
              fullName: fullName.trim(),
              cpf: normalizedCpf,
              phone: normalizedPhone,
              birthDate,
              weightKg: weight,
              heightCm: height,
            },
          },
        },
      });
      if (error) {
        setNotice({ type: "error", message: authErrorMessage(error) });
        return;
      }
      if (data.user && data.session) {
        await bootstrapPublicSignup(data.user);
        await openAuthenticatedArea(data.user.id, data.user.email ?? email);
        return;
      }
      setMode("login");
      setNeedsConfirmation(true);
      setPassword("");
      setConfirmPassword("");
      setNotice({
        type: "success",
        message:
          "Cadastro criado. Enviamos um link de confirmação para seu e-mail. Confirme a conta antes do primeiro acesso.",
      });
    } catch (error: any) {
      setNotice({
        type: "error",
        message: error?.message?.includes("CPF")
          ? error.message
          : "Não foi possível concluir o cadastro. Tente novamente.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || configurationIssue) return;
    setBusy(true);
    setNotice(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: window.location.origin + "/entrar",
      });
      if (error) {
        setNotice({ type: "error", message: authErrorMessage(error) });
        return;
      }
      setNotice({
        type: "success",
        message:
          "Se este e-mail estiver cadastrado, você receberá um link para criar uma nova senha. Verifique também a caixa de spam.",
      });
    } catch {
      setNotice({
        type: "error",
        message: "Não foi possível solicitar a recuperação. Tente novamente.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setNotice(null);
    if (newPassword.length < 8)
      return setNotice({
        type: "error",
        message: "Use uma nova senha com pelo menos 8 caracteres.",
      });
    if (newPassword !== confirmPassword)
      return setNotice({ type: "error", message: "As senhas informadas não são iguais." });
    setBusy(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setNotice({
          type: "error",
          message: "O link de recuperação expirou. Solicite outro link na tela de entrada.",
        });
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setNotice({ type: "error", message: authErrorMessage(error) });
        return;
      }
      // Senha nova: este aparelho fica como a única sessão da conta.
      if ((await checkStoreDevice()) !== "ok") {
        await claimSession();
        await endOtherSessions();
      }
      setNewPassword("");
      setConfirmPassword("");
      setNotice({
        type: "success",
        message: "Senha atualizada com sucesso. Abrindo seu acompanhamento…",
      });
      await openAuthenticatedArea(user.id, user.email ?? "");
    } catch {
      setNotice({
        type: "error",
        message: "Não foi possível atualizar a senha. Solicite um novo link.",
      });
    } finally {
      setBusy(false);
    }
  }

  const goTo = (next: Mode) => {
    setMode(next);
    setSignupStep(0);
    setNotice(null);
  };
  const title =
    mode === "login"
      ? "Entrar"
      : mode === "signup"
        ? "Criar conta grátis"
        : mode === "forgot"
          ? "Recuperar acesso"
          : "Criar nova senha";
  const lead =
    mode === "login"
      ? "Use o e-mail e a senha cadastrados."
      : mode === "signup"
        ? signupStep === 0
          ? "Grátis e sem prazo de validade. Leva menos de 1 minuto."
          : "Usamos estes dados para calcular suas metas de água, nutrição e peso."
        : mode === "forgot"
          ? "Informe o e-mail da conta e enviaremos um link seguro."
          : "Escolha uma senha com 8 caracteres ou mais.";

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const phoneValid = isValidBrazilPhone(normalizeBrazilPhone(phone));
  const checks =
    mode === "login"
      ? [emailValid, password.length >= 8]
      : mode === "forgot"
        ? [emailValid]
        : mode === "reset"
          ? [newPassword.length >= 8, newPassword.length >= 8 && newPassword === confirmPassword]
          : [
              fullName.trim().length >= 3,
              emailValid,
              phoneValid,
              password.length >= 8,
              isValidCpf(normalizeCpf(cpf)),
              isValidBirthDate(birthDate),
              Number(weightKg) >= 20,
              Number(heightCm) >= 100,
            ];
  const progress = checks.filter(Boolean).length / checks.length;

  const eye = (
    <button
      type="button"
      onClick={() => setShowPassword((v) => !v)}
      aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
      aria-pressed={showPassword}
      className="grid size-10 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );
  const submit = (idle: string, working: string) => (
    <button
      type="submit"
      disabled={busy || !!configurationIssue}
      className="group flex h-12 w-full flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition hover:brightness-110 active:scale-[.985] disabled:pointer-events-none disabled:opacity-60"
    >
      {authStatus === "success" ? (
        <Check size={18} aria-hidden="true" />
      ) : busy ? (
        <LoaderCircle size={18} aria-hidden="true" className="animate-spin" />
      ) : null}
      {authStatus === "success" ? "Tudo certo" : busy ? working : idle}
      {!busy && authStatus !== "success" && (
        <ArrowRight
          size={17}
          aria-hidden="true"
          className="transition-transform group-hover:translate-x-0.5"
        />
      )}
    </button>
  );
  const textButton = "font-semibold text-primary underline-offset-4 hover:underline";

  return (
    <FitPage
      label="Acesso NextVita"
      className="mx-auto grid w-full max-w-6xl items-stretch lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:grid-rows-[minmax(0,41rem)] lg:content-center"
    >
      <section className="order-2 flex min-h-0 flex-col justify-center-safe overflow-y-auto overflow-x-hidden border-border bg-card px-5 py-6 [scrollbar-width:thin] max-lg:rounded-b-2xl max-lg:border max-lg:border-t-0 max-lg:pb-8 sm:px-10 lg:order-1 lg:rounded-l-3xl lg:border lg:border-r-0 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          {mode === "login" || mode === "signup" ? (
            <div
              role="group"
              aria-label="Entrar ou criar conta"
              className="relative grid grid-cols-2 border-b border-border"
            >
              {(
                [
                  ["login", "Entrar"],
                  ["signup", "Criar conta"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-current={mode === key ? "true" : undefined}
                  disabled={busy}
                  onClick={() => goTo(key)}
                  className={`h-11 text-[15px] font-semibold transition-colors ${mode === key ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
              <i
                aria-hidden="true"
                className="absolute -bottom-px left-0 h-0.5 w-1/2 bg-primary transition-transform duration-300 ease-out motion-reduce:transition-none"
                style={{ transform: mode === "signup" ? "translateX(100%)" : "none" }}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => goTo("login")}
              className="inline-flex h-11 items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={16} aria-hidden="true" /> Voltar ao login
            </button>
          )}

          <div key={`${mode}-${signupStep}`} className="nv-auth-in">
            <h1 className="mt-6 font-display text-[1.75rem] font-bold leading-tight tracking-tight">
              {title}
            </h1>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{lead}</p>

            {configurationIssue && <Message type="error">{configurationIssue}</Message>}
            {notice && <Message type={notice.type}>{notice.message}</Message>}
            {needsConfirmation && (
              <button
                type="button"
                onClick={() => void handleResendConfirmation()}
                disabled={resendBusy}
                className={`mt-2 text-[13px] disabled:opacity-50 ${textButton}`}
              >
                {resendBusy ? "Reenviando link…" : "Reenviar e-mail de confirmação"}
              </button>
            )}

            {mode === "login" && (
              <form className="mt-6 grid gap-4" onSubmit={(event) => void handleLogin(event)}>
                <AuthField
                  label="E-mail"
                  icon={Mail}
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  disabled={busy}
                  ok={emailValid}
                />
                <AuthField
                  label="Senha"
                  icon={KeyRound}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  action={eye}
                  aside={
                    <button
                      type="button"
                      onClick={() => goTo("forgot")}
                      className={`text-[13px] ${textButton}`}
                    >
                      Esqueci minha senha
                    </button>
                  }
                />
                <div className="mt-1 flex">
                  {submit("Entrar na minha conta", "Validando acesso…")}
                </div>
              </form>
            )}

            {mode === "signup" && (
              <form
                className="mt-5 grid gap-x-3 gap-y-3.5 sm:grid-cols-2"
                onSubmit={(event) => void handleSignup(event)}
              >
                <ol
                  className="flex items-center gap-3 text-[13px] sm:col-span-2"
                  aria-label="Etapas do cadastro"
                >
                  {["Sua conta", "Seu perfil"].map((t, i) => (
                    <li
                      key={t}
                      aria-current={i === signupStep ? "step" : undefined}
                      className={`flex items-center gap-2 ${i ? "flex-1 before:h-px before:flex-1 before:bg-border" : ""} ${i === signupStep ? "font-semibold text-foreground" : "text-muted-foreground"}`}
                    >
                      <span
                        className={`grid size-6 place-items-center rounded-full text-xs font-bold ${i <= signupStep ? "bg-primary text-primary-foreground" : "border border-border"}`}
                      >
                        {i < signupStep ? <Check size={13} strokeWidth={3} /> : i + 1}
                      </span>
                      {t}
                    </li>
                  ))}
                </ol>
                {signupStep === 0 ? (
                  <>
                    <AuthField
                      label="Nome completo"
                      icon={User}
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value.toUpperCase())}
                      placeholder="Como está no documento"
                      disabled={busy}
                      ok={fullName.trim().length >= 3}
                      className="sm:col-span-2"
                    />
                    <AuthField
                      label="E-mail"
                      icon={Mail}
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seuemail@exemplo.com"
                      disabled={busy}
                      ok={emailValid}
                    />
                    <AuthField
                      label="Celular"
                      icon={Phone}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={formatBrazilPhone(phone)}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="(68) 99999-9999"
                      disabled={busy}
                      ok={phoneValid}
                    />
                    <div className="sm:col-span-2">
                      <AuthField
                        label="Senha"
                        icon={KeyRound}
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        minLength={8}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 8 caracteres"
                        disabled={busy}
                        action={eye}
                      />
                      <Strength value={password} />
                    </div>
                  </>
                ) : (
                  <>
                    <AuthField
                      label="CPF"
                      icon={CreditCard}
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      value={formatCpf(cpf)}
                      onChange={(e) => setCpf(e.target.value)}
                      placeholder="000.000.000-00"
                      disabled={busy}
                      ok={isValidCpf(normalizeCpf(cpf))}
                      className="sm:col-span-2"
                    />
                    <AuthField
                      label="Data de nascimento"
                      icon={CalendarDays}
                      type="date"
                      autoComplete="bday"
                      required
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      disabled={busy}
                      className="sm:col-span-2"
                    />
                    <AuthField
                      label="Peso (kg)"
                      icon={Scale}
                      type="number"
                      inputMode="decimal"
                      min={20}
                      max={350}
                      step="0.1"
                      required
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="70"
                      disabled={busy}
                    />
                    <AuthField
                      label="Altura (cm)"
                      icon={Ruler}
                      type="number"
                      inputMode="decimal"
                      min={100}
                      max={230}
                      step="0.1"
                      required
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      placeholder="170"
                      disabled={busy}
                    />
                  </>
                )}
                <div className="mt-1 flex gap-2 sm:col-span-2">
                  {signupStep === 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSignupStep(0);
                        setNotice(null);
                      }}
                      disabled={busy}
                      className="inline-flex h-12 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold transition-colors hover:bg-muted"
                    >
                      <ArrowLeft size={16} aria-hidden="true" /> Voltar
                    </button>
                  )}
                  {submit(
                    signupStep === 0 ? "Continuar" : "Criar minha conta",
                    "Criando sua conta…",
                  )}
                </div>
              </form>
            )}

            {mode === "forgot" && (
              <form className="mt-6 grid gap-4" onSubmit={(event) => void handleForgot(event)}>
                <AuthField
                  label="E-mail da conta"
                  icon={Mail}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  disabled={busy}
                  ok={emailValid}
                />
                <div className="flex">{submit("Enviar link de recuperação", "Enviando…")}</div>
              </form>
            )}

            {mode === "reset" && (
              <form className="mt-6 grid gap-4" onSubmit={(event) => void handleReset(event)}>
                <div>
                  <AuthField
                    label="Nova senha"
                    icon={KeyRound}
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={busy}
                    action={eye}
                  />
                  <Strength value={newPassword} />
                </div>
                <AuthField
                  label="Confirmar nova senha"
                  icon={KeyRound}
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={busy}
                  ok={newPassword.length >= 8 && newPassword === confirmPassword}
                />
                <div className="flex">{submit("Salvar nova senha", "Salvando…")}</div>
                <button
                  type="button"
                  onClick={() => goTo("forgot")}
                  className={`justify-self-start text-[13px] ${textButton}`}
                >
                  Solicitar outro link
                </button>
              </form>
            )}
          </div>

          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft size={14} aria-hidden="true" /> Voltar ao site
          </Link>
        </div>
      </section>
      <div className="order-1 grid overflow-hidden max-lg:rounded-t-2xl lg:order-2 lg:rounded-r-3xl">
        <AuthStage mode={mode} progress={progress} status={authStatus} />
      </div>
    </FitPage>
  );
}

/** Campo do acesso: rótulo em cima, ícone dentro e um visto quando o valor está certo. */
function AuthField({
  label,
  icon: Icon,
  aside,
  action,
  ok,
  className = "",
  ...input
}: {
  label: string;
  icon: LucideIcon;
  /** Link ao lado do rótulo. */
  aside?: ReactNode;
  /** Botão dentro do campo, no lugar do visto. */
  action?: ReactNode;
  ok?: boolean;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-semibold">
          {label}
        </label>
        {aside}
      </div>
      <div className="nv-auth-field">
        <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
        <input id={id} {...input} />
        {action ??
          (ok && (
            <Check
              size={17}
              strokeWidth={2.4}
              aria-hidden="true"
              className="nv-fade-in mr-3 !text-success"
            />
          ))}
      </div>
    </div>
  );
}

function Message({ type, children }: { type: "error" | "success"; children: ReactNode }) {
  const bad = type === "error";
  const Icon = bad ? TriangleAlert : CheckCircle2;
  return (
    <div
      role={bad ? "alert" : "status"}
      className={`mt-4 flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px] leading-relaxed ${bad ? "bg-destructive/10 text-destructive" : "bg-success/10 text-foreground"}`}
    >
      <Icon
        size={17}
        aria-hidden="true"
        className={`mt-0.5 shrink-0 ${bad ? "" : "text-success"}`}
      />
      {children}
    </div>
  );
}

/** Força da senha: comprimento e variedade, só como orientação. */
function Strength({ value }: { value: string }) {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(value)).length;
  const level = !value
    ? 0
    : value.length < 8
      ? 1
      : value.length >= 12 && kinds >= 3
        ? 4
        : kinds >= 2
          ? 3
          : 2;
  const text = [
    "Use 8 caracteres ou mais, com letras e números.",
    `Faltam ${8 - value.length} caracteres.`,
    "Senha fraca: misture letras, números e símbolos.",
    "Senha boa.",
    "Senha forte.",
  ][level];
  const color = level <= 1 ? "bg-destructive" : level === 2 ? "bg-warning" : "bg-success";
  return (
    <div className="mt-2" aria-live="polite">
      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <i
            key={n}
            className={`h-1 rounded-full transition-colors duration-300 ${n <= level ? color : "bg-muted"}`}
          />
        ))}
      </div>
      <p className="mt-1.5 text-[12px] text-muted-foreground">{text}</p>
    </div>
  );
}
