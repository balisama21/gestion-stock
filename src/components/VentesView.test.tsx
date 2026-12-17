import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { VentesView } from "./VentesView";
import type { Product, Sale, Seller } from "../types";

/**
 * LA CAISSE ET LA CORRECTION D'UNE VENTE.
 *
 * Trois défauts relevés à l'audit du 18 octobre, chacun vérifié par ce
 * que l'écran envoie vraiment :
 *  - la modale « Modifier » proposait la date, le vendeur, le prix et
 *    le montant payé, que la base n'écrit pas, puis se fermait sur un
 *    refus en n'affichant qu'une alerte ;
 *  - le montant payé se figeait dès qu'un client était choisi, et une
 *    vente comptant partait en crédit ;
 *  - le devis repris à la caisse était marqué accepté par la vente
 *    SUIVANTE, quelle qu'elle soit.
 */

const PRODUIT: Product = {
  id: "p1",
  numero: "P001",
  designation: "Ciment",
  variantSuffix: "",
  displayName: "Ciment",
  prixAchat: 20_000,
  prixVenteDefaut: 30_000,
  fournisseur: "",
  stockInitial: 10,
  stockActuel: 10,
  stockReserve: 0,
  stockDisponible: 10,
  seuilAlerte: 2,
  sku: null,
  codeBarres: "123",
  categoryId: null,
  supplierId: null,
  description: null,
  unite: null,
  tvaRate: null,
  stockMax: null,
  typeProduit: "produit",
  statut: "actif",
  modePrix: "manuel",
  tauxMarge: null,
  conditionnements: [],
};

const VENTE: Sale = {
  id: "s1",
  numero: "V001",
  date: "2026-10-01",
  productId: "p1",
  designation: "Ciment",
  quantite: 3,
  prixVenteUnit: 30_000,
  totalVente: 90_000,
  prixAchatUnitRef: 20_000,
  totalAchatRef: 60_000,
  margeTotale: 30_000,
  vendeur: "Hanta",
  commission: 0,
  montantPaye: 60_000,
  montantRembourse: 0,
  montantAvoire: 0,
  soldeDu: 30_000,
  statutCredit: "Partiel",
  ticketId: null,
};

const VENDEUR = {
  id: "v1",
  nom: "Hanta",
  statut: "Actif",
  totalVentesMontant: 0,
  totalVentesNombre: 0,
  totalDepenses: 0,
  totalRemis: 0,
} as unknown as Seller;

const CLIENT = {
  id: "c1",
  nom: "Rakoto",
  prenom: null,
  entreprise: null,
} as unknown as React.ComponentProps<typeof VentesView>["clients"][number];

function afficher(p: Partial<React.ComponentProps<typeof VentesView>> = {}) {
  const onAddSaleTicket = vi.fn().mockResolvedValue({
    ventes: [{ ...VENTE, id: "s9", ticketId: "T9" }],
    error: null,
  });
  const onEditSale = vi.fn().mockResolvedValue({ error: null });
  const onVenteEnregistree = vi.fn();
  render(
    <VentesView
      sales={[VENTE]}
      products={[PRODUIT]}
      clients={[CLIENT]}
      sellers={[VENDEUR]}
      moiNom="Mamy"
      personnes={[]}
      locale="FR"
      onAddSaleTicket={onAddSaleTicket}
      onEditSale={onEditSale}
      onVenteEnregistree={onVenteEnregistree}
      {...p}
    />,
  );
  return { onAddSaleTicket, onEditSale, onVenteEnregistree };
}

afterEach(cleanup);

/** Ouvre la fiche de la vente, puis sa modale de modification. */
function ouvrirLaModification() {
  fireEvent.click(screen.getByText("Ciment"));
  fireEvent.click(screen.getByRole("button", { name: /^Modifier$/ }));
}

