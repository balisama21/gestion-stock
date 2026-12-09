import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Tache } from "../../lib/taches";
import type { Rappel } from "../../lib/rappels";
import type { Evenement } from "../../lib/evenements";
import type { PermissionsMap } from "../../lib/permissions";
import { ajouterJours, dateDuJour } from "./lib/dates";

/**
 * CE QUE LA PAGE ÉCRIT, ET QUAND.
 *
 * Les sources sont des doublures des hooks de l'application : chaque
 * fonction d'écriture est espionnée. On vérifie qu'afficher, filtrer et
 * changer d'onglet n'écrivent rien, et que chaque action n'envoie que
 * les colonnes qu'elle doit toucher.
 */

// Le fil d'activité lit `journal_activite` : une réponse vide suffit.
vi.mock("../../lib/supabase", () => {
  const chaine: Record<string, unknown> = {};
  for (const m of ["from", "select", "eq", "neq", "order"]) chaine[m] = () => chaine;
  chaine.limit = () => Promise.resolve({ data: [], error: null });
  return { supabase: chaine };
});

const { OrganisationV2Page } = await import("./OrganisationV2Page");

const MOI = "u-moi";
const LANTO = "u-lanto";
const AUJ = dateDuJour();
const HIER4 = ajouterJours(AUJ, -4);

const tache = (x: Partial<Tache>): Tache => ({
  id: "t1",
  store_id: "s1",
  numero: "TAC001",
  titre: "Relancer le fournisseur",
  description: null,
  assignee_id: MOI,
  createur_id: MOI,
  echeance: HIER4,
  priorite: "haute",
  statut: "a_faire",
  termine_le: null,
  created_at: `${HIER4}T08:00:00Z`,
  updated_at: `${HIER4}T08:00:00Z`,
  ...x,
});

const rappel = (x: Partial<Rappel>): Rappel => ({
  id: "r1",
  store_id: "s1",
  createur_id: MOI,
  destinataire_id: MOI,
  titre: "Faire la caisse",
  recurrence: "quotidien",
  heure: "16:45:00",
  declenche_le: null,
  jour_semaine: null,
  jour_mois: null,
  actif: true,
  evenement_id: null,
  tache_id: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...x,
});

const ok = () => vi.fn(async () => ({ error: null as string | null }));

function monter({
  onglet = "taches" as "apercu" | "taches" | "agenda" | "rappels",
  taches = [
    tache({}),
    tache({ id: "t2", numero: "TAC002", titre: "Inventaire", assignee_id: LANTO, echeance: AUJ }),
  ],
  rappels = [rappel({})],
  evenements = [] as Evenement[],
  quotes = [] as import("./hooks/useEcheances").DevisEcheance[],
  permissions = null as PermissionsMap | null,
  navigationReelle = false,
} = {}) {
  const sourceTaches = {
    taches,
    chargement: false,
    erreur: null,
    recharger: vi.fn(async () => {}),
    creer: ok(),
    modifier: ok(),
    changerStatut: ok(),
    supprimer: ok(),
  };
  const sourceEvenements = {
    evenements,
    chargement: false,
    erreur: null,
    recharger: vi.fn(async () => {}),
    creer: ok(),
    supprimer: ok(),
  };
  const sourceRappels = {
    rappels,
    chargement: false,
    erreur: null,
    recharger: vi.fn(async () => {}),
    creer: ok(),
    basculer: ok(),
    supprimer: ok(),
  };
  const changerOnglet = vi.fn();
  const naviguer = vi.fn();
  function Banc() {
    const [actif, changerActif] = useState(onglet);
    return (
      <OrganisationV2Page
        onglet={actif}
        onglets={["apercu", "taches", "agenda", "rappels"]}
        onChangerOnglet={(o) => {
          changerOnglet(o);
          if (navigationReelle) changerActif(o);
        }}
        storeId="s1"
        moiId={MOI}
        membres={[
          { user_id: MOI, full_name: "Moi", email: "moi@x" },
          { user_id: LANTO, full_name: "Lanto", email: "lanto@x" },
        ]}
        permissions={permissions}
        taches={sourceTaches}
        evenements={sourceEvenements}
        rappels={sourceRappels}
        purchases={[]}
        quotes={quotes}
        deliveries={[]}
        delaisRappel={{ veilleHeure: 18, memeJourMinutes: 60 }}
        onNaviguer={naviguer}
      />
    );
  }
  const utils = render(<Banc />);
  const ecritures = () =>
    [
      sourceTaches.creer,
      sourceTaches.modifier,
      sourceTaches.changerStatut,
      sourceTaches.supprimer,
      sourceEvenements.creer,
      sourceEvenements.supprimer,
      sourceRappels.creer,
      sourceRappels.basculer,
      sourceRappels.supprimer,
    ].reduce((n, f) => n + f.mock.calls.length, 0);
  return {
    ...utils,
    sourceTaches,
    sourceEvenements,
    sourceRappels,
    changerOnglet,
    naviguer,
    ecritures,
  };
}

