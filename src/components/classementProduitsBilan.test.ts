import { describe, expect, it } from "vitest";
import { classerProduitsBilan } from "./classementProduitsBilan";

describe("classement de produits du bilan", () => {
  it("additionne les quantités en unité de base sans mélanger les variantes", () => {
    const catalogue = new Map([
      ["a", { displayName: "Riz rouge", designation: "Riz", unite: "kg" }],
      ["b", { displayName: "Riz blanc", designation: "Riz", unite: "kg" }],
    ]);
    const lignes = [
      { productId: "a", designation: "Riz", quantite: 12 },
      { productId: "a", designation: "Ancien nom", quantite: 3.5 },
      { productId: "b", designation: "Riz", quantite: 13 },
      { productId: "b", designation: "Riz", quantite: 0 },
      { productId: "a", designation: "Riz", quantite: Number.NaN },
    ];
    expect(classerProduitsBilan(lignes, catalogue)).toEqual([
      { cle: "produit:a", nom: "Riz rouge", unite: "kg", quantite: 15.5 },
      { cle: "produit:b", nom: "Riz blanc", unite: "kg", quantite: 13 },
    ]);
    expect(lignes[0].quantite).toBe(12);
  });

  it("garde les archives, ignore les lignes sans produit et en montre cinq au maximum", () => {
    const lignes = ["a", "b", "c", "d", "e", "f"].map((id, i) => ({
      productId: id,
      designation: `Article ${id}`,
      quantite: i + 1,
    }));
    const resultat = classerProduitsBilan(
      [...lignes, { designation: "", quantite: 100 }, { designation: "Annulation", quantite: -50 }],
      new Map(),
    );
    expect(resultat.map((x) => x.nom)).toEqual([
      "Article f",
      "Article e",
      "Article d",
      "Article c",
      "Article b",
    ]);
  });
});
