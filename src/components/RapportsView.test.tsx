import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { RapportsView } from "./RapportsView";
import { dateDuJour } from "../lib/dates";
import type { Expense, Sale } from "../types";

const jour = dateDuJour();
const vente = (marge: number, total = 4500): Sale =>
  ({ id: `v${marge}`, date: jour, totalVente: total, margeTotale: marge }) as unknown as Sale;
const depense = (montant: number): Expense =>
  ({ id: `d${montant}`, date: jour, montant, type: "Autre dépense" }) as unknown as Expense;

function afficher(sales: Sale[], expenses: Expense[]) {
  render(
    <RapportsView
      sales={sales}
      purchases={[]}
      expenses={expenses}
      products={[]}
      postes={[]}
      locale={"fr" as never}
    />,
  );
  /** Une étape de la cascade du compte de résultat, par son libellé. */
  const etape = (libelle: string) =>
    screen.getByText(libelle).closest("[role=listitem]") as HTMLElement;
  return { etape };
}

describe("le Bilan dit la marge et le résultat, avec leur vrai signe", () => {
  afterEach(cleanup);

  const grandResultat = () => document.querySelector(".app-bilan-hero-valeur") as HTMLElement;

  it("retire les dépenses de la marge brute pour donner le résultat", () => {
    const { etape } = afficher([vente(1500), vente(2000)], [depense(500)]);
    expect(within(etape("Marge brute des ventes")).getByText(/3\s?500/)).toBeTruthy();
    expect(grandResultat().textContent).toMatch(/\+3\s?000/);
    // Les deux horizons non choisis disent leur résultat ; le choisi ne
    // le répète pas, il est juste en dessous.
    const horizons = within(screen.getByRole("tablist", { name: "Horizon" })).getAllByRole("tab");
    expect(horizons).toHaveLength(3);
    const autres = horizons.filter((o) => o.getAttribute("aria-selected") !== "true");
    expect(autres).toHaveLength(2);
    for (const onglet of autres) expect(onglet.textContent).toMatch(/\+3\s?000/);
  });

  it("une perte s'affiche en négatif et en rouge, jamais « +- »", () => {
    afficher([vente(200)], [depense(1000)]);
    const grand = grandResultat();
    expect(grand.className).toContain("t-danger");
    expect(grand.textContent).toMatch(/−\s?800/);
    expect(grand.textContent).not.toContain("+-");
    expect(screen.getByText("Perte sur la période")).toBeTruthy();
  });

  it("chaque chiffre du compte de résultat ne s'écrit qu'une fois", () => {
    afficher([vente(1500), vente(2000)], [depense(500)]);
    const carte = screen.getByRole("region", { name: "Compte de résultat" });
    const calcul = within(carte).getByRole("tabpanel");
    // Le résultat (+3 000) ne s'écrit qu'une fois sous les onglets.
    expect(calcul.textContent?.match(/3\s?000/g)?.length ?? 0).toBe(1);
    expect(screen.getAllByText(/Compte de résultat/)).toHaveLength(1);
  });
});

describe("le Bilan dit aussi ce que possède la boutique", () => {
  afterEach(cleanup);

  const patrimoine = {
    caisse: 112_000,
    stock: 1_365_000,
    aRecevoir: 74_500,
    aPayer: 40_000,
    valeurNette: 1_511_500,
  };

  it("affiche la valeur nette, et un lien vers la caisse", () => {
    let ouvert = false;
    render(
      <RapportsView
        sales={[]}
        purchases={[]}
        expenses={[]}
        products={[]}
        postes={[]}
        locale={"fr" as never}
        patrimoine={patrimoine}
        onOuvrirCapital={() => (ouvert = true)}
      />,
    );
    const carte = screen.getByRole("region", { name: "Ce que possède la boutique" });
    expect(within(carte).getByText("Valeur nette de la boutique")).toBeTruthy();
    expect(carte.textContent).toMatch(/1\s?511\s?500/);
    expect(carte.textContent).toMatch(/−\s?40\s?000/);
    fireEvent.click(within(carte).getByRole("button", { name: /Voir la caisse/ }));
    expect(ouvert).toBe(true);
  });

  it("sans accès au Capital, la carte n'existe pas", () => {
    afficher([], []);
    expect(screen.queryByRole("region", { name: "Ce que possède la boutique" })).toBeNull();
  });
});

describe("toute la page suit la période choisie", () => {
  afterEach(cleanup);

  it("la répartition des dépenses suit le jour, le mois ou l'année", () => {
    const ilYaDeuxAns = new Date();
    ilYaDeuxAns.setFullYear(ilYaDeuxAns.getFullYear() - 2);
    const ancienne = {
      ...depense(9_000),
      id: "ancienne",
      date: dateDuJour(ilYaDeuxAns),
    } as Expense;
    afficher([], [depense(500), ancienne]);
    const carte = screen.getByRole("region", { name: "Où part l'argent" });
    // Par défaut le mois : seule la dépense du jour compte.
    expect(carte.textContent).toMatch(/500/);
    expect(carte.textContent).not.toMatch(/9\s?000/);
  });

  it("le résultat se compare à la période d'avant", () => {
    afficher([vente(1500)], []);
    const hero = document.querySelector(".app-bilan-hero") as HTMLElement;
    const mois = new Date();
    mois.setDate(1);
    mois.setMonth(mois.getMonth() - 1);
    const nom = mois.toLocaleDateString("fr-FR", { month: "long" });
    expect(hero.textContent?.toLowerCase()).toContain(`${nom} ${mois.getFullYear()} :`);
  });
});

it("change les deux classements quand un autre mois est sélectionné", () => {
  const [a, b] = [new Date(), new Date()];
  b.setDate(1);
  b.setMonth(b.getMonth() - 1);
  if (a.getFullYear() !== b.getFullYear()) (b.setMonth(1), b.setFullYear(a.getFullYear()));
  const courant = dateDuJour(a);
  const autre = dateDuJour(b);
  render(
    <RapportsView
      sales={[
        { ...vente(1000), date: courant, productId: "c", designation: "Cahier", quantite: 12 },
        { ...vente(900), date: autre, productId: "s", designation: "Stylo", quantite: 40 },
      ]}
      purchases={
        [
          {
            id: "pc",
            date: courant,
            productId: "e",
            designation: "Enveloppe",
            quantite: 100,
            totalAchat: 1000,
          },
          {
            id: "pa",
            date: autre,
            productId: "f",
            designation: "Feuille",
            quantite: 64,
            totalAchat: 640,
          },
        ] as never
      }
      expenses={[]}
      products={[]}
      postes={[]}
      locale="FR"
    />,
  );
  const classement = () => screen.getByRole("region", { name: /Produits en tête/ });
  expect(within(classement()).getByText("Cahier")).toBeTruthy();
  expect(within(classement()).getByText("Enveloppe")).toBeTruthy();
  const tabs = screen.getByRole("tablist", { name: /Mois de/ });
  fireEvent.click(within(tabs).getAllByRole("tab")[b.getMonth()]);
  expect(within(classement()).getByText("Stylo")).toBeTruthy();
  expect(within(classement()).getByText("Feuille")).toBeTruthy();
  expect(within(classement()).queryByText("Cahier")).toBeNull();
  cleanup();
});