describe("le registre des ventes", () => {
  async function ouvrirPaiements() {
    const bouton = screen.getByRole("button", { name: /^(Tous les paiements|Paiement · (Payé|Partiel|Impayé))$/ });
    bouton.focus();
    fireEvent.keyDown(bouton, { key: "ArrowDown" });
    return within(await screen.findByRole("menu"));
  }

  it("filtre par paiement et réinitialise aussi la recherche", async () => {
    afficher();
    expect(screen.getByRole("status").textContent).toBe("1 vente");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    fireEvent.click((await ouvrirPaiements()).getByRole("menuitemradio", { name: "Payé, 0 vente" }));
    expect(screen.getByRole("status").textContent).toBe("0 vente");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    fireEvent.click((await ouvrirPaiements()).getByRole("menuitemradio", { name: "Partiel, 1 vente" }));
    expect(screen.getByRole("status").textContent).toBe("1 vente");
    await waitFor(() => expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Paiement · Partiel" }),
    ));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "introuvable" } });
    expect(screen.getByRole("status").textContent).toBe("0 vente");
    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
    expect(screen.getByRole("status").textContent).toBe("1 vente");
    expect(screen.getByRole("button", { name: "Tous les paiements" })).toBeTruthy();
  });

  it("compte chaque ticket une fois et combine vendeur, catégorie, recherche et paiement", async () => {
    const ligne = { ...VENTE, ticketId: "t1" };
    afficher({
      products: [{ ...PRODUIT, categoryId: "c1" }],
      categories: [{ id: "c1", nom: "Matériaux", actif: true }] as React.ComponentProps<typeof VentesView>["categories"],
      sales: [
        ligne,
        { ...ligne, id: "s2", numero: "V002" },
        { ...VENTE, id: "s3", vendeur: "Aina" },
        { ...VENTE, id: "s4", productId: "p2" },
        { ...VENTE, id: "s5", designation: "Brique" },
        { ...VENTE, id: "s6", statutCredit: "Impayé", montantPaye: 0, soldeDu: VENTE.totalVente },
      ],
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Vendeur" }), { target: { value: "Hanta" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Catégorie" }), { target: { value: "c1" } });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Ciment" } });
    const menu = await ouvrirPaiements();
    expect(menu.getByRole("menuitemradio", { name: "Tous, 2 ventes" }).getAttribute("aria-checked")).toBe("true");
    expect(menu.getByRole("menuitemradio", { name: "Partiel, 1 vente" })).toBeTruthy();
    fireEvent.click(menu.getByRole("menuitemradio", { name: "Impayé, 1 vente" }));
    expect(screen.getByRole("status").textContent).toBe("1 vente");
    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
    expect(screen.getByRole("status").textContent).toBe("5 ventes");
  });

  it("ne montre pas les indicateurs financiers sans les droits correspondants", () => {
    afficher({ visibleFields: [] });
    expect(screen.queryByRole("region", { name: "Ventes en un coup d’œil" })).toBeNull();
    expect(screen.getByRole("button", { name: "Nouvelle vente" })).toBeTruthy();
  });
});

