import { expect, it } from "vitest";
import { versActivite, destinationActivite } from "./journalAccueil";
it.each([
  ["quotes", "devis"],
  ["sales", "ventes"],
  ["orders", "commandes"],
  ["products", "produits"],
  ["purchases", "achats"],
  ["expenses", "depenses"],
  ["clients", "clients"],
  ["deliveries", "livraisons"],
  ["capital_apports", "capital"],
  ["payments", "paiements"],
])("%s garde sa propre destination et son identifiant", (entite, onglet) => {
  const a = versActivite(
    {
      id: 42,
      entite,
      entite_id: "id-source",
      cree_le: "2026-12-10T10:00:00Z",
      action: "creation",
      etiquette: "REF002",
      montant: 0,
      acteur_id: null,
    },
    () => null,
  );
  expect(a?.cible).toMatchObject({ onglet, id: "id-source", reference: "REF002" });
});
it("ne rouvre pas une référence supprimée", () => {
  const a = versActivite(
    {
      id: 42,
      entite: "products",
      entite_id: "supprime",
      cree_le: "2026-12-10T10:00:00Z",
      action: "suppression",
      etiquette: "P002",
      montant: null,
      acteur_id: null,
    },
    () => null,
  );
  expect(destinationActivite(a!, [])).toBeNull();
});

it("retrouve la vente ou la commande du règlement par identifiant, même si la référence est ambiguë", () => {
  const a = versActivite(
    {
      id: 12,
      entite: "payments",
      entite_id: "r2",
      cree_le: "2026-12-10T10:00:00Z",
      action: "creation",
      etiquette: "PAY002",
      montant: 5000,
      acteur_id: null,
    },
    () => null,
  )!;
  expect(
    destinationActivite(a, [
      { id: "r1", numero: "PAY002", saleId: "autre" },
      { id: "r2", orderId: "c2" },
    ]),
  ).toEqual({ onglet: "commandes", texte: "", id: "c2" });
  expect(destinationActivite(a, [{ id: "r2", saleId: "v2" }])).toEqual({
    onglet: "ventes",
    texte: "",
    id: "v2",
  });
  expect(destinationActivite(a, [])).toBeNull();
});
