import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AccueilEssentiel } from "./AccueilEssentiel";
import { CarteAFaire } from "./CarteAFaire";
import { CarteMaJournee } from "./CarteMaJournee";
import { FilActivite, type ActiviteAffichee } from "./FilActivite";
import { RaccourcisAccueil } from "./RaccourcisAccueil";
import {
  argentAEteBouge,
  bilanAMontrer,
  moisPrecedentCourt,
  resteAEncaisser,
  vendeurEnTete,
} from "./regles";
import { dateDuJour } from "../../../lib/dates";
import { regrouperActivites, resumePaquet } from "./journalAccueil";

/**
 * LA RÈGLE DE L'ACCUEIL : CE QUI N'A RIEN À DIRE NE S'AFFICHE PAS.
 *
 * Une boutique toute neuve, sans équipe, sans vente ni alerte, doit voir
 * un Accueil court : pas de bloc vide, pas de tuile à zéro, pas de bouton
 * qui ne mène à rien.
 */
afterEach(cleanup);

describe("les règles d'affichage", () => {
  it("la tuile Équipe attend une équipe invitée qui a vendu", () => {
    // Le responsable seul : pas d'équipe.
    expect(
      vendeurEnTete([{ nom: "Mamy", nature: "responsable", totalVentesMontant: 50_000 }]),
    ).toBeNull();
    // Une équipe, mais personne n'a vendu.
    expect(
      vendeurEnTete([
        { nom: "Mamy", nature: "responsable", totalVentesMontant: 0 },
        { nom: "Lanto", nature: "membre", totalVentesMontant: 0 },
      ]),
    ).toBeNull();
    // Une équipe qui a vendu : le premier, avec sa part.
    expect(
      vendeurEnTete([
        { nom: "Mamy", nature: "responsable", totalVentesMontant: 25_000 },
        { nom: "Lanto", nature: "membre", totalVentesMontant: 75_000 },
      ]),
    ).toEqual({ nom: "Lanto", part: 75 });
  });

  it("le bilan du mois attend un mois, ou un mois précédent, qui a bougé", () => {
    expect(bilanAMontrer({ marge: 0, depenses: 0, beneficePrecedent: 0 })).toBe(false);
    expect(bilanAMontrer({ marge: 0, depenses: 0, beneficePrecedent: 12_000 })).toBe(true);
    expect(bilanAMontrer({ marge: 0, depenses: 5_000, beneficePrecedent: 0 })).toBe(true);
  });

  it("« Encaisser » attend un client qui doit encore quelque chose", () => {
    expect(resteAEncaisser({ aRecevoir: 0, enRetard: 0 })).toBe(false);
    expect(resteAEncaisser({ aRecevoir: 0, enRetard: 52_000 })).toBe(true);
  });

  it("les entrées et sorties d'argent attendent un premier mouvement", () => {
    expect(argentAEteBouge({ ventes: 0, achats: 0, depenses: 0, reglements: 0 })).toBe(false);
    expect(argentAEteBouge({ ventes: 0, achats: 1, depenses: 0, reglements: 0 })).toBe(true);
  });
});

/** Un jour fixe, pour que les noms de jours ne dépendent pas de l'horloge. */
const AUJ = "2026-11-29";

