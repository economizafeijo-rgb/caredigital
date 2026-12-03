import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Activity,
  Coffee,
  Droplets,
  HeartPulse,
  Loader2,
  MapPin,
  MessageCircle,
  MoonStar,
  PlayCircle,
  Utensils,
} from "lucide-react";
import { peekDemo, startDemo } from "@/lib/demo-mode";
import { STORE_WHATSAPP } from "@/lib/store";

export const Route = createFileRoute("/demo/$code")({
  head: () => ({
    meta: [
      { title: "Demonstração — NextVita" },
      {
        name: "description",
        content:
          "Conheça o NextVita, plataforma de acompanhamento de saúde criada em Feijó, Acre, por Franc Denis.",
      },
    ],
  }),
  component: DemoIntro,
});

const tz = "America/Rio_Branco";
const hhmm = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));

const AREAS = [
  { icon: Droplets, t: "Hidratação", d: "metas de água e bebidas do dia" },
  { icon: Utensils, t: "Alimentação", d: "refeições com calorias e nutrientes" },
  { icon: MoonStar, t: "Sono", d: "horas dormidas e como acordou" },
  { icon: Coffee, t: "Cafeína e lactose", d: "quanto ainda está no corpo" },
  { icon: HeartPulse, t: "Coração", d: "batimentos com sensor Bluetooth" },
  { icon: Activity, t: "Atividade e peso", d: "treinos, peso e evolução" },
];

function DemoIntro() {
  const { code } = Route.useParams();
  const nav = useNavigate();
  const [info, setInfo] = useState<
    { ok: true; expiresAt: number; sessionMinutes: number } | { ok: false; error: string } | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    void peekDemo(code).then((r) => alive && setInfo(r));
    return () => {
      alive = false;
    };
  }, [code]);

  async function enter() {
    setBusy(true);
    setErr("");
    const r = await startDemo(code.toUpperCase());
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    void nav({ to: "/cliente" });
  }

  const wa = `https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(
    "Olá, Franc! Vi a demonstração do NextVita e quero conversar sobre levar o projeto para a minha cidade.",
  )}`;

  return (
    <main className="min-h-full bg-[#0b1230] text-white">
      <section className="relative overflow-hidden">
        <img
          src="/images/sobre-acre.webp"
          alt=""
          className="absolute inset-0 size-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b1230]/40 via-[#0b1230]/85 to-[#0b1230]" />
        <div className="relative mx-auto flex max-w-3xl flex-col gap-4 px-5 pb-8 pt-10 sm:pt-14">
          <p className="inline-flex w-fit items-center gap-1.5 border border-cyan-300/30 bg-cyan-300/10 px-3 py-1 text-xs font-semibold text-cyan-200">
            <PlayCircle size={14} /> Demonstração guiada
          </p>
          <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            NextVita: saúde acompanhada todos os dias, num só lugar.
          </h1>
          <p className="max-w-[62ch] text-[15px] leading-relaxed text-slate-300">
            O NextVita junta água, refeições, sono, remédios, cafeína, peso e batimentos e mostra,
            em tempo real, como cada hábito mexe no outro. Feito para pacientes, famílias,
            nutricionistas, clínicas e prefeituras que querem cuidar melhor das pessoas.
          </p>
          <p className="flex items-start gap-2 text-sm text-slate-300">
            <MapPin size={16} className="mt-0.5 shrink-0 text-emerald-300" />
            <span>
              Criado em <b className="text-white">Feijó, no Acre</b>, por{" "}
              <b className="text-white">Franc Denis</b>, desenvolvedor da região que constrói
              tecnologia pensada para a realidade da Amazônia.
            </span>
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-3xl gap-6 px-5 pb-12">
        <div>
          <h2 className="text-sm font-bold text-slate-200">O que você vai ver</h2>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AREAS.map((a) => (
              <li
                key={a.t}
                className="flex items-start gap-2 border border-white/10 bg-white/[.03] p-3"
              >
                <a.icon size={16} className="mt-0.5 shrink-0 text-cyan-300" />
                <span>
                  <b className="block text-sm">{a.t}</b>
                  <span className="text-xs text-slate-400">{a.d}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-400">
            Os dados são de um paciente de exemplo. Você pode navegar e tocar em tudo, mas nada é
            gravado.
          </p>
        </div>

        <div className="border border-white/10 bg-white/[.03] p-4">
          {!info ? (
            <p className="flex items-center gap-2 text-sm text-slate-300">
              <Loader2 size={16} className="animate-spin" /> Conferindo o código {code}…
            </p>
          ) : info.ok ? (
            <>
              <p className="text-sm text-slate-300">
                Código <b className="text-white">{code.toUpperCase()}</b> · cada visita dura{" "}
                <b className="text-white">{info.sessionMinutes} min</b> · link válido até{" "}
                <b className="text-white">{hhmm(info.expiresAt)}</b> (horário do Acre).
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void enter()}
                className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 bg-gradient-to-r from-cyan-500 to-emerald-500 text-base font-bold text-[#0b1230] transition hover:brightness-110 active:scale-[.98] disabled:opacity-60 sm:w-auto sm:px-8"
              >
                {busy ? <Loader2 size={18} className="animate-spin" /> : <PlayCircle size={18} />}
                {busy ? "Preparando o exemplo…" : "Entrar na demonstração"}
              </button>
              {err && (
                <p role="alert" className="mt-2 text-sm text-red-300">
                  {err}
                </p>
              )}
            </>
          ) : (
            <p role="alert" className="text-sm text-amber-200">
              {info.error} Peça um novo link ao Franc pelo WhatsApp.
            </p>
          )}
        </div>

        <div className="border-l-2 border-emerald-400 pl-4">
          <h2 className="font-display text-xl font-extrabold">Quer o NextVita na sua cidade?</h2>
          <p className="mt-1 max-w-[62ch] text-sm leading-relaxed text-slate-300">
            O projeto pode ser contratado por prefeituras, secretarias de saúde, clínicas, academias
            e empresas, ou feito em parceria para atender a sua região. Fale direto com o Franc
            Denis para uma apresentação.
          </p>
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex h-11 items-center gap-2 bg-emerald-500 px-5 text-sm font-bold text-[#0b1230] hover:brightness-110"
          >
            <MessageCircle size={17} /> Conversar no WhatsApp
          </a>
        </div>
      </section>
    </main>
  );
}
