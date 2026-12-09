import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MaPaieView } from "./MaPaieView";
import { SalairesView } from "./SalairesView";
import {
  decalerMois,
  finDuMois,
  libelleMois,
  moisCourant,
  type PaiementSalaire,
  type Salaire,
} from "../lib/salaires";
import { formatCurrency } from "../utils/formulas";

vi.mock("../lib/supabase", () => ({ supabase: {} }));
afterEach(cleanup);

const mois = moisCourant();
const precedent = decalerMois(mois, -1);
const suivant = decalerMois(mois, 1);
const personne = "Aina Démo";
const montantAffiche = (n: number) => formatCurrency(n).replace(/\s+/g, " ");

const fiche = (p: Partial<Salaire> = {}): Salaire => ({
  id: "fiche-demo",
  store_id: "boutique-fictive",
  employe: personne,
  poste: "Vente",
  periodicite: "mensuelle",
  montant: 200_000,
  debut_le: mois,
  fin_le: null,
  created_at: mois,
  cree_par: null,
  user_id: "personne-fictive",
  note: null,
  ...p,
});

const mouvement = (p: Partial<PaiementSalaire> = {}): PaiementSalaire => ({
  id: "avance-demo",
  store_id: "boutique-fictive",
  employe: personne,
  montant: 50_000,
  periode: mois,
  created_at: mois,
  demande_le: mois,
  demande_par: null,
  decide_le: null,
  decide_par: null,
  verse_le: mois,
  statut: "versee",
  type: "avance",
  user_id: "personne-fictive",
  depuis_la_caisse_du_vendeur: false,
  numero: "AV-FICTIF-1",
  motif: null,
  motif_refus: null,
  ...p,
});

const fiches = [
  fiche({
    id: "ancienne-fiche",
    montant: 180_000,
    debut_le: precedent,
    fin_le: finDuMois(precedent),
  }),
  fiche(),
];

const demande = mouvement({
  id: "demande-demo",
  numero: "AV-FICTIF-2",
  montant: 12_000,
  periode: suivant,
  statut: "en_attente",
  verse_le: null,
  motif: "Transport",
});

function afficherGestion(peutGerer = true, salaires = fiches, paiements = [mouvement(), demande]) {
  const ok = () => vi.fn().mockResolvedValue({ error: null });
  const callbacks = {
    onAddSalaire: ok(),
    onDeleteSalaire: ok(),
    onAddPaiement: ok(),
    onUpdatePaiement: ok(),
    onDeletePaiement: ok(),
  };
  render(
    <SalairesView
      salaires={salaires}
      paiements={paiements}
      nomsConnus={[personne]}
      membres={[]}
      locale="FR"
      peutGerer={peutGerer}
      {...callbacks}
    />,
  );
  return callbacks;
}