describe("les blocs vides se cachent", () => {
  it("À faire : rien à faire, aucun bloc", () => {
    const { container } = render(<CarteAFaire alertes={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("Aller plus loin : aucune tuile, aucun titre", () => {
    const { container } = render(<RaccourcisAccueil raccourcis={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("la page : sans aucun bloc, rien du tout ; un bloc seul prend la rangée", () => {
    const vide = render(<AccueilEssentiel journee={null} activite={null} />);
    expect(vide.container.innerHTML).toBe("");
    vide.unmount();

    const { container } = render(<AccueilEssentiel raccourcis={<p>tuiles</p>} />);
    expect(container.querySelector(".acc-haut")).toBeNull();
    expect(container.querySelector(".acc-bas")?.className).toContain("seul");
  });

  it("Ma journée, un jour sans vente : ni reste, ni sortie détaillée, ni bouton inutile", () => {
    const nouvelleVente = vi.fn();
    render(
      <CarteMaJournee
        vendu={0}
        nbVentes={0}
        resteDu={0}
        sorties={{ achats: 0, depenses: 0 }}
        jour={AUJ}
        aujourdhui={AUJ}
        onChoisirJour={() => {}}
        montantsVisibles
        onNouvelleVente={nouvelleVente}
      />,
    );
    expect(screen.getByText("Entrées")).toBeTruthy();
    expect(screen.getByText("Sorties")).toBeTruthy();
    expect(screen.queryByText(/reste/)).toBeNull();
    expect(screen.queryByText(/encaissé/)).toBeNull();
    expect(screen.queryByText(/achats|dépenses/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Encaisser/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Historique par période" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle vente/ }));
    expect(nouvelleVente).toHaveBeenCalledOnce();
  });
});

describe("Ma journée : entrées et sorties", () => {
  const carte = (p: Partial<React.ComponentProps<typeof CarteMaJournee>> = {}) =>
    render(
      <CarteMaJournee
        jour={AUJ}
        aujourdhui={AUJ}
        onChoisirJour={() => {}}
        vendu={10_000}
        nbVentes={1}
        resteDu={0}
        montantsVisibles
        {...p}
      />,
    );

  it("ouvre l’historique par période depuis le raccourci", () => {
    const ouvrir = vi.fn();
    carte({ onFluxArgent: ouvrir });
    fireEvent.click(screen.getByRole("button", { name: "Historique par période" }));
    expect(ouvrir).toHaveBeenCalledOnce();
  });

  it("tout est payé : seulement le montant vendu", () => {
    carte();
    expect(screen.getByText("1 vente")).toBeTruthy();
    expect(screen.queryByText(/encaissé/)).toBeNull();
    expect(screen.queryByText(/reste/)).toBeNull();
  });

  it("un reste à payer : l'encaissé, puis le reste en petit avec son lien", () => {
    const encaisser = vi.fn();
    carte({ vendu: 21_000, resteDu: 1_000, onEncaisser: encaisser });
    expect(screen.getByText(/encaissé 20/)).toBeTruthy();
    const reste = screen.getByRole("button", { name: /reste 1.000.*Encaisser/ });
    fireEvent.click(reste);
    expect(encaisser).toHaveBeenCalledOnce();
  });

  it("un reste sans droit d'encaisser : le montant, sans lien", () => {
    carte({ vendu: 21_000, resteDu: 1_000 });
    expect(screen.getByText(/reste 1/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /reste/ })).toBeNull();
  });

  it("les sorties : le total, et le détail sans les parts nulles", () => {
    carte({ sorties: { achats: 27_000, depenses: 0 } });
    expect(screen.getByText(/achats 27/)).toBeTruthy();
    expect(screen.queryByText(/dépenses/)).toBeNull();
  });

  it("sans droit sur les sorties : la colonne disparaît", () => {
    carte({ sorties: undefined });
    expect(screen.queryByText("Sorties")).toBeNull();
  });
});

describe("Ma journée : le bouton de sortie", () => {
  const carte = (p: Partial<React.ComponentProps<typeof CarteMaJournee>> = {}) =>
    render(
      <CarteMaJournee
        jour={AUJ}
        aujourdhui={AUJ}
        onChoisirJour={() => {}}
        vendu={0}
        nbVentes={0}
        resteDu={0}
        montantsVisibles
        onNouvelleVente={() => {}}
        {...p}
      />,
    );

  it("dépense et achat permis : un menu propose les deux", () => {
    const depense = vi.fn();
    const achat = vi.fn();
    carte({ onNouvelleDepense: depense, onNouvelAchat: achat });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle sortie/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Achat/ }));
    expect(achat).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle sortie/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Dépense/ }));
    expect(depense).toHaveBeenCalledOnce();
  });

  it("un seul droit : le bouton y mène tout droit, sans menu", () => {
    const depense = vi.fn();
    carte({ onNouvelleDepense: depense });
    fireEvent.click(screen.getByRole("button", { name: /Nouvelle dépense/ }));
    expect(depense).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("button", { name: /Nouvelle sortie/ })).toBeNull();
  });

  it("aucun droit de sortie : pas de bouton, « Nouvelle vente » prend la ligne", () => {
    const { container } = carte();
    expect(screen.queryByRole("button", { name: /sortie|dépense|achat/i })).toBeNull();
    expect(container.querySelector(".acc-gestes")?.className).toContain("seul");
    expect(screen.queryByRole("button", { name: /Encaisser/ })).toBeNull();
  });
});

describe("le sélecteur de jour de « Ma journée »", () => {
  const carte = (jour: string, onChoisirJour = vi.fn()) =>
    render(
      <CarteMaJournee
        jour={jour}
        aujourdhui={AUJ}
        onChoisirJour={onChoisirJour}
        vendu={13_500}
        nbVentes={1}
        resteDu={0}
        montantsVisibles
      />,
    );

  it("aujourd'hui : seul le calendrier permet de changer de jour", () => {
    const choisir = vi.fn();
    const { container } = carte(AUJ, choisir);
    expect(screen.getByText("Aujourd'hui")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Jour suivant" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Jour précédent" })).toBeNull();
    fireEvent.change(container.querySelector('input[type="date"]')!, {
      target: { value: "2026-11-28" },
    });
    expect(choisir).toHaveBeenCalledWith("2026-11-28");
  });

  it("hier : le sélecteur dit « Hier », et l'on revient à aujourd'hui", () => {
    const choisir = vi.fn();
    carte("2026-11-28", choisir);
    expect(screen.getByText("Hier")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Jour suivant" }));
    expect(choisir).toHaveBeenCalledWith("2026-11-29");
  });

  it("un autre jour : sa date, et le calendrier ne va pas au-delà d'aujourd'hui", () => {
    const choisir = vi.fn();
    const { container } = carte("2026-11-18", choisir);
    expect(screen.getByText("Mer. 18 nov.")).toBeTruthy();
    const champ = container.querySelector<HTMLInputElement>('input[type="date"]')!;
    expect(champ.max).toBe(AUJ);
    fireEvent.change(champ, { target: { value: "2026-11-08" } });
    expect(choisir).toHaveBeenCalledWith("2026-11-08");
  });

  it("le premier du mois s'écrit « 1er »", () => {
    carte("2026-11-01");
    expect(screen.getByText("Dim. 1er nov.")).toBeTruthy();
  });
});

describe("le fil d'activité", () => {
  const auj = dateDuJour();
  const ligne = (p: Partial<ActiviteAffichee>): ActiviteAffichee => ({
    id: Math.random(),
    jour: auj,
    heure: "10:00",
    texte: "Vente · savon",
    montant: 6_000,
    famille: "vente",
    action: "creation",
    acteur: "Vous",
    ...p,
  });

  it("un filtre n'apparaît que s'il a des lignes ; « Équipe » attend quelqu'un d'autre", () => {
    render(<FilActivite activites={[ligne({})]} montantsVisibles />);
    expect(screen.getByRole("button", { name: "Tout" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ventes" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Achats" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Stock" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Équipe" })).toBeNull();
  });

  it("isole toutes les suppressions de Tout et des filtres par famille ou équipe", () => {
    render(
      <FilActivite
        activites={[
          ligne({ id: 1 }),
          ligne({ id: 2, texte: "Produit · P035", famille: "stock", action: "suppression", montant: null }),
          ligne({ id: 3, texte: "Achat · huile", famille: "achat", acteur: "Lanto" }),
          ligne({ id: 4, texte: "Client · Exemple", famille: "client", action: "suppression", acteur: "Lanto" }),
          ligne({ id: 5, texte: "Produit · P042", famille: "stock", action: "modification" }),
          ligne({ id: 6, texte: "Vente · V003", action: "suppression" }),
        ]}
        montantsVisibles={false}
      />,
    );
    expect(screen.queryByText("Supprimé")).toBeNull();
    expect(screen.getByText("Achat · huile")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Ventes$/ }));
    expect(screen.getByText("Vente · savon")).toBeTruthy();
    expect(screen.queryByText("Vente · V003")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Stock$/ }));
    expect(screen.getByText("Produit · P042")).toBeTruthy();
    expect(screen.queryByText("Produit · P035")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Équipe" }));
    expect(screen.queryByText("Vente · savon")).toBeNull();
    expect(screen.getByText("Achat · huile")).toBeTruthy();
    expect(screen.queryByText("Client · Exemple")).toBeNull();

    const filtre = screen.getByRole("button", { name: "Suppressions" });
    fireEvent.click(filtre);
    expect(filtre.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Produit · P035")).toBeTruthy();
    expect(screen.getByText("Client · Exemple")).toBeTruthy();
    expect(screen.getByText("Vente · V003")).toBeTruthy();
    expect(screen.queryByText("Achat · huile")).toBeNull();
    expect(screen.queryByText("Produit · P042")).toBeNull();
    expect(screen.queryByText(/6[\s\u00a0]000/)).toBeNull();
  });

  it("affiche un message propre quand la boutique n’a pas de suppression", () => {
    const voir = vi.fn();
    render(<FilActivite activites={[ligne({})]} montantsVisibles onToutVoir={voir} />);
    fireEvent.click(screen.getByRole("button", { name: "Suppressions" }));
    expect(screen.getByRole("status").textContent).toBe("Aucune suppression récente.");
    fireEvent.click(screen.getByRole("button", { name: /Voir toute l/ }));
    expect(voir).toHaveBeenCalledOnce();
  });
});

