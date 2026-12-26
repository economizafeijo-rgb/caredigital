import { acreDateKey, acreTimeLabel } from "./acre-time";

/**
 * Leitura educativa da urina: cor + sinais que a pessoa marcou.
 * Conteúdo conferido nas fontes de `URINE_SOURCES`; nunca afirma doença, só o que "pode ser".
 */
export type UrineColorId =
  | "transparente"
  | "clara"
  | "amarela"
  | "forte"
  | "ambar"
  | "laranja"
  | "rosada"
  | "vermelha"
  | "marrom"
  | "turva"
  | "verde";

export type UrineSignId =
  | "ardor"
  | "vontade"
  | "ventre"
  | "costas"
  | "febre"
  | "enjoo"
  | "cheiro"
  | "secrecao"
  | "jato"
  | "fezes"
  | "alimento"
  | "remedio"
  | "treino"
  | "risco";

export type UrineColor = {
  id: UrineColorId;
  label: string;
  hex: string;
  /** 0 a 3: de bem hidratado a muito concentrado. Sem número, a cor não fala de água. */
  water?: number;
};

export const URINE_COLORS: UrineColor[] = [
  { id: "transparente", label: "Transparente", hex: "#eef3ea", water: 0 },
  { id: "clara", label: "Amarelo-claro", hex: "#f7ea9b", water: 0 },
  { id: "amarela", label: "Amarelo", hex: "#f3d23c", water: 1 },
  { id: "forte", label: "Amarelo-escuro", hex: "#e2a910", water: 2 },
  { id: "ambar", label: "Âmbar", hex: "#b9730c", water: 3 },
  { id: "laranja", label: "Laranja", hex: "#f0700f" },
  { id: "rosada", label: "Rosada", hex: "#ee8d95" },
  { id: "vermelha", label: "Vermelha", hex: "#b3171f" },
  { id: "marrom", label: "Marrom (cor de chá)", hex: "#54290f" },
  { id: "turva", label: "Turva ou leitosa", hex: "#e6dfc3" },
  { id: "verde", label: "Verde ou azulada", hex: "#3f9f86" },
];

export const URINE_SIGNS: {
  id: UrineSignId;
  label: string;
  group: "dor" | "corpo" | "explica";
}[] = [
  { id: "ardor", label: "Ardor ou dor ao urinar", group: "dor" },
  { id: "ventre", label: "Dor embaixo da barriga", group: "dor" },
  { id: "costas", label: "Dor nas costas ou no lado", group: "dor" },
  { id: "vontade", label: "Vontade toda hora", group: "dor" },
  { id: "jato", label: "Sai pouco ou em gotas", group: "dor" },
  { id: "febre", label: "Febre ou calafrio", group: "corpo" },
  { id: "enjoo", label: "Enjoo ou vômito", group: "corpo" },
  { id: "cheiro", label: "Cheiro forte", group: "corpo" },
  { id: "secrecao", label: "Corrimento ou secreção", group: "corpo" },
  { id: "fezes", label: "Fezes claras ou pele amarela", group: "corpo" },
  { id: "alimento", label: "Comi beterraba, amora ou corante", group: "explica" },
  { id: "remedio", label: "Tomei vitamina ou remédio", group: "explica" },
  { id: "treino", label: "Treino muito pesado", group: "explica" },
  { id: "risco", label: "Gestante, diabetes ou imunidade baixa", group: "explica" },
];

export const URINE_SOURCES = [
  {
    name: "Manual MSD: dor ou queimação ao urinar",
    url: "https://www.msdmanuals.com/pt/casa/doen%C3%A7as-do-trato-urin%C3%A1rio/sintomas-dos-dist%C3%BArbios-do-trato-urin%C3%A1rio/dor-ou-queima%C3%A7%C3%A3o-ao-urinar",
  },
  {
    name: "Mayo Clinic: cor da urina",
    url: "https://www.mayoclinic.org/diseases-conditions/urine-color/symptoms-causes/syc-20367333",
  },
  {
    name: "MedlinePlus: cor anormal da urina",
    url: "https://medlineplus.gov/ency/article/003139.htm",
  },
  {
    name: "NHS: infecção urinária",
    url: "https://www.nhs.uk/conditions/urinary-tract-infections-utis/",
  },
  { name: "NHS: pedra nos rins", url: "https://www.nhs.uk/conditions/kidney-stones/" },
  {
    name: "healthdirect: escala de cor e hidratação",
    url: "https://www.healthdirect.gov.au/symptoms/urine-colour-chart",
  },
  {
    name: "GSSI: urina da manhã e hidratação",
    url: "https://www.gssiweb.org/en/sports-science-exchange/article/urine-markers-for-hydration-monitoring--practical-assessment-and-interpretation",
  },
] as const;

