import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AchatsView } from "./AchatsView";
import * as contexteMarque from "../hooks/useMarque";
import * as configMarque from "../lib/marque";
import type { Product, Purchase } from "../types";

/**
 * LE FORMULAIRE D'ACHAT
 *
 *  - Recharger un produit l'achète LUI, même à un autre prix : avant,
 *    un prix différent créait en silence un second produit du même nom.
 *  - Un nouveau produit naît avec sa fiche complète — prix de vente,
 *    seuil, unité, conditionnements —, puis l'achat le recharge.
 *  - Acheter au carton fait entrer le carton en unités de base.
 */

const EAU: Product = {
  id: "p1",
  numero: "P001",
  designation: "Eau 1,5 L",
  variantSuffix: "",
  displayName: "Eau 1,5 L",
  prixAchat: 500,
  prixVenteDefaut: 650,
  fournisseur: "Star",
  stockInitial: 0,
  stockActuel: 30,
  stockReserve: 0,
  stockDisponible: 30,
  seuilAlerte: 6,
  sku: null,
  codeBarres: "111",
  categoryId: null,
  supplierId: null,
  description: null,
  unite: "bouteille",
  tvaRate: null,
  stockMax: null,
  typeProduit: "revendu",
  statut: "actif",
  modePrix: "manuel",
  tauxMarge: null,
  conditionnements: [
    { id: "c1", nom: "carton", quantite: 12, prixVente: 7000, prixAchat: 6000, codeBarres: null },
  ],
};

function afficher(products: Product[] = [EAU]) {
  const onAddPurchase = vi.fn().mockResolvedValue({ error: null, productId: "p1" });
  const onCreerProduit = vi.fn().mockResolvedValue({ error: null, id: "nouveau" });
  const onEditProductDetails = vi.fn().mockResolvedValue({ error: null });
  render(
    <AchatsView
      purchases={[]}
      products={products}
      locale="FR"
      onAddPurchase={onAddPurchase}
      onCreerProduit={onCreerProduit}
      onEditProductDetails={onEditProductDetails}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Nouvel achat/ }));
  return { onAddPurchase, onCreerProduit, onEditProductDetails };
}

/** Choisit un produit dans le sélecteur du catalogue. */
function recharger(nom: string) {
  fireEvent.click(screen.getByRole("button", { name: /Produit à recharger/ }));
  fireEvent.click(within(screen.getByRole("listbox")).getByText(nom));
}

const saisir = (label: RegExp | string, valeur: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: valeur } });

/** Le prix de vente du produit — pas celui d'un carton, qui porte le même intitulé. */
const prixDeVente = (valeur: string) =>
  fireEvent.change(screen.getByLabelText(/Prix de vente/, { selector: "#achat-prix-vente" }), {
    target: { value: valeur },
  });

/** Le message du formulaire, parmi les alertes (« vendre à perte » en est une autre). */
const messageDuFormulaire = () =>
  screen
    .getAllByRole("alert")
    .map((a) => a.textContent ?? "")
    .join(" | ");

afterEach(cleanup);

