import { describe, expect, it } from "vitest";
import { estDetachementAutomatique } from "./activite";

/**
 * Supprimer un produit vide le lien des ventes et des achats qui le
 * portaient : le journal l'écrivait comme une « vente modifiée ».
 */
describe("les modifications que personne n'a faites", () => {
  const modif = (changements: unknown) => ({ action: "modification", changements });

  it("tait le lien produit vidé par la suppression du produit", () => {
    expect(estDetachementAutomatique(modif({ product_id: { avant: "p1", apres: null } }))).toBe(
      true,
    );
  });

  it("tait aussi le client, le fournisseur ou la catégorie supprimés", () => {
    expect(
      estDetachementAutomatique(
        modif({
          client_id: { avant: "c1", apres: null },
          supplier_id: { avant: "f1", apres: null },
        }),
      ),
    ).toBe(true);
  });

  it("garde une vraie correction, même si un lien change avec elle", () => {
    expect(
      estDetachementAutomatique(
        modif({ product_id: { avant: "p1", apres: null }, quantite: { avant: 2, apres: 3 } }),
      ),
    ).toBe(false);
    expect(estDetachementAutomatique(modif({ product_id: { avant: "p1", apres: "p2" } }))).toBe(
      false,
    );
  });

  it("ne touche ni aux suppressions, ni aux lignes sans détail", () => {
    expect(
      estDetachementAutomatique({
        action: "suppression",
        changements: { product_id: { avant: "p1", apres: null } },
      }),
    ).toBe(false);
    expect(estDetachementAutomatique(modif(null))).toBe(false);
    expect(estDetachementAutomatique(modif({}))).toBe(false);
  });
});
