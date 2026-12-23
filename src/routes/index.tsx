import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useAccess } from "@/lib/use-access";
import { HomeMarketplace } from "@/components/vigia/HomeMarketplace";
import { HomeStage } from "@/components/vigia/HomeStage";
import { HolidayBanner } from "@/components/vigia/HolidayBanner";
import { HomeToolAds } from "@/components/vigia/HomeToolAds";
import { QrEnlarge } from "@/components/vigia/QrEnlarge";
import { InstallAppButton } from "@/components/vigia/InstallApp";
import { LogoMark } from "@/components/vigia/Logo";
import { HomeKessiaAd } from "@/components/vigia/HomeKessiaAd";
import { HomePartnerBand } from "@/components/vigia/HomePartnerBand";
import { HomeNextCareCard } from "@/components/vigia/CareTimer";
import { HomeModalityTimers } from "@/components/vigia/HomeModalityTimers";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NextVita — Bem-estar organizado" },
      {
        name: "description",
        content:
          "Organize nutrição, hidratação, peso, suplementos e sua rotina de bem-estar em um só lugar.",
      },
      { property: "og:title", content: "NextVita — Bem-estar organizado" },
      {
        property: "og:description",
        content: "Um hub pessoal para acompanhar hábitos, evolução e autocuidado com clareza.",
      },
    ],
  }),
  component: Homepage,
});

const footerLinks: [string, [string, string][]][] = [
  [
    "Ferramentas",
    [
      ["/hidratacao", "Hidratação"],
      ["/medicamentos", "Medicação"],
      ["/dietas", "Alimentação"],
      ["/treinos", "Treinos"],
      ["/sono", "Sono"],
    ],
  ],
  [
    "Plataforma",
    [
      ["/loja", "Loja"],
      ["/nossos-parceiros", "Lojas parceiras"],
      ["/lojista", "Seja lojista"],
      ["/metricas", "Métricas"],
      ["/protocolos", "Como funciona"],
    ],
  ],
  [
    "Empresa",
    [
      ["/sobre", "Sobre"],
      ["/entrar?mode=signup", "Criar conta"],
      ["/entrar", "Entrar"],
      ["/parceiros", "Parcerias"],
    ],
  ],
];

function Homepage() {
  const { status, name } = useAccess();
  // Ao abrir (inclusive pelo app instalado), a página inicial sempre começa do topo.
  // Link curto das lojas: nextvita.life/?l=nome-da-loja abre a loja.
  useEffect(() => {
    const l = new URLSearchParams(window.location.search).get("l");
    if (l && /^[a-z0-9-]{2,60}$/.test(l)) window.location.replace(`/loja?loja=${l}`);
  }, []);
  useEffect(() => {
    try {
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    } catch {
      /* navegador antigo */
    }
    document.getElementById("care-content")?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, []);

  // Sem tela de espera: a página pública já aparece enquanto a sessão é conferida.
  const client = status === "client";
  const panel = client
    ? "/cliente"
    : status === "admin"
      ? "/admin"
      : status === "vendor"
        ? "/lojista"
        : null;
  const firstName = (name || "usuário").split(" ")[0];

  return (
    <>
      <div className="relative isolate">
        <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-3 max-sm:px-3 max-sm:pt-3 lg:gap-4">
          {status === "unlinked" && (
            <p
              role="status"
              className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm"
            >
              Sua conta está conectada, mas ainda não há um prontuário vinculado. Solicite o acesso
              ao administrador.
            </p>
          )}

          <HolidayBanner />

          <HomeStage client={client} panel={panel} firstName={firstName} />

          {client && (
            <div className="nv-dark rounded-2xl border border-white/10 bg-[image:var(--hero)] p-1">
              <HomeNextCareCard panel="/cliente" />
            </div>
          )}

          <HomeMarketplace
            middle={
              <>
                <HomeKessiaAd />
                <HomeToolAds client={client} />
              </>
            }
          />

          <HomePartnerBand />

          {client && <HomeModalityTimers />}

          <footer className="border-t border-border pt-5">
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] md:gap-10">
              <div className="flex items-center justify-between gap-4 md:block">
                <div className="min-w-0">
                  <Link to="/" className="inline-flex items-center gap-2.5">
                    <LogoMark size={32} />
                    <span className="font-display text-lg font-extrabold">
                      Next<span className="text-primary">Vita</span>
                    </span>
                  </Link>
                  <p className="mt-2 max-w-[34ch] text-[13px] leading-relaxed text-muted-foreground max-md:hidden">
                    Rotina de saúde, lembretes e as lojas de Feijó no mesmo app.
                  </p>
                </div>
                <div className="shrink-0 md:mt-4">
                  <InstallAppButton />
                </div>
              </div>

              <div className="grid min-w-0 md:grid-cols-3 md:gap-6">
                {footerLinks.map(([title, links]) => (
                  <div key={title} className="min-w-0">
                    <details className="group border-t border-border md:hidden">
                      <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold [&::-webkit-details-marker]:hidden">
                        {title}
                        <ChevronDown
                          size={17}
                          aria-hidden="true"
                          className="text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                        />
                      </summary>
                      <ul className="grid grid-cols-2 gap-x-4 pb-2">
                        {links.map(([to, label]) => (
                          <li key={to}>
                            <a
                              href={to}
                              className="flex h-10 items-center text-sm text-muted-foreground hover:text-foreground"
                            >
                              {label}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </details>
                    <nav aria-label={title} className="max-md:hidden">
                      <p className="text-sm font-semibold">{title}</p>
                      <ul className="mt-2 grid gap-1">
                        {links.map(([to, label]) => (
                          <li key={to}>
                            <a
                              href={to}
                              className="inline-flex py-0.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                            >
                              {label}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </nav>
                  </div>
                ))}
              </div>

              <div className="overflow-hidden rounded-xl bg-white max-md:hidden md:self-start">
                <QrEnlarge
                  variant="footer"
                  thumb={88}
                  big={280}
                  label="Abra o NextVita no celular"
                />
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-1 border-t border-border py-4 text-[13px] text-muted-foreground sm:flex-row sm:justify-between">
              <span>© {new Date().getFullYear()} NextVita</span>
              <span>
                Desenvolvido por{" "}
                <Link to="/sobre" className="font-semibold text-foreground hover:underline">
                  Franc D&apos;nis
                </Link>
                , Feijó, Acre
              </span>
            </div>
          </footer>
        </div>
      </div>
    </>
  );
}
