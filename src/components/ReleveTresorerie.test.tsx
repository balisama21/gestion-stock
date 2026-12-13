import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { calculerTresorerie } from "../lib/tresorerie";
import { mouvementsTresorerie, type PiecesTresorerie } from "../lib/mouvementsTresorerie";
import ReleveTresorerie from "./ReleveTresorerie";
import { CarteMaJournee } from "../features/dashboard-v2/accueil/CarteMaJournee";
import { CarteAFaire } from "../features/dashboard-v2/accueil/CarteAFaire";

const pieces: PiecesTresorerie = {
  apports: [{ id: "a", date: "2026-12-01", source: "Apport personnel", montant: 20000 }],
  ventes: [
    {
      id: "v1",
      numero: "V042",
      designation: "Cahier A5",
      date: "2026-12-09",
      montantPaye: 24000,
      montantRembourse: 2000,
    },
    {
      id: "v2",
      numero: "V043",
      designation: "Stylo",
      date: "2026-12-10",
      montantPaye: 0,
      montantRembourse: 0,
    },
  ],
  commandes: [{ id: "c", numero: "CMD017", montant_paye: 15000, montant_rembourse: 1000 }],
  achats: [
    { id: "ac", numero: "A036", designation: "Papier", montantPaye: 18000, date: "2026-12-11" },
  ],
  depenses: [
    {
      id: "d",
      numero: "D012",
      type: "Autre dépense",
      montant: 5000,
      date: "2026-12-13",
      note: "Transport",
    },
  ],
  salaires: ["versee", "demandee", "refusee"].map((statut, i) => ({
    id: "s" + i,
    statut,
    numero: "S0" + i,
    employe: "Aina",
    type: "avance",
    montant: 4000,
    verse_le: "2026-12-12T10:00:00Z",
  })),
  paiements: [
    {
      id: "p",
      saleId: "v1",
      orderId: null,
      numero: "PAY024",
      createdAt: "2026-12-13T10:00:00Z",
      montant: 10000,
      methode: "Espèces",
    },
    {
      id: "p2",
      saleId: "v1",
      orderId: null,
      numero: "PAY021",
      createdAt: "2026-12-11T10:00:00Z",
      montant: 14000,
      methode: "Mobile Money",
    },
    {
      id: "p3",
      saleId: null,
      orderId: "c",
      numero: "PAY023",
      createdAt: "2026-12-12T10:00:00Z",
      montant: 15000,
      methode: "Espèces",
    },
  ],
  fournisseurs: [
    { id: "f", purchase_id: "ac", date: "2026-12-13", montant: 18000, methode: "Espèces" },
  ],
};
const capital = calculerTresorerie({ ...pieces, capitalInitial: 250700, seuilAlerte: 0 });
afterEach(cleanup);

it("retrouve exactement le solde sans doubler paiements et pièces ni intégrer les crédits impayés", () => {
  const lignes = mouvementsTresorerie(pieces);
  expect(lignes.reduce((a, m) => a + m.montant, capital.capitalInitial)).toBe(
    capital.tresorerieGlobaleActuelle,
  );
  expect(lignes.filter((m) => m.poste === "Salaire")).toHaveLength(1);
  expect(lignes.filter((m) => m.poste === "Remboursement").map((m) => m.montant)).toEqual([
    -2000, -1000,
  ]);
  expect(lignes.filter((m) => m.poste === "Vente").map((m) => m.montant)).toEqual([10000, 14000]);
  expect(lignes.find((m) => m.poste === "Achat")?.date).toBe("2026-12-13");
});
it("regroupe les paiements incomplets sur leur pièce, sans fabriquer de date", () => {
  const lignes = mouvementsTresorerie({
    ...pieces,
    paiements: pieces.paiements.slice(1),
    fournisseurs: [],
  });
  expect(lignes.find((l) => l.poste === "Vente")).toMatchObject({ montant: 24000, date: null });
  expect(lignes.find((l) => l.poste === "Achat")).toMatchObject({ montant: -18000, date: null });
  expect(lignes.reduce((a, m) => a + m.montant, capital.capitalInitial)).toBe(
    capital.tresorerieGlobaleActuelle,
  );
});
it("filtre le relevé sans changer le solde global", () => {
  render(<ReleveTresorerie capital={capital} pieces={pieces} fermer={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Sorties" }));
  expect(screen.queryByText(/PAY024/)).toBeNull();
  expect(screen.getByText("Transport")).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "salaire" } });
  expect(screen.queryByText("Transport")).toBeNull();
  expect(screen.getByText(/Aina/)).toBeTruthy();
  expect(screen.getByText(/279\s700/)).toBeTruthy();
});
it("ne montre pas la trésorerie sans montant autorisé et permet de masquer les chiffres du jour", () => {
  const ouvrir = vi.fn();
  const props = {
    jour: "2026-12-12",
    aujourdhui: "2026-12-13",
    vendu: 400,
    nbVentes: 1,
    resteDu: 0,
    montantsVisibles: true,
    onChoisirJour: vi.fn(),
    onDetailTresorerie: ouvrir,
  };
  const { rerender } = render(<CarteMaJournee {...props} />);
  expect(screen.queryByText("Trésorerie actuelle")).toBeNull();
  rerender(<CarteMaJournee {...props} tresorerie={279700} />);
  fireEvent.click(screen.getByText(/279\s700/));
  expect(ouvrir).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: /Masquer les montants/ }));
  expect(screen.queryByText(/279\s700/)).toBeNull();
  fireEvent.click(screen.getByText("Aujourd'hui"));
  expect(props.onChoisirJour).toHaveBeenCalledWith("2026-12-13");
});
it("classe les urgences et rend cliquable le libellé entier de la priorité", () => {
  const action = vi.fn();
  render(
    <CarteAFaire
      alertes={[
        {
          cle: "stock",
          ton: "attention",
          titre: "Prévoir le stock",
          action: "Commander",
          onAction: vi.fn(),
        },
        {
          cle: "clients",
          ton: "danger",
          titre: "Clients en retard",
          action: "Relancer",
          onAction: action,
        },
      ]}
    />,
  );
  expect(screen.getAllByRole("button")[0].textContent).toContain("Clients en retard");
  fireEvent.click(screen.getByText("Clients en retard"));
  expect(action).toHaveBeenCalledOnce();
});