export const colorOf = (id: UrineColorId | null | undefined) =>
  URINE_COLORS.find((c) => c.id === id) ?? null;
const signOf = (id: UrineSignId) => URINE_SIGNS.find((s) => s.id === id)!;

/* ── Guardado junto das observações, em texto que qualquer pessoa entende ── */
export type UrineNote = { color: UrineColorId | null; signs: UrineSignId[]; text: string };
const MAX_NOTE = 300;

const prefixOf = (n: Pick<UrineNote, "color" | "signs">) => {
  const parts = [
    n.color ? `cor: ${colorOf(n.color)!.label}` : "",
    n.signs.length ? `sinais: ${n.signs.map((s) => signOf(s).label).join(" + ")}` : "",
  ].filter(Boolean);
  return parts.length ? `[${parts.join("; ")}]` : "";
};

export function writeUrineNote(n: UrineNote): string {
  let signs = n.signs;
  let head = prefixOf(n);
  // Só acontece com quase tudo marcado: nunca corta uma palavra no meio nem perde a cor.
  while (head.length > MAX_NOTE) head = prefixOf({ ...n, signs: (signs = signs.slice(0, -1)) });
  return [head, n.text.trim()].filter(Boolean).join(" ").slice(0, MAX_NOTE).trim();
}

/** Quantos caracteres sobram para a observação livre. */
export const noteRoom = (n: Pick<UrineNote, "color" | "signs">) => {
  const head = prefixOf(n).length;
  return Math.max(0, MAX_NOTE - (head ? head + 1 : 0));
};

export function readUrineNote(notes: string | null | undefined): UrineNote {
  const raw = notes ?? "";
  const m = /^\[((?:cor|sinais): [^\]]*)\]\s*/.exec(raw);
  if (!m) return { color: null, signs: [], text: raw };
  const field = (k: string) =>
    m[1]
      .split("; ")
      .find((p) => p.startsWith(`${k}: `))
      ?.slice(k.length + 2) ?? "";
  const marked = field("sinais").split(" + ");
  return {
    color: URINE_COLORS.find((c) => c.label === field("cor"))?.id ?? null,
    signs: URINE_SIGNS.filter((s) => marked.includes(s.label)).map((s) => s.id),
    text: raw.slice(m[0].length),
  };
}

/* ── Primeira urina do dia ── */
const hourOf = (at: string | number) => Number(acreTimeLabel(at).slice(0, 2));
const isMorning = (at: string | number) => hourOf(at) >= 4 && hourOf(at) < 12;

/** Primeira ida da manhã (4h às 12h) no dia; idas da madrugada não contam. */
export function firstOfMorning<T extends { at: string }>(logs: T[], day: string): T | null {
  return logs.reduce<T | null>(
    (first, l) =>
      acreDateKey(l.at) === day &&
      isMorning(l.at) &&
      (!first || Date.parse(l.at) < Date.parse(first.at))
        ? l
        : first,
    null,
  );
}

/** O horário escolhido seria a primeira urina da manhã daquele dia? */
export function isFirstOfMorning(
  logs: { id?: string; at: string }[],
  atMs: number,
  ignoreId?: string | null,
) {
  if (!isMorning(atMs)) return false;
  const first = firstOfMorning(
    logs.filter((l) => !ignoreId || l.id !== ignoreId),
    acreDateKey(atMs),
  );
  return !first || Date.parse(first.at) > atMs;
}

/* ── Leitura ── */
export type UrineTone = "ok" | "info" | "warn" | "alert";
export type UrineFinding = {
  id: string;
  title: string;
  text: string;
  /** O que a pessoa marcou e levou a esta possibilidade. */
  because: string[];
};
export type UrineReading = {
  tone: UrineTone;
  /** Resumo curto, mostrado no frasco. */
  title: string;
  findings: UrineFinding[];
  action: string;
  note?: string;
};

export const TONE_LABEL: Record<UrineTone, string> = {
  ok: "Dentro do comum",
  info: "Observe",
  warn: "Vale uma consulta",
  alert: "Procure atendimento hoje",
};

const RANK: Record<UrineTone, number> = { ok: 0, info: 1, warn: 2, alert: 3 };

