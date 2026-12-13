import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { ProduitsView } from "./ProduitsView";
import { REGLAGES_PAR_DEFAUT } from "../lib/prealerteStock";
import type { Database } from "../lib/database.types";
import type { Product } from "../types";

/**
 * LE CATALOGUE : CATÉGORIES, UNITÉS ET CONDITIONNEMENTS
 *
 * La catégorie d'un produit sert à le retrouver ; son unité et ses
 * cartons, à lire son stock comme on le compte en rayon.
 */

const base: Product = {
  id: "p1",
  numero: "P001",
  designation: "Eau 1,5 L",
  variantSuffix: "",
  displayName: "Eau 1,5 L",
  prixAchat: 500,
  prixVenteDefaut: 650,
  fournisseur: "",
  stockInitial: 0,
  stockActuel: 30,
  stockReserve: 0,
  stockDisponible: 30,
  seuilAlerte: 6,
  sku: null,
  codeBarres: "111",
  categoryId: "boissons",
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
    { id: "c1", nom: "carton", quantite: 12, prixVente: 7000, prixAchat: null, codeBarres: "999" },
  ],
};
const RIZ: Product = {
  ...base,
  id: "p2",
  numero: "P002",
  designation: "Riz",
  displayName: "Riz",
  codeBarres: null,
  categoryId: "epicerie",
  fournisseur: "Épicerie du Centre",
  unite: "kg",
  stockActuel: 120,
  stockDisponible: 120,
  conditionnements: [],
};

const categorie = (id: string, nom: string, parent_id: string | null = null) =>
  ({
    id,
    nom,
    parent_id,
    ordre: 0,
    actif: true,
    usage: "produit",
    taux_marge: null,
  }) as unknown as Database["public"]["Tables"]["categories"]["Row"];

const CATEGORIES = [
  categorie("alimentation", "Alimentation"),
  categorie("boissons", "Boissons", "alimentation"),
  categorie("epicerie", "Épicerie", "alimentation"),
  categorie("hygiene", "Hygiène"),
];

function afficher() {
  render(
    <ProduitsView
      products={[base, RIZ]}
      locale="FR"
      reglagesAlertes={REGLAGES_PAR_DEFAUT}
      onAddProduct={vi.fn().mockResolvedValue({ error: null, id: "n" })}
      categories={CATEGORIES}
    />,
  );
}

afterEach(cleanup);

describe("le catalogue", () => {
  it("se filtre par catégorie, une famille ramenant ses sous-catégories", () => {
    afficher();
    const filtre = screen.getByLabelText("Catégorie");
    fireEvent.change(filtre, { target: { value: "boissons" } });
    expect(screen.queryByText("Riz")).toBeNull();
    expect(screen.getByText("Eau 1,5 L")).toBeTruthy();

    fireEvent.change(filtre, { target: { value: "alimentation" } });
    expect(screen.getByText("Riz")).toBeTruthy();
    expect(screen.getByText("Eau 1,5 L")).toBeTruthy();

    fireEvent.change(filtre, { target: { value: "hygiene" } });
    expect(screen.queryByText("Riz")).toBeNull();
    expect(screen.queryByText("Eau 1,5 L")).toBeNull();
  });

  it("se cherche par le code-barres du carton, ou par le nom de la catégorie", () => {
    afficher();
    const recherche = screen.getByPlaceholderText(/Rechercher un produit/);
    fireEvent.change(recherche, { target: { value: "999" } });
    expect(screen.getByText("Eau 1,5 L")).toBeTruthy();
    expect(screen.queryByText("Riz")).toBeNull();

    fireEvent.change(recherche, { target: { value: "épicerie" } });
    expect(screen.getByText("Riz")).toBeTruthy();
    expect(screen.queryByText("Eau 1,5 L")).toBeNull();
  });

  it("combine les filtres, donne le nombre de résultats et remet tout à zéro", async () => {
    afficher();
    fireEvent.change(screen.getByLabelText("Fournisseur"), {
      target: { value: "Épicerie du Centre" },
    });
    expect(screen.getByRole("status").textContent).toBe("1 produit");
    expect(screen.getByText("Riz")).toBeTruthy();
    const bouton = screen.getByRole("button", { name: "Tous les états" });
    bouton.focus();
    fireEvent.keyDown(bouton, { key: "ArrowDown" });
    const menu = within(await screen.findByRole("menu"));
    expect(menu.getByRole("menuitemradio", { name: "En stock, 1 produit" })).toBeTruthy();
    expect(menu.queryByRole("menuitemradio", { name: /À recommander/ })).toBeNull();
    fireEvent.click(menu.getByRole("menuitemradio", { name: "Alertes, 0 produit" }));
    expect(screen.getByRole("status").textContent).toBe("0 produit");
    expect(screen.getByText("Aucun produit ne correspond à ces filtres.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
    expect(screen.getByRole("status").textContent).toBe("2 produits");
    expect(screen.queryByRole("button", { name: "Réinitialiser" })).toBeNull();
  });

  it("dit le stock dans son unité, et la fiche le donne aussi en cartons", () => {
    afficher();
    expect(screen.getByText("30 bouteilles en stock")).toBeTruthy();
    expect(screen.getByText("120 kg en stock")).toBeTruthy();
    fireEvent.click(screen.getByText("Eau 1,5 L"));
    expect(screen.getByText("30 bouteilles (2 cartons + 6 bouteilles)")).toBeTruthy();
    expect(screen.getByText(/carton de 12 bouteilles · 7\s000/)).toBeTruthy();
  });
});

/**
 * L'UNITÉ À LA CRÉATION ET À LA MODIFICATION
 *
 * Une pièce n'ouvre rien ; un paquet demande ce qu'il contient, son
 * prix d'achat, et un prix de vente saisi au paquet OU à la pièce.
 */
function creer(auto = false) {
  const onAddProduct = vi.fn().mockResolvedValue({ error: null, id: "n" });
  const onEditProductDetails = vi.fn().mockResolvedValue({ error: null });
  render(
    <ProduitsView
      products={[base, RIZ]}
      locale="FR"
      reglagesAlertes={REGLAGES_PAR_DEFAUT}
      prixAuto={auto ? { actif: true, taux: 10, tauxRapides: [10], arrondi: 0 } : undefined}
      onAddProduct={onAddProduct}
      onEditProduct={vi.fn().mockResolvedValue({ error: null })}
      onEditProductDetails={onEditProductDetails}
      categories={CATEGORIES}
    />,
  );
  return { onAddProduct, onEditProductDetails };
}

const ecrire = (label: RegExp | string, valeur: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: valeur } });

