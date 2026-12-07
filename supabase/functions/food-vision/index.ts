// Identifica alimentos e bebidas numa foto (prato, fruta, copo) e devolve uma lista editável.
// Só quem está logado pode usar. A chave do modelo fica no servidor (nunca no navegador):
//   - OPENCODE_API_KEY (+ OPENCODE_MODEL com visão), ou
//   - LOVABLE_API_KEY  (Lovable AI Gateway, já existe no Lovable Cloud), ou
//   - ANTHROPIC_API_KEY (+ opcional ANTHROPIC_MODEL).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const PROMPT = `Você é nutricionista e analisa a FOTO de uma refeição, alimento, fruta ou bebida (cozinha brasileira, inclusive da Amazônia/Acre).
Liste cada alimento ou bebida que você CONSEGUE VER, separados (ex.: arroz, feijão, farofa, carne picada em molho, suco).
Para cada um estime a quantidade consumida em gramas (sólidos) ou mililitros (líquidos), considerando o tamanho do prato/copo/colher na foto.
Use nomes simples em português, como se falaria no dia a dia: "arroz branco", "feijão carioca com caldo", "farofa de mandioca", "picadinho de carne", "suco de maracujá", "banana prata", "café preto".
Se não der para ter certeza do que é, dê o melhor palpite e use confidence "baixa". Não invente itens que não aparecem. Se a foto não tiver comida ou bebida, devolva items vazio.
Responda SOMENTE com JSON, sem texto fora dele, neste formato:
{"description":"frase curta do que se vê","items":[{"name":"arroz branco","kind":"food","amount":150,"unit":"g","confidence":"alta|media|baixa","note":"observação curta opcional"}]}
kind é "food" ou "drink". unit é "g" para food e "ml" para drink.`;

type Item = { name: string; kind: "food" | "drink"; amount: number; unit: "g" | "ml"; confidence: string; note?: string };

function clean(raw: string): { description: string; items: Item[] } {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  const data = JSON.parse(raw.slice(start, end + 1));
  const items: Item[] = (Array.isArray(data.items) ? data.items : [])
    .map((i: any) => {
      const drink = i?.kind === "drink" || i?.unit === "ml";
      return {
        name: String(i?.name ?? "").trim().slice(0, 80),
        kind: drink ? "drink" : "food",
        amount: Math.max(1, Math.min(drink ? 2000 : 1500, Math.round(Number(i?.amount) || (drink ? 200 : 100)))),
        unit: drink ? "ml" : "g",
        confidence: ["alta", "media", "baixa"].includes(i?.confidence) ? i.confidence : "media",
        note: i?.note ? String(i.note).slice(0, 120) : undefined,
      } as Item;
    })
    .filter((i: Item) => i.name.length > 1)
    .slice(0, 12);
  return { description: String(data.description ?? "").slice(0, 200), items };
}

// Qualquer serviço compatível com a API de chat da OpenAI (Lovable AI Gateway, OpenCode Go etc.).
async function viaOpenAI(endpoint: string, model: string, key: string, dataUrl: string) {
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: PROMPT },
        { role: "user", content: [{ type: "text", text: "Identifique o que há nesta foto." }, { type: "image_url", image_url: { url: dataUrl } }] },
      ],
    }),
  });
  if (r.status === 429) throw new Error("Muitas análises seguidas. Tente de novo em instantes.");
  if (r.status === 402) throw new Error("Créditos de IA esgotados.");
  if (!r.ok) throw new Error(`Falha na análise (${r.status}).`);
  const j = await r.json();
  return String(j?.choices?.[0]?.message?.content ?? "");
}

async function viaAnthropic(key: string, dataUrl: string) {
  const m = dataUrl.match(/^data:(image\/[a-z+.-]+);base64,(.+)$/i);
  if (!m) throw new Error("Imagem inválida.");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("ANTHROPIC_MODEL") || "claude-sonnet-4-5",
      max_tokens: 1200,
      system: PROMPT,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } },
            { type: "text", text: "Identifique o que há nesta foto." },
          ],
        },
      ],
    }),
  });
  if (!r.ok) throw new Error(`Falha na análise (${r.status}).`);
  const j = await r.json();
  return String(j?.content?.[0]?.text ?? "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const auth = req.headers.get("Authorization") ?? "";
    const caller = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: u } = await caller.auth.getUser();
    if (!u?.user) return json({ error: "Entre na sua conta para analisar fotos." }, 401);

    const { image } = await req.json();
    if (typeof image !== "string" || !image.startsWith("data:image/")) return json({ error: "Envie uma foto." }, 400);
    if (image.length > 6_000_000) return json({ error: "Foto muito grande. Tire outra." }, 413);

    const opencode = Deno.env.get("OPENCODE_API_KEY");
    const lovable = Deno.env.get("LOVABLE_API_KEY");
    const anthropic = Deno.env.get("ANTHROPIC_API_KEY");
    if (!opencode && !lovable && !anthropic)
      return json({ error: "A análise por foto ainda não foi ativada neste sistema (falta a chave de IA no servidor)." }, 503);

    // OPENCODE_MODEL precisa ser um modelo do OpenCode Go que aceite imagem.
    const raw = opencode
      ? await viaOpenAI(
          "https://opencode.ai/zen/go/v1/chat/completions",
          Deno.env.get("OPENCODE_MODEL") || "kimi-k3",
          opencode,
          image,
        )
      : lovable
        ? await viaOpenAI(
            "https://ai.gateway.lovable.dev/v1/chat/completions",
            "google/gemini-2.5-flash",
            lovable,
            image,
          )
        : await viaAnthropic(anthropic!, image);
    return json(clean(raw));
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Não foi possível analisar a foto." }, 500);
  }
});
