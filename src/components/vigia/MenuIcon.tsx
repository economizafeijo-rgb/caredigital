/**
 * Ícones 3D do menu (Microsoft Fluent Emoji, licença MIT em /icons/menu/LICENSE.txt).
 * Cada um tem o movimento do que representa: o coração bate, a gota pinga, a balança pende.
 */
const MOVES = {
  inicio: "hop",
  agenda: "hop",
  historico: "tilt",
  medicacao: "roll",
  suplementos: "tilt",
  sintomas: "shake",
  hidratacao: "drip",
  alimentacao: "tilt",
  dietas: "hop",
  cardapios: "tilt",
  biblioteca: "tilt",
  atividade: "run",
  sono: "swing",
  cafeina: "tilt",
  lactose: "tilt",
  alcool: "swing",
  miccao: "hop",
  peso: "swing",
  medidas: "tilt",
  batimentos: "beat",
  indicadores: "beat",
  integrada: "turn",
  loja: "hop",
  compras: "swing",
  protocolos: "swing",
  esporte: "hop",
  parceiros: "shake",
  sobre: "hop",
  metricas: "hop",
  vendas: "hop",
  clientes: "tilt",
  propagandas: "shake",
  pagamentos: "tilt",
  gestao: "turn",
  masculino: "swing",
  feminino: "swing",
  ervas: "swing",
  promocoes: "swing",
  destaques: "beat",
  entrega: "run",
  conversa: "hop",
  massa: "beat",
  casa: "hop",
  celular: "shake",
  pedidos: "hop",
  presente: "shake",
  seguranca: "hop",
  lembretes: "shake",
  bairro: "drip",
  computador: "hop",
} as const;
export type MenuArt = keyof typeof MOVES;

/** Decorativo: o nome da área está sempre ao lado. O movimento roda ao passar o mouse e no item atual. */
export function MenuIcon({
  name,
  size = 28,
  active,
}: {
  name: MenuArt;
  size?: number;
  active?: boolean;
}) {
  return (
    <img
      src={`/icons/menu/${name}.webp`}
      alt=""
      width={size}
      height={size}
      decoding="async"
      draggable={false}
      data-move={MOVES[name]}
      data-active={active || undefined}
      className="nv-mi"
    />
  );
}