describe("modifier une vente", () => {
  it("ne propose à la saisie que ce que la base enregistre : quantité, prix et client", () => {
    afficher();
    ouvrirLaModification();
    expect(screen.getByLabelText("Quantité")).toBeTruthy();
    expect(screen.getByLabelText("Client")).toBeTruthy();
    expect((screen.getByLabelText(/Prix unitaire/) as HTMLInputElement).value).toBe("30000");
    // Ni la date ni le montant payé ne sont des champs.
    expect(screen.queryByDisplayValue("2026-10-01")).toBeNull();
    expect(screen.queryByDisplayValue("60000")).toBeNull();
  });

  it("un prix corrigé part avec le nouveau total", async () => {
    const { onEditSale } = afficher();
    ouvrirLaModification();
    fireEvent.change(screen.getByLabelText(/Prix unitaire/), { target: { value: "32000" } });
    fireEvent.click(screen.getByRole("button", { name: /^Enregistrer$/ }));
    await waitFor(() => expect(onEditSale).toHaveBeenCalledTimes(1));
    expect(onEditSale.mock.calls[0][0]).toMatchObject({
      prixVenteUnit: 32_000,
      totalVente: 96_000,
    });
  });

  it("conserve les valeurs initiales et permet de reprendre après une coupure", async () => {
    const onEditSale = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ error: null });
    afficher({ onEditSale });
    ouvrirLaModification();
    fireEvent.change(screen.getByLabelText(/Prix unitaire/), { target: { value: "25000" } });
    fireEvent.change(screen.getByLabelText("Quantité"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: /^Enregistrer$/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/non confirmé/);
    expect(onEditSale.mock.calls[0][0]).toMatchObject({ quantite: 4, prixVenteUnit: 25000, totalVente: 100000 });
    expect(onEditSale.mock.calls[0][1]).toMatchObject({ quantite: 3, prixVenteUnit: 30000 });
    fireEvent.click(screen.getByRole("button", { name: /^Enregistrer$/ }));
    await waitFor(() => expect(onEditSale).toHaveBeenCalledTimes(2));
  });

  it("envoie la nouvelle quantité et le total au prix d'origine", async () => {
    const { onEditSale } = afficher();
    ouvrirLaModification();
    fireEvent.change(screen.getByLabelText("Quantité"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: /^Enregistrer$/ }));
    await waitFor(() => expect(onEditSale).toHaveBeenCalledTimes(1));
    expect(onEditSale.mock.calls[0][0]).toMatchObject({ quantite: 4, totalVente: 120_000 });
  });

  it("refuse un total sous le déjà payé, sans appeler la base", () => {
    const { onEditSale } = afficher();
    ouvrirLaModification();
    fireEvent.change(screen.getByLabelText("Quantité"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: /^Enregistrer$/ }));
    expect(screen.getByRole("alert").textContent).toMatch(/déjà été encaissé/);
    expect(onEditSale).not.toHaveBeenCalled();
  });

  it("un refus de la base reste affiché dans la modale, qui ne se ferme pas", async () => {
    const onEditSale = vi.fn().mockResolvedValue({ error: "Stock disponible insuffisant." });
    afficher({ onEditSale });
    ouvrirLaModification();
    fireEvent.change(screen.getByLabelText("Quantité"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: /^Enregistrer$/ }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/Stock disponible insuffisant/),
    );
    expect(screen.getByLabelText("Quantité")).toBeTruthy();
  });
});

describe("le montant payé à la caisse", () => {
  it("suit le total même quand le client est choisi avant le panier", async () => {
    const { onAddSaleTicket } = afficher();
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    // Le client d'abord, comme on le fait pour un habitué…
    fireEvent.change(screen.getByLabelText("Client"), { target: { value: "c1" } });
    // … puis l'article.
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    expect(
      screen.getByRole("button", { name: "Payé en totalité" }).getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /Valider la vente/ }));
    await waitFor(() => expect(onAddSaleTicket).toHaveBeenCalledTimes(1));
    expect(onAddSaleTicket.mock.calls[0][0].montantPaye).toBe(30_000);
  });

  it("un montant tapé à la main n'est plus écrasé", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    fireEvent.click(screen.getByText("Paiement partiel ou à crédit"));
    fireEvent.change(screen.getByLabelText("Montant payé comptant"), {
      target: { value: "10000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Une unité de plus/ }));
    expect((screen.getByLabelText("Montant payé comptant") as HTMLInputElement).value).toBe(
      "10000",
    );
  });
});

describe("la quantité se règle dans le panier", () => {
  it("réutilise la référence après une coupure uniquement si le panier est identique", async () => {
    const onAddSaleTicket = vi.fn().mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ ventes: [], error: "Réponse perdue" });
    afficher({ onAddSaleTicket });
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    const valider = () => fireEvent.click(screen.getByRole("button", { name: /Valider la vente/ }));
    valider();
    await screen.findByText(/Vente non confirmée/);
    valider();
    await screen.findByText("Réponse perdue");
    const cle = onAddSaleTicket.mock.calls[0][0].tentative;
    expect(cle).toBeTruthy();
    expect(onAddSaleTicket.mock.calls[1][0].tentative).toBe(cle);
    fireEvent.click(screen.getByRole("button", { name: /Une unité de plus/ }));
    valider();
    await waitFor(() => expect(onAddSaleTicket).toHaveBeenCalledTimes(3));
    expect(onAddSaleTicket.mock.calls[2][0].tentative).not.toBe(cle);
  });

  it("la caisse n'a plus de champ quantité : chaque ajout pose une unité", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    expect(screen.queryByLabelText("Quantité")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    fireEvent.click(screen.getByRole("button", { name: /Une unité de plus/ }));
    expect((screen.getByLabelText("Quantité de Ciment") as HTMLInputElement).value).toBe("2");
  });

  it("une quantité se tape, et ne dépasse pas le disponible", async () => {
    const { onAddSaleTicket } = afficher();
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    const champ = screen.getByLabelText("Quantité de Ciment");
    fireEvent.change(champ, { target: { value: "12" } });
    expect(screen.getByRole("alert").textContent).toMatch(/Il ne reste que 10/);
    fireEvent.change(champ, { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: /Valider la vente/ }));
    await waitFor(() => expect(onAddSaleTicket).toHaveBeenCalledTimes(1));
    expect(onAddSaleTicket.mock.calls[0][0].lignes[0]).toMatchObject({ quantite: 7 });
  });
});

