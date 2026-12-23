import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Mail, MessageCircle } from "lucide-react";
import { SEGMENTS } from "@/lib/marketplace";
import { STORE_WHATSAPP } from "@/lib/store";
import { NiceSelect } from "./NiceSelect";
import { ShareButton } from "./ShareButton";
import type { MenuArt } from "./MenuIcon";
import { ArtRow, SecHead } from "./site/kit";

const EMAIL = "aplicativosfj@gmail.com";
const field =
  "mt-1 block h-10 w-full min-w-0 rounded-[0.625rem] border border-input bg-surface px-3 text-sm font-normal placeholder:normal-case transition-colors focus:border-primary";

type Item = { icon: MenuArt; color: string; title: string; text: string };
const perks: Item[] = [
  {
    icon: "presente",
    color: "#2f8f4e",
    title: "Cadastro grátis",
    text: "Abrir a loja não custa nada. O plano inicial não tem mensalidade.",
  },
  {
    icon: "celular",
    color: "#2f7fd1",
    title: "Venda pelo celular",
    text: "Cadastre produtos, preços e estoque pelo telefone, sem site próprio.",
  },
  {
    icon: "entrega",
    color: "#e07a2f",
    title: "Entrega ou retirada",
    text: "Você escolhe como o cliente recebe, com frete e área de entrega.",
  },
  {
    icon: "destaques",
    color: "#e0a100",
    title: "Selo e avaliações",
    text: "Sua loja ganha selo, página própria e notas do público.",
  },
  {
    icon: "pagamentos",
    color: "#2f8f4e",
    title: "Pague só quando vender",
    text: "Comissão sobre as vendas. Sem venda, sem custo no plano gratuito.",
  },
  {
    icon: "propagandas",
    color: "#d9485f",
    title: "Divulgação no app",
    text: "Destaque nos banners e na vitrine da página inicial.",
  },
];
const steps: Item[] = [
  {
    icon: "conversa",
    color: "#2f7fd1",
    title: "Faça o cadastro",
    text: "Responda ao formulário acima. Leva um minuto.",
  },
  {
    icon: "seguranca",
    color: "#2f8f4e",
    title: "A equipe libera",
    text: "Conferimos a loja e publicamos a vitrine em poucos dias úteis.",
  },
  {
    icon: "vendas",
    color: "#d9485f",
    title: "Comece a vender",
    text: "Seus produtos aparecem na loja e nos destaques do app.",
  },
];
const pillars = [
  {
    img: "/images/hero-metricas.webp",
    title: "Um app de saúde de verdade",
    text: "Água, medicação, dieta, peso, sono e treino num só lugar, usados todos os dias.",
  },
  {
    img: "/loja/kessia/bolsa-palha.webp",
    title: "Uma loja dentro do app",
    text: "Quando o cliente pensa em suplemento, vitamina ou roupa, a sua loja está a um toque.",
  },
  {
    img: "/images/caredigital-esporte.webp",
    title: "Público que já quer comprar",
    text: "Gente que treina, se cuida e procura produtos de saúde e bem-estar.",
  },
];
const faq = [
  [
    "Preciso pagar para cadastrar?",
    "Não. O cadastro é gratuito e o plano inicial não tem mensalidade. Você só paga a comissão quando vender.",
  ],
  [
    "Preciso ter CNPJ ou site?",
    "Não é preciso ter site. Comerciantes, lojas e autônomos podem começar pelo celular; conversamos sobre a documentação quando você falar com a equipe.",
  ],
  [
    "Posso vender produtos feitos em casa?",
    "Sim. Artesanato saudável, doces fit, marmitas, produtos naturais e outros itens de bem-estar são bem-vindos. A equipe confere cada loja antes de liberar.",
  ],
  [
    "Como recebo o pagamento?",
    "Hoje o pagamento é combinado direto com o cliente (Pix, cartão ou dinheiro na retirada). Em breve, o pagamento online dividirá a comissão automaticamente.",
  ],
  [
    "Em quanto tempo a loja é liberada?",
    "A equipe analisa o cadastro e libera a vitrine em poucos dias úteis. Você acompanha tudo pelo painel do lojista.",
  ],
] as const;

