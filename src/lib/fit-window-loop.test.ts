import { expect, it } from "vitest";
import { fitWindow } from "./fit-window";

it("a altura disponível é lida sem o encaixe anterior, para a janela não encolher sozinha", () => {
  const root = document.createElement("div");
  root.innerHTML = '<div data-fit-scroll="" style="--fit-h:120px"></div>';
  document.body.append(root);
  let seen = true;
  fitWindow(root, () => {
    seen = root.querySelector("[data-fit-scroll]") !== null;
    return 400;
  });
  expect(seen).toBe(false);
});
