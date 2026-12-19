import type { StoreSettings } from "../../../types";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FactureCadree } from "./FactureCadree";
import { boutiqueFactureOptique, clientPourFactureCadree } from "../lib/factureOptique";
import { figer, lireCopieFigee } from "../lib/copieFigee";
import { documentDeVente } from "../lib/buildDocument";
import { BOUTIQUE_NUE, CLIENT, V026 } from "../lib/fixtures";
import { lireReglagesDocuments, REGLAGES_DOCUMENTS_PAR_DEFAUT } from "../lib/reglages";

const id = "10000000-0000-4000-8000-000000000001";
const entreprise = {
  ...CLIENT,
  nom: "Exemple",
  prenom: "Mialy",
  entreprise: "Société Démo",
  type_client: "entreprise",
  champs_perso: { numero_matricule: "DEMO-014" },
};
const opticien = { ...BOUTIQUE_NUE, boutiqueFactureOptiqueId: id };
const regle = lireReglagesDocuments({
  factureOptique: { boutiqueId: id, version: "v1" },
  types: { facture: { factureCadree: true } },
});
const construire = (client = entreprise, boutique: StoreSettings = opticien, reglages = regle) =>
  documentDeVente({ ventes: [V026], produits: [], boutique, client, reglages });
const afficher = (d: ReturnType<typeof construire>, optique?: {}) =>
  render(
    <FactureCadree
      document={d}
      lignes={d.lignes}
      premiere
      derniere
      pagination={null}
      optique={optique}
    />,
  );

afterEach(cleanup);

describe("Facture encadrée", () => {
  it("affiche les trois mentions bleues pour une entreprise, sans modifier le total", () => {
    const d = construire();
    afficher(d, {});
    expect(screen.getByText("DEMO-014")).toBeTruthy();
    expect(screen.getByText("Société Démo")).toBeTruthy();
    expect(screen.getByText("Jusqu’à 10%")).toBeTruthy();
    expect(d.totaux.total).toBe(V026.totalVente);
  });
  it("ne rend aucun bloc entreprise pour un particulier, même si des valeurs subsistent", () => {
    const d = construire({ ...entreprise, type_client: "particulier" });
    const { container } = afficher(d, {});
    expect(container.querySelector("[data-entreprise]")).toBeNull();
    expect(screen.queryByText("DEMO-014")).toBeNull();
    expect(screen.queryByText("Jusqu’à 10%")).toBeNull();
    expect(clientPourFactureCadree(null, "Comptoir").entreprise).toBe(false);
  });
  it("ne reprend ni optique ni mention commerciale dans le modèle standard", () => {
    const d = construire(entreprise, { ...BOUTIQUE_NUE, storeName: "Papeterie Démo" });
    afficher(d);
    expect(screen.getAllByText("Papeterie Démo").length).toBeGreaterThan(0);
    expect(screen.queryByText("SP")).toBeNull();
    expect(screen.queryByText("Jusqu’à 10%")).toBeNull();
    expect(screen.getByText("Société Démo")).toBeTruthy();
    expect(d.factureCadree?.optiqueBoutiqueId).toBeUndefined();
  });
  it("raccorde les colonnes des articles aux repères et met la somme sur deux lignes pointillées", () => {
    const d = construire();
    const { container } = afficher(d, {});
    const tableau = container.querySelector(".cadre-table");
    expect(tableau?.querySelectorAll("col")).toHaveLength(4);
    expect(tableau?.querySelector(".cadre-conditions-optique")).not.toBeNull();
    expect(tableau?.querySelectorAll("tbody tr")).toHaveLength(d.lignes.length);
    expect(container.querySelectorAll(".cadre-colonne-pointillee")).toHaveLength(2);
    expect(container.querySelector(".cadre-pointilles strong")?.textContent).toBe(d.montantEnLettres + ".");
    expect(container.querySelectorAll(".cadre-pointilles")).toHaveLength(2);
    expect(container.querySelector(".doc-signatures")?.previousElementSibling?.className).toBe("cadre-lettres");
  });
  it("place les deux signatures sur la facture standard et réserve le pied de page", () => {
    const d = {
      ...construire(),
      signatures: { gauche: "", droite: "Cachet et signature de l’entreprise" },
      piedDePage: "Coordonnées de la boutique",
    };
    const { container } = afficher(d);
    expect(screen.getByText("Signature du client").closest(".doc-signatures"))
      .toBe(screen.getByText("Cachet et signature de l’entreprise").closest(".doc-signatures"));
    expect(container.querySelector(".cadre-lettres-premiere strong")?.textContent)
      .toBe(d.montantEnLettres + ".");
    expect(container.querySelector('footer')?.textContent).toBe("Coordonnées de la boutique");
    expect(container.querySelector('footer')?.previousElementSibling?.getAttribute("data-doc")).toBe("ressort");
  });
  it("n’active l’identité optique que pour la boutique exacte, sur Tantana", () => {
    expect(boutiqueFactureOptique({ id, marque_id: null }, "tantana-suite.com")).toBe(id);
    expect(
      boutiqueFactureOptique({ id, marque_id: "kinvest" }, "tantana-suite.com"),
    ).toBeUndefined();
    expect(boutiqueFactureOptique({ id, marque_id: null }, "kinvest.example")).toBeUndefined();
    expect(
      construire(entreprise, { ...opticien, boutiqueFactureOptiqueId: "copie" }).factureCadree
        ?.optiqueBoutiqueId,
    ).toBeUndefined();
  });
  it("conserve l’en-tête optique dans les seules copies de la boutique configurée", () => {
    const entete = {
      activite: "Opticien démo",
      lignes: ["  Téléphone  démo A  ", "Téléphone démo B"],
      nif: "NIF-DEMO",
      stat: "STAT-DEMO",
    };
    const r = lireReglagesDocuments({ factureOptique: { boutiqueId: id, version: "v1", entete } });
    const copie = JSON.parse(JSON.stringify(figer(r, opticien, "facture", "2026-12-17")));
    expect(lireCopieFigee(copie, REGLAGES_DOCUMENTS_PAR_DEFAUT, "facture")?.reglages.factureOptique?.entete)
      .toEqual({ ...entete, lignes: ["Téléphone démo A", "Téléphone démo B"] });
    expect(figer(r, opticien, "recu", "2026-12-17").reglages.factureOptique).toBeUndefined();
    expect(figer(r, BOUTIQUE_NUE, "facture", "2026-12-17").reglages.factureOptique).toBeUndefined();
  });
  it("restaure le modèle d’une facture émise et pas son choix sur un reçu", () => {
    const copie = JSON.parse(JSON.stringify(figer(regle, opticien, "facture", "2026-12-17")));
    const relecture = lireCopieFigee(copie, REGLAGES_DOCUMENTS_PAR_DEFAUT, "facture");
    expect(relecture?.reglages.types.facture?.factureCadree).toBe(true);
    expect(relecture?.reglages.factureOptique?.boutiqueId).toBe(id);
    expect(figer(regle, opticien, "recu", "2026-12-17").reglages.factureOptique).toBeUndefined();
  });
});
