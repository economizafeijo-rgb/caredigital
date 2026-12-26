import { TapGuard } from "./TapGuard";
import { ImageGuard } from "./ImageGuard";
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { MANUAL_SIGNOUT_KEY } from "./SessionGuard";
import { releaseStoreDevice } from "@/lib/store-devices";
import {
  ChevronDown,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Maximize,
  Menu,
  Minimize,
  Moon,
  Settings2,
  Sun,
  X,
  ShoppingBag,
  Store,
  ShoppingCart,
  ArrowRight,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { LogoMark } from "./Logo";
import { supabase } from "@/integrations/supabase/client";
import { clientSectionHashes, type ClientSection } from "@/lib/client-pages";
import { useAccess, type AccessStatus } from "@/lib/use-access";
import { clientSectionTheme, type SectionTheme } from "@/lib/client-section-theme";
import { fmtClock, useNow } from "./ui";
import { InstallAppButton } from "./InstallApp";
import { money, STORE_LIVE, useCart } from "@/lib/store";
import { LiveModeLauncher } from "./LiveMode";
import { AlertCenter } from "./AlertCenter";
import { HydrationProvider } from "./HydrationTracker";
import { ProductQuickViewHost } from "./StoreViews";
import { SiteSearch } from "./site/SiteSearch";
import { MenuIcon, type MenuArt } from "./MenuIcon";
import { UpdateBar } from "./UpdateBar";
import { pulseOpen } from "@/lib/care-now";
import { DialogExit } from "./DialogExit";
import { DialogFit } from "./DialogFit";
import { DepthMotion } from "./DepthMotion";
import { SiteMotion } from "./SiteMotion";
import { DialogProvider } from "@/lib/dialog";

const CareHub = lazy(() => import("./CareHub"));

type NavItem = { to: string; hash?: string; label: string; icon: MenuArt };
type NavGroup = { title: string; items: NavItem[] };

const section = (key: ClientSection, label: string, icon: MenuArt): NavItem => ({
  to: "/cliente",
  hash: clientSectionHashes[key],
  label,
  icon,
});

const sectionThemeByHash: Record<string, SectionTheme> = Object.fromEntries(
  (Object.keys(clientSectionHashes) as ClientSection[]).map((key) => [
    clientSectionHashes[key],
    clientSectionTheme[key],
  ]),
);

const contentGroup: NavGroup = {
  title: "Conteúdo",
  items: [
    { to: "/protocolos", label: "Protocolos", icon: "protocolos" },
    { to: "/dietas", label: "Dietas", icon: "dietas" },
    { to: "/nutricao-esportiva", label: "Nutrição esportiva", icon: "esporte" },
    { to: "/biblioteca-alimentar", label: "Biblioteca alimentar", icon: "biblioteca" },
    { to: "/lojista", label: "Seja lojista", icon: "loja" },
  ],
};

// Um mapa de navegação por perfil: cada área aparece uma única vez.
/** Cor da aba ativa na barra inferior. */
const tabColors = ["var(--primary)"];

const navByProfile: Record<Exclude<AccessStatus, "loading">, NavGroup[]> = {
  public: [
    {
      title: "NextVita",
      items: [
        { to: "/", label: "Início", icon: "inicio" },
        { to: "/protocolos", label: "Como funciona", icon: "protocolos" },
        { to: "/medicamentos", label: "Medicamentos", icon: "medicacao" },
        { to: "/hidratacao", label: "Hidratação", icon: "hidratacao" },
        { to: "/dietas", label: "Dietas", icon: "dietas" },
        { to: "/suplementos", label: "Suplementos", icon: "suplementos" },
        { to: "/peso", label: "Peso", icon: "peso" },
        { to: "/sono", label: "Sono", icon: "sono" },
        { to: "/treinos", label: "Treinos", icon: "atividade" },
        { to: "/metricas", label: "Métricas", icon: "metricas" },
        { to: "/", hash: "ofertas", label: "Loja", icon: "compras" },
        { to: "/nossos-parceiros", label: "Parceiros", icon: "parceiros" },
        { to: "/lojista", label: "Seja lojista", icon: "loja" },
        { to: "/sobre", label: "Sobre", icon: "sobre" },
      ],
    },
  ],
  client: [
    {
      title: "Hoje",
      items: [
        section("hoje", "Visão geral", "inicio"),
        section("agenda", "Meu dia", "agenda"),
        section("historico", "Histórico", "historico"),
      ],
    },
    {
      title: "Tratamento",
      items: [
        section("medicacao", "Medicação", "medicacao"),
        section("suplementos", "Suplementos", "suplementos"),
        section("sintomas", "Sintomas", "sintomas"),
      ],
    },
    {
      title: "Alimentação e água",
      items: [
        section("alimentacao", "Alimentação", "alimentacao"),
        section("hidratacao", "Hidratação", "hidratacao"),
        section("cardapios", "Dietas e cardápios", "cardapios"),
        { to: "/biblioteca-alimentar", label: "Biblioteca alimentar", icon: "biblioteca" },
      ],
    },
    {
      title: "Movimento e descanso",
      items: [
        section("atividade", "Atividade física", "atividade"),
        section("sono", "Sono", "sono"),
      ],
    },
    {
      title: "Controles do dia",
      items: [
        section("cafeina", "Cafeína", "cafeina"),
        section("lactose", "Lactose", "lactose"),
        section("alcool", "Álcool", "alcool"),
        section("miccao", "Micção", "miccao"),
      ],
    },
    {
      title: "Corpo e evolução",
      items: [
        section("peso", "Peso e evolução", "peso"),
        section("medidas", "Medidas do corpo", "medidas"),
        section("batimentos", "Batimentos cardíacos", "batimentos"),
        section("indicadores", "Indicadores", "indicadores"),
        section("integrado", "Saúde integrada", "integrada"),
      ],
    },
    { title: "Para lojistas", items: [{ to: "/lojista", label: "Seja lojista", icon: "loja" }] },
  ],
  admin: [
    {
      title: "Administração",
      items: [
        { to: "/admin", hash: "visao", label: "Visão geral", icon: "gestao" },
        { to: "/admin", hash: "clientes", label: "Clientes", icon: "clientes" },
        { to: "/admin", hash: "lojas", label: "Lojas e estabelecimentos", icon: "loja" },
        { to: "/lojista", label: "Painel das lojas", icon: "metricas" },
      ],
    },
    {
      title: "Negócio",
      items: [
        { to: "/admin", hash: "vendas", label: "Vendas e faturamento", icon: "vendas" },
        { to: "/admin", hash: "propagandas", label: "Propagandas", icon: "propagandas" },
        { to: "/admin", hash: "pagamentos", label: "Pagamentos", icon: "pagamentos" },
      ],
    },
  ],
  vendor: [
    { title: "Minha loja", items: [{ to: "/lojista", label: "Painel da loja", icon: "loja" }] },
  ],
  unlinked: [
    { title: "NextVita", items: [{ to: "/", label: "Início", icon: "inicio" }] },
    contentGroup,
  ],
};

function Brand({ onDark = false }: { onDark?: boolean }) {
  return (
    <Link
      to="/"
      className="flex shrink-0 items-center gap-2.5 max-[359px]:gap-1.5"
      aria-label="NextVita — início"
    >
      <LogoMark size={38} className="shrink-0 drop-shadow-sm" />
      <span
        className={`sidebar-brand-wordmark font-display text-[19px] font-extrabold tracking-tight max-[359px]:text-[16px] ${onDark ? "text-white" : "text-foreground"}`}
      >
        Next
        <span className={onDark ? "text-[var(--vita,#7ef0cc)]" : "text-primary"}>Vita</span>
      </span>
    </Link>
  );
}

const primaryPublic = [
  { to: "/", label: "Início" },
  { to: "/protocolos", label: "Como funciona" },
] as const;
const resourceLinks = [
  { to: "/medicamentos", label: "Medicamentos", icon: "medicacao" },
  { to: "/hidratacao", label: "Hidratação", icon: "hidratacao" },
  { to: "/dietas", label: "Dietas", icon: "dietas" },
  { to: "/suplementos", label: "Suplementos", icon: "suplementos" },
  { to: "/peso", label: "Peso", icon: "peso" },
  { to: "/sono", label: "Sono", icon: "sono" },
  { to: "/treinos", label: "Treinos", icon: "atividade" },
  { to: "/metricas", label: "Métricas", icon: "metricas" },
] as const;

/** Menu superior para visitantes: poucos itens visíveis e as áreas de saúde agrupadas em "Recursos". */
function PublicTopNav({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const resourceActive = resourceLinks.some((r) => r.to === pathname);
  // Traço do menu: um só elemento, que desliza até o item sob o mouse e volta para a página atual.
  const nav = useRef<HTMLElement>(null);
  const ink = useRef<HTMLElement>(null);
  const moveInk = (to?: Element | null) => {
    const bar = ink.current;
    const item = to ?? nav.current?.querySelector('[data-on="true"]');
    if (!bar || !nav.current) return;
    if (!item) {
      bar.style.opacity = "0";
      return;
    }
    const a = nav.current.getBoundingClientRect();
    const b = item.getBoundingClientRect();
    bar.style.opacity = "1";
    bar.style.transform = `translateX(${b.left - a.left + 12}px) scaleX(${(b.width - 24) / 100})`;
  };
  useEffect(() => {
    moveInk();
    const again = () => moveInk();
    window.addEventListener("resize", again);
    void document.fonts?.ready.then(again);
    return () => window.removeEventListener("resize", again);
  }, [pathname, open]);
  const activeCls = { "data-on": "true" } as object;
  return (
    <nav
      ref={nav}
      onPointerOver={(e) => {
        const item = (e.target as Element).closest("a, .nv-site-link");
        if (e.pointerType === "mouse" && item && !item.closest(".nv-pop")) moveInk(item);
      }}
      onPointerLeave={() => moveInk()}
      className="nv-site-nav relative hidden h-10 shrink-0 items-center border-b border-border bg-card px-3 lg:flex"
      aria-label="Navegação principal"
    >
      {primaryPublic.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          activeOptions={{ exact: item.to === "/" }}
          activeProps={activeCls}
        >
          {item.label}
        </Link>
      ))}
      <div ref={wrap} className="relative h-full">
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          onClick={() => setOpen((o) => !o)}
          className="nv-site-link"
          data-on={resourceActive || open || undefined}
        >
          Recursos{" "}
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`}
          />
        </button>
        {open && (
          <div className="nv-pop absolute left-0 top-full z-40 grid w-[30rem] grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-2 shadow-pop">
            {resourceLinks.map((r) => (
              <Link
                key={r.to}
                to={r.to}
                className="!h-auto gap-3 rounded-xl !px-2.5 !py-2 !text-sm transition-colors hover:bg-muted"
                activeProps={{ className: "!bg-accent !text-accent-foreground" }}
              >
                <MenuIcon name={r.icon} size={30} />
                {r.label}
              </Link>
            ))}
          </div>
        )}
      </div>
      <Link to="/" hash="ofertas">
        <ShoppingBag size={16} aria-hidden="true" className="text-primary" /> Loja
      </Link>
      <Link to="/nossos-parceiros" activeProps={activeCls}>
        Parceiros
      </Link>
      <Link to="/lojista" activeProps={activeCls}>
        Seja lojista
      </Link>
      <Link to="/sobre" activeProps={activeCls}>
        Sobre
      </Link>
      <p className="ml-auto truncate pl-4 text-[13px] text-muted-foreground max-xl:hidden">
        5% de desconto no Pix e retirada na loja em Feijó
      </p>
      <i ref={ink} aria-hidden="true" className="nv-nav-ink" />
    </nav>
  );
}

/** Carrinho no topo: mostra o que foi separado; compras liberadas quando as lojas publicarem produtos oficiais. */
function HeaderCart() {
  const { lines, count, subtotal } = useCart();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        data-cart-target
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Carrinho, ${count} ${count === 1 ? "item" : "itens"}`}
        title="Carrinho"
        className={`${iconButton} relative`}
      >
        <ShoppingCart size={17} />
        {count > 0 && (
          <span
            key={count}
            className="nv-heart-pop absolute -right-1 -top-1 grid min-w-[1.15rem] place-items-center rounded-full bg-buy px-1 text-[11px] font-extrabold leading-[1.15rem] text-buy-foreground"
          >
            {count}
          </span>
        )}
      </button>
      {open && (
        <div className="nv-pop absolute right-0 top-full z-50 mt-3 w-80 overflow-hidden rounded-2xl border border-border bg-surface/95 shadow-pop backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <strong className="text-sm">Carrinho</strong>
            {!STORE_LIVE && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-300">
                Em breve
              </span>
            )}
          </div>
          {lines.length ? (
            <ul className="grid max-h-56 gap-1 overflow-y-auto p-2">
              {lines.slice(0, 5).map((l) => (
                <li key={l.id} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
                  <img
                    src={l.product.img}
                    alt=""
                    className="size-10 rounded-lg bg-muted object-cover"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{l.product.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {l.qty} × {money(l.product.priceCents)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-5 text-center text-xs text-muted-foreground">
              Seu carrinho está vazio.
            </p>
          )}
          <div className="border-t border-border p-3">
            {lines.length > 0 && (
              <p className="mb-2 flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <strong className="tabular-nums">{money(subtotal)}</strong>
              </p>
            )}
            {!STORE_LIVE && (
              <p className="mb-2.5 rounded-xl bg-muted/60 p-2.5 text-[11px] leading-snug text-muted-foreground">
                As compras serão liberadas quando as lojas parceiras publicarem seus produtos
                oficiais. Você já pode separar o que quer comprar.
              </p>
            )}
            <Link
              to="/"
              hash="ofertas"
              onClick={() => setOpen(false)}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-buy text-sm font-bold text-buy-foreground transition hover:brightness-110"
            >
              {STORE_LIVE ? "Finalizar compra" : "Ver vitrine da loja"}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

const iconButton =
  "grid size-11 shrink-0 place-items-center rounded-full sm:size-9 border border-border/70 bg-muted/30 text-muted-foreground transition-[color,background-color,border-color,transform] duration-200 hover:border-border hover:bg-muted hover:text-foreground active:scale-90";

export function AppShell({ children }: { children: ReactNode }) {
  const now = useNow(30000);
  const access = useAccess();
  const location = useRouterState({ select: (state) => state.location });
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const hoverTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    try {
      setSidebarPinned(localStorage.getItem("nv-sidebar-pinned") === "1");
    } catch {
      /* sem armazenamento */
    }
  }, []);
  // Ao recolher, o menu só volta a espiar depois que o mouse sair de cima dele.
  const restUntilLeave = useRef(false);
  const togglePin = () => {
    restUntilLeave.current = true;
    window.clearTimeout(hoverTimer.current);
    setSidebarExpanded(false);
    setSidebarPinned((v) => {
      try {
        localStorage.setItem("nv-sidebar-pinned", v ? "0" : "1");
      } catch {
        /* sem armazenamento */
      }
      return !v;
    });
  };
  // Atalho de teclado: [ fixa ou solta o menu lateral.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        e.key !== "[" ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        /INPUT|TEXTAREA|SELECT/.test(t.tagName) ||
        t.isContentEditable
      )
        return;
      togglePin();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const openRail = () => {
    if (restUntilLeave.current) return;
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setSidebarExpanded(true), 120);
  };
  const closeRail = () => {
    restUntilLeave.current = false;
    window.clearTimeout(hoverTimer.current);
    setSidebarExpanded(false);
  };
  const railOpen = sidebarExpanded || sidebarPinned;
  const [darkMode, setDarkMode] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [shellError, setShellError] = useState("");

  useEffect(() => {
    const enabled = window.localStorage.getItem("caredigital-theme") !== "light"; // escuro é o padrão
    document.documentElement.classList.toggle("dark", enabled);
    setDarkMode(enabled);
    const sync = () => setFullScreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    window.localStorage.setItem("caredigital-theme", next ? "dark" : "light");
  };
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setShellError("");
    } catch {
      setShellError("O navegador não permitiu ativar a tela cheia.");
    }
  };
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      window.sessionStorage.setItem(MANUAL_SIGNOUT_KEY, "1");
    } catch {
      /* sem armazenamento */
    }
    await releaseStoreDevice();
    const { error } = await supabase.auth.signOut();
    setSigningOut(false);
    if (error) {
      try {
        window.sessionStorage.removeItem(MANUAL_SIGNOUT_KEY);
      } catch {
        /* sem armazenamento */
      }
      setShellError("Não foi possível sair. Tente novamente.");
      return;
    }
    window.location.assign("/");
  }

  const profile = access.status === "loading" ? "public" : access.status;
  const signedIn = profile !== "public";
  const internalPage = signedIn && location.pathname !== "/";
  // Painel do lojista tem navegação própria: a lateral global não aparece nele.
  const lojistaArea = location.pathname.startsWith("/lojista");
  const groups = navByProfile[profile];
  const items = groups.flatMap((group) => group.items);
  const currentHash =
    location.hash || (location.pathname === "/admin" ? "visao" : clientSectionHashes.hoje);
  const isActive = (item: NavItem) =>
    item.to === location.pathname && (!item.hash || item.hash === currentHash);
  const current = items.find(isActive);
  // Barra de abas fixa (estilo aplicativo) nas páginas internas do celular.
  const appTabs: NavItem[] =
    profile === "client"
      ? [
          section("hoje", "Hoje", "inicio"),
          section("agenda", "Meu dia", "agenda"),
          section("alimentacao", "Refeições", "alimentacao"),
          section("peso", "Evolução", "peso"),
        ]
      : profile === "admin"
        ? [
            { to: "/admin", hash: "visao", label: "Visão", icon: "gestao" },
            { to: "/admin", hash: "clientes", label: "Clientes", icon: "clientes" },
            { to: "/admin", hash: "lojas", label: "Lojas", icon: "loja" },
            { to: "/admin", hash: "vendas", label: "Vendas", icon: "vendas" },
          ]
        : [];
  const showAppTabs = internalPage && !lojistaArea && appTabs.length > 0;
  const panelHome =
    profile === "client"
      ? "/cliente"
      : profile === "admin"
        ? "/admin"
        : profile === "vendor"
          ? "/lojista"
          : null;
  // Administrador e lojista ficam presos ao próprio painel: a homepage e as áreas públicas são de clientes e visitantes.
  const staff = profile === "admin" || profile === "vendor";
  const navigateTo = useNavigate();
  const searchParams = (location.search ?? {}) as Record<string, unknown>;
  const previewStore = location.pathname === "/loja" && typeof searchParams.loja === "string"; // pré-visualizar a página pública da loja
  // Abrir o site ou o app sempre mostra a homepage; a página inicial tem o botão para voltar ao painel.
  const staffBlocked =
    location.pathname === "/"
      ? false
      : access.status === "admin"
        ? !(
            location.pathname.startsWith("/admin") ||
            location.pathname.startsWith("/lojista") ||
            previewStore
          )
        : access.status === "vendor"
          ? !(location.pathname.startsWith("/lojista") || previewStore)
          : false;
  useEffect(() => {
    if (staffBlocked)
      void navigateTo({ to: access.status === "admin" ? "/admin" : "/lojista", replace: true });
  }, [staffBlocked, access.status, navigateTo]);
  // iPhone (app na tela inicial): às vezes a janela de layout fica menor que a tela e sobra uma faixa
  // vazia embaixo. Medimos e estendemos o app até o fim da tela.
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const inner = window.innerHeight;
      const standalone =
        (navigator as unknown as { standalone?: boolean }).standalone === true ||
        window.matchMedia("(display-mode: standalone)").matches;
      const portrait = window.matchMedia("(orientation: portrait)").matches;
      const screenH = portrait
        ? Math.max(window.screen.height, window.screen.width)
        : Math.min(window.screen.height, window.screen.width);
      // O iPhone às vezes entrega uma janela mais curta que a tela (a faixa de baixo fica fora do app).
      // Não dá para desenhar ali: a barra fica no fim da janela e, nesse caso, sem a folga do indicador
      // de gestos (que já está fora da janela), para não ficar alta.
      const short = standalone && screenH - inner > 20;
      root.style.setProperty("--app-h", `${inner}px`);
      root.style.setProperty("--app-gap", "0px");
      root.style.setProperty("--nav-pad", short ? "4px" : "max(env(safe-area-inset-bottom), 6px)");
    };
    apply();
    // O iPhone informa a altura certa só depois de abrir o app: mede de novo.
    const timers = [200, 800, 2000].map((ms) => window.setTimeout(apply, ms));
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    window.addEventListener("pageshow", apply);
    document.addEventListener("visibilitychange", apply);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
      window.removeEventListener("pageshow", apply);
      document.removeEventListener("visibilitychange", apply);
    };
  }, []);
  // A barra inferior do celular aparece fora das páginas internas: botões flutuantes sobem acima dela.
  useEffect(() => {
    if (internalPage) document.body.removeAttribute("data-bottom-nav");
    else document.body.setAttribute("data-bottom-nav", "");
    // Janelas abertas a partir das páginas públicas usam as cores do site.
    document.body.toggleAttribute("data-site", !internalPage);
    return () => {
      document.body.removeAttribute("data-bottom-nav");
      document.body.removeAttribute("data-site");
    };
  }, [internalPage]);

  const tools = (
    <>
      {signedIn && <AlertCenter client={profile === "client"} className={iconButton} />}
      <button
        type="button"
        onClick={() => void toggleFullscreen()}
        aria-pressed={fullScreen}
        aria-label={fullScreen ? "Sair da tela cheia" : "Ativar tela cheia"}
        title="Tela cheia"
        className={`${iconButton} hidden sm:grid`}
      >
        {fullScreen ? <Minimize size={17} /> : <Maximize size={17} />}
      </button>
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={darkMode}
        aria-label={darkMode ? "Ativar tema claro" : "Ativar tema escuro"}
        title={darkMode ? "Tema claro" : "Tema escuro"}
        className={iconButton}
      >
        {darkMode ? (
          <Sun className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
        ) : (
          <Moon className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
        )}
      </button>
    </>
  );
  const loginButton = (
    <Link
      to="/entrar"
      className="group inline-flex h-9 items-center gap-1.5 rounded-xl bg-buy pl-3.5 pr-3 text-sm font-bold max-[389px]:px-2.5 text-buy-foreground transition hover:brightness-110 active:scale-[.97]"
    >
      <LogIn size={15} /> Entrar{" "}
      <ArrowRight
        size={14}
        className="-ml-0.5 transition-transform group-hover:translate-x-0.5 max-[389px]:hidden"
      />
    </Link>
  );

  const sideLink = (item: NavItem) => {
    const active = isActive(item);
    return (
      <Link
        key={item.to + (item.hash ?? "")}
        to={item.to}
        {...(item.hash ? { hash: item.hash } : {})}
        activeOptions={{ exact: true, includeHash: true }}
        aria-current={active ? "page" : undefined}
        title={railOpen ? undefined : item.label}
        data-active={active || undefined}
        className="nv-rail-link"
      >
        <span className="nv-rail-icon">
          <MenuIcon name={item.icon} size={24} active={active} color="currentColor" />
        </span>
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };
  const sidebarBody = (
    <>
      <nav
        className="nv-rail-nav min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 py-2 [scrollbar-width:none]"
        aria-label="Navegação principal"
      >
        {groups.map((group) => (
          <NavSection key={group.title} title={group.title} current={group.items.some(isActive)}>
            {group.items.map(sideLink)}
            {profile === "client" && group.title === "Hoje" && (
              <button
                type="button"
                className="nv-rail-link w-full text-left"
                aria-haspopup="dialog"
                title={railOpen ? undefined : "Balança ao vivo"}
                onClick={() => pulseOpen.set(true)}
              >
                <span className="nv-rail-icon">
                  <MenuIcon name="peso" size={24} color="currentColor" />
                </span>
                <span className="truncate">Balança ao vivo</span>
              </button>
            )}
          </NavSection>
        ))}
      </nav>
      <div className="shrink-0 border-t border-white/[.07] px-2 pt-1.5">
        <div className="nv-rail-account flex items-center gap-2.5 p-1">
          <span
            className="relative grid size-8 shrink-0 place-items-center rounded-full bg-[#12433f] text-[12px] font-bold text-[#a9f2e4]"
            aria-hidden="true"
          >
            {(access.name || access.email || "C").slice(0, 1).toUpperCase()}
          </span>
          <span className="sidebar-account-copy min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-semibold text-white">
              {access.name || "Conta conectada"}
            </span>
            <span className="block truncate text-[11px] text-slate-400">
              {profile === "admin"
                ? "Gestão"
                : profile === "vendor"
                  ? "Lojista"
                  : profile === "client"
                    ? "Paciente"
                    : "Sem prontuário vinculado"}
            </span>
          </span>
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            aria-label="Sair da conta"
            title="Sair da conta"
            className="sidebar-account-action grid size-7 shrink-0 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <DialogProvider>
      <HydrationProvider>
        <ProductQuickViewHost />
        <TapGuard />
        <DepthMotion />
        <SiteMotion
          view={
            location.pathname +
            (location.pathname.startsWith("/cliente") ? String(location.hash ?? "") : "")
          }
        />
        <DialogExit />
        <DialogFit />
        <ImageGuard />
        <div
          className={`care-shell ${internalPage ? "" : "nv-site"} flex h-dvh min-h-0 overflow-hidden bg-background text-foreground`}
        >
          {internalPage && !fullScreen && !lojistaArea && (
            <div
              className={`relative hidden shrink-0 transition-[width] duration-300 ease-out xl:block ${fullScreen ? "w-0" : sidebarPinned ? "w-60" : "w-14"}`}
            >
              {fullScreen && (
                <div
                  aria-hidden="true"
                  onMouseEnter={openRail}
                  className="absolute inset-y-0 left-0 z-50 w-2"
                  title="Menu"
                />
              )}
              <aside
                onMouseEnter={openRail}
                onMouseLeave={closeRail}
                onFocusCapture={(e) =>
                  !restUntilLeave.current &&
                  (e.target as HTMLElement).matches(":focus-visible") &&
                  setSidebarExpanded(true)
                }
                onBlurCapture={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setSidebarExpanded(false);
                }}
                data-collapsed={railOpen ? undefined : ""}
                className={`nv-flip nv-side sidebar-shell absolute inset-y-0 left-0 z-40 flex flex-col overflow-hidden border-r border-white/[.08] bg-sidebar transition-[width,box-shadow,transform] duration-300 ease-out ${railOpen || fullScreen ? "w-60" : "w-14"} ${fullScreen && !sidebarExpanded ? "-translate-x-full" : ""} ${sidebarExpanded && !sidebarPinned ? "shadow-[24px_0_48px_-20px_rgba(0,0,0,.55)]" : ""}`}
              >
                <div className="relative flex h-14 shrink-0 items-center gap-2 border-b border-white/[.08] px-2.5">
                  <Brand onDark />
                  {railOpen && (
                    <button
                      type="button"
                      onClick={togglePin}
                      aria-label={sidebarPinned ? "Recolher menu" : "Manter menu aberto"}
                      title={sidebarPinned ? "Recolher menu ( [ )" : "Manter aberto ( [ )"}
                      className="ml-auto grid size-9 shrink-0 place-items-center rounded-xl text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      {sidebarPinned ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
                    </button>
                  )}
                </div>
                {sidebarBody}
                <div className="nv-rail-foot relative flex h-7 shrink-0 items-center gap-1 px-2 pb-1">
                  <p className="nv-rail-label nv-rail-credit min-w-0 flex-1 truncate text-[11px] text-slate-500">
                    Franc D&apos;nis · Feijó, Acre
                  </p>
                </div>
              </aside>
            </div>
          )}

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <header className="nv-topbar z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/90 px-2.5 backdrop-blur sm:px-4">
              {internalPage ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(true)}
                    aria-label="Abrir menu"
                    aria-expanded={menuOpen}
                    className={`${iconButton} xl:hidden`}
                  >
                    <Menu className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
                  </button>
                  {!lojistaArea && !fullScreen && !sidebarPinned && (
                    <button
                      type="button"
                      onClick={togglePin}
                      aria-expanded={false}
                      aria-label="Abrir menu lateral"
                      title="Abrir menu ( [ )"
                      className={`${iconButton} max-xl:hidden`}
                    >
                      <PanelLeftOpen size={18} />
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-display text-[16px] font-bold leading-[1.15] sm:line-clamp-1 sm:text-[15px]">
                      {current?.label ??
                        (location.pathname === "/" ? "Página inicial" : "NextVita")}
                    </p>
                    <p className="truncate text-[12px] text-muted-foreground sm:text-[11px]">
                      {fmtClock(now)}
                      <span className="max-sm:hidden"> · horário do Acre</span>
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <Brand onDark />
                  <SiteSearch className="mx-auto hidden w-full max-w-2xl md:block" />
                  <span className="flex-1 md:hidden" />
                </>
              )}
              <div className="flex shrink-0 items-center gap-2">
                {signedIn &&
                  !staff &&
                  (location.pathname === "/" ? (
                    panelHome && (
                      <Link
                        to={panelHome}
                        className={`${panelHome === "/cliente" ? "max-sm:hidden " : ""}inline-flex h-11 min-w-11 justify-center items-center gap-2 rounded-lg bg-primary px-3 sm:h-9 sm:min-w-0 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-110`}
                        title="Voltar ao meu painel"
                      >
                        <LayoutDashboard className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
                        <span className="hidden sm:inline">Meu painel</span>
                      </Link>
                    )
                  ) : (
                    <Link
                      to="/"
                      className="inline-flex h-11 min-w-11 justify-center items-center gap-2 rounded-lg border border-border bg-surface px-3 sm:h-9 sm:min-w-0 text-sm font-semibold text-foreground transition hover:border-primary/40"
                      title="Ir à página inicial sem sair da conta"
                    >
                      <Home className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
                      <span className="hidden 2xl:inline">Página inicial</span>
                    </Link>
                  ))}
                {signedIn && !staff && !location.pathname.startsWith("/cliente") && (
                  <LiveModeLauncher iconOnlyOnMobile />
                )}
                <InstallAppButton className="max-sm:!hidden" />
                {!internalPage && (
                  <span className="hidden sm:contents">
                    <HeaderCart />
                  </span>
                )}
                {tools}
                {signedIn && (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    disabled={signingOut}
                    aria-label="Sair da conta"
                    title="Sair da conta"
                    className={`${internalPage && !lojistaArea ? "max-sm:hidden " : ""}inline-flex h-11 min-w-11 justify-center items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 sm:h-9 sm:min-w-0 text-sm font-semibold text-destructive transition hover:bg-destructive/20 disabled:opacity-50`}
                  >
                    <LogOut className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
                    <span className="hidden 2xl:inline">{signingOut ? "Saindo…" : "Sair"}</span>
                  </button>
                )}
                {!signedIn && access.status !== "loading" && loginButton}
                {!signedIn && (
                  <button
                    type="button"
                    onClick={() => setMenuOpen(true)}
                    aria-label="Abrir menu"
                    aria-expanded={menuOpen}
                    className={`${iconButton} lg:hidden`}
                  >
                    <Menu className="size-[22px] sm:size-[18px]" strokeWidth={2.1} />
                  </button>
                )}
              </div>
            </header>
            {!internalPage && location.pathname !== "/entrar" && (
              <div className="shrink-0 border-b border-border bg-card px-2.5 py-1.5 md:hidden">
                <SiteSearch />
              </div>
            )}
            {!internalPage && <PublicTopNav pathname={location.pathname} />}

            {shellError && (
              <p
                role="alert"
                className="shrink-0 border-b border-destructive/20 bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive"
              >
                {shellError}
              </p>
            )}
            <main
              id="care-content"
              className={`min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-2 sm:p-3 lg:p-4 ${showAppTabs ? "max-xl:pb-[calc(5rem+env(safe-area-inset-bottom))]" : ""}`}
            >
              {staffBlocked ? (
                <p role="status" className="py-24 text-center text-sm text-muted-foreground">
                  Abrindo o seu painel…
                </p>
              ) : (
                <div className="mx-auto w-full max-w-[1720px]">{children}</div>
              )}
              {location.pathname !== "/" && (
                <p className="nv-shell-credit mt-3 border-t border-border pt-3 text-center text-xs text-muted-foreground">
                  NextVita · Desenvolvido por{" "}
                  <Link
                    to="/sobre"
                    className="font-semibold text-foreground underline-offset-2 hover:underline"
                  >
                    Franc D&apos;nis
                  </Link>{" "}
                  · Feijó, Acre
                </p>
              )}
            </main>
          </div>
          <UpdateBar />
          {profile === "client" && location.pathname !== "/entrar" && (
            <Suspense fallback={null}>
              <CareHub rail={!fullScreen && !lojistaArea} />
            </Suspense>
          )}

          {showAppTabs && access.status !== "loading" && (
            <nav
              aria-label="Navegação do painel"
              className="nv-apptabs fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-surface/95 pt-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl xl:hidden"
            >
              <div className="mx-auto grid max-w-xl grid-cols-5">
                {appTabs.map((it, i) => {
                  const on = isActive(it);
                  return (
                    <Link
                      key={it.label}
                      to={it.to}
                      {...(it.hash ? { hash: it.hash } : {})}
                      aria-current={on ? "page" : undefined}
                      style={{ "--tc": tabColors[i % tabColors.length] } as CSSProperties}
                      className={`nv-tabin relative flex h-[3.75rem] flex-col items-center justify-center gap-1 text-[12px] font-semibold tracking-tight transition-colors active:scale-95 ${on ? "text-[var(--tc)]" : "text-foreground/60"}`}
                    >
                      <span
                        className={`grid h-8 w-16 place-items-center rounded-full transition-colors duration-200 ${on ? "bg-[color-mix(in_srgb,var(--tc)_20%,transparent)]" : ""}`}
                      >
                        <MenuIcon name={it.icon} size={28} active={on} color="currentColor" />
                      </span>
                      <span className="max-w-full truncate px-0.5 leading-tight">{it.label}</span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  aria-label="Abrir menu completo"
                  aria-expanded={menuOpen}
                  style={{ "--tc": tabColors[0] } as CSSProperties}
                  className="nv-tabin flex h-[3.75rem] flex-col items-center justify-center gap-1 text-[12px] font-semibold tracking-tight text-foreground/60 transition-colors active:scale-95"
                >
                  <span className="grid h-8 w-16 place-items-center rounded-full">
                    <Menu size={26} strokeWidth={1.9} />
                  </span>
                  <span className="leading-tight">Mais</span>
                </button>
              </div>
            </nav>
          )}

          {!internalPage && access.status !== "loading" && (
            <nav
              aria-label="Navegação rápida"
              className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
            >
              <div className="mx-auto grid max-w-md grid-cols-5">
                {[
                  { key: "home", label: "Início", icon: "inicio", to: "/" },
                  { key: "menu", label: "Recursos", icon: "integrada" },
                  { key: "loja", label: "Ofertas", icon: "compras", to: "/", hash: "ofertas" },
                  { key: "lojas", label: "Lojas", icon: "loja", to: "/nossos-parceiros" },
                  {
                    key: "conta",
                    label: signedIn ? "Painel" : "Entrar",
                    icon: signedIn ? "indicadores" : "clientes",
                    to: panelHome ?? "/entrar",
                  },
                ].map((it) => {
                  const active = it.hash
                    ? false
                    : it.to
                      ? it.to === "/"
                        ? location.pathname === "/"
                        : location.pathname.startsWith(it.to)
                      : menuOpen;
                  const cls = `nv-tab relative flex h-[3.75rem] flex-col items-center justify-center gap-1 text-[12px] font-semibold ${active ? "text-primary" : "text-muted-foreground"}`;
                  const inner = (
                    <>
                      <MenuIcon
                        name={it.icon as MenuArt}
                        size={27}
                        active={active}
                        color="currentColor"
                      />
                      {it.label}
                      {active && (
                        <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />
                      )}
                    </>
                  );
                  return it.to ? (
                    <Link
                      key={it.key}
                      to={it.to}
                      hash={it.hash}
                      className={cls}
                      aria-current={active ? "page" : undefined}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <button
                      key={it.key}
                      type="button"
                      onClick={() => setMenuOpen(true)}
                      className={cls}
                      aria-expanded={menuOpen}
                    >
                      {inner}
                    </button>
                  );
                })}
              </div>
            </nav>
          )}

          {menuOpen && (
            <div
              className={`fixed inset-0 z-50 !max-h-none ${signedIn ? "xl:hidden" : "lg:hidden"}`}
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
            >
              <button
                type="button"
                aria-label="Fechar menu"
                className="absolute inset-0 cursor-default bg-slate-950/60 backdrop-blur-sm"
                onClick={() => setMenuOpen(false)}
              />
              <div
                className={`nv-drawer absolute inset-y-0 left-0 flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-2xl ${internalPage ? "nv-flip nv-side w-[min(19rem,84vw)] bg-sidebar" : "w-[min(22rem,90vw)] bg-card"}`}
              >
                <div
                  className={`flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4 ${internalPage ? "" : "bg-[#0a4a2f] dark:bg-[#0b3523]"}`}
                >
                  <Brand onDark />
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Fechar menu"
                    className="grid size-10 place-items-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
                  >
                    <X size={18} />
                  </button>
                </div>
                {internalPage ? (
                  sidebarBody
                ) : (
                  <nav
                    className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
                    aria-label="Navegação principal"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <a href="/entrar?mode=signup" className="nv-btn nv-btn-main !h-11">
                        Criar conta grátis
                      </a>
                      <Link to="/entrar" className="nv-btn nv-btn-line !h-11">
                        <LogIn size={16} /> Entrar
                      </Link>
                    </div>
                    <div>
                      <p className="px-1 pb-2 text-sm font-bold">Navegar</p>
                      <div className="grid gap-1">
                        {[
                          { to: "/", label: "Início", icon: "inicio" },
                          { to: "/protocolos", label: "Como funciona", icon: "protocolos" },
                          { to: "/", hash: "ofertas", label: "Loja NextVita", icon: "compras" },
                          { to: "/nossos-parceiros", label: "Parceiros", icon: "bairro" },
                          { to: "/lojista", label: "Seja lojista", icon: "loja" },
                          { to: "/sobre", label: "Sobre", icon: "sobre" },
                        ].map((it) => (
                          <Link
                            key={it.label}
                            to={it.to}
                            hash={it.hash}
                            activeOptions={{ exact: it.to === "/", includeHash: Boolean(it.hash) }}
                            className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold hover:bg-muted"
                            activeProps={{ className: "!bg-accent !text-accent-foreground" }}
                          >
                            <MenuIcon name={it.icon as MenuArt} size={26} /> {it.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="px-1 pb-2 text-sm font-bold">Recursos gratuitos</p>
                      <div className="grid grid-cols-2 gap-2">
                        {resourceLinks.map((r, i) => (
                          <Link
                            key={r.to}
                            to={r.to}
                            className="nv-drawer-item flex items-center gap-2.5 rounded-xl border border-border bg-tint p-2 text-[13px] font-semibold"
                            style={{ animationDelay: `${i * 35}ms` }}
                            activeProps={{ className: "!border-primary !bg-accent" }}
                          >
                            <MenuIcon name={r.icon} size={28} />
                            {r.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                    <a
                      href="https://wa.me/5568992031340"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-auto flex items-center gap-3 rounded-xl bg-tint p-3 text-xs text-muted-foreground"
                    >
                      <MenuIcon name="conversa" size={30} active />
                      <span>
                        <strong className="block text-sm text-foreground">
                          Fale com a NextVita
                        </strong>
                        Dúvidas, parcerias e projetos pelo WhatsApp
                      </span>
                    </a>
                  </nav>
                )}
              </div>
            </div>
          )}
        </div>
      </HydrationProvider>
    </DialogProvider>
  );
}

/** Grupo do menu lateral que recolhe e lembra a escolha; o grupo da página atual fica sempre aberto. */
function NavSection({
  title,
  current,
  children,
}: {
  title: string;
  current: boolean;
  children: ReactNode;
}) {
  const key = `nv-nav-${title}`;
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      setOpen(localStorage.getItem(key) !== "0");
    } catch {
      /* só não lembra */
    }
  }, [key]);
  const shown = open || current;
  const toggle = () => {
    setOpen(!shown);
    try {
      localStorage.setItem(key, shown ? "0" : "1");
    } catch {
      /* só não lembra */
    }
  };
  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        disabled={current}
        aria-expanded={shown}
        className="nv-rail-group flex w-full items-center gap-2 text-left font-semibold enabled:hover:text-white"
      >
        <span className="nv-rail-label flex-1 whitespace-nowrap">{title}</span>
        {!current && (
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`nv-rail-label transition-transform duration-200 ${shown ? "rotate-180" : ""}`}
          />
        )}
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${shown ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        inert={!shown}
      >
        <div className="grid min-h-0 gap-0.5 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}
