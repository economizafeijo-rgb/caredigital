import { describe, expect, it } from "vitest";
import { isCareWrite } from "./care-sync";

const api = "https://x.supabase.co/rest/v1/";
describe("sincronia do painel", () => {
  it("avisa quando um registro de cuidado é gravado", () => {
    expect(isCareWrite(`${api}care_sleep_logs?select=*`, "POST")).toBe(true);
    expect(isCareWrite(`${api}care_client_medication_intakes?id=eq.1`, "DELETE")).toBe(true);
    expect(isCareWrite(`${api}rpc/care_log_unscheduled_intake`, "POST")).toBe(true);
  });
  it("ignora leituras, recálculos e tabelas de apoio", () => {
    expect(isCareWrite(`${api}care_sleep_logs?select=*`, "GET")).toBe(false);
    expect(isCareWrite(`${api}rpc/care_sync_hydration_goal`, "POST")).toBe(false);
    expect(isCareWrite(`${api}care_goal_reviews`, "POST")).toBe(false);
  });
});
