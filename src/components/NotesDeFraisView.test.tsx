import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NotesDeFraisView } from "./NotesDeFraisView";
import type { NoteDeFrais } from "../hooks/useNotesDeFrais";
import type { Devise, DeviseBoutique } from "../lib/devises";

const note = (surcharge: Partial<NoteDeFrais>): NoteDeFrais => ({
  id: "n1",
  store_id: "s",
  created_by: "moi",
  numero: "NDF001",
  date: "2026-09-20",
  beneficiaire: "Lanto",
  membre_id: null,
  personne_id: null,
  category_id: null,
  motif: "Taxi",
  montant: 10000,
  devise: "MGA",
  taux: 1,
  montant_converti: 10000,
  justificatif: null,
  statut: "a_valider",
  decision_par: null,
  decision_le: null,
  motif_refus: null,
  depense_id: null,
  rembourse_le: null,
  created_at: "2026-09-20T10:00:00Z",
  updated_at: "2026-09-20T10:00:00Z",
  ...surcharge,
});

const catalogue = [
  { id: "d1", code: "MGA", nom: "Ariary", symbole: "Ar", decimales: 0, store_id: null },
  { id: "d2", code: "EUR", nom: "Euro", symbole: "€", decimales: 2, store_id: null },
] as Devise[];
const devises = [
  { id: "b1", code: "MGA", principale: true, actif: true, taux: 1 },
  { id: "b2", code: "EUR", principale: false, actif: true, taux: 5000 },
] as DeviseBoutique[];

const actions = () => ({
  onCreer: vi.fn(async () => ({ error: null })),
  onModifier: vi.fn(async () => ({ error: null })),
  onSupprimer: vi.fn(async () => ({ error: null })),
  onDecider: vi.fn(async () => ({ error: null })),
  onRembourser: vi.fn(async () => ({ error: null })),
});

const afficher = (notes: NoteDeFrais[], peutGerer: boolean, a = actions()) => {
  render(
    <NotesDeFraisView
      notes={notes}
      peutGerer={peutGerer}
      moiId="moi"
      monNom="Moi"
      locale="FR"
      catalogue={catalogue}
      devises={devises}
      principale="MGA"
      postes={[{ id: "poste-transport", nom: "Transport" }]}
      personnes={[]}
      {...a}
    />,
  );
  return a;
};

