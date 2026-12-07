import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { FournisseursView } from "./FournisseursView";
import type { Purchase } from "../types";
type Props = React.ComponentProps<typeof FournisseursView>;
afterEach(cleanup);
const f = (nom: string, id: string, statut = "actif") =>
  ({
    id,
    nom,
    statut,
    ville: "Antsirabe",
    telephone: "034 00 000 00",
    delai_livraison_jours: null,
  }) as Props["suppliers"][number];
const achats = [
  {
    id: "a",
    numero: "ACH001",
    supplierId: "1",
    totalAchat: 100000,
    montantPaye: 70000,
    soldeDu: 30000,
    statutPaiement: "partiel",
    date: "2026-11-30",
    designation: "Papier",
    quantite: 1,
    prixAchatUnit: 100000,
  },
  {
    id: "b",
    numero: "ACH002",
    supplierId: "1",
    totalAchat: 25000,
    montantPaye: 0,
    soldeDu: 25000,
    statutPaiement: "impaye",
    date: "2026-12-01",
    designation: "Cartons",
    quantite: 1,
    prixAchatUnit: 25000,
  },
] as Purchase[];
function monter(overrides: Partial<Props> = {}) {
  const props: Props = {
    suppliers: [f("Papeterie test", "1"), f("Emballages test", "2", "inactif")],
    purchases: achats,
    products: [],
    champsPersonnalises: [],
    onAddSupplier: vi.fn(),
    onUpdateSupplier: vi.fn(),
    onDeleteSupplier: vi.fn(),
    onAddSupplierPayment: vi.fn(),
    ...overrides,
  };
  render(<FournisseursView {...props} />);
  return props;
}
it("actualise le compteur de résultats sans changer les repères globaux", () => {
  monter();
  const list = screen.getByRole("region", { name: "Répertoire des fournisseurs" });
  const ripe = screen.getByRole("list", { name: "Repères du répertoire" });
  expect(within(ripe).getByText("Fournisseurs à régler").parentElement?.textContent).toContain("1");
  expect(within(list).getByText("2 résultats")).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox", { name: "Afficher" }), {
    target: { value: "inactifs" },
  });
  expect(within(list).getByText("1 résultat")).toBeTruthy();
  expect(within(list).queryByText("Papeterie test")).toBeNull();
  expect(within(ripe).getByText("Fournisseurs à régler").parentElement?.textContent).toContain("1");
  fireEvent.change(screen.getByRole("searchbox", { name: "Rechercher" }), {
    target: { value: "absent" },
  });
  expect(within(list).getByText("0 résultats")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
  expect(within(list).getByText("2 résultats")).toBeTruthy();
});
it("conserve l’appel séparé, la fiche et les restrictions en lecture seule", () => {
  const props = monter({ peutCreer: false, peutModifier: false, peutSupprimer: false });
  expect(screen.queryByRole("button", { name: "Nouveau fournisseur" })).toBeNull();
  expect(screen.getByRole("link", { name: "Appeler Papeterie test" }).getAttribute("href")).toBe(
    "tel:0340000000",
  );
  fireEvent.click(screen.getByText("Papeterie test"));
  const fiche = screen.getByRole("article", { name: "Fiche de Papeterie test" });
  expect(within(fiche).getByText("ACH001")).toBeTruthy();
  expect(within(fiche).queryByRole("button", { name: /modifier|supprimer|régler/i })).toBeNull();
  expect(props.onAddSupplierPayment).not.toHaveBeenCalled();
});

it("distingue les pictogrammes par type sans modifier la catégorie d’origine", () => {
  monter({
    suppliers: [
      { ...f("Papier et carnets", "1"), categorie: "Papeterie" },
      { ...f("Emballages test", "2"), categorie: "Emballages" },
      { ...f("Épicerie test", "3"), categorie: "Épicerie" },
      f("Autre fournisseur", "4"),
    ],
  });
  const icone = (nom: string) =>
    screen
      .getByText(nom)
      .closest("button")
      ?.querySelector("[data-fournisseur-icone]")
      ?.getAttribute("data-fournisseur-icone");
  expect(icone("Papier et carnets")).toBe("papeterie");
  expect(icone("Emballages test")).toBe("emballages");
  expect(icone("Épicerie test")).toBe("alimentation");
  expect(icone("Autre fournisseur")).toBe("general");
  expect(screen.getByText(/Épicerie ·/)).toBeTruthy();
});