const choisirUnite = (nom: string) => {
  fireEvent.click(screen.getByLabelText("Unité"));
  const option = screen.getByRole("option", { name: new RegExp("^" + nom + "$", "i") });
  fireEvent.click(within(option).getByRole("button"));
};
describe("l'unité d'un nouveau produit", () => {
  it("à la pièce ou au kg, aucun champ de plus", () => {
    creer();
    fireEvent.click(screen.getByRole("button", { name: /Nouveau produit/ }));
    expect(screen.getByLabelText("Unité").textContent).toMatch(/pièce/i);
    expect(screen.queryByLabelText(/Combien de/)).toBeNull();
    choisirUnite("kg");
    expect(screen.queryByLabelText(/Combien de/)).toBeNull();
    expect(screen.getByLabelText(/Prix d'achat \(par kg\)/)).toBeTruthy();
  });

  it("un paquet de 12 acheté 12 000 et vendu 15 000 : 1 000 et 1 250 la pièce, et inversement", async () => {
    const { onAddProduct, onEditProductDetails } = creer();
    fireEvent.click(screen.getByRole("button", { name: /Nouveau produit/ }));
    ecrire("Nom du produit", "Cahier");
    choisirUnite("paquet");
    ecrire(/Combien de pièces contient un paquet/, "12");
    ecrire(/Prix d'achat du paquet/, "12000");
    expect(screen.getByText(/Soit 1\s000.*par pièce/)).toBeTruthy();

    ecrire(/Prix de vente du paquet/, "15000");
    expect(screen.getByText(/Soit 1\s250.*la pièce/)).toBeTruthy();

    // L'autre référence : le prix affiché est converti, un seul champ reste.
    fireEvent.click(screen.getByRole("radio", { name: "De la pièce" }));
    expect((screen.getByLabelText(/Prix de vente de la pièce/) as HTMLInputElement).value).toBe(
      "1250",
    );
    expect(screen.queryByLabelText(/Prix de vente du paquet/)).toBeNull();
    ecrire(/Prix de vente de la pièce/, "1300");
    expect(screen.getByText(/Soit 15\s600.*le paquet/)).toBeTruthy();

    ecrire(/Stock initial \(pièces\)/, "30");
    expect(screen.getByText("2 paquets + 6 pièces")).toBeTruthy();

    fireEvent.submit(document.getElementById("product-add-form")!);
    await waitFor(() => expect(onEditProductDetails).toHaveBeenCalledTimes(1));
    expect(onAddProduct.mock.calls[0][0]).toMatchObject({
      designation: "Cahier",
      prixAchat: 1000,
      prixVenteDefaut: 1300,
      stockInitial: 30,
    });
    expect(onEditProductDetails.mock.calls[0][1]).toMatchObject({
      unite: "pièce",
      conditionnements: [
        expect.objectContaining({
          nom: "paquet",
          quantite: 12,
          prix_achat: 12000,
          prix_vente: null,
        }),
      ],
    });
  });
});

describe("modifier un produit au carton", () => {
  it("relit son carton comme l'unité choisie, et prévient si l'unité du stock change", () => {
    creer();
    fireEvent.click(screen.getByText("Eau 1,5 L"));
    fireEvent.click(screen.getByRole("button", { name: /Modifier/ }));
    expect(screen.getByRole("radio", { name: "Carton" }).getAttribute("aria-checked")).toBe("true");
    expect(
      (screen.getByLabelText(/Combien de bouteilles contient un carton/) as HTMLInputElement).value,
    ).toBe("12");
    expect(screen.queryByText(/n'est pas converti/)).toBeNull();
    // Vider le contenu : le carton se vendrait entier, et 30 bouteilles se liraient 30 cartons.
    ecrire(/Combien de bouteilles contient un carton/, "");
    expect(screen.getByText(/n'est pas converti/).textContent).toMatch(/30 cartons/);
  });
});

describe("Création express", () => {
  function ouvrir(auto = false) {
    const appels = creer(auto);
    fireEvent.click(screen.getByRole("button", { name: /Nouveau produit/ }));
    ecrire("Nom du produit", "Cahier test");
    return appels;
  }
  const envoyer = () => fireEvent.submit(document.getElementById("product-add-form")!);
  it("accepte une fiche sans stock ni prix d'achat", async () => {
    const { onAddProduct } = ouvrir();
    expect((screen.getByLabelText(/Prix d'achat/) as HTMLInputElement).required).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Créer le produit" }));
    await waitFor(() =>
      expect(onAddProduct).toHaveBeenCalledWith(
        expect.objectContaining({ stockInitial: 0, prixAchat: 0, prixAchatACompleter: true }),
      ),
    );
  });
  it("bloque avant toute écriture et accepte la confirmation explicite de gratuité", async () => {
    const { onAddProduct, onEditProductDetails } = ouvrir();
    ecrire(/Stock initial/, "12");
    envoyer();
    expect(screen.getByRole("alert").textContent).toContain("prix d’achat");
    expect(onAddProduct).not.toHaveBeenCalled();
    expect(onEditProductDetails).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Produit reçu gratuitement"));
    envoyer();
    await waitFor(() =>
      expect(onAddProduct).toHaveBeenCalledWith(
        expect.objectContaining({ stockInitial: 12, prixAchat: 0, prixAchatACompleter: false }),
      ),
    );
    await waitFor(() => expect(screen.queryByLabelText("Nom du produit")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: /Nouveau produit/ }));
    ecrire(/Stock initial/, "2");
    expect((screen.getByLabelText("Produit reçu gratuitement") as HTMLInputElement).checked).toBe(
      false,
    );
  });
  it("enregistre le coût différé même avec un stock initial", async () => {
    const { onAddProduct } = ouvrir();
    ecrire(/Stock initial/, "10");
    ecrire(/Prix de vente/, "3000");
    fireEvent.click(screen.getByLabelText("Renseigner le prix plus tard"));
    expect(screen.queryByText(/Marge par/)).toBeNull();
    envoyer();
    await waitFor(() =>
      expect(onAddProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          stockInitial: 10,
          prixVenteDefaut: 3000,
          prixAchatACompleter: true,
        }),
      ),
    );
  });
  it("retire la confirmation si le prix est renseigné puis effacé", () => {
    const { onAddProduct } = ouvrir();
    ecrire(/Stock initial/, "2");
    fireEvent.click(screen.getByLabelText("Produit reçu gratuitement"));
    ecrire(/Prix d'achat/, "2000");
    ecrire(/Prix d'achat/, "");
    envoyer();
    expect(onAddProduct).not.toHaveBeenCalled();
  });
  it("ne valide pas un achat de lot arrondi à zéro par pièce", () => {
    const { onAddProduct } = ouvrir();
    choisirUnite("carton");
    ecrire(/Combien de pièces/, "1000");
    ecrire(/Stock initial/, "10");
    ecrire(/Prix d'achat/, "1");
    envoyer();
    expect(onAddProduct).not.toHaveBeenCalled();
    expect(screen.getByText(/arrondi à zéro/)).toBeTruthy();
  });
  it("signale un nom existant et un code de carton sans bloquer une variante", () => {
    ouvrir();
    ecrire("Nom du produit", "Eau 1,5 L");
    expect(screen.getByText(/Ce nom existe déjà/)).toBeTruthy();
    ecrire("Code-barres", "999");
    expect(screen.getByText(/Ce code-barres est déjà utilisé/)).toBeTruthy();
    ecrire("Code-barres", "808");
    ecrire("Nom du produit", "Thé");
    expect(screen.queryByText(/Ce code-barres est déjà utilisé/)).toBeNull();
    expect(screen.queryByText(/Ce nom existe déjà/)).toBeNull();
  });
  it("conserve le calcul automatique et le prix envoyé", async () => {
    const { onAddProduct } = ouvrir(true);
    ecrire(/Prix d'achat/, "2000");
    fireEvent.click(screen.getByRole("button", { name: /10\s*%/ }));
    ecrire(/Stock initial/, "2");
    envoyer();
    await waitFor(() =>
      expect(onAddProduct).toHaveBeenCalledWith(
        expect.objectContaining({ prixAchat: 2000, prixVenteDefaut: 2200 }),
      ),
    );
  });
});
