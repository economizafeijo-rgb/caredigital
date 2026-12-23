import { Check, ShieldCheck } from "lucide-react";
import { MenuIcon, type MenuArt } from "./MenuIcon";
import { ArtRow } from "./site/kit";

export type AuthStatus = "idle" | "busy" | "error" | "success";

type Props = {
  mode: string;
  email: string;
  password: string;
  focus: "email" | "password" | "other" | null;
  status: AuthStatus;
};

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
const nameFrom = (email: string) => {
  const local =
    email
      .split("@")[0]
      ?.replace(/[0-9._-]+/g, " ")
      .trim()
      .split(" ")[0] ?? "";
  return local ? local.charAt(0).toUpperCase() + local.slice(1).toLowerCase() : "";
};

type Row = { icon: MenuArt; color: string; title: string; text: string };

const person: Row[] = [
  {
    icon: "lembretes",
    color: "#e0a100",
    title: "Lembretes no horário certo",
    text: "Remédios, água, refeições e suplementos",
  },
  {
    icon: "metricas",
    color: "#2f7fd1",
    title: "Gráficos da sua evolução",
    text: "Peso, medidas, sono e treinos por dia, mês e ano",
  },
  {
    icon: "compras",
    color: "#e07a2f",
    title: "Lojas de Feijó no mesmo lugar",
    text: "Peça pelo app, retire ou receba em casa",
  },
];
const vendor: Row[] = [
  {
    icon: "loja",
    color: "#e07a2f",
    title: "Vitrine própria",
    text: "Endereço curto e QR Code para divulgar",
  },
  {
    icon: "pedidos",
    color: "#2f7fd1",
    title: "Tudo num painel",
    text: "Pedidos, estoque, caixa e chat com o cliente",
  },
  {
    icon: "clientes",
    color: "#2f8f4e",
    title: "Público certo",
    text: "Quem acompanha treino, dieta e rotina todos os dias",
  },
];
const chips: { icon: MenuArt; label: string }[] = [
  { icon: "hidratacao", label: "Água" },
  { icon: "alimentacao", label: "Refeições" },
  { icon: "medicacao", label: "Medicação" },
  { icon: "loja", label: "Lojas" },
];

/** Lado visual do acesso: foto, saudação com o nome digitado e o que a pessoa encontra ao entrar. */
export function AuthStage({ mode, email, status }: Props) {
  const seller = mode === "vendor";
  const name = !seller && emailOk(email) ? nameFrom(email) : "";
  const title = seller
    ? "Venda para quem já cuida da saúde."
    : name
      ? `Olá, ${name}.`
      : mode === "signup"
        ? "Cuide da rotina e compre de quem é daqui."
        : "Sua rotina de saúde e as lojas de Feijó.";
  const caption =
    status === "success"
      ? "Acesso liberado. Abrindo o seu painel."
      : status === "busy"
        ? "Validando o seu acesso…"
        : status === "error"
          ? "Confira o e-mail e a senha ao lado."
          : seller
            ? "Cadastro analisado pela equipe NextVita."
            : "Acesso individual e dados pessoais protegidos.";
  return (
    <aside
      aria-hidden="true"
      className="flex min-h-0 flex-col overflow-hidden border-border bg-card max-lg:-mt-1 lg:rounded-2xl lg:border"
    >
      <div className="relative isolate flex min-h-[9.5rem] flex-1 items-end bg-[#0b3523] p-4 pb-10 text-white lg:min-h-0 lg:p-5">
        <img
          src={seller ? "/images/hero-suplementos.webp" : "/images/caredigital-care-hero.webp"}
          alt=""
          className="absolute inset-0 -z-20 size-full object-cover object-[65%_25%]"
        />
        <span className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0b3523] via-[#0b3523]/45 to-transparent max-lg:via-[#0b3523]/70" />
        <div>
          <p className="max-w-[24ch] text-balance font-display text-2xl font-extrabold leading-[1.12] tracking-tight lg:text-3xl">
            {title}
          </p>
          {!seller && (
            <ul className="mt-2.5 flex gap-3 text-xs font-semibold lg:hidden">
              {chips.map((c) => (
                <li key={c.label} className="flex items-center gap-1">
                  <MenuIcon name={c.icon} size={18} active /> {c.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="grid shrink-0 gap-3 p-4 max-lg:hidden">
        {(seller ? vendor : person).map((r) => (
          <ArtRow key={r.title} {...r} />
        ))}
        <p
          key={caption}
          className={`nv-fade-in flex items-center gap-1.5 border-t border-border pt-3 text-[13px] ${status === "error" ? "font-semibold text-destructive" : status === "success" ? "font-semibold text-primary" : "text-muted-foreground"}`}
        >
          {status === "success" ? <Check size={15} /> : <ShieldCheck size={15} />} {caption}
        </p>
      </div>
    </aside>
  );
}