describe("notes de frais", () => {
  afterEach(cleanup);

  it("liste les notes avec leur statut et le montant d'origine en devise étrangère", () => {
    afficher(
      [
        note({}),
        note({
          id: "n2",
          numero: "NDF002",
          devise: "EUR",
          montant: 10,
          taux: 5000,
          montant_converti: 50000,
          motif: "Hôtel",
        }),
      ],
      false,
    );
    expect(screen.getByText("Taxi")).toBeTruthy();
    expect(screen.getByText(/10,00.€/)).toBeTruthy();
    expect(screen.getAllByText("À valider").length).toBeGreaterThan(0);
  });

  it("un responsable rembourse une note validée", async () => {
    const a = afficher([note({ statut: "validee" })], true);
    fireEvent.click(screen.getByText("Taxi"));
    const dialogue = await screen.findByRole("dialog");
    fireEvent.click(within(dialogue).getByRole("button", { name: /Rembourser/ }));
    await waitFor(() => expect(a.onRembourser).toHaveBeenCalledWith("n1", expect.any(String)));
  });

  it("sans droit de gestion, pas de bouton Valider", async () => {
    afficher([note({})], false);
    fireEvent.click(screen.getByText("Taxi"));
    const dialogue = await screen.findByRole("dialog");
    expect(within(dialogue).queryByRole("button", { name: /Valider/ })).toBeNull();
    expect(within(dialogue).getByRole("button", { name: /Modifier/ })).toBeTruthy();
  });

  it("laisse Valider et Modifier visibles et réserve Supprimer aux options", async () => {
    const a = afficher([note({})], true);
    fireEvent.click(screen.getByText("Taxi"));
    const dialogue = within(screen.getByRole("dialog", { name: "Taxi" }));
    expect(dialogue.getByText("Montant de la note")).toBeTruthy();
    expect(dialogue.getByRole("button", { name: "Valider" })).toBeTruthy();
    expect(dialogue.getByRole("button", { name: "Modifier" })).toBeTruthy();
    expect(dialogue.queryByRole("button", { name: "Supprimer" })).toBeNull();
    fireEvent.click(dialogue.getByRole("button", { name: "Plus" }));
    fireEvent.click(dialogue.getByRole("button", { name: "Supprimer" }));
    expect(a.onSupprimer).not.toHaveBeenCalled();
    const confirmation = within(screen.getByRole("dialog", { name: "Confirmation" }));
    fireEvent.click(confirmation.getByRole("button", { name: "Supprimer" }));
    await waitFor(() => expect(a.onSupprimer).toHaveBeenCalledExactlyOnceWith("n1"));
  });

  it("ne propose pas de supprimer une note déjà remboursée", () => {
    afficher([note({ statut: "remboursee" })], true);
    fireEvent.click(screen.getByText("Taxi"));
    const dialogue = within(screen.getByRole("dialog", { name: "Taxi" }));
    expect(dialogue.queryByRole("button", { name: "Plus" })).toBeNull();
    expect(dialogue.queryByRole("button", { name: "Supprimer" })).toBeNull();
  });

  it("le filtre ne garde que le statut choisi", () => {
    afficher([note({}), note({ id: "n2", motif: "Repas", statut: "refusee" })], true);
    fireEvent.change(screen.getByRole("combobox", { name: "Statut" }), {
      target: { value: "refusee" },
    });
    expect(screen.queryByText("Taxi")).toBeNull();
    expect(screen.getByText("Repas")).toBeTruthy();
  });

  it("combine recherche et statut sans modifier les montants du résumé", () => {
    const a = afficher(
      [
        note({}),
        note({ id: "n2", numero: "NDF002", motif: "Hôtel", statut: "validee" }),
        note({
          id: "n3",
          numero: "NDF003",
          motif: "Colis",
          category_id: "poste-transport",
          statut: "validee",
        }),
      ],
      true,
    );
    const vue = screen.getByRole("region", { name: "Suivi des remboursements" });
    const resume = vue.textContent;
    const recherche = screen.getByRole("searchbox", { name: "Rechercher" });
    const statut = screen.getByRole("combobox", { name: "Statut" });

    fireEvent.change(recherche, { target: { value: "HOTEL" } });
    expect(screen.getByText("Hôtel")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("1 note affichée");
    fireEvent.change(statut, { target: { value: "a_valider" } });
    expect(screen.queryByText("Hôtel")).toBeNull();
    expect(screen.getByText("Aucune note ne correspond à ces filtres.")).toBeTruthy();
    expect(vue.textContent).toBe(resume);

    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser les filtres" }));
    expect((recherche as HTMLInputElement).value).toBe("");
    expect((statut as HTMLSelectElement).value).toBe("toutes");
    expect(document.activeElement).toBe(recherche);
    expect(screen.getByRole("status").textContent).toContain("3 notes affichées");

    fireEvent.change(recherche, { target: { value: "transport" } });
    expect(screen.getByText("Colis")).toBeTruthy();
    expect(screen.queryByText("Taxi")).toBeNull();
    fireEvent.change(recherche, { target: { value: "ndf002" } });
    expect(screen.getByText("Hôtel")).toBeTruthy();
    expect(screen.queryByText("Colis")).toBeNull();
    expect(a.onCreer).not.toHaveBeenCalled();
    expect(a.onModifier).not.toHaveBeenCalled();
    expect(a.onRembourser).not.toHaveBeenCalled();
  });

  it("garde une action de création claire et transmet les mêmes champs", async () => {
    const a = afficher([], false);
    expect(screen.getByText("Aucune note de frais pour le moment.")).toBeTruthy();
    const bouton = screen.getByRole("button", { name: "Nouvelle note" });
    fireEvent.click(bouton);
    const dialogue = await screen.findByRole("dialog", { name: "Nouvelle note de frais" });
    expect(within(dialogue).getByRole("group", { name: "Dépense avancée" })).toBeTruthy();
    expect(
      within(dialogue).getByRole("group", { name: "Classement et justificatif" }),
    ).toBeTruthy();
    fireEvent.change(within(dialogue).getByLabelText(/Motif/), {
      target: { value: "  Taxi démo  " },
    });
    fireEvent.change(within(dialogue).getByLabelText(/Montant payé/), {
      target: { value: "15000" },
    });
    fireEvent.change(within(dialogue).getByLabelText("Justificatif"), {
      target: { value: "  TICKET-TEST  " },
    });
    fireEvent.submit(dialogue.querySelector("form")!);
    await waitFor(() =>
      expect(a.onCreer).toHaveBeenCalledWith({
        date: expect.any(String),
        beneficiaire: "Moi",
        membre_id: null,
        personne_id: null,
        motif: "Taxi démo",
        category_id: null,
        montant: 15000,
        devise: "MGA",
        justificatif: "TICKET-TEST",
      }),
    );
  });
});