describe("le vendeur de la vente", () => {
  const HANTA = {
    cle: "membre:u2",
    nom: "Hanta",
    nature: "membre" as const,
    membreId: "u2",
    personneId: null,
    mention: "Vendeur",
  };
  const RESPONSABLE = { ...HANTA, cle: "membre:u1", nom: "Mamy", membreId: "u1" };

  it("un invité vend à son nom, sans pouvoir en choisir un autre", async () => {
    const { onAddSaleTicket } = afficher({
      personnes: [RESPONSABLE, HANTA],
      moiNom: "Hanta",
      vendeurImpose: "Hanta",
    });
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    expect(screen.queryByRole("button", { name: /^Vendeur/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    fireEvent.click(screen.getByRole("button", { name: /Valider la vente/ }));
    await waitFor(() => expect(onAddSaleTicket).toHaveBeenCalledTimes(1));
    expect(onAddSaleTicket.mock.calls[0][0].vendeur).toBe("Hanta");
  });

  it("le responsable vend automatiquement à son nom", async () => {
    const { onAddSaleTicket } = afficher({ personnes: [RESPONSABLE, HANTA], moiNom: "Mamy" });
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    expect(screen.queryByRole("button", { name: /^Vendeur/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    fireEvent.click(screen.getByRole("button", { name: /Valider la vente/ }));
    await waitFor(() => expect(onAddSaleTicket).toHaveBeenCalledTimes(1));
    expect(onAddSaleTicket.mock.calls[0][0].vendeur).toBe("Mamy");
  });
});

describe("seul dans sa boutique", () => {
  it("ni filtre « Vendeur », ni son propre nom répété sur chaque vente", () => {
    afficher({ sellers: [{ ...VENDEUR, nature: "responsable" }] });
    expect(screen.queryByRole("option", { name: "Tous les vendeurs" })).toBeNull();
    expect(screen.queryByText(/Hanta/)).toBeNull();
  });

  it("avec une équipe, le filtre revient", () => {
    afficher();
    expect(screen.getByRole("option", { name: "Tous les vendeurs" })).toBeTruthy();
  });
});

describe("le devis repris à la caisse", () => {
  it("revient avec la vente qui en est née", async () => {
    const { onVenteEnregistree } = afficher({
      panierInitial: {
        lignes: [{ productId: "p1", quantite: 1, prixVenteUnit: 30_000 }],
        clientNom: "Rakoto",
        clientId: "c1",
        origine: "devis-1",
      },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Valider la vente/ }));
    await waitFor(() => expect(onVenteEnregistree).toHaveBeenCalledWith("T9", "devis-1"));
  });

  it("une vente ordinaire ne rattache aucun devis", async () => {
    const { onVenteEnregistree } = afficher();
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    fireEvent.click(screen.getByRole("button", { name: /Valider la vente/ }));
    await waitFor(() => expect(onVenteEnregistree).toHaveBeenCalledWith("T9", null));
  });
});

describe("vendre au carton", () => {
  // 30 bouteilles en stock ; le carton de 12 se vend 7 000 au lieu de 7 800.
  const EAU: Product = {
    ...PRODUIT,
    id: "p2",
    numero: "P002",
    designation: "Eau 1,5 L",
    displayName: "Eau 1,5 L",
    prixAchat: 500,
    prixVenteDefaut: 650,
    stockActuel: 30,
    stockDisponible: 30,
    codeBarres: "111",
    unite: "bouteille",
    conditionnements: [
      {
        id: "c1",
        nom: "carton",
        quantite: 12,
        prixVente: 7000,
        prixAchat: null,
        codeBarres: "999",
      },
    ],
  };

  function ouvrirLaCaisse() {
    const r = afficher({ products: [EAU], sales: [] });
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    return r;
  }

  it("le code du carton pose un carton, à son prix", async () => {
    const { onAddSaleTicket } = ouvrirLaCaisse();
    const champ = screen.getByLabelText("Produit ou code-barres");
    fireEvent.change(champ, { target: { value: "999" } });
    fireEvent.keyDown(champ, { key: "Enter" });
    expect(screen.getByLabelText("Quantité de Eau 1,5 L (carton)")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Valider la vente/ }));
    await waitFor(() => expect(onAddSaleTicket).toHaveBeenCalledTimes(1));
    // La quantité part en bouteilles, avec de quoi relire le carton.
    expect(onAddSaleTicket.mock.calls[0][0].lignes[0]).toMatchObject({
      productId: "p2",
      quantite: 12,
      conditionnementId: "c1",
      nombre: 1,
      prixConditionnement: 7000,
    });
    expect(onAddSaleTicket.mock.calls[0][0].montantPaye).toBe(7000);
  });

  it("un carton et trois bouteilles puisent dans le même stock", () => {
    ouvrirLaCaisse();
    fireEvent.click(screen.getByLabelText("Liste des produits"));
    fireEvent.click(screen.getByRole("button", { name: /carton de 12 bouteilles/i }));
    fireEvent.click(screen.getByLabelText("Liste des produits"));
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    fireEvent.change(screen.getByLabelText("Quantité de Eau 1,5 L"), { target: { value: "3" } });
    // 2 cartons = 24, plus 3 bouteilles : 27 sur 30, ça passe…
    fireEvent.change(screen.getByLabelText("Quantité de Eau 1,5 L (carton)"), {
      target: { value: "2" },
    });
    expect(screen.queryByRole("alert")).toBeNull();
    // … 3 cartons = 36, non : il n'en reste que 30.
    fireEvent.change(screen.getByLabelText("Quantité de Eau 1,5 L (carton)"), {
      target: { value: "3" },
    });
    expect(screen.getByRole("alert").textContent).toMatch(/30 bouteilles/);
  });

  it("une ligne passe de la bouteille au carton, et son prix suit", () => {
    ouvrirLaCaisse();
    fireEvent.click(screen.getByLabelText("Liste des produits"));
    fireEvent.click(screen.getByRole("button", { name: /Ajouter au panier/ }));
    const choix = screen.getByRole("radiogroup", { name: "Conditionnement de Eau 1,5 L" });
    fireEvent.click(within(choix).getByRole("radio", { name: "carton" }));
    expect(screen.getByLabelText("Quantité de Eau 1,5 L (carton)")).toBeTruthy();
    expect(screen.getAllByText(/7\s000/).length).toBeGreaterThan(0);
  });

  it("l'historique dit « 1 carton », et ce qui est sorti du stock", () => {
    afficher({
      products: [EAU],
      sales: [
        {
          ...VENTE,
          productId: "p2",
          designation: "Eau 1,5 L",
          quantite: 12,
          prixVenteUnit: 7000 / 12,
          totalVente: 7000,
          conditionnement: { nom: "carton", nombre: 1, facteur: 12 },
        },
      ],
    });
    // Sur téléphone, la ligne dit « 1 carton » ; la fiche, le détail en bouteilles.
    expect(screen.getByText(/^1 carton ·/)).toBeTruthy();
    fireEvent.click(screen.getByText("Eau 1,5 L"));
    expect(screen.getByText("1 carton (12 bouteilles)")).toBeTruthy();
  });
});

describe("Vente express", () => {
  function ouvrir() {
    fireEvent.click(screen.getByRole("button", { name: "Nouvelle vente" }));
  }
  it("classe quatre raccourcis par quantité et les rétablit après retrait", () => {
    const products = Array.from({ length: 6 }, (_, i) => ({
      ...PRODUIT,
      id: "id" + i,
      designation: "Article " + i,
      displayName: "Article " + i,
      stockDisponible: i === 5 ? 0 : 10,
    }));
    afficher({
      products,
      sales: products.map((p, i) => ({ ...VENTE, id: "s" + i, productId: p.id, quantite: i + 1 })),
    });
    ouvrir();
    const favoris = () => screen.getAllByRole("button", { name: /Ajouter au panier/ });
    expect(favoris()).toHaveLength(4);
    expect(favoris()[0].textContent).toContain("Article 4");
    fireEvent.click(favoris()[0]);
    expect(screen.queryByText("Produits fréquents")).toBeNull();
    fireEvent.click(screen.getByLabelText(/Retirer Article 4/));
    expect(favoris()).toHaveLength(4);
  });
  it("ouvre sans focus de saisie, modifie le prix de cette vente uniquement", async () => {
    const { onAddSaleTicket } = afficher();
    ouvrir();
    const fleche = screen.getByLabelText("Liste des produits");
    fleche.focus();
    fireEvent.click(fleche);
    expect(document.activeElement).toBe(fleche);
    expect(screen.getByText("Catalogue")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Catalogue" }).closest("form")).toBeNull();
    fireEvent.click(screen.getByLabelText(/Ajouter au panier : Ciment/));
    fireEvent.click(screen.getByLabelText("Modifier le prix de Ciment"));
    const prix = screen.getByLabelText("Prix de Ciment");
    fireEvent.change(prix, { target: { value: "25000" } });
    fireEvent.blur(prix);
    fireEvent.click(screen.getByLabelText(/Une unité de plus/));
    fireEvent.click(screen.getByRole("button", { name: "Valider la vente" }));
    await waitFor(() => expect(onAddSaleTicket).toHaveBeenCalledTimes(1));
    expect(onAddSaleTicket.mock.calls[0][0]).toMatchObject({
      montantPaye: 50000,
      lignes: [{ prixVenteUnit: 25000, quantite: 2 }],
    });
    expect(PRODUIT.prixVenteDefaut).toBe(30000);
  });
  it("ne remplace jamais un compte absent par le premier vendeur", () => {
    const { onAddSaleTicket } = afficher({ moiNom: "" });
    ouvrir();
    const champ = screen.getByLabelText("Produit ou code-barres");
    fireEvent.change(champ, { target: { value: "cimént" } });
    fireEvent.click(screen.getByLabelText(/Ajouter au panier : Ciment/));
    fireEvent.click(screen.getByRole("button", { name: "Valider la vente" }));
    expect(screen.getByRole("alert").textContent).toContain("Compte non identifié");
    expect(onAddSaleTicket).not.toHaveBeenCalled();
  });
});

it("conserve la vente et indique sa marge en attente", () => {
  afficher({
    sales: [
      { ...VENTE, margeEnAttente: true, margeTotale: 0, totalAchatRef: 0, prixAchatUnitRef: 0 },
    ],
  });
  expect(screen.getByText(/Marge en attente/)).toBeTruthy();
  fireEvent.click(screen.getByText("Ciment"));
  expect(screen.getByText("En attente du prix d’achat")).toBeTruthy();
});

it("ferme le catalogue flottant sans fermer la vente ni perdre les articles", async () => {
  afficher();
  fireEvent.click(screen.getByRole("button", { name: "Nouvelle vente" }));
  const bouton = screen.getByLabelText("Liste des produits");
  const catalogue = () => screen.queryByRole("dialog", { name: "Catalogue" });
  expect(catalogue()).toBeNull();
  fireEvent.click(bouton);
  fireEvent.keyDown(bouton, { key: "Escape" });
  expect(catalogue()).toBeNull();
  expect(screen.getByLabelText("Liste des produits")).toBeTruthy();
  fireEvent.click(bouton);
  fireEvent.click(screen.getByLabelText(/Ajouter au panier : Ciment/));
  expect(catalogue()).toBeNull();
  fireEvent.click(bouton);
  await new Promise((resolve) => setTimeout(resolve, 10));
  fireEvent.pointerDown(document.body);
  await waitFor(() => expect(catalogue()).toBeNull());
  expect(screen.getByLabelText("Quantité de Ciment")).toBeTruthy();
});