afterEach(cleanup);

describe("Organisation v2 — onglet Tâches", () => {
  it("n'écrit rien à l'affichage, au filtre ni au changement de vue", () => {
    const m = monter();
    fireEvent.click(screen.getByRole("button", { name: "En retard" }));
    fireEvent.click(screen.getByRole("button", { name: "Terminées" }));
    fireEvent.click(screen.getByRole("button", { name: "Tout" }));
    fireEvent.click(screen.getByRole("button", { name: "Colonnes" }));
    fireEvent.click(screen.getByRole("button", { name: "Liste" }));
    fireEvent.change(screen.getByLabelText("Chercher une tâche"), { target: { value: "inv" } });
    expect(m.ecritures()).toBe(0);
  });

  it("groupe les tâches et compte les retards", () => {
    monter();
    expect(screen.getByText("En retard", { selector: ".group-h span" })).toBeTruthy();
    expect(screen.getByText("Aujourd'hui", { selector: ".group-h span" })).toBeTruthy();
    expect(screen.getByText("échéance dépassée").previousElementSibling?.textContent).toBe("1");
  });

  it("cocher une tâche n'appelle que changerStatut(id, 'termine')", async () => {
    const m = monter();
    await act(async () => {
      fireEvent.click(screen.getByRole("checkbox", { name: "Terminer Relancer le fournisseur" }));
    });
    expect(m.sourceTaches.changerStatut).toHaveBeenCalledTimes(1);
    expect(m.sourceTaches.changerStatut).toHaveBeenCalledWith("t1", "termine");
    expect(m.ecritures()).toBe(1);
  });

  it("« Reporter à demain » n'envoie que l'échéance", async () => {
    const m = monter();
    fireEvent.click(screen.getAllByRole("button", { name: "Actions" })[0]);
    await act(async () => {
      fireEvent.click(screen.getByText("Reporter à demain"));
    });
    expect(m.sourceTaches.modifier).toHaveBeenCalledTimes(1);
    expect(m.sourceTaches.modifier).toHaveBeenCalledWith("t1", { echeance: ajouterJours(AUJ, 1) });
    expect(m.ecritures()).toBe(1);
  });

  it("refuse un titre vide, puis crée la tâche par la fonction existante", async () => {
    const m = monter();
    fireEvent.click(screen.getByRole("button", { name: "Nouveau" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Nouvelle tâche" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Créer la tâche" }));
    });
    expect(m.sourceTaches.creer).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toMatch(/titre/);

    fireEvent.change(screen.getByPlaceholderText("Ex. Relancer le fournisseur"), {
      target: { value: "Compter la caisse" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Créer la tâche" }));
    });
    expect(m.sourceTaches.creer).toHaveBeenCalledTimes(1);
    expect(m.sourceTaches.creer.mock.calls[0]).toEqual([
      expect.objectContaining({ titre: "Compter la caisse", echeance: AUJ, priorite: "moyenne" }),
    ]);
  });

  it("sans droit d'écriture, la page est en lecture seule", () => {
    monter({
      permissions: {
        taches: { visible: true, scope: "own", actions: [] },
        agenda: { visible: true, scope: "own" },
        rappels: { visible: true, actions: [] },
      } as PermissionsMap,
    });
    const coche = screen.getByRole("checkbox", { name: "Terminer Relancer le fournisseur" });
    expect((coche as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Actions" })).toBeNull();
    // Le menu « Nouveau » ne propose plus que l'événement (l'agenda n'a pas d'action dédiée).
    fireEvent.click(screen.getByRole("button", { name: "Nouveau" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).queryByText("Nouvelle tâche")).toBeNull();
    expect(within(menu).queryByText("Nouveau rappel")).toBeNull();
  });

  it("« Ce qui m'est assigné » est le filtre par défaut d'une portée réduite", () => {
    monter({
      permissions: {
        taches: { visible: true, scope: "own", actions: ["create", "edit"] },
      } as PermissionsMap,
    });
    expect(screen.getByText("Ce qui m'est assigné")).toBeTruthy();
    expect(screen.queryByText("Inventaire")).toBeNull();
  });

  it("changer d'onglet passe par la navigation, sans écrire", () => {
    const m = monter();
    fireEvent.click(screen.getByRole("tab", { name: /Agenda/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Rappels/ }));
    expect(m.changerOnglet).toHaveBeenCalledWith("agenda");
    expect(m.changerOnglet).toHaveBeenCalledWith("rappels");
    expect(m.ecritures()).toBe(0);
  });
});

describe("Organisation v2 — onglet Agenda", () => {
  it("affiche seulement les semaines qui touchent le mois", () => {
    vi.setSystemTime(new Date(2027, 1, 12, 10));
    try {
      const m = monter({ onglet: "agenda" });
      const grille = within(screen.getByRole("group", { name: "Jours du mois" }));
      expect(grille.getAllByRole("button")).toHaveLength(28);
      expect(grille.getByRole("button", { name: /^lundi 1 février 2027/ })).toBeTruthy();
      expect(grille.getByRole("button", { name: /^dimanche 28 février 2027/ })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Période suivante" }));
      expect(grille.getAllByRole("button")).toHaveLength(35);
      expect(m.ecritures()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("allège le repère quotidien sans retirer le rappel du détail ni des horaires", () => {
    const m = monter({ onglet: "agenda", taches: [] });
    const grille = within(screen.getByRole("group", { name: "Jours du mois" }));
    const jour = grille.getByRole("button", { current: "date" });
    const detail = within(screen.getAllByRole("article")[1]);
    expect(jour.getAttribute("aria-label")).toMatch(/1 élément$/);
    expect(jour.querySelector('[data-type="rappel"]')).toBeNull();
    expect(detail.getByRole("button", { name: /Faire la caisse.*16:45/ })).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Afficher les repères des rappels quotidiens" }),
    );
    expect(jour.querySelector('[data-type="rappel"]')).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Masquer les repères des rappels quotidiens" }),
    );
    expect(jour.querySelector('[data-type="rappel"]')).toBeNull();
    expect(m.ecritures()).toBe(0);
  });

  it("conserve le repère des rappels ponctuels", () => {
    const m = monter({
      onglet: "agenda",
      taches: [],
      rappels: [
        rappel({
          id: "ponctuel",
          titre: "Préparer le rendez-vous",
          recurrence: "aucune",
          heure: null,
          declenche_le: AUJ + "T13:30:00",
        }),
      ],
    });
    const grille = within(screen.getByRole("group", { name: "Jours du mois" }));
    expect(
      grille.getByRole("button", { current: "date" }).querySelector('[data-type="rappel"]'),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Afficher les repères des rappels quotidiens" }),
    ).toBeNull();
    expect(m.ecritures()).toBe(0);
  });

  it("change de vue et de période sans rien écrire", () => {
    const m = monter({ onglet: "agenda" });
    for (const nom of ["Jour", "Semaine", "Mois"]) {
      fireEvent.click(screen.getByRole("button", { name: nom }));
      fireEvent.click(screen.getByRole("button", { name: "Période suivante" }));
      fireEvent.click(screen.getByRole("button", { name: "Période précédente" }));
    }
    fireEvent.click(screen.getByRole("button", { name: /Rappels$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Aujourd'hui" }));
    expect(m.ecritures()).toBe(0);
  });

  it("fusionne échéance de tâche et occurrence de rappel dans le détail du jour", () => {
    monter({ onglet: "agenda" });
    const detail = screen.getAllByRole("article")[1];
    expect(within(detail).getByText("Inventaire")).toBeTruthy();
    expect(within(detail).getByText("Faire la caisse")).toBeTruthy();
    expect(within(detail).getByText("16:45")).toBeTruthy();
  });

  it("crée un événement par la fonction de l'agenda, privé par défaut", async () => {
    const m = monter({ onglet: "agenda" });
    fireEvent.click(screen.getByRole("button", { name: "+ Événement" }));
    fireEvent.change(screen.getByPlaceholderText("Ex. Fournisseur Distri Tana"), {
      target: { value: "Réunion équipe" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Créer l'événement" }));
    });
    expect(m.sourceEvenements.creer).toHaveBeenCalledTimes(1);
    expect(m.sourceEvenements.creer.mock.calls[0]).toEqual([
      expect.objectContaining({
        titre: "Réunion équipe",
        jour: AUJ,
        heure: "10:00",
        journeeEntiere: false,
        nature: "rendez_vous",
        visibilite: "prive",
      }),
    ]);
  });
});

describe("Organisation v2 — onglet Rappels", () => {
  it("l'interrupteur n'appelle que basculer(id, actif)", async () => {
    const m = monter({ onglet: "rappels" });
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Activer Faire la caisse" }));
    });
    expect(m.sourceRappels.basculer).toHaveBeenCalledTimes(1);
    expect(m.sourceRappels.basculer).toHaveBeenCalledWith("r1", false);
    expect(m.ecritures()).toBe(1);
  });

  it("montre les alertes automatiques en lecture seule, sans interrupteur", () => {
    monter({ onglet: "rappels" });
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.getByText("Une échéance d'achat")).toBeTruthy();
  });

  it("une boutique vide affiche des états vides, pas une erreur", () => {
    monter({ onglet: "rappels", rappels: [], taches: [] });
    expect(screen.getByText("Aucun rappel")).toBeTruthy();
    expect(screen.getByText("Aucun rappel actif")).toBeTruthy();
  });
});

describe("Organisation v2 — Vue d'ensemble", () => {
  it("ouvre le devis concerné depuis les échéances sans afficher les devis acceptés", () => {
    const devis = {
      id: "q1",
      numero: "DEV-18",
      client_nom: "Anja",
      statut: "envoye",
      total: 2800,
      valide_jusqu_au: HIER4,
    };
    const m = monter({
      onglet: "apercu",
      quotes: [devis, { ...devis, id: "q2", client_nom: "Jo", statut: "accepte" }],
    });
    expect(screen.queryByText("Relancer Jo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Relancer Anja/ }));
    expect(m.naviguer).toHaveBeenCalledWith("devis", "DEV-18");
    expect(m.ecritures()).toBe(0);
  });

  it("présente les tâches du jour et les retards, sans écrire", () => {
    const m = monter({ onglet: "apercu" });
    expect(screen.getByRole("heading", { name: "Tâches en retard" })).toBeTruthy();
    expect(screen.getByText("Relancer le fournisseur")).toBeTruthy();
    expect(screen.getByText("Inventaire")).toBeTruthy();
    expect(screen.getByText("Répartition des tâches")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "aujourd'hui" })[0]);
    expect(m.ecritures()).toBe(0);
  });

  it("une boutique vide affiche des états vides, jamais d'exemple", () => {
    monter({ onglet: "apercu", taches: [], rappels: [] });
    expect(screen.getByText("Journée libre")).toBeTruthy();
    expect(screen.getByText("Aucun retard")).toBeTruthy();
    expect(screen.getByText("Aucune échéance à suivre sur cette période.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/exemple/i);
  });
});

describe("Organisation v2 — raccourcis et filtres de la nouvelle présentation", () => {
  it("présente les quatre onglets comme des boutons et garde Toute l'équipe sans actualisation manuelle", () => {
    const m = monter({ onglet: "taches", navigationReelle: true });
    const tabs = within(screen.getByRole("tablist", { name: "Sections de l'organisation" }));
    const boutons = tabs.getAllByRole("tab");
    expect(boutons).toHaveLength(4);
    expect(boutons.every((tab) => tab.tagName === "BUTTON")).toBe(true);
    expect(screen.queryByRole("button", { name: "Actualiser" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Toute l'équipe" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Ce qui m'est assigné" }));
    expect(screen.queryByText("Inventaire")).toBeNull();
    expect(m.sourceTaches.recharger).not.toHaveBeenCalled();
    expect(m.ecritures()).toBe(0);
  });

  it("affiche les tâches d’aujourd'hui et recherche par personne sans écrire", () => {
    const m = monter();
    fireEvent.click(screen.getByRole("button", { name: /^Aujourd['’]hui/ }));
    expect(screen.getByText("Inventaire")).toBeTruthy();
    expect(screen.queryByText("Relancer le fournisseur")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tout" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Chercher une tâche" }), {
      target: { value: "lanto" },
    });
    expect(screen.getByText("Inventaire")).toBeTruthy();
    expect(screen.queryByText("Relancer le fournisseur")).toBeNull();
    expect(m.ecritures()).toBe(0);
  });

  it("réinitialise les filtres Calendrier et rend les rappels visibles au même jour", () => {
    const m = monter({ onglet: "agenda" });
    const detail = within(screen.getAllByRole("article")[1]);
    const filtres = within(screen.getByRole("group", { name: "Types affichés" }));
    expect(detail.getByText("Faire la caisse")).toBeTruthy();
    fireEvent.click(filtres.getByRole("button", { name: /Rappels$/ }));
    expect(detail.queryByText("Faire la caisse")).toBeNull();
    fireEvent.click(filtres.getByRole("button", { name: "Afficher tous les types" }));
    expect(detail.getByText("Faire la caisse")).toBeTruthy();
    expect(m.ecritures()).toBe(0);
  });

  it("ouvre uniquement les tâches de la personne choisie puis revient à la liste", () => {
    const m = monter({ onglet: "apercu", navigationReelle: true });
    fireEvent.click(screen.getByRole("button", { name: "Voir les tâches de Lanto" }));
    expect(screen.getByRole("heading", { name: "Tâches", level: 1 })).toBeTruthy();
    expect(screen.getByText("Inventaire")).toBeTruthy();
    expect(screen.queryByText("Relancer le fournisseur")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Retirer le filtre/ }));
    expect(screen.getByText("Relancer le fournisseur")).toBeTruthy();
    expect(m.ecritures()).toBe(0);
  });

  it("ouvre uniquement les retards sans changer la portée", () => {
    const m = monter({ onglet: "apercu", navigationReelle: true });
    fireEvent.click(screen.getByRole("button", { name: "Voir les retards" }));
    expect(screen.getByRole("button", { name: "En retard" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByText("Relancer le fournisseur")).toBeTruthy();
    expect(screen.queryByText("Inventaire")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tout" }));
    expect(screen.getByText("Inventaire")).toBeTruthy();
    expect(m.ecritures()).toBe(0);
  });

  it("déplace la sélection et le focus des onglets au clavier", () => {
    const m = monter({ onglet: "apercu", navigationReelle: true });
    const vue = screen.getByRole("tab", { name: /Vue d'ensemble/ });
    const taches = screen.getByRole("tab", { name: /Tâches/ });
    vue.focus();
    fireEvent.keyDown(vue, { key: "ArrowRight" });
    expect(document.activeElement).toBe(taches);
    expect(taches.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(taches, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Rappels/ }));
    expect(m.ecritures()).toBe(0);
  });

  it("filtre les rappels sans modifier les prochains déclenchements", () => {
    const m = monter({
      onglet: "rappels",
      rappels: [rappel({}), rappel({ id: "r2", titre: "Compter les sacs", actif: false })],
    });
    const liste = within(screen.getByRole("article", { name: "Rappels enregistrés" }));
    const prochains = within(screen.getByRole("article", { name: "Prochains déclenchements" }));
    fireEvent.click(liste.getByRole("button", { name: /Désactivés/ }));
    expect(liste.getByText("Compter les sacs")).toBeTruthy();
    expect(liste.queryByText("Faire la caisse")).toBeNull();
    expect(prochains.getByText("Faire la caisse")).toBeTruthy();
    const filtres = within(liste.getByRole("group", { name: "Filtrer les rappels" }));
    fireEvent.click(filtres.getByRole("button", { name: /^Tous/ }));
    expect(liste.getByText("Faire la caisse")).toBeTruthy();
    expect(m.ecritures()).toBe(0);
  });
});