/** Apresentação para comerciantes: cadastro rápido já na capa, vantagens, público, dúvidas e contato. */
export function PartnersPage() {
  const [name, setName] = useState("");
  const [shop, setShop] = useState("");
  const [phone, setPhone] = useState("");
  const [segment, setSegment] = useState("suplementos");
  const [sells, setSells] = useState("");
  const [city, setCity] = useState("Feijó");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(0);

  const segmentLabel = SEGMENTS.find((s) => s.key === segment)?.label ?? segment;
  function buildMessage() {
    return [
      "Olá! Quero vender na NextVita (cadastro grátis).",
      `Nome: ${name.trim()}`,
      shop.trim() && `Loja/negócio: ${shop.trim()}`,
      `Segmento: ${segmentLabel}`,
      sells.trim() && `Vendo: ${sells.trim()}`,
      `Cidade: ${city.trim() || "Feijó"}`,
      `WhatsApp: ${phone.trim()}`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  function valid() {
    if (name.trim().length < 2) {
      setError("Informe o seu nome.");
      return false;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      setError("Informe o WhatsApp com DDD.");
      return false;
    }
    setError("");
    return true;
  }
  function viaWhatsApp(e: FormEvent) {
    e.preventDefault();
    if (!valid()) return;
    window.open(
      `https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(buildMessage())}`,
      "_blank",
      "noopener",
    );
  }
  function viaEmail() {
    if (!valid()) return;
    window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent("Quero vender na NextVita")}&body=${encodeURIComponent(buildMessage())}`;
  }
  const label = "block text-[13px] font-semibold";

  return (
    <div className="grid gap-4 max-md:px-3">
      <section
        id="enquete"
        aria-labelledby="par-title"
        className="relative isolate grid scroll-mt-4 items-center gap-4 overflow-hidden rounded-2xl bg-[#0b3523] p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]"
      >
        <img
          src="/loja/mulher3.webp"
          alt=""
          className="absolute inset-0 -z-20 size-full object-cover object-[50%_20%]"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[#0b3523]/85 lg:bg-transparent lg:bg-gradient-to-r lg:from-[#0b3523] lg:via-[#0b3523]/80 lg:to-[#0b3523]/30"
        />
        <div className="p-2 text-white sm:p-4">
          <h1
            id="par-title"
            className="max-w-[20ch] font-display text-[1.7rem] font-extrabold leading-[1.1] tracking-tight sm:text-4xl"
          >
            Venda para quem já cuida da saúde todos os dias
          </h1>
          <p className="mt-2 max-w-[46ch] text-[15px] leading-snug text-white/90">
            Sua vitrine aparece para quem registra treinos, dieta e suplementos. Começar não custa
            nada.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link to="/lojista" className="nv-btn nv-btn-glass">
              Já sou lojista
            </Link>
            <ShareButton
              variant="pill"
              title="Venda na NextVita"
              text="Cadastro grátis para quem quer vender produtos na NextVita, a plataforma de saúde com loja virtual."
              path="/parceiros"
              label="Indicar"
              className="[&>button]:h-10"
            />
          </div>
        </div>
        <div className="rounded-xl bg-card p-3.5 text-card-foreground">
          <h2 className="font-display text-lg font-extrabold tracking-tight">
            Cadastro em 1 minuto
          </h2>
          <p className="text-[13px] leading-snug text-muted-foreground">
            Responda e a equipe chama você no WhatsApp para liberar a loja.
          </p>
          <form
            onSubmit={viaWhatsApp}
            className="mt-3 grid grid-cols-2 items-end gap-2.5"
            aria-label="Enquete para novos parceiros"
          >
            <label className={label}>
              Seu nome
              <input
                className={field}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                autoComplete="name"
              />
            </label>
            <label className={label}>
              WhatsApp com DDD
              <input
                className={field}
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(68) 90000-0000"
              />
            </label>
            <label className={label}>
              Loja ou negócio <span className="font-normal text-muted-foreground">(opcional)</span>
              <input
                autoComplete="off"
                className={field}
                value={shop}
                onChange={(e) => setShop(e.target.value)}
                maxLength={80}
              />
            </label>
            <div className={label}>
              O que você vende?
              <NiceSelect
                className="mt-1 h-10"
                ariaLabel="Segmento"
                value={segment}
                onChange={setSegment}
                options={SEGMENTS.map((s) => ({ value: s.key, label: s.label, hint: s.hint }))}
              />
            </div>
            <label className={label}>
              Produtos <span className="font-normal text-muted-foreground">(opcional)</span>
              <input
                autoComplete="off"
                className={field}
                value={sells}
                onChange={(e) => setSells(e.target.value)}
                maxLength={160}
                placeholder="Ex.: doces fit, marmitas"
              />
            </label>
            <label className={label}>
              Cidade
              <input
                autoComplete="off"
                className={field}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={80}
              />
            </label>
            {error && (
              <p
                role="alert"
                className="rounded-[0.625rem] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive col-span-2"
              >
                {error}
              </p>
            )}
            <div className="mt-1 flex flex-wrap gap-2 col-span-2">
              <button type="submit" className="nv-btn nv-btn-buy flex-1 max-sm:basis-full">
                <MessageCircle size={17} /> Enviar pelo WhatsApp
              </button>
              <button type="button" onClick={viaEmail} className="nv-btn nv-btn-line max-sm:flex-1">
                <Mail size={17} /> Por e-mail
              </button>
            </div>
          </form>
        </div>
      </section>

      <ol className="grid gap-3 rounded-2xl border border-border bg-tint p-3.5 md:grid-cols-3">
        {steps.map((s) => (
          <li key={s.title}>
            <ArtRow {...s} />
          </li>
        ))}
      </ol>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="ganha-title" className="flex min-w-0 flex-col">
          <SecHead id="ganha-title" title="O que a sua loja ganha" />
          <ul className="grid flex-1 content-between gap-3 rounded-2xl border border-border bg-card p-3.5 sm:grid-cols-2">
            {perks.map((p) => (
              <li key={p.title}>
                <ArtRow {...p} />
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="publico-title" className="flex min-w-0 flex-col">
          <SecHead id="publico-title" title="Quem vai ver a sua loja" />
          <ul className="grid flex-1 gap-2.5 sm:grid-cols-3">
            {pillars.map((p) => (
              <li key={p.title} className="nv-prod max-sm:!flex-row">
                <img
                  src={p.img}
                  alt=""
                  loading="lazy"
                  className="h-24 w-full object-cover max-sm:h-auto max-sm:w-28 max-sm:shrink-0"
                />
                <div className="p-2.5">
                  <h3 className="text-sm font-bold leading-tight">{p.title}</h3>
                  <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section
        aria-labelledby="faq-title"
        className="grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_19rem]"
      >
        <div className="min-w-0">
          <SecHead id="faq-title" title="Perguntas frequentes" />
          <div className="grid items-start gap-2 md:grid-cols-2">
            {faq.map(([q, a], i) => (
              <div key={q} className="rounded-xl border border-border bg-card px-3">
                <h3>
                  <button
                    type="button"
                    aria-expanded={open === i}
                    onClick={() => setOpen(open === i ? null : i)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-semibold transition-colors hover:text-primary"
                  >
                    {q}
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className={`shrink-0 text-muted-foreground transition-transform duration-200 ${open === i ? "rotate-180" : ""}`}
                    />
                  </button>
                </h3>
                {open === i && (
                  <p className="nv-fade-in pb-3 text-[13px] leading-relaxed text-muted-foreground">
                    {a}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
        <aside
          id="contato"
          aria-labelledby="contato-title"
          className="grid gap-2 rounded-2xl border border-border bg-tint p-3.5"
        >
          <h2 id="contato-title" className="font-display text-base font-extrabold">
            Fale com a equipe
          </h2>
          <p className="text-[13px] leading-snug text-muted-foreground">
            Dúvidas sobre planos ou como começar? Respondemos pessoalmente.
          </p>
          <a
            href={`https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent("Olá! Quero vender meus produtos na NextVita. Pode me explicar como funciona?")}`}
            target="_blank"
            rel="noreferrer"
            className="nv-btn nv-btn-main"
          >
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp
          </a>
          <a
            href={`mailto:${EMAIL}?subject=${encodeURIComponent("Quero vender na NextVita")}`}
            className="nv-btn nv-btn-line min-w-0"
          >
            <Mail size={16} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{EMAIL}</span>
          </a>
        </aside>
      </section>
    </div>
  );
}