export function readUrine(
  color: UrineColorId | null,
  signs: UrineSignId[],
  first = false,
): UrineReading | null {
  if (!color && !signs.length) return null;
  const has = (s: UrineSignId) => signs.includes(s);
  const c = colorOf(color);
  const list: { tone: UrineTone; f: UrineFinding }[] = [];
  const because = (...xs: (UrineSignId | UrineColorId)[]) =>
    xs
      .filter((x) => x === color || signs.includes(x as UrineSignId))
      .map((x) =>
        x === color ? `cor: ${c!.label.toLowerCase()}` : signOf(x as UrineSignId).label,
      );
  const add = (
    tone: UrineTone,
    id: string,
    title: string,
    text: string,
    ...why: (UrineSignId | UrineColorId)[]
  ) => list.push({ tone, f: { id, title, text, because: because(...why) } });

  const bladder = has("ardor") || has("vontade") || has("ventre");
  const red = color === "rosada" || color === "vermelha";
  const dark = color === "marrom" || color === "laranja" || color === "ambar";
  const pains = has("ardor") || has("ventre") || has("costas") || has("febre");

  if (
    (has("febre") || has("enjoo")) &&
    (bladder || has("costas") || has("jato") || color === "turva" || red)
  )
    add(
      "alert",
      "rim",
      "Infecção que pode ter chegado ao rim",
      "Febre, calafrio ou vômito junto com sinais urinários são sinais de alerta. Infecção no rim precisa de tratamento rápido.",
      "febre",
      "enjoo",
      "costas",
      "ardor",
      "ventre",
      "vontade",
      "turva",
      "rosada",
      "vermelha",
    );
  if (red) {
    const explained = has("alimento") || has("remedio");
    if (explained && !pains)
      add(
        "info",
        "corante",
        "Cor de alimento ou remédio",
        "Beterraba, amora, corante e alguns remédios deixam a urina rosada ou vermelha. Ela deve clarear nas próximas idas; se não clarear, procure avaliação.",
        "alimento",
        "remedio",
        color!,
      );
    else
      add(
        "alert",
        "sangue",
        "Possível sangue na urina",
        pains
          ? "Sangue com dor é comum em infecção urinária e pedra nos rins. Precisa de avaliação, mesmo que apareça uma vez só."
          : "Sangue sem dor também precisa de avaliação, mesmo uma vez só: pode vir da próstata, da bexiga, dos rins ou de esforço intenso.",
        color!,
        "ardor",
        "ventre",
        "costas",
        "treino",
      );
  }
  if (has("costas") && !has("febre"))
    add(
      red || has("enjoo") ? "alert" : "warn",
      "pedra",
      "Pedra nos rins",
      "A dor costuma começar no lado ou nas costas, pode descer para a virilha e vai e volta. Dor muito forte precisa de atendimento na hora.",
      "costas",
      "enjoo",
      "vontade",
      "turva",
      "rosada",
      "vermelha",
    );
  if (has("fezes") || color === "marrom") {
    const liver = has("fezes");
    if (liver)
      add(
        dark ? "alert" : "warn",
        "figado",
        "Alteração no fígado ou na bile",
        "Urina escura com fezes claras ou pele e olhos amarelados pode indicar que o fígado ou a bile não estão bem.",
        "fezes",
        "marrom",
        "laranja",
        "ambar",
      );
    if (color === "marrom" && has("treino"))
      add(
        "alert",
        "musculo",
        "Lesão muscular por esforço",
        "Urina cor de chá ou de refrigerante de cola depois de exercício extremo pode vir de lesão no músculo, que prejudica os rins.",
        "marrom",
        "treino",
      );
    else if (color === "marrom" && !liver)
      add(
        has("alimento") || has("remedio") ? "info" : "alert",
        "marrom",
        has("alimento") || has("remedio")
          ? "Efeito de alimento ou remédio"
          : "Sangue antigo, fígado, rim ou desidratação forte",
        has("alimento") || has("remedio")
          ? "Alguns antibióticos, laxantes com sene e muita fava escurecem a urina. Se não clarear nas próximas idas, procure avaliação."
          : "Urina marrom sem explicação por alimento ou remédio deve ser avaliada por profissional de saúde.",
        "marrom",
        "alimento",
        "remedio",
      );
  }
  if (bladder && !list.some((x) => x.f.id === "rim"))
    add(
      has("risco") ? "alert" : has("ardor") || has("ventre") ? "warn" : "info",
      "bexiga",
      "Infecção ou irritação na bexiga (cistite)",
      has("risco")
        ? "É a causa mais comum de ardor ao urinar. Na gestação, no diabetes ou com imunidade baixa, a avaliação deve ser no mesmo dia."
        : "É a causa mais comum de ardor ao urinar. Costuma vir com vontade frequente, urina turva ou cheiro forte.",
      "ardor",
      "vontade",
      "ventre",
      "turva",
      "cheiro",
      "risco",
    );
  if (has("secrecao"))
    add(
      "warn",
      "uretra",
      "Inflamação na uretra ou na vagina",
      "Corrimento ou secreção sugere uretrite ou vaginite, que podem ser infecção sexualmente transmissível. O exame define o tratamento.",
      "secrecao",
      "ardor",
    );
  if (has("jato"))
    add(
      "warn",
      "jato",
      "Dificuldade para esvaziar a bexiga",
      "Pode acontecer com infecção, estreitamento da uretra ou próstata aumentada. Se parar de sair urina, vá ao pronto atendimento na hora.",
      "jato",
      "ventre",
    );
  if (color === "turva" && !bladder && !list.length)
    add(
      "warn",
      "turva",
      "Infecção urinária ou cristais",
      "Urina turva ou leitosa pode ser sinal de infecção urinária ou de pedra, principalmente se tiver cheiro forte.",
      "turva",
      "cheiro",
    );
  if (color === "laranja" && !has("fezes"))
    add(
      "info",
      "laranja",
      has("remedio") ? "Efeito de vitamina ou remédio" : "Pouca água, vitamina ou remédio",
      "Vitaminas do complexo B, caroteno, laxantes e remédio para ardor urinário deixam a urina laranja. Pouca água também.",
      "laranja",
      "remedio",
      "alimento",
    );
  if (color === "verde")
    add(
      has("alimento") || has("remedio") ? "info" : "warn",
      "verde",
      "Corante, remédio ou certa infecção",
      "O mais comum é corante de alimento ou remédio. Algumas bactérias da infecção urinária também deixam a urina verde.",
      "verde",
      "alimento",
      "remedio",
    );
  if (c?.water !== undefined) {
    if (c.water >= 2)
      add(
        "info",
        "agua",
        first ? "Urina concentrada da noite" : "Pouca água no corpo",
        first
          ? "De manhã é comum sair mais escura, porque o corpo guarda água durante o sono. Beba água agora e compare com a próxima ida."
          : "Quanto menos você bebe, mais forte fica o amarelo. Beba água aos poucos e veja se a próxima ida clareia.",
        color!,
        "cheiro",
      );
    else if (!list.length)
      add(
        "ok",
        "agua",
        c.id === "transparente" ? "Bem diluída" : "Boa hidratação",
        c.id === "transparente"
          ? "Você bebeu bastante líquido. Não precisa forçar mais água agora."
          : c.water
            ? "Cor comum. Um copo de água ajuda a clarear."
            : "Cor esperada de quem está bem hidratado.",
        color!,
      );
  }
  if (has("cheiro") && !list.some((x) => x.f.because.includes(signOf("cheiro").label)))
    add(
      "info",
      "cheiro",
      "Urina concentrada",
      "Cheiro forte sozinho costuma ser pouca água. Se vier com ardor, pode ser infecção.",
      "cheiro",
    );
  // Febre ou vômito nunca some atrás de uma explicação leve de cor.
  if ((has("febre") || has("enjoo")) && !list.some((x) => RANK[x.tone] >= RANK.warn))
    add(
      "warn",
      "febre",
      "Febre ou enjoo merecem atenção",
      "Sozinhos não apontam uma causa urinária, mas com ardor, dor nas costas ou urina turva podem ser infecção no rim. Observe e meça a temperatura.",
      "febre",
      "enjoo",
    );
  if (!list.length)
    add(
      "info",
      "outro",
      "Sem relação clara com a urina",
      "O que você marcou, sozinho, não aponta uma causa urinária. Marque a cor e observe as próximas idas.",
      ...signs,
    );

  list.sort((a, b) => RANK[b.tone] - RANK[a.tone]);
  const tone = list[0].tone;
  const action = {
    alert:
      "Procure uma UPA ou unidade de saúde hoje. Com confusão, sonolência fora do comum ou dificuldade para falar, ligue 192 (SAMU).",
    warn: "Marque avaliação em 1 a 2 dias, ou antes se aparecer febre, dor nas costas, vômito ou sangue.",
    info: "Beba água aos poucos e registre a próxima ida para comparar. Se continuar, procure um profissional.",
    ok: "Continue assim. Nada a fazer agora.",
  }[tone];
  return {
    tone,
    title: list[0].f.title,
    findings: list.map((x) => x.f),
    action,
    note:
      has("ardor") && tone !== "alert"
        ? "Álcool, cafeína, pimenta e frutas cítricas também podem irritar e causar ardor."
        : undefined,
  };
}