describe("Salaires, navigation et gestion de la paie", () => {
  it("change le mois de synthèse sans écarter une demande d’un autre mois", () => {
    const callbacks = afficherGestion();
    const periode = within(screen.getByRole("region", { name: "Période de paie" }));
    const recap = within(screen.getByRole("region", { name: "Résumé de la paie du mois" }));
    const enAttente = within(screen.getByRole("region", { name: "Demandes en attente" }));

    expect(periode.getByText(libelleMois(mois))).toBeTruthy();
    expect(recap.getByText(montantAffiche(150_000))).toBeTruthy();
    expect(recap.getByText(montantAffiche(50_000))).toBeTruthy();
    expect(enAttente.getByText(/Transport/)).toBeTruthy();

    const moisPrecedent = periode.getByRole("button", { name: "Mois précédent" });
    fireEvent.click(moisPrecedent);
    expect(periode.getByText(libelleMois(precedent))).toBeTruthy();
    expect(recap.queryByText(montantAffiche(150_000))).toBeNull();
    expect(recap.getAllByText(montantAffiche(180_000))).toHaveLength(2);
    expect(enAttente.getByText("Tous les mois")).toBeTruthy();
    expect(enAttente.getByText(new RegExp(libelleMois(suivant)))).toBeTruthy();

    fireEvent.click(periode.getByRole("button", { name: "Revenir au mois en cours" }));
    expect(periode.getByText(libelleMois(mois))).toBeTruthy();
    expect(document.activeElement).toBe(moisPrecedent);
    expect(callbacks.onUpdatePaiement).not.toHaveBeenCalled();
  });

  it("ne traite pas une approbation comme un versement", async () => {
    const callbacks = afficherGestion(true, fiches, [
      mouvement(),
      demande,
      mouvement({ id: "accordee", statut: "approuvee", montant: 30_000 }),
    ]);
    fireEvent.click(screen.getByRole("button", { name: `Approuver la demande de ${personne}` }));
    await waitFor(() =>
      expect(callbacks.onUpdatePaiement).toHaveBeenCalledWith("demande-demo", {
        statut: "approuvee",
      }),
    );
    expect(callbacks.onAddPaiement).not.toHaveBeenCalled();

    const recap = within(screen.getByRole("region", { name: "Résumé de la paie du mois" }));
    expect(recap.getByText(montantAffiche(150_000))).toBeTruthy();
    expect(recap.getByText(montantAffiche(50_000))).toBeTruthy();
  });

  it("ouvre une fiche en lecture sans exposer d'action de gestion", () => {
    const callbacks = afficherGestion(false);
    expect(screen.queryByRole("button", { name: "Nouvelle fiche" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Approuver|Refuser|Verser)/ })).toBeNull();

    const region = within(screen.getByRole("region", { name: "Fiches de salaire" }));
    fireEvent.click(region.getByRole("button", { name: new RegExp(personne) }));
    const dialogue = within(screen.getByRole("dialog", { name: personne }));
    expect(dialogue.getByText("Historique du salaire")).toBeTruthy();
    expect(dialogue.queryByRole("button", { name: /^(Verser|Supprimer|Approuver)/ })).toBeNull();
    expect(dialogue.queryByRole("button", { name: "Options de gestion" })).toBeNull();
    expect(callbacks.onDeleteSalaire).not.toHaveBeenCalled();
  });

  it("garde le montant et l'imputation du versement ouvert depuis la fiche", async () => {
    const callbacks = afficherGestion();
    const liste = within(screen.getByRole("region", { name: "Fiches de salaire" }));
    fireEvent.click(liste.getByRole("button", { name: new RegExp(personne) }));
    const fiche = within(screen.getByRole("dialog", { name: personne }));
    fireEvent.click(fiche.getByRole("button", { name: "Verser" }));
    const versement = within(screen.getByRole("dialog", { name: `Verser à ${personne}` }));
    expect((versement.getByLabelText("Montant") as HTMLInputElement).valueAsNumber).toBe(150_000);

    fireEvent.click(versement.getByRole("button", { name: "Enregistrer le versement" }));
    await waitFor(() =>
      expect(callbacks.onAddPaiement).toHaveBeenCalledWith({
        employe: personne,
        type: "solde",
        montant: 150_000,
        periode: mois,
        user_id: "personne-fictive",
        depuis_la_caisse_du_vendeur: false,
        statut: "versee",
      }),
    );
  });

  it("garde la décision visible sans poubelle et révèle seulement les suppressions demandées", async () => {
    const callbacks = afficherGestion(true, fiches, [
      mouvement({ statut: "en_attente", motif: "Transport", verse_le: null }),
    ]);
    fireEvent.click(
      within(screen.getByRole("region", { name: "Fiches de salaire" })).getByRole("button", {
        name: new RegExp(personne),
      }),
    );
    const dialogue = within(screen.getByRole("dialog", { name: personne }));
    expect(dialogue.getByRole("region", { name: "Résumé de cette fiche de salaire" })).toBeTruthy();
    expect(dialogue.getByRole("button", { name: "Approuver la demande AV-FICTIF-1" })).toBeTruthy();
    expect(dialogue.getByRole("button", { name: "Refuser la demande AV-FICTIF-1" })).toBeTruthy();
    expect(dialogue.queryByRole("button", { name: /^Supprimer/ })).toBeNull();
    const options = dialogue.getByRole("button", { name: "Options de gestion" });
    expect(options.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(options);
    expect(options.getAttribute("aria-expanded")).toBe("true");
    expect(dialogue.getAllByRole("button", { name: /^Supprimer la période/ })).toHaveLength(2);
    fireEvent.click(dialogue.getByRole("button", { name: "Supprimer AV-FICTIF-1" }));
    const confirmation = within(screen.getByRole("dialog", { name: "Confirmation" }));
    expect(confirmation.getByText(/AV-FICTIF-1/)).toBeTruthy();
    expect(callbacks.onDeletePaiement).not.toHaveBeenCalled();
    fireEvent.click(confirmation.getByRole("button", { name: "Supprimer" }));
    await waitFor(() =>
      expect(callbacks.onDeletePaiement).toHaveBeenCalledExactlyOnceWith("avance-demo"),
    );
    expect(callbacks.onDeleteSalaire).not.toHaveBeenCalled();
    expect(callbacks.onAddPaiement).not.toHaveBeenCalled();
  });

  it("conserve l'action de création et l'état vide du mois", () => {
    afficherGestion(true, [], []);
    expect(screen.getByText(`Aucune fiche pour ${libelleMois(mois)}.`)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Demandes en attente" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Nouvelle fiche" }));
    expect(screen.getByRole("dialog", { name: "Nouvelle fiche de salaire" })).toBeTruthy();
  });
});

