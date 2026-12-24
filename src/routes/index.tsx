import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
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
import { HomeStores } from "@/components/vigia/HomeStores";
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
        <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-3.5 max-sm:gap-4 max-sm:px-3 max-sm:pt-3">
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
            <div className="nv-dark nv-flip rounded-2xl border border-white/10 bg-[image:var(--hero)] p-1">
              <HomeNextCareCard panel="/cliente" />
            </div>
          )}

          <HomeMarketplace />

          <div className="grid min-w-0 gap-3.5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] [&>*]:min-w-0">
            <HomeKessiaAd />
            <HomeToolAds client={client} />
            <HomeStores />
            <HomePartnerBand />
          </div>

          {client && <HomeModalityTimers />}

          <footer className="rounded-2xl border border-border bg-card p-3.5">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex min-w-0 items-center gap-2.5 max-md:flex-1">
                <LogoMark size={36} />
                <p className="min-w-0 leading-tight">
                  <strong className="block font-display text-base font-extrabold">
                    Next<span className="text-primary">Vita</span>
                  </strong>
                  <span className="text-[12.5px] text-muted-foreground">
                    Rotina de saúde e as lojas de Feijó no mesmo app.
                  </span>
                </p>
              </div>
              <div className="empty:hidden md:order-last">
                <InstallAppButton />
              </div>
              <div className="overflow-hidden rounded-[var(--radius)] bg-white max-md:hidden md:order-last">
                <QrEnlarge
                  variant="footer"
                  thumb={72}
                  big={280}
                  label="Abra o NextVita no celular"
                />
              </div>
              <div className="grid min-w-0 flex-1 gap-1 max-md:basis-full max-md:grid-cols-3 max-md:gap-3">
                {footerLinks.map(([title, links]) => (
                  <nav
                    key={title}
                    aria-label={title}
                    className="flex min-w-0 text-[13px] max-md:flex-col md:items-baseline md:gap-4"
                  >
                    <p className="shrink-0 font-bold md:w-24">{title}</p>
                    <ul className="flex min-w-0 max-md:flex-col md:flex-wrap md:gap-x-4">
                      {links.map(([to, label]) => (
                        <li key={to}>
                          <a
                            href={to}
                            className="inline-flex items-center text-muted-foreground transition-colors hover:text-foreground max-md:min-h-9"
                          >
                            {label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </nav>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-border pt-2.5 text-[12.5px] text-muted-foreground">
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
