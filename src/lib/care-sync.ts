/**
 * Sincronia do painel: qualquer registro de cuidado gravado com sucesso (em qualquer tela) avisa o
 * restante do painel, para metas, gráficos e modo ao vivo mostrarem o dado novo na hora.
 */
export const CARE_CHANGED_EVENT = "nv-care-changed";

const TABLES = new Set([
  "care_hydration",
  "care_client_beverages",
  "care_food_consumptions",
  "care_nutrition_meal_logs",
  "care_meal_details",
  "care_client_medications",
  "care_client_medication_intakes",
  "care_supplement_plans",
  "care_supplement_intakes",
  "care_sleep_logs",
  "care_sleep_segments",
  "care_body_measurements",
  "care_body_circumferences",
  "care_urination_logs",
  "care_caffeine_logs",
  "care_lactose_logs",
  "care_symptom_events",
  "care_heart_rate_sessions",
  "care_activity_log",
]);
/** Só funções que gravam um registro; as de leitura e recálculo ficam de fora para não criar laço. */
const RPC =
  /^care_(log|record|delete|confirm|update|save_food|replace|correct|reschedule|resolve|undo)_/;

/** Diz se a chamada altera um registro de cuidado do cliente. */
export function isCareWrite(url: string, method: string): boolean {
  if (!/^(POST|PATCH|PUT|DELETE)$/i.test(method)) return false;
  const path = /\/rest\/v1\/(rpc\/)?([a-z_0-9]+)/i.exec(url);
  if (!path) return false;
  return path[1] ? RPC.test(path[2]) : TABLES.has(path[2]);
}

let users = 0;
let original: typeof fetch | null = null;
let timer: number | undefined;

/** Liga o aviso enquanto o painel do cliente está aberto. Devolve a função que desliga. */
export function watchCareWrites(): () => void {
  users += 1;
  if (!original) {
    const base = window.fetch;
    original = base;
    window.fetch = async (input, init) => {
      const response = await base(input, init);
      const url = input instanceof Request ? input.url : String(input);
      const method = init?.method ?? (input instanceof Request ? input.method : "GET");
      if (response.ok && isCareWrite(url, method)) {
        window.clearTimeout(timer);
        timer = window.setTimeout(
          () => window.dispatchEvent(new CustomEvent(CARE_CHANGED_EVENT)),
          350,
        );
      }
      return response;
    };
  }
  return () => {
    users -= 1;
    if (users === 0 && original) {
      window.fetch = original;
      original = null;
    }
  };
}