describe("la bulle de pensée « Aller plus loin »", () => {
  const carte = (cle: string, titre: string, onOuvrir = vi.fn()) => ({
    cle,
    icone: <svg />,
    titre,
    valeur: "1",
    detail: "détail",
    onOuvrir,
  });

  it("pose la commerçante et ses cartes dans la bulle, chacune vers sa page", () => {
    const ouvrirStock = vi.fn();
    const { container } = render(
      <RaccourcisAccueil
        raccourcis={[
          carte("bilan", "Bilan du mois"),
          carte("stock", "Stock", ouvrirStock),
          carte("top", "Plus vendu"),
          carte("equipe", "Équipe"),
        ]}
      />,
    );
    expect(container.querySelector(".acc-pensee-femme")).not.toBeNull();
    expect(container.querySelector(".acc-pensee-bulle")).not.toBeNull();
    expect(container.querySelectorAll(".acc-pensee-carte")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: /Stock/ }));
    expect(ouvrirStock).toHaveBeenCalledOnce();
  });

  it("dit le mois précédent en abrégé", () => {
    expect(moisPrecedentCourt("2026-11-29")).toBe("oct.");
    expect(moisPrecedentCourt("2026-01-05")).toBe("déc.");
  });
});

describe("l'activité : les gestes identiques qui se suivent ne font qu'une ligne", () => {
  const jour = dateDuJour();
  const suppression = (n: number, heure: string): ActiviteAffichee => ({
    id: `s${n}`,
    jour,
    heure,
    texte: `Produit · P0${n}`,
    montant: null,
    famille: "stock",
    action: "suppression",
    acteur: "Vous",
  });
  const vente: ActiviteAffichee = {
    id: "v1",
    jour,
    heure: "19:07",
    texte: "Vente · V020",
    montant: 2600,
    famille: "vente",
    action: "modification",
    acteur: "Vous",
  };
  const fil = [
    suppression(49, "19:10"),
    suppression(50, "19:09"),
    suppression(51, "19:09"),
    suppression(54, "19:09"),
    suppression(34, "19:07"),
    suppression(19, "19:07"),
    vente,
  ];

  it("range six suppressions de suite dans un seul paquet, la vente à part", () => {
    const paquets = regrouperActivites(fil);
    expect(paquets.map((p) => p.lignes.length)).toEqual([6, 1]);
    expect(resumePaquet(paquets[0].lignes)).toBe("6 produits supprimés");
  });

  it("accorde le résumé : ventes modifiées, ventes, clients ajoutés", () => {
    expect(resumePaquet([vente, { ...vente, id: "v2" }])).toBe("2 ventes modifiées");
    const nouvelle = { ...vente, action: "creation" as const };
    expect(resumePaquet([nouvelle, nouvelle])).toBe("2 ventes");
    const client = { ...vente, famille: "client" as const, action: "creation" as const };
    expect(resumePaquet([client, client, client])).toBe("3 clients ajoutés");
  });

  it("ne regroupe pas deux auteurs différents", () => {
    const autre = { ...suppression(1, "19:00"), acteur: "Lanto" };
    expect(regrouperActivites([suppression(2, "19:01"), autre])).toHaveLength(2);
  });

  it("montre une ligne pour le paquet, et la flèche déplie le détail", () => {
    render(<FilActivite activites={fil} montantsVisibles />);
    expect(screen.queryByText("6 produits supprimés")).toBeNull();
    expect(screen.getByText("Vente · V020")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Suppressions" }));
    expect(screen.getByText("6 produits supprimés")).toBeTruthy();
    expect(screen.queryByText("Produit · P051")).toBeNull();
    expect(screen.queryByText("Vente · V020")).toBeNull();
    expect(screen.getByText("Vous · 19:07 – 19:10")).toBeTruthy();

    const fleche = screen.getByRole("button", { name: /6 produits supprimés/ });
    expect(fleche.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(fleche);
    expect(fleche.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Produit · P051")).toBeTruthy();
    fireEvent.click(fleche);
    expect(screen.queryByText("Produit · P051")).toBeNull();
  });

  it("compte la limite en lignes affichées : un paquet n'en prend qu'une", () => {
    const autreSuppression = suppression(90, "18:01");
    render(<FilActivite activites={[...fil, autreSuppression]} montantsVisibles limite={2} />);
    fireEvent.click(screen.getByRole("button", { name: "Suppressions" }));
    expect(screen.getByText("6 produits supprimés")).toBeTruthy();
    expect(screen.getByText(autreSuppression.texte)).toBeTruthy();
  });
});