describe("filtre direct des achats", () => {
  const achat = (numero: string, designation: string, fournisseur: string): Purchase => ({
    id: numero,
    numero,
    designation,
    fournisseur,
    date: "2026-12-10",
    productId: "p1",
    quantite: 1,
    prixAchatUnit: 500,
    totalAchat: 500,
    supplierId: null,
    impactTresorerie: 500,
    montantPaye: 500,
    soldeDu: 0,
    statutPaiement: "paye",
    dateEcheance: null,
  });
  const achats = [
    achat("ACH001", "Cahier A5", "Bureau Démo"),
    achat("ACH002", "Carnet à spirale", "Papeterie Démo"),
  ];

  it("filtre la liste dès le choix du fournisseur et efface le filtre et la recherche ensemble", () => {
    const onAddPurchase = vi.fn();
    render(
      <AchatsView purchases={achats} products={[]} locale="FR" onAddPurchase={onAddPurchase} />,
    );
    const barre = within(screen.getByRole("search", { name: "Achats" }));
    const fournisseur = barre.getByRole("combobox", { name: "Fournisseur" }) as HTMLSelectElement;
    const recherche = barre.getByRole("searchbox") as HTMLInputElement;
    expect(fournisseur.value).toBe("Tous");
    expect(barre.queryByRole("button", { name: "Filtres" })).toBeNull();
    expect(barre.queryByRole("button", { name: "Réinitialiser" })).toBeNull();

    fireEvent.change(fournisseur, { target: { value: "Bureau Démo" } });
    expect(screen.getAllByText("Cahier A5").length).toBeGreaterThan(0);
    expect(screen.queryByText("Carnet à spirale")).toBeNull();
    fireEvent.change(recherche, { target: { value: "Carnet" } });
    expect(screen.queryByText("Cahier A5")).toBeNull();
    expect(screen.queryByText("Carnet à spirale")).toBeNull();

    fireEvent.click(barre.getByRole("button", { name: "Réinitialiser" }));
    expect(recherche.value).toBe("");
    expect(fournisseur.value).toBe("Tous");
    expect(document.activeElement).toBe(recherche);
    expect(screen.getAllByText("Carnet à spirale").length).toBeGreaterThan(0);
    expect(onAddPurchase).not.toHaveBeenCalled();
  });

  it("ne propose ni ne recherche de noms fournisseurs si ce champ est masqué", () => {
    render(
      <AchatsView
        purchases={achats}
        products={[]}
        locale="FR"
        visibleFields={[]}
        onAddPurchase={vi.fn()}
      />,
    );
    const barre = within(screen.getByRole("search", { name: "Achats" }));
    expect(barre.queryByRole("combobox")).toBeNull();
    fireEvent.change(barre.getByRole("searchbox"), { target: { value: "Bureau Démo" } });
    expect(screen.queryByText("Cahier A5")).toBeNull();
  });

  it("active le filtre direct et retire les éclats sur K Invest", () => {
    vi.spyOn(configMarque, "normaliserHote").mockReturnValue("mg-kinvest.com");
    vi.spyOn(contexteMarque, "useMarqueDuDomaine").mockReturnValue({
      ...configMarque.MARQUE_PAR_DEFAUT,
      parDefaut: false,
    });
    const { container } = render(
      <AchatsView purchases={achats} products={[]} locale="FR" onAddPurchase={vi.fn()} />,
    );
    const barre = within(screen.getByRole("search", { name: "Achats" }));
    expect(barre.queryByRole("button", { name: "Filtres" })).toBeNull();
    expect(container.querySelector(".va-eclats")).toBeNull();
    fireEvent.change(barre.getByRole("combobox", { name: "Fournisseur" }), {
      target: { value: "Papeterie Démo" },
    });
    expect(screen.queryByText("Cahier A5")).toBeNull();
    expect(screen.getAllByText("Carnet à spirale").length).toBeGreaterThan(0);
  });

  it("laisse l’ancien filtre et le décor sur les autres marques blanches", () => {
    const domaine = vi.spyOn(contexteMarque, "useMarqueDuDomaine").mockReturnValue({
      ...configMarque.MARQUE_PAR_DEFAUT,
      parDefaut: false,
    });
    try {
      const { container } = render(
        <AchatsView purchases={achats} products={[]} locale="FR" onAddPurchase={vi.fn()} />,
      );
      expect(screen.queryByRole("search", { name: "Achats" })).toBeNull();
      expect(screen.getByRole("button", { name: "Filtres" })).toBeTruthy();
      expect(container.querySelector(".va-eclats")).toBeTruthy();
    } finally {
      domaine.mockRestore();
    }
  });
});

describe("recharger un produit du catalogue", () => {
  it("à un autre prix, c'est le même produit qui est rechargé — jamais un doublon", async () => {
    const { onAddPurchase, onCreerProduit } = afficher();
    recharger("Eau 1,5 L");
    saisir(/^Quantité/, "10");
    saisir(/Prix d'achat unitaire/, "550");
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));
    await waitFor(() => expect(onAddPurchase).toHaveBeenCalledTimes(1));
    expect(onCreerProduit).not.toHaveBeenCalled();
    expect(onAddPurchase.mock.calls[0][0]).toMatchObject({
      productId: "p1",
      quantite: 10,
      prixAchatUnit: 550,
      conditionnement: null,
    });
  });

  it("au carton : 2 cartons de 12 font entrer 24 bouteilles", async () => {
    const { onAddPurchase } = afficher();
    recharger("Eau 1,5 L");
    fireEvent.click(screen.getByRole("radio", { name: /^Carton · 12 bouteilles/ }));
    // Le prix habituel du carton est proposé.
    expect((screen.getByLabelText(/Prix \/ carton/) as HTMLInputElement).value).toBe("6000");
    saisir(/Nombre de cartons/, "2");
    expect(screen.getByText(/\+ 24 bouteilles/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));
    await waitFor(() => expect(onAddPurchase).toHaveBeenCalledTimes(1));
    expect(onAddPurchase.mock.calls[0][0]).toMatchObject({
      productId: "p1",
      quantite: 24,
      prixAchatUnit: 500,
      conditionnement: { id: "c1", nombre: 2, prix: 6000 },
    });
  });
});

