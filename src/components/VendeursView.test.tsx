import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { VendeursView } from "./VendeursView";
import type { Expense, Seller } from "../types";

vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: null }) }));
vi.mock("../hooks/useWorkspace", () => ({
  useWorkspace: () => ({ activeStore: { id: "s1", name: "Boutique", owner_id: "u1" } }),
}));
vi.mock("../hooks/useMarque", () => ({ useMarque: () => ({ nom: "Tantana" }) }));
vi.mock("../lib/supabase", () => ({ supabase: {} }));

/**
 * LA PAGE VENDEURS
 *
 * Seul, le responsable n'y est pas présenté comme un vendeur : pas de
 * solde « en poche », un état vide qui dit quoi faire. Avec une équipe,
 * le solde est celui de l'équipe, chacun porte son rôle, et le
 * responsable vient à part, sans poche ni bouton « retirer ».
 */
afterEach(cleanup);

const vendeur = (p: Partial<Seller>): Seller => ({
  id: p.nom ?? "x",
  nom: "x",
  statut: "Actif",
  totalVentesMontant: 0,
  totalVentesNombre: 0,
  totalDepenses: 0,
  totalRemis: 0,
  totalAvancesSurCaisse: 0,
  soldeNetEnPoche: 0,
  ...p,
});

const MAMY = vendeur({
  id: "u1",
  nom: "Mamy Balsama",
  nature: "responsable",
  totalVentesMontant: 28_800,
  totalVentesNombre: 2,
  soldeNetEnPoche: 27_800,
});
const HANTA = vendeur({
  id: "m1",
  nom: "Hanta",
  nature: "membre",
  role: "vendeur",
  totalVentesMontant: 15_000,
  totalVentesNombre: 3,
  totalDepenses: 2_000,
  soldeNetEnPoche: 13_000,
});
const LANTO = vendeur({
  id: "V3",
  nom: "Lanto",
  nature: "sans_compte",
  totalVentesMontant: 5_000,
  totalVentesNombre: 1,
  soldeNetEnPoche: 5_000,
});

function afficher(sellers: Seller[], onVoirVentes = vi.fn(), avecJournal = false) {
  const onDeleteExpense = vi.fn();
  const onEditExpense = vi.fn();
  const expense: Expense = {
    id: "dep-fictive",
    numero: "DEP-TEST",
    date: "2026-12-05",
    vendeur: HANTA.nom,
    type: "Autre dépense",
    montant: 2000,
    note: "Papier pour les reçus",
    impactTresorerieGlobale: 2000,
  };
  const onDeleteSeller = vi.fn();
  render(
    <VendeursView
      sellers={sellers}
      sales={[]}
      expenses={avecJournal ? [expense] : []}
      products={[]}
      locale="FR"
      onAddSeller={vi.fn()}
      onDeleteSeller={onDeleteSeller}
      onVoirVentes={onVoirVentes}
      onDeleteExpense={avecJournal ? onDeleteExpense : undefined}
      onEditExpense={avecJournal ? onEditExpense : undefined}
    />,
  );
  return { onVoirVentes, onDeleteSeller, onDeleteExpense, onEditExpense };
}

const texte = () => document.body.textContent ?? "";

describe("seul dans sa boutique", () => {
  it("ne présente pas le responsable comme un vendeur", () => {
    afficher([MAMY]);
    expect(screen.getByText(/Vous vendez seul/)).toBeTruthy();
    expect(texte()).not.toContain("en poche —");
    expect(texte()).not.toMatch(/27\s800/);
    expect(screen.queryByRole("button", { name: /Retirer/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Relevé/ })).toBeNull();
  });

  it("propose d'inviter un vendeur et d'ouvrir ses propres ventes", () => {
    const { onVoirVentes } = afficher([MAMY]);
    fireEvent.click(screen.getByRole("button", { name: /Voir mes ventes \(2\)/ }));
    expect(onVoirVentes).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Inviter un vendeur/ }));
    expect(screen.getByRole("dialog", { name: /Inviter un vendeur/ })).toBeTruthy();
  });
});

