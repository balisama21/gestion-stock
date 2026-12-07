import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CommandesView } from "./CommandesView";
import { LivraisonsView } from "./LivraisonsView";

type Commande = ComponentProps<typeof CommandesView>["orders"][number];
type Livraison = ComponentProps<typeof LivraisonsView>["deliveries"][number];
const succes = { error: null } as const;
const commande = (numero: string, statut: Commande["statut_commande"], paye: boolean): Commande =>
  ({
    id: numero,
    numero,
    statut_commande: statut,
    statut_paiement: paye ? "paye" : "impaye",
    montant_total: 10000,
    montant_paye: paye ? 10000 : 0,
    reste_a_payer: paye ? 0 : 10000,
    montant_rembourse: 0,
    created_at: "2026-12-07",
    updated_at: "2026-12-07",
    client_id: null,
    idempotency_key: null,
    note: null,
    owner_id: "utilisateur-test",
    store_id: "boutique-test",
    date_livraison: null,
    items: [],
  }) as Commande;

const course = (numero: string, destinataire: string, statut: string, montant: number): Livraison =>
  ({
    id: numero,
    numero,
    destinataire,
    statut,
    adresse: "Adresse de démonstration",
    contenu: [],
    date_prevue: null,
    argent_remis_le: null,
    montant_a_encaisser: montant,
    montant_encaisse: statut === "livree" ? montant : 0,
    livreur_id: null,
    confie_a: "Coursier test",
  }) as unknown as Livraison;

afterEach(cleanup);

it("cumule les filtres des commandes, puis rétablit la liste sans changer les repères", () => {
  render(
    <CommandesView
      orders={[
        commande("CMD301", "en_attente", false),
        commande("CMD302", "livre", true),
        commande("CMD303", "en_attente", true),
      ]}
      clients={[]}
      products={[]}
      isOwner={false}
      onAddOrder={vi.fn()}
      onUpdateOrder={vi.fn()}
      onAddPayment={vi.fn()}
      onRefundOrder={vi.fn()}
    />,
  );

  const liste = screen.getByRole("region", { name: "Liste des commandes" });
  const reperes = screen.getByRole("list", { name: "Repères de la page" });
  fireEvent.change(screen.getByLabelText("Statut"), { target: { value: "en_attente" } });
  fireEvent.change(screen.getByLabelText("Paiement"), { target: { value: "paye" } });
  expect(within(liste).getByText("CMD303")).toBeTruthy();
  expect(within(liste).queryByText("CMD301")).toBeNull();
  expect(within(liste).queryByText("CMD302")).toBeNull();
  expect(within(reperes).getByText("3")).toBeTruthy();

  fireEvent.change(screen.getByRole("searchbox", { name: "Rechercher" }), {
    target: { value: "CMD999" },
  });
  expect(within(liste).getByText("Aucune commande trouvée.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
  expect(within(liste).getByText("CMD301")).toBeTruthy();
  expect(within(liste).getByText("CMD302")).toBeTruthy();
});

it("les livraisons ouvrent sur les courses restantes, sans mélanger l'argent à rendre", () => {
  const remettre = vi.fn().mockResolvedValue({ ...succes, courses: 1, total: 20000 });
  render(
    <LivraisonsView
      deliveries={[
        course("LIV301", "Client ouvert", "a_faire", 10000),
        course("LIV302", "Client livré", "livree", 20000),
        course("LIV303", "Client annulé", "annulee", 30000),
      ]}
      membres={[]}
      onAddDelivery={vi.fn()}
      onUpdateDelivery={vi.fn()}
      onDeleteDelivery={vi.fn()}
      onRemettreArgent={remettre}
    />,
  );

  const liste = screen.getByRole("region", { name: "Liste des livraisons" });
  const reperes = screen.getByRole("list", { name: "Repères de la page" });
  expect(within(liste).getByText("Client ouvert")).toBeTruthy();
  expect(within(liste).queryByText("Client livré")).toBeNull();
  expect(within(reperes).getByText(/10.000 Ar/)).toBeTruthy();
  expect(within(reperes).getByText(/20.000 Ar/)).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Statut"), { target: { value: "toutes" } });
  expect(within(liste).getByText("Client livré")).toBeTruthy();
  expect(within(liste).getByText("Client annulé")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
  expect(within(liste).queryByText("Client livré")).toBeNull();

  const bloc = screen.getByRole("region", { name: "Argent chez les livreurs" });
  fireEvent.click(within(bloc).getByRole("button", { name: "Argent rendu" }));
  expect(remettre).toHaveBeenCalledWith(["LIV302"]);
});