describe("acheter un produit qui n'existe pas encore", () => {
  it("un nom déjà pris est signalé, et l'on peut recharger l'existant d'un clic", () => {
    afficher();
    fireEvent.click(screen.getByRole("radio", { name: "Nouveau produit" }));
    saisir("Désignation", "eau 1,5 l");
    expect(screen.getByText("Ce produit existe déjà au catalogue")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Recharger celui-ci" }));
    expect(screen.getByRole("radio", { name: "Catalogue" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("un doublon n'est créé que si on le demande", async () => {
    const { onCreerProduit } = afficher();
    fireEvent.click(screen.getByRole("radio", { name: "Nouveau produit" }));
    saisir("Désignation", "Eau 1,5 L");
    saisir(/^Quantité/, "5");
    saisir(/Prix d'achat unitaire/, "480");
    prixDeVente("650");
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));
    expect(messageDuFormulaire()).toMatch(/existe déjà/);
    expect(onCreerProduit).not.toHaveBeenCalled();
  });

  it("crée le produit avec son prix de vente, son seuil et son carton, puis l'achète au carton", async () => {
    const { onAddPurchase, onCreerProduit, onEditProductDetails } = afficher([]);
    // Sans catalogue, le formulaire part directement sur la création.
    saisir("Désignation", "Jus de mangue");
    // À la pièce, rien de plus n'est demandé.
    expect(screen.queryByLabelText(/Combien de/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Unité$/ }));
    fireEvent.click(within(screen.getByRole("listbox")).getByText(/^carton$/i));
    saisir(/Combien de pièces contient un carton/, "24");
    // Dire le contenu propose aussitôt d'acheter au carton.
    expect(screen.getByRole("radio", { name: /^Carton · 24/ }).getAttribute("aria-checked")).toBe(
      "true",
    );
    saisir(/Nombre de cartons/, "3");
    saisir(/Prix \/ carton/, "24000");
    expect(screen.getByText(/Soit 1\s000.*par pièce/)).toBeTruthy();
    // Le prix de vente, saisi à la pièce : le carton s'en déduit.
    fireEvent.click(screen.getByRole("radio", { name: "De la pièce" }));
    prixDeVente("1500");
    expect(screen.getByText(/Soit 36\s000.*le carton/)).toBeTruthy();
    saisir(/Seuil d'alerte/, "12");
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));

    await waitFor(() => expect(onAddPurchase).toHaveBeenCalledTimes(1));
    expect(onCreerProduit.mock.calls[0][0]).toMatchObject({
      designation: "Jus de mangue",
      prixAchat: 1000,
      prixVenteDefaut: 1500,
      seuilAlerte: 12,
      stockInitial: 0,
    });
    // La fiche — et le carton — avant l'achat, qui en a besoin.
    const fiche = onEditProductDetails.mock.calls[0][1];
    expect(fiche.unite).toBe("pièce");
    expect(fiche.conditionnements).toEqual([
      expect.objectContaining({ nom: "carton", quantite: 24, prix_achat: 24000, prix_vente: null }),
    ]);
    expect(onAddPurchase.mock.calls[0][0]).toMatchObject({
      productId: "nouveau",
      quantite: 72,
      conditionnement: { nombre: 3, prix: 24000 },
    });
    expect(onEditProductDetails.mock.invocationCallOrder[0]).toBeLessThan(
      onAddPurchase.mock.invocationCallOrder[0],
    );
  });

  it("un achat refusé après la création bascule sur le produit créé : réessayer ne le recrée pas", async () => {
    const { onAddPurchase, onCreerProduit } = afficher([]);
    onAddPurchase.mockResolvedValueOnce({ error: "Réseau perdu." });
    saisir("Désignation", "Jus de mangue");
    saisir(/^Quantité/, "5");
    saisir(/Prix d'achat unitaire/, "1000");
    prixDeVente("1500");
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));
    await waitFor(() => expect(messageDuFormulaire()).toMatch(/pas recréé/));
    expect(onCreerProduit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("radio", { name: "Catalogue" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("refuse de créer sans prix de vente", () => {
    const { onCreerProduit } = afficher([]);
    saisir("Désignation", "Jus de mangue");
    saisir(/^Quantité/, "5");
    saisir(/Prix d'achat unitaire/, "1000");
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));
    expect(messageDuFormulaire()).toMatch(/Indiquez son prix de vente/);
    expect(onCreerProduit).not.toHaveBeenCalled();
  });
});

describe("un nouveau prix d'achat reporté sur un produit au carton", () => {
  it("en prix automatique, le prix propre du carton suit, comme celui de la bouteille", async () => {
    const onAddPurchase = vi.fn().mockResolvedValue({ error: null, productId: "p1" });
    const onReporterPrixAchat = vi.fn().mockResolvedValue({ error: null });
    const onEditProductDetails = vi.fn().mockResolvedValue({ error: null });
    render(
      <AchatsView
        purchases={[]}
        products={[{ ...EAU, modePrix: "auto" }]}
        locale="FR"
        onAddPurchase={onAddPurchase}
        onReporterPrixAchat={onReporterPrixAchat}
        onEditProductDetails={onEditProductDetails}
        prixAuto={{ actif: true, taux: 20, tauxRapides: [], arrondi: 0 }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Nouvel achat/ }));
    recharger("Eau 1,5 L");
    fireEvent.click(screen.getByRole("radio", { name: /^Carton · 12 bouteilles/ }));
    saisir(/Nombre de cartons/, "1");
    saisir(/Prix \/ carton/, "7200");
    fireEvent.click(screen.getByRole("checkbox", { name: /Mettre la fiche à jour/ }));
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));

    await waitFor(() => expect(onEditProductDetails).toHaveBeenCalledTimes(1));
    expect(onReporterPrixAchat.mock.calls[0][1]).toMatchObject({
      prixAchat: 600,
      prixVenteDefaut: 720,
    });
    expect(onEditProductDetails.mock.calls[0][1].conditionnements[0]).toMatchObject({
      prix_achat: 7200,
      prix_vente: 8640,
    });
  });
});

it("affiche le catalogue hors du formulaire et garde les ruptures sélectionnables", () => {
  afficher([{ ...EAU, stockActuel: 0, stockDisponible: 0 }]);
  const bouton = screen.getByRole("button", { name: /Produit à recharger/ });
  fireEvent.click(bouton);
  const liste = screen.getByRole("listbox");
  expect(liste.closest("form")).toBeNull();
  expect(within(liste).getByText("Rupture")).toBeTruthy();
  fireEvent.keyDown(bouton, { key: "Escape" });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(screen.getByRole("dialog", { name: "Nouvel achat" })).toBeTruthy();
  recharger("Eau 1,5 L");
  expect(bouton.textContent).toContain("Eau 1,5 L");
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("recalcule le stock en unités et transmet la date et le crédit sans modifier le prix de la fiche", async () => {
  const { onAddPurchase, onEditProductDetails } = afficher();
  recharger("Eau 1,5 L");
  saisir("Date d'achat", "2026-12-10");
  fireEvent.click(screen.getByRole("radio", { name: /^Carton · 12/ }));
  saisir(/Nombre de cartons/, "2");
  expect(screen.getByText("54 bouteilles")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "À crédit" }));
  saisir("Versé maintenant", "4000");
  saisir("Échéance", "2026-12-27");
  expect(screen.getByText(/8\s000 Ar/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));
  await waitFor(() => expect(onAddPurchase).toHaveBeenCalledTimes(1));
  expect(onAddPurchase.mock.calls[0][0]).toMatchObject({
    date: "2026-12-10",
    quantite: 24,
    prixAchatUnit: 500,
    montantPaye: 4000,
    dateEcheance: "2026-12-27",
  });
  expect(onEditProductDetails).not.toHaveBeenCalled();
});
it("garde la saisie et signale un échec d’enregistrement", async () => {
  const { onAddPurchase } = afficher();
  onAddPurchase.mockResolvedValueOnce({ error: "Achat refusé", productId: null });
  recharger("Eau 1,5 L");
  saisir(/^Quantité/, "4");
  fireEvent.click(screen.getByRole("button", { name: /Enregistrer l'achat/ }));
  await waitFor(() => expect(messageDuFormulaire()).toContain("Achat refusé"));
  expect((screen.getByLabelText(/^Quantité/) as HTMLInputElement).value).toBe("4");
  expect(screen.getByText("34 bouteilles")).toBeTruthy();
});
