import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PaiementsARecevoirView } from "./PaiementsARecevoirView";
import { DevisView } from "./DevisView";
import { formatCurrency } from "../utils/formulas";
import type { Sale } from "../types";
import type { Devis } from "../lib/devis";

afterEach(cleanup);

const vente = {
  id: "v1",
  designation: "Papier kraft",
  date: "2026-11-29",
  totalVente: 68000,
  montantPaye: 20000,
  soldeDu: 48000,
  clientCredit: "Atelier Orme",
} as Sale;
type Order = React.ComponentProps<typeof PaiementsARecevoirView>["orders"][number];
const commande = {
  id: "o1",
  numero: "CMD-001",
  created_at: "2026-11-30",
  statut_commande: "en_cours",
  montant_total: 90000,
  montant_paye: 30000,
  reste_a_payer: 60000,
} as Order;

function paiements() {
  const onAddPaymentToSale = vi.fn().mockResolvedValue({ error: null });
  const onAddPaymentToOrder = vi.fn().mockResolvedValue({ error: null });
  render(
    <PaiementsARecevoirView
      sales={[vente]}
      orders={[commande, { ...commande, id: "o2", numero: "CMD-002", statut_commande: "annule" }]}
      payments={[]}
      products={[]}
      onAddPaymentToSale={onAddPaymentToSale}
      onAddPaymentToOrder={onAddPaymentToOrder}
    />,
  );
  return { onAddPaymentToSale, onAddPaymentToOrder };
}
const montant = (n: number) => formatCurrency(n).replace(/\s/g, " ");

function indicateurs() {
  return within(screen.getByRole("list", { name: "Repères de la page" }));
}

describe("Parcours des paiements à recevoir", () => {
  it("reproduit le total visible hors commandes annulées et garde la cohérence des filtres", () => {
    paiements();
    expect(indicateurs().getByText(montant(108000))).toBeTruthy();
    expect(screen.queryByText("CMD-002")).toBeNull();
    fireEvent.change(screen.getByLabelText("Origine"), { target: { value: "commande" } });
    expect(indicateurs().queryByText(montant(108000))).toBeNull();
    expect(indicateurs().getAllByText(montant(60000))).toHaveLength(2);
    expect(screen.queryByText("Papier kraft")).toBeNull();
    expect(screen.getByText("1 résultat")).toBeTruthy();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "introuvable" } });
    expect(screen.getByText("Aucune créance ne correspond à ces filtres.")).toBeTruthy();
    expect(screen.queryByText("Aucun paiement en attente. Tout est à jour.")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
    expect(screen.getByText("2 résultats")).toBeTruthy();
    expect(indicateurs().getByText(montant(108000))).toBeTruthy();
  });

  it("transmet le paiement de la ligne sélectionnée via le callback d'origine", async () => {
    const { onAddPaymentToSale, onAddPaymentToOrder } = paiements();
    fireEvent.change(screen.getByLabelText("Origine"), { target: { value: "commande" } });
    fireEvent.click(screen.getByRole("button", { name: "Recevoir" }));
    const modal = within(screen.getByRole("dialog"));
    fireEvent.change(modal.getByRole("spinbutton"), { target: { value: "12000" } });
    fireEvent.click(modal.getByRole("button", { name: "Confirmer le paiement" }));
    await waitFor(() =>
      expect(onAddPaymentToOrder).toHaveBeenCalledWith("o1", {
        montant: 12000,
        methode: "especes",
        reference: null,
        note: null,
      }),
    );
    expect(onAddPaymentToSale).not.toHaveBeenCalled();
  });
});

describe("Parcours des devis", () => {
  it("garde les repères globaux et la recherche combinée aux types et statuts", () => {
    const devis = {
      id: "d1",
      numero: "DEV-001",
      client_nom: "Atelier Orme",
      date: "2026-11-29",
      total: 45000,
      type: "devis",
      statut: "envoye",
      valide_jusqu_au: null,
    } as Devis;
    render(
      <DevisView
        quotes={[
          devis,
          {
            ...devis,
            id: "d2",
            client_nom: "Studio Tilleul",
            numero: "PRO-001",
            type: "proforma",
            statut: "accepte",
            total: 89000,
          },
          {
            ...devis,
            id: "d3",
            client_nom: "Atelier Pin",
            numero: "DEV-003",
            valide_jusqu_au: "2020-12-31",
          },
        ]}
        quoteItems={[]}
        clients={[]}
        products={[]}
        onAddQuote={vi.fn()}
        onUpdateQuote={vi.fn()}
        onSetStatus={vi.fn()}
        onDeleteQuote={vi.fn()}
      />,
    );
    expect(indicateurs().getByText("Montant en cours")).toBeTruthy();
    expect(indicateurs().getByText(montant(45000))).toBeTruthy();
    expect(screen.getByText("3 résultats")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Pièce"), { target: { value: "proforma" } });
    expect(screen.getByText("Studio Tilleul")).toBeTruthy();
    expect(screen.queryByText("Atelier Orme")).toBeNull();
    expect(indicateurs().getByText(montant(45000))).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Statut"), { target: { value: "expire" } });
    expect(screen.getByText("0 résultats")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "DEV-003" } });
    expect(screen.getByText("Atelier Pin")).toBeTruthy();
    expect(screen.getByText("1 résultat")).toBeTruthy();
  });
});
