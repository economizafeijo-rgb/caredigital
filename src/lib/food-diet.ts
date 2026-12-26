import { ingredientById } from "./nutrition-catalog";
import { naturalSugarPer100, sodiumPer100, sugarPer100 } from "./nutrition-risk";

/**
 * Etiquetas de dieta calculadas dos dados de cada alimento (nada é cadastrado à mão por item).
 * Limites seguem a rotulagem da Anvisa (RDC 54/2012), por 100 g de alimento:
 * baixo sódio ≤ 120 mg · sem açúcar adicionado ≤ 0,5 g · pouca gordura ≤ 3 g.
 * Quando falta o dado, a etiqueta NÃO aparece: "sem etiqueta" significa "não confirmado".
 */
export type DietTag = "sem_sal" | "sem_acucar" | "pouca_gordura";
export type DietFoodLike = { id: string; group?: string; fat?: number | null };

export const dietTagLabels: Record<DietTag, string> = {
  sem_sal: "Pouco sal",
  sem_acucar: "Sem açúcar adicionado",
  pouca_gordura: "Pouca gordura",
};

export const SODIUM_LOW_MG = 120;
export const SUGAR_FREE_G = 0.5;
export const FAT_LOW_G = 3;

/** Itens in natura (fruta, verdura, legume) cujo sódio não consta na tabela, mas é baixo por natureza. */
const NATURAL_LOW_SODIUM = (id: string, group?: string) => {
  const f = ingredientById.get(id);
  const g = group ?? f?.group;
  if (g !== "frutas" && g !== "legumes") return false;
  const flags = new Set<string>(f?.flags ?? []);
  if (flags.has("industrializado") || flags.has("frito")) return false;
  return !/suco|doce|goiabada|bolo|frito|chips|conserva|salada_frutas|vitamina/.test(id);
};

/** Doces e bebidas que levam açúcar mesmo sem constar no mapa de açúcar adicionado. */
const SWEET =
  /^leite|iogurte|requeijao|bolo|sorvete|chocolate|condensado|goiabada|doce|brigadeiro|pave|panetone|chocotone|^mel$|moleque|canjica|refrigerante(?!_zero)|guarana(?!_antarctica_zero)|coca_cola|fanta|suco_(caixinha|artificial)|achocolatado|neston|mucilon|granola|acai_acucar|mingau|vitamina|limonada|caldo_cana|cerveja|tonica|abacatada|salada_frutas|creme_leite|cafe_com_leite|cafe_leite|crepioca|pe_moleque/;

export function dietSodiumMg(f: DietFoodLike): number | null {
  if (f.id in sodiumPer100) return sodiumPer100[f.id];
  return NATURAL_LOW_SODIUM(f.id, f.group) ? 10 : null;
}

export function dietTags(f: DietFoodLike): DietTag[] {
  const tags: DietTag[] = [];
  const na = dietSodiumMg(f);
  if (na !== null && na <= SODIUM_LOW_MG) tags.push("sem_sal");
  const added = sugarPer100[f.id];
  const sugarKnown =
    added !== undefined ||
    f.id in naturalSugarPer100 ||
    (!SWEET.test(f.id) &&
      ["frutas", "legumes", "proteinas"].includes(
        f.group ?? ingredientById.get(f.id)?.group ?? "",
      ));
  if (sugarKnown && (added ?? 0) <= SUGAR_FREE_G && !SWEET.test(f.id)) tags.push("sem_acucar");
  const fat = f.fat ?? ingredientById.get(f.id)?.fat ?? null;
  if (fat !== null && fat <= FAT_LOW_G) tags.push("pouca_gordura");
  return tags;
}
