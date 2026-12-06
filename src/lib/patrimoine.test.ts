import { describe, expect, it } from "vitest";
import { calculerPatrimoine } from "./patrimoine";
import { COMMANDE_ANNULEE } from "./commandes";

describe("calculerPatrimoine", () => {
  it("additionne caisse, stock et créances, puis retire les dettes", () => {
    const p = calculerPatrimoine({
      caisse: 112_000,
      produits: [
        { stockActuel: 24, prixAchat: 29_200 },
        { stockActuel: 120, prixAchat: 4_500 },
      ],
      ventes: [{ soldeDu: 29_500 }, { soldeDu: 0 }],
      commandes: [{ statut_commande: "en_attente", reste_a_payer: 15_000 }],
      achats: [{ soldeDu: 40_000 }, { soldeDu: 0 }],
    });
    expect(p.stock).toBe(24 * 29_200 + 120 * 4_500);
    expect(p.aRecevoir).toBe(44_500);
    expect(p.aPayer).toBe(40_000);
    expect(p.valeurNette).toBe(112_000 + p.stock + 44_500 - 40_000);
  });

  it("une commande annulée ne doit plus rien", () => {
    const p = calculerPatrimoine({
      caisse: 0,
      produits: [],
      ventes: [],
      commandes: [{ statut_commande: COMMANDE_ANNULEE, reste_a_payer: 15_000 }],
      achats: [],
    });
    expect(p.aRecevoir).toBe(0);
  });

  it("un stock négatif ou un prix manquant ne fait pas baisser la valeur", () => {
    const p = calculerPatrimoine({
      caisse: 0,
      produits: [
        { stockActuel: -3, prixAchat: 1_000 },
        { stockActuel: 5, prixAchat: Number.NaN },
      ],
      ventes: [],
      commandes: [],
      achats: [],
    });
    expect(p.stock).toBe(0);
  });

  it("une caisse dans le rouge se retire de la valeur nette", () => {
    const p = calculerPatrimoine({
      caisse: -20_000,
      produits: [{ stockActuel: 10, prixAchat: 1_000 }],
      ventes: [],
      commandes: [],
      achats: [],
    });
    expect(p.valeurNette).toBe(-10_000);
  });
});