function afficherPersonnel(compact = false) {
  const onDemander = vi.fn().mockResolvedValue({ error: null });
  const onAnnuler = vi.fn().mockResolvedValue({ error: null });
  render(
    <MaPaieView
      salaires={fiches}
      paiements={[mouvement()]}
      locale="FR"
      compact={compact}
      onDemander={onDemander}
      onAnnuler={onAnnuler}
    />,
  );
  return { onDemander, onAnnuler };
}

describe("Ma paie, sans action de gestion", () => {
  it("affiche le mois consulté et envoie une demande sur ce même mois", async () => {
    const { onDemander } = afficherPersonnel();
    const historique = within(screen.getByRole("region", { name: "Historique de ma paie" }));
    const choix = historique.getByRole("button", { name: new RegExp(libelleMois(precedent)) });
    fireEvent.click(choix);
    expect(choix.getAttribute("aria-pressed")).toBe("true");
    const recap = within(screen.getByRole("region", { name: "Résumé de ma paie du mois" }));
    expect(recap.getByText(libelleMois(precedent))).toBeTruthy();
    expect(recap.queryByText(montantAffiche(150_000))).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Verser|Approuver|Nouvelle fiche)/ })).toBeNull();
    fireEvent.click(recap.getByRole("button", { name: "Demander une avance" }));

    const dialogue = within(screen.getByRole("dialog", { name: "Demander une avance" }));
    fireEvent.change(dialogue.getByLabelText("Montant demandé"), { target: { value: "10000" } });
    fireEvent.change(dialogue.getByLabelText("Motif"), { target: { value: "Trajet" } });
    fireEvent.click(dialogue.getByRole("button", { name: "Envoyer la demande" }));
    await waitFor(() =>
      expect(onDemander).toHaveBeenCalledWith({
        employe: personne,
        montant: 10_000,
        motif: "Trajet",
        periode: precedent,
      }),
    );
  });

  it("laisse le bloc inséré chez le livreur sans en-tête ou historique", () => {
    afficherPersonnel(true);
    expect(screen.queryByRole("heading", { name: "Ma paie" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Historique de ma paie" })).toBeNull();
    expect(screen.getByText(`Reste à percevoir — ${libelleMois(mois)}`)).toBeTruthy();
  });
});
