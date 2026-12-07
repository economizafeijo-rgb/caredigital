import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, ImageIcon, Loader2, Minus, Plus, ScanSearch, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { parseFoodText, sumNutrients } from "@/lib/food-parser";

/** Serviço pago, em implementação: fica desligado até o administrador ativar (VITE_PHOTO_SCAN=on). */
const PHOTO_SCAN_ENABLED = import.meta.env.VITE_PHOTO_SCAN === "on";

export type ScanItem = {
  name: string;
  kind: "food" | "drink";
  amount: number;
  unit: "g" | "ml";
  confidence: "alta" | "media" | "baixa";
  note?: string;
};

export type ScanResult = { foods: ScanItem[]; drinks: ScanItem[] };

/** Reduz a foto (celulares geram 5–10 MB) para ~1280 px em JPEG antes de enviar. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const el = new Image();
      el.onload = () => ok(el);
      el.onerror = () => fail(new Error("Não consegui abrir essa foto."));
      el.src = url;
    });
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const CONF: Record<string, string> = {
  alta: "text-emerald-400",
  media: "text-amber-300",
  baixa: "text-rose-300",
};

function kcalOf(item: ScanItem) {
  const parsed = parseFoodText(`${item.amount} ${item.unit} de ${item.name}`);
  if (!parsed.length) return null;
  return Math.round(sumNutrients(parsed.map((p) => p.nutrients)).kcal);
}

function PhotoScanActive({
  onUse,
  onClose,
}: {
  onUse: (result: ScanResult) => void;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [items, setItems] = useState<ScanItem[] | null>(null);
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  async function analyze(file: File | undefined) {
    if (!file) return;
    setError("");
    setItems(null);
    setBusy(true);
    try {
      const image = await shrink(file);
      setPreview(image);
      const { data, error: fail } = await supabase.functions.invoke("food-vision", {
        body: { image },
      });
      if (fail) {
        // Mensagem do servidor, quando existir.
        let msg = fail.message;
        try {
          const body = await (fail as any).context?.json?.();
          if (body?.error) msg = body.error;
        } catch {
          /* mantém a mensagem padrão */
        }
        throw new Error(msg);
      }
      if (data?.error) throw new Error(data.error);
      const list = (data?.items ?? []) as ScanItem[];
      setItems(list);
      setSummary(String(data?.description ?? ""));
      if (!list.length)
        setError("Não encontrei comida ou bebida nessa foto. Tente chegar mais perto.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível analisar a foto.");
    } finally {
      setBusy(false);
    }
  }

  const change = (i: number, patch: Partial<ScanItem>) =>
    setItems((list) => (list ? list.map((x, k) => (k === i ? { ...x, ...patch } : x)) : list));
  const step = (it: ScanItem) => (it.unit === "ml" ? 50 : it.amount >= 100 ? 25 : 10);

  const valid = (items ?? []).filter((i) => i.name.trim().length > 1 && i.amount > 0);
  const total = valid.reduce((a, i) => a + (kcalOf(i) ?? 0), 0);

  return createPortal(
    <div className="fixed inset-0 z-[13000] grid place-items-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92dvh] w-full max-w-[520px] flex-col overflow-hidden border border-border bg-background shadow-2xl">
        <header className="flex items-center gap-2 border-b border-border px-4 py-3">
          <ScanSearch size={18} className="text-primary" />
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-extrabold leading-tight">Registrar por foto</h3>
            <p className="text-xs text-muted-foreground">
              Fotografe o prato, a fruta ou a bebida. Você confere antes de registrar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="grid h-9 w-9 place-items-center border border-border"
          >
            <X size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              void analyze(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <input
            ref={gallery}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void analyze(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          {preview && (
            <div className="relative mb-3 overflow-hidden border border-border">
              <img src={preview} alt="Foto enviada" className="max-h-52 w-full object-cover" />
              {busy && (
                <div className="absolute inset-0 grid place-items-center bg-black/60 text-white">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Loader2 className="animate-spin" size={18} /> Identificando…
                  </div>
                </div>
              )}
            </div>
          )}

          {!preview && !busy && (
            <div className="grid gap-2">
              <button
                type="button"
                onClick={() => camera.current?.click()}
                className="flex h-14 items-center justify-center gap-2 bg-primary text-base font-bold text-primary-foreground active:scale-[.99]"
              >
                <Camera size={20} /> Tirar foto
              </button>
              <button
                type="button"
                onClick={() => gallery.current?.click()}
                className="flex h-12 items-center justify-center gap-2 border border-border text-sm font-semibold"
              >
                <ImageIcon size={18} /> Escolher da galeria
              </button>
              <p className="mt-1 text-xs text-muted-foreground">
                Dica: foto de cima, com boa luz, e o prato inteiro. Para bebidas, mostre o copo
                cheio. As quantidades são estimadas: ajuste se precisar.
              </p>
            </div>
          )}

          {error && (
            <p className="mt-2 border border-rose-400/40 bg-rose-500/10 p-2 text-sm text-rose-200">
              {error}
            </p>
          )}

          {items && items.length > 0 && !busy && (
            <div className="grid gap-2">
              {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Confira e ajuste
              </p>
              {items.map((it, i) => {
                const kcal = kcalOf(it);
                return (
                  <div key={i} className="grid gap-1.5 border border-border bg-card p-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        value={it.name}
                        onChange={(e) => change(i, { name: e.target.value })}
                        aria-label="Nome do alimento"
                        className="h-9 min-w-0 flex-1 border border-border bg-background px-2 text-[15px] font-semibold"
                      />
                      <button
                        type="button"
                        aria-label="Remover item"
                        onClick={() => setItems((l) => (l ? l.filter((_, k) => k !== i) : l))}
                        className="grid h-9 w-9 place-items-center border border-border text-rose-300"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Diminuir"
                        onClick={() => change(i, { amount: Math.max(5, it.amount - step(it)) })}
                        className="grid h-9 w-9 place-items-center border border-border"
                      >
                        <Minus size={15} />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={it.amount}
                        onChange={(e) => change(i, { amount: Math.max(0, Number(e.target.value)) })}
                        aria-label="Quantidade"
                        className="h-9 w-20 border border-border bg-background text-center text-[15px] font-bold tabular-nums"
                      />
                      <span className="text-sm text-muted-foreground">{it.unit}</span>
                      <button
                        type="button"
                        aria-label="Aumentar"
                        onClick={() => change(i, { amount: it.amount + step(it) })}
                        className="grid h-9 w-9 place-items-center border border-border"
                      >
                        <Plus size={15} />
                      </button>
                      <span className="ml-auto text-right text-xs">
                        <span className="block font-bold tabular-nums">
                          {kcal === null ? "—" : `${kcal} kcal`}
                        </span>
                        <span className={CONF[it.confidence] ?? ""}>
                          certeza {it.confidence === "media" ? "média" : it.confidence}
                        </span>
                      </span>
                    </div>
                    {it.note && <p className="text-xs text-muted-foreground">{it.note}</p>}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  setItems((l) => [
                    ...(l ?? []),
                    { name: "", kind: "food", amount: 100, unit: "g", confidence: "media" },
                  ])
                }
                className="h-9 border border-dashed border-border text-sm font-semibold text-muted-foreground"
              >
                + Adicionar item que faltou
              </button>
              <p className="text-xs text-muted-foreground">
                Valores aproximados pela tabela do sistema. Itens com "—" serão estimados pelo nome
                ao registrar.
              </p>
            </div>
          )}
        </div>

        <footer className="grid gap-2 border-t border-border p-3">
          {items && items.length > 0 && !busy ? (
            <>
              <button
                type="button"
                disabled={!valid.length}
                onClick={() =>
                  onUse({
                    foods: valid.filter((i) => i.unit === "g"),
                    drinks: valid.filter((i) => i.unit === "ml"),
                  })
                }
                className="h-12 bg-primary text-base font-extrabold text-primary-foreground disabled:opacity-50"
              >
                Confirmar e levar ao registro{total ? ` · ${total} kcal` : ""}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setItems(null);
                  setError("");
                }}
                className="h-10 border border-border text-sm font-semibold"
              >
                Tirar outra foto
              </button>
            </>
          ) : (
            preview &&
            !busy && (
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setError("");
                }}
                className="h-11 border border-border text-sm font-semibold"
              >
                Tentar de novo
              </button>
            )
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}

function ScanUnavailable({ onClose }: { onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[13000] grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-off-title"
        className="w-full max-w-[420px] border border-border bg-background p-5 text-center shadow-2xl"
      >
        <div className="mx-auto grid h-14 w-14 place-items-center bg-primary/15 text-primary">
          <ScanSearch size={28} />
        </div>
        <h3 id="scan-off-title" className="mt-3 text-lg font-extrabold">
          Registro por foto em implementação
        </h3>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
          Este recurso identifica pratos, frutas e bebidas pela foto e é um serviço pago, que ainda
          está sendo implementado. Para saber como ativá-lo na sua conta, entre em contato com o
          administrador.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Enquanto isso, você pode registrar digitando o alimento ou escolhendo na lista.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 h-11 w-full bg-primary text-base font-bold text-primary-foreground"
        >
          Entendi
        </button>
      </div>
    </div>,
    document.body,
  );
}

export function PhotoScan(props: { onUse: (result: ScanResult) => void; onClose: () => void }) {
  return PHOTO_SCAN_ENABLED ? (
    <PhotoScanActive {...props} />
  ) : (
    <ScanUnavailable onClose={props.onClose} />
  );
}
