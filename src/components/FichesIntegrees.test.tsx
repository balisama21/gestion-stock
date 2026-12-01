import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ClientsView } from "./ClientsView";
import { FournisseursView } from "./FournisseursView";
import { CommandesView } from "./CommandesView";
vi.mock("./shared/ChoixAvatar", () => ({ AvatarModifiable: () => null }));
afterEach(cleanup);
const ok = vi.fn(async () => ({ error: null }));
const client = {
  id: "c1",
  nom: "Client test",
  statut: "actif",
  created_at: "2026-11-01",
  telephone: "0341234567",
} as React.ComponentProps<typeof ClientsView>["clients"][number];
const fournisseur = {
  id: "f1",
  nom: "Fournisseur test",
  statut: "actif",
  created_at: "2026-11-01",
  delai_livraison_jours: null,
} as React.ComponentProps<typeof FournisseursView>["suppliers"][number];
it("la suppression client reste confirmée et la fermeture conserve la liste", () => {
  const supprimer = vi.fn();
  render(
    <ClientsView
      clients={[client]}
      orders={[]}
      sales={[]}
      payments={[]}
      champsPersonnalises={[]}
      onAddClient={vi.fn()}
      onUpdateClient={ok}
      onDeleteClient={supprimer}
    />,
  );
  fireEvent.click(screen.getByText("Client test"));
  const fiche = within(screen.getByRole("article", { name: "Fiche de Client test" }));
  expect(fiche.getByRole("link", { name: "0341234567" }).getAttribute("href")).toBe(
    "tel:0341234567",
  );
  expect(fiche.queryByRole("button", { name: "Supprimer Client test" })).toBeNull();
  fireEvent.click(fiche.getByText("Plus"));
  fireEvent.click(fiche.getByRole("button", { name: "Supprimer Client test" }));
  expect(fiche.getByText("Oui, supprimer")).toBeTruthy();
  fireEvent.click(fiche.getByText("Annuler"));
  expect(supprimer).not.toHaveBeenCalled();
  fireEvent.click(fiche.getByRole("button", { name: "Fermer la fiche" }));
  expect(screen.queryByRole("article")).toBeNull();
  expect(screen.getByText("Client test")).toBeTruthy();
});
it("la fiche fournisseur respecte les droits de lecture seule", () => {
  render(
    <FournisseursView
      suppliers={[fournisseur]}
      purchases={[]}
      products={[]}
      champsPersonnalises={[]}
      onAddSupplier={vi.fn()}
      onUpdateSupplier={ok}
      onDeleteSupplier={ok}
      onAddSupplierPayment={ok}
      peutModifier={false}
      peutSupprimer={false}
    />,
  );
  fireEvent.click(screen.getByText("Fournisseur test"));
  const fiche = within(screen.getByRole("article", { name: "Fiche de Fournisseur test" }));
  expect(fiche.queryByRole("button", { name: /Modifier|Supprimer|Plus/ })).toBeNull();
  expect(fiche.getByRole("button", { name: "Fermer la fiche" })).toBeTruthy();
});
const commande = {
  id: "o1",
  numero: "CMD001",
  date_livraison: null,
  idempotency_key: null,
  note: null,
  owner_id: "owner-test",
  store_id: "store-test",
  updated_at: "2026-11-01",
  created_at: "2026-11-01",
  statut_commande: "en_cours",
  statut_paiement: "partiel",
  montant_total: 1000,
  montant_paye: 300,
  reste_a_payer: 700,
  montant_rembourse: 0,
  client_id: "c1",
  client,
  items: [],
} as React.ComponentProps<typeof CommandesView>["orders"][number];
it("la commande garde ses montants et ouvre le formulaire de règlement", () => {
  render(
    <CommandesView
      orders={[commande]}
      clients={[client]}
      products={[]}
      isOwner={false}
      onAddOrder={vi.fn()}
      onUpdateOrder={ok}
      onAddPayment={ok}
      onRefundOrder={ok}
    />,
  );
  fireEvent.click(screen.getByText("CMD001"));
  const fiche = within(screen.getByRole("region", { name: "Détail de la commande CMD001" }));
  expect(fiche.getByText("Total de la commande")).toBeTruthy();
  expect(fiche.getByText("Déjà payé")).toBeTruthy();
  expect(fiche.getByText("Reste à payer")).toBeTruthy();
  expect(fiche.getByRole("img").getAttribute("aria-label")).toMatch(/300.*1.*000/);
  expect(fiche.queryByText("Annuler")).toBeNull();
  fireEvent.click(fiche.getByText("Enregistrer paiement"));
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(ok).not.toHaveBeenCalled();
});
