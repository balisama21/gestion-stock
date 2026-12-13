import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HistoriqueView } from "./HistoriqueView";
import type { Expense, Product, Sale } from "../types";
import type { Database } from "../lib/database.types";

type Note = Database["public"]["Tables"]["notes_de_frais"]["Row"];

const depense = (id: string, date: string, montant: number) =>
  ({
    id,
    numero: id,
    date,
    type: "Loyer",
    note: null,
    vendeur: "Moi",
    montant,
  }) as unknown as Expense;

const noteEnAttente = {
  id: "n1",
  numero: "NDF001",
  date: "2026-09-10",
  beneficiaire: "Lanto",
  motif: "Taxi",
  montant_converti: 7000,
  statut: "a_valider",
  depense_id: null,
} as unknown as Note;

const afficher = () =>
  render(
    <HistoriqueView
      purchases={[]}
      sales={[]}
      expenses={[depense("DEP1", "2026-09-05", 20000), depense("DEP2", "2025-01-05", 3000)]}
      notesDeFrais={[noteEnAttente]}
      locale="FR"
      products={[]}
    />,
  );

describe("journal de compte", () => {
  afterEach(cleanup);

  it("une note non remboursée est affichée hors solde", () => {
    afficher();
    expect(screen.getByText("Taxi")).toBeTruthy();
    expect(screen.getByText("Note de frais à valider")).toBeTruthy();
    expect(screen.getByText(/hors solde/)).toBeTruthy();
    expect(screen.getByText("Notes à rembourser")).toBeTruthy();
  });

  it("présente le mouvement une seule fois et ouvre la bonne fiche depuis le détail", async () => {
    const ouvrir = vi.fn();
    const jour = "2026-09-10";
    render(
      <HistoriqueView
        purchases={[]}
        sales={[{ id: "s1", numero: "V034", designation: "Stylo bleu", date: jour,
          quantite: 3, productId: "p1", prixVenteUnit: 2200, montantPaye: 6500, vendeur: "Aina" } as Sale]}
        expenses={[depense("DEP1", jour, 6000)]}
        notesDeFrais={[noteEnAttente]}
        locale="FR"
        products={[{ id: "p1", unite: "pièce" } as Product]}
        onOuvrir={ouvrir}
      />,
    );
    expect(screen.queryByText("10/09/2026")).toBeNull();
    expect(screen.queryByText("Solde du jour")).toBeNull();
    expect(screen.getByText(/Vente · 3 pièces/)).toBeTruthy();
    const ligne = screen.getByText("Stylo bleu").closest("details")!;
    expect(ligne.open).toBe(false);
    fireEvent.click(screen.getByText("Stylo bleu"));
    expect(ligne.open).toBe(true);
    expect((await screen.findByText("Solde du jour")).parentElement?.textContent).toContain("+500 Ar");
    expect(screen.getByText("Entrées 6 500 Ar")).toBeTruthy();
    expect(screen.getByText("Sorties 6 000 Ar")).toBeTruthy();
    expect(screen.getByText("V034")).toBeTruthy();
    expect(screen.getByText("Vendeur · Aina")).toBeTruthy();
    expect(screen.getByText("Prix unitaire · 2 200 Ar")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Vente", hidden: true }));
    expect(screen.getByText("Solde du jour filtré").parentElement?.textContent).toMatch(/\+6\s500 Ar/);
    expect(ouvrir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Voir la vente" }));
    expect(ouvrir).toHaveBeenCalledWith("ventes", "s1");
  });

  it("replie le détail à la sortie de l’écran et déconnecte l’observateur", async () => {
    let notifier!: IntersectionObserverCallback;
    const disconnect = vi.fn();
    const observe = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: IntersectionObserverCallback) { notifier = callback; }
      observe = observe;
      disconnect = disconnect;
    });
    try {
      afficher();
      const ligne = screen.getByText("Taxi").closest("details")!;
      fireEvent.click(screen.getByText("Taxi"));
      await screen.findByText("Solde du jour");
      expect(observe).toHaveBeenCalledWith(ligne);
      const visible = (isIntersecting: boolean) =>
        notifier([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
      visible(true);
      expect(ligne.open).toBe(true);
      visible(false);
      expect(ligne.open).toBe(false);
      await waitFor(() => expect(screen.queryByText("Solde du jour")).toBeNull());
      expect(disconnect).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("filtre par dates", () => {
    afficher();
    expect(screen.queryByLabelText("Du")).toBeNull();
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "personnalisee" } });
    fireEvent.change(screen.getByLabelText("Du"), { target: { value: "2026-01-01" } });
    expect(screen.queryByText(/DEP2/)).toBeNull();
    expect(screen.getByText(/DEP1/)).toBeTruthy();
  });

  it("filtre par type", () => {
    afficher();
    const depense = screen.getByRole("checkbox", { name: "Dépense", hidden: true });
    expect((depense as HTMLInputElement).checked).toBe(false);
    fireEvent.click(depense);
    expect(screen.getByText(/DEP1/)).toBeTruthy();
    expect(screen.queryByText("Notes à rembourser")).toBeNull();
    const note = screen.getByRole("checkbox", { name: "Note de frais", hidden: true });
    fireEvent.click(note);
    expect(screen.getByText(/DEP1/)).toBeTruthy();
    expect(screen.getByText("Notes à rembourser")).toBeTruthy();
    fireEvent.click(depense);
    expect(screen.queryByText(/DEP1/)).toBeNull();
    fireEvent.click(note);
    expect(screen.getByText(/DEP1/)).toBeTruthy();
  });

  it("réinitialise la période et les types ensemble", () => {
    afficher();
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "personnalisee" } });
    fireEvent.change(screen.getByLabelText("Du"), { target: { value: "2026-01-01" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Note de frais", hidden: true }));
    expect(screen.queryByText(/DEP2/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser les filtres" }));
    expect(screen.queryByLabelText("Du")).toBeNull();
    expect(screen.getByText(/DEP2/)).toBeTruthy();
  });

  it("sans moyen d'ouvrir, les lignes ne sont pas des boutons", () => {
    afficher();
    expect(screen.queryByRole("button", { name: /DEP1|: ouvrir$/ })).toBeNull();
  });
});
