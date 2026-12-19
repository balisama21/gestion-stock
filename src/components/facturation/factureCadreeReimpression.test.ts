import { describe, expect, it } from "vitest";
import { construireLaPiece, sourcesPourCopie, typeDeLaSortie, type SourcesDeLaPiece } from "./construireLaPiece";
import { construireDocuments } from "./documents";
import { figer, lireCopieFigee } from "../../features/documents/lib/copieFigee";
import { BOUTIQUE_NUE, CLIENT, V026 } from "../../features/documents/lib/fixtures";
import { lireReglagesDocuments } from "../../features/documents/lib/reglages";

const id = "10000000-0000-4000-8000-000000000001";
const aujourdhui = "2026-12-17";
const reglages = lireReglagesDocuments({
  factureOptique: { boutiqueId: id, version: "v1" },
  types: { facture: { factureCadree: true } },
});
const client = { ...CLIENT, type_client: "entreprise", entreprise: "Entreprise Exemple", champs_perso: { numero_matricule: "DEMO-038" }};
const sales = [{ ...V026, vendeur: "", commission: 0, clientId: client.id }];
const commun = { sales, payments: [], quotes: [], quoteItems: [], facturesAchat: [], avoirs: [], envois: new Set<string>(), reglages, aujourdhui };
const boutique = { ...BOUTIQUE_NUE, storeName: "Opticien Démo", boutiqueFactureOptiqueId: id };
const sources: SourcesDeLaPiece = {
  clients: [client], fournisseurs: [], produits: [], paiements: [], lignesFactureAchat: [],
  lignesAvoir: [], boutique, reglages, locale: "FR",
};

describe("réimpression Facturation A4", () => {
  it("garde le bloc entreprise émis lorsque la fiche client devient particulier", () => {
    const [d] = construireDocuments({ ...commun, recus: new Set() });
    const premiere = construireLaPiece(d, sources);
    const c = premiere?.factureCadree?.client;
    expect(c).toMatchObject({ entreprise: true, matricule: "DEMO-038", societe: "Entreprise Exemple" });
    const actuelles = { ...sources, boutique: { ...boutique, storeName: "Opticien Renommé" },
      clients: [{ ...client, type_client: "particulier" }] };
    const f = figer(reglages, boutique, "facture", aujourdhui, undefined, c);
    const lue = lireCopieFigee(JSON.parse(JSON.stringify(f)), reglages, "facture");
    const sortie = construireLaPiece(d, sourcesPourCopie(actuelles, lue), "facture", lue);
    expect(sortie?.factureCadree?.client).toEqual(c);
    expect(sortie?.factureCadree?.optiqueBoutiqueId).toBe(id);
    expect(sortie?.totaux).toEqual(premiere?.totaux);
    expect(sortie?.emetteur.nom).toBe("Opticien Démo");
    expect(construireLaPiece(d, actuelles)?.factureCadree?.client)
      .toMatchObject({ entreprise: false, matricule: "", societe: "" });
    expect(figer(reglages, boutique, "recu", aujourdhui, undefined, c).clientCadre).toBeUndefined();
  });
  it("une sortie facture ne relit jamais la copie d’un reçu seul", () => {
    const [d] = construireDocuments({ ...commun, recus: new Set([sales[0].ticketId ?? sales[0].id]) });
    expect(d.type).toBe("recu");
    expect(typeDeLaSortie(d, "facture")).toBe("facture");
    expect(typeDeLaSortie(d, "recu")).toBe("recu");
    expect(construireLaPiece(d, sources)?.factureCadree?.optiqueBoutiqueId).toBe(id);
  });
});