describe("avec une équipe", () => {
  it("le solde en poche est celui de l'équipe, sans le responsable", () => {
    afficher([MAMY, HANTA, LANTO]);
    expect(screen.getByText(/Argent détenu par l'équipe/)).toBeTruthy();
    // 13 000 + 5 000, et non 45 800 avec la caisse du responsable.
    expect(texte()).toMatch(/18\s000/);
    expect(texte()).not.toMatch(/45\s800/);
    expect(texte()).toContain("2 collaborateurs");
  });

  it("identifie les trois rôles sans poubelle dans la liste", () => {
    afficher([MAMY, HANTA, LANTO]);
    expect(screen.getByText("Vendeur")).toBeTruthy();
    expect(screen.getByText("Sans compte")).toBeTruthy();
    expect(screen.getByText("Responsable")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Retirer / })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir la fiche de Lanto" }));
    expect(
      within(screen.getByRole("dialog", { name: "Lanto" })).queryByRole("button", { name: "Plus" }),
    ).toBeNull();
  });

  it("ne retire un membre filtré qu’après l’ouverture de sa fiche, des options et la confirmation", async () => {
    const { onDeleteSeller } = afficher([MAMY, HANTA, LANTO]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "hanta" } });
    expect(screen.queryByRole("button", { name: "Retirer Hanta de l'équipe" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir la fiche de Hanta" }));
    const fiche = within(screen.getByRole("dialog", { name: "Hanta" }));
    expect(fiche.getByText("Solde en poche")).toBeTruthy();
    expect(fiche.getByRole("button", { name: "Relevé" })).toBeTruthy();
    expect(fiche.queryByRole("button", { name: "Retirer Hanta de l'équipe" })).toBeNull();

    const demanderRetrait = () => {
      fireEvent.click(fiche.getByRole("button", { name: "Plus" }));
      fireEvent.click(fiche.getByRole("button", { name: "Retirer Hanta de l'équipe" }));
      return within(screen.getByRole("dialog", { name: "Retirer de l'équipe" }));
    };
    let confirmation = demanderRetrait();
    expect(confirmation.getByText(/restent enregistrées/)).toBeTruthy();
    fireEvent.click(confirmation.getByRole("button", { name: "Annuler" }));
    expect(onDeleteSeller).not.toHaveBeenCalled();

    confirmation = demanderRetrait();
    fireEvent.click(confirmation.getByRole("button", { name: "Retirer" }));
    await waitFor(() => expect(onDeleteSeller).toHaveBeenCalledExactlyOnceWith(HANTA.id));
  });

  it("laisse Modifier accessible et masque la suppression dans le détail d’une dépense", () => {
    const { onDeleteExpense, onEditExpense } = afficher([MAMY, HANTA], vi.fn(), true);
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir la fiche de Hanta" }));
    const fiche = within(screen.getByRole("dialog", { name: "Hanta" }));
    fireEvent.change(fiche.getByRole("searchbox"), { target: { value: "dep-test" } });
    fireEvent.click(fiche.getByRole("button", { name: /Papier pour les reçus/ }));
    const detail = within(screen.getByRole("dialog", { name: "Autre dépense" }));
    expect(detail.queryByRole("button", { name: "Supprimer" })).toBeNull();
    fireEvent.click(detail.getByRole("button", { name: "Modifier" }));
    expect(onEditExpense).toHaveBeenCalledWith(expect.objectContaining({ id: "dep-fictive" }));
    fireEvent.click(detail.getByRole("button", { name: "Plus" }));
    expect(detail.getByRole("button", { name: "Supprimer" })).toBeTruthy();
    expect(onDeleteExpense).not.toHaveBeenCalled();
  });

  it("filtre l’annuaire sans accents, sans modifier le bilan de l’équipe", () => {
    afficher([MAMY, HANTA, LANTO]);
    const recherche = screen.getByRole("searchbox", { name: "Rechercher une personne" });
    const apercu = screen.getByRole("region", { name: "Vue d’ensemble" });

    fireEvent.change(recherche, { target: { value: "  hÂnta " } });

    expect(screen.getByRole("status").textContent).toBe("1 personne affichée");
    expect(screen.getByRole("button", { name: /Ouvrir la fiche de Hanta/ })).toBeTruthy();
    expect(screen.queryByText("Lanto")).toBeNull();
    expect(screen.queryByText("Mamy Balsama")).toBeNull();
    expect(within(apercu).getByText(/18\s000/)).toBeTruthy();
    expect(within(apercu).getByText("2 collaborateurs")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Relevé & bilan" }));
    const releve = screen.getByRole("dialog", { name: "Relevé & bilan d'activité" });
    expect(within(releve).getByRole("option", { name: "Lanto" })).toBeTruthy();
    expect(within(releve).getByRole("option", { name: "Mamy Balsama" })).toBeTruthy();
  });

  it("annonce un résultat vide et rend le focus après la réinitialisation", () => {
    afficher([MAMY, HANTA, LANTO]);
    const recherche = screen.getByRole("searchbox", { name: "Rechercher une personne" });
    fireEvent.change(recherche, { target: { value: "autre nom" } });

    expect(screen.getByText("Aucun nom ne correspond à la recherche.")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("0 personnes affichées");
    expect(screen.queryByRole("button", { name: /^Retirer / })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Effacer la recherche" }));
    expect((recherche as HTMLInputElement).value).toBe("");
    expect(document.activeElement).toBe(recherche);
    expect(screen.getByRole("status").textContent).toBe("3 personnes affichées");
    expect(screen.queryByText("Aucun nom ne correspond à la recherche.")).toBeNull();

    // Le responsable reste trouvable sans devenir un vendeur de l'équipe.
    fireEvent.change(recherche, { target: { value: "balsama" } });
    fireEvent.click(screen.getByRole("button", { name: /Ouvrir la fiche de Mamy Balsama/ }));
    const fiche = screen.getByRole("dialog", { name: /Mamy Balsama/ });
    expect(within(fiche).getByText(/rien à rendre/)).toBeTruthy();
    expect(within(fiche).queryByRole("button", { name: "Remise" })).toBeNull();
  });

  it("la fiche du responsable ne parle ni de poche ni de remise", () => {
    afficher([MAMY, HANTA]);
    fireEvent.click(screen.getByText("Mamy Balsama"));
    const fiche = screen.getByRole("dialog", { name: /Mamy Balsama/ });
    expect(within(fiche).queryByText("Solde en poche")).toBeNull();
    expect(within(fiche).queryByText("Rendu à la caisse")).toBeNull();
    expect(within(fiche).getByText(/rien à rendre/)).toBeTruthy();
  });
});
