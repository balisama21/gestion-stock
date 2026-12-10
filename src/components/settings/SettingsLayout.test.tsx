import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SettingsLayout, resolveSettingsTab } from "./SettingsLayout";

// La barre lit le profil connecté pour son sous-titre et pour savoir
// s'il administre la plateforme.
const profil = vi.hoisted(() => ({ email: "essai@exemple.mg", is_platform_admin: false }));
vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({ signOut: vi.fn(), profile: profil }),
}));

const afficher = (isOwner = true) =>
  render(
    <SettingsLayout activeTab="paiement" onTabChange={vi.fn()} isOwner={isOwner}>
      <div />
    </SettingsLayout>,
  );

/** Les réglages personnels, visibles par tout le monde. */
const PERSONNELS = ["Mon compte", "Sécurité", "Notifications", "Préférences"];

/** Les réglages de boutique, réservés au propriétaire. */
const BOUTIQUE = [
  "Ma boutique",
  "Factures et documents",
  "Listes",
  "Prix de vente",
  "Rappels",
  "Alertes de stock",
  "Équipe",
];

/** Ouvert pendant le test : son libellé sert aussi de titre de page. */
const OUVERT = "Abonnement";

describe("aucun onglet n'apparaît deux fois", () => {
  afterEach(cleanup);

  it.each([...PERSONNELS, ...BOUTIQUE])("« %s » est rendu une seule fois", (libelle) => {
    afficher(true);
    expect(screen.getAllByText(libelle)).toHaveLength(1);
  });

  it("et la liste du collaborateur ne bégaie pas non plus", () => {
    afficher(false);
    // « Abonnement » ne lui est pas ouvert : la barre se rabat sur le
    // premier onglet, « Mon compte », dont le libellé sert alors aussi
    // de titre de page. On compte donc les trois autres.
    for (const libelle of PERSONNELS.filter((l) => l !== "Mon compte")) {
      expect(screen.getAllByText(libelle), libelle).toHaveLength(1);
    }
    expect(screen.getAllByText("Mon compte")).toHaveLength(1);
  });
});

describe("ce que chacun a le droit de voir", () => {
  afterEach(cleanup);

  it("le propriétaire atteint les réglages de documents", () => {
    afficher(true);
    expect(screen.getAllByText("Factures et documents").length).toBeGreaterThan(0);
  });

  it("un collaborateur ne voit aucun réglage de boutique", () => {
    // Un vendeur imprime avec le modèle choisi, il ne le choisit pas.
    afficher(false);
    for (const libelle of [...BOUTIQUE, OUVERT]) {
      expect(screen.queryByText(libelle), libelle).toBeNull();
    }
    expect(screen.getAllByText("Mon compte").length).toBeGreaterThan(0);
  });

  it("les photos d'inspiration ne sont ouvertes qu'à l'administrateur de la plateforme", () => {
    afficher(true);
    expect(screen.queryByText("Inspiration du moment")).toBeNull();
    cleanup();

    profil.is_platform_admin = true;
    try {
      afficher(true);
      expect(screen.getAllByText("Inspiration du moment")).toHaveLength(1);
    } finally {
      profil.is_platform_admin = false;
    }
  });

  it("réserve Comptes et boutiques au seul administrateur autorisé par le serveur", () => {
    expect(resolveSettingsTab("annuaire-admin", true, true)).toBe("compte");
    expect(resolveSettingsTab("annuaire-admin", true, false, false, true)).toBe("compte");
    expect(resolveSettingsTab("annuaire-admin", true, true, false, true)).toBe("annuaire-admin");
    profil.is_platform_admin = true;
    try {
      const { rerender } = render(<SettingsLayout activeTab="compte" onTabChange={vi.fn()} isOwner><div /></SettingsLayout>);
      expect(screen.queryByText("Comptes et boutiques")).toBeNull();
      rerender(<SettingsLayout activeTab="compte" onTabChange={vi.fn()} isOwner annuaireAutorise><div /></SettingsLayout>);
      expect(screen.getByText("Comptes et boutiques")).toBeTruthy();
    } finally {
      profil.is_platform_admin = false;
    }
  });
});

describe("la sortie des Paramètres", () => {
  afterEach(cleanup);

  it("ne propose plus de déconnexion : elle vit dans le menu du profil", () => {
    afficher(true);
    expect(screen.queryByText(/déconnexion/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /déconnecter/i })).toBeNull();
  });

  it("« Retour » ramène à l'écran d'où l'on vient", () => {
    const onRetour = vi.fn();
    render(
      <SettingsLayout activeTab="compte" onTabChange={vi.fn()} isOwner onRetour={onRetour}>
        <div />
      </SettingsLayout>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Retour" }));
    expect(onRetour).toHaveBeenCalledTimes(1);
  });
});

describe("catalogue commun et anciens raccourcis", () => {
  afterEach(cleanup);
  it("retire les pages autonomes et redirige selon les droits", () => {
    afficher();
    expect(screen.queryByText("Champs personnalisés")).toBeNull();
    expect(screen.queryByText("Vocabulaire et modules")).toBeNull();
    for (const tab of ["champs", "vocabulaire"] as const) {
      expect(resolveSettingsTab(tab, true, false)).toBe("boutique");
      expect(resolveSettingsTab(tab, false, false)).toBe("compte");
    }
    expect(resolveSettingsTab("ia", true, false)).toBe("compte");
    expect(resolveSettingsTab("ia", false, true)).toBe("ia");
    expect(resolveSettingsTab("paiement", true, false, true)).toBe("compte");
  });
  it("ne monte pas le contenu d'une destination interdite", () => {
    render(
      <SettingsLayout activeTab="boutique" isOwner={false} onTabChange={vi.fn()}>
        <button>Action boutique</button>
      </SettingsLayout>,
    );
    expect(screen.queryByText("Action boutique")).toBeNull();
  });
  it("retire Abonnement pour une boutique de marque", () => {
    render(
      <SettingsLayout activeTab="compte" isOwner sansAbonnement onTabChange={vi.fn()}>
        <div />
      </SettingsLayout>,
    );
    expect(screen.queryByText("Abonnement")).toBeNull();
  });
  it.each([
    ["logo", "Ma boutique"],
    ["facture", "Factures et documents"],
    ["stock", "Alertes de stock"],
    ["equipe", "Équipe"],
    ["mot de passe", "Sécurité"],
  ])("recherche %s", (query, label) => {
    afficher();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: query } });
    expect(screen.getByText(label)).toBeTruthy();
  });
});

it("le retour mobile annonce Paramètres sans ouvrir la recherche", async () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: true })),
  );
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
  const scroll = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  try {
    render(
      <SettingsLayout activeTab="categories" onTabChange={vi.fn()} isOwner>
        {null}
      </SettingsLayout>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tous les réglages" }));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Paramètres" }),
    );
    expect(document.activeElement).not.toBe(screen.getByRole("searchbox"));
  } finally {
    cleanup();
    if (scroll) Object.defineProperty(Element.prototype, "scrollIntoView", scroll);
    else delete (Element.prototype as Partial<Element>).scrollIntoView;
    vi.unstubAllGlobals();
  }
});
