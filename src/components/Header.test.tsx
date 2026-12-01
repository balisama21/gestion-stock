// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StoreSettings } from "../types";

/**
 * Le menu du profil : la roue dentée de la barre du haut y est entrée.
 * « Paramètres » garde la règle de l'ancienne roue (permission
 * « settings »), « Mon profil » mène à « Mon compte », et la
 * déconnexion demande confirmation.
 */

// Objets stables : un objet neuf à chaque rendu relancerait les effets.
const auth = {
  user: { id: "u1", email: "mamy@example.com" },
  profile: { full_name: "Mamy Rakoto", email: "mamy@example.com" },
  signOut: vi.fn(),
};
const workspace = {
  isOwner: true,
  memberPermissions: null as string[] | null,
  activeStore: { id: "s1", name: "Boutique", owner_id: "u1" },
  accessibleStores: [
    {
      id: "s1",
      name: "Boutique",
      owner_id: "u1",
      marque_id: null,
      activation_status: "active",
      trial_ends_at: "2026-01-01T00:00:00Z",
      abonnement_jusqu_au: null,
    },
  ],
  accesMarque: { marqueId: null, proprietaire: true },
  refreshStores: vi.fn(),
  switchStore: vi.fn(),
  createStore: vi.fn(),
  copyStore: vi.fn(),
};
vi.mock("../hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("../hooks/useWorkspace", () => ({ useWorkspace: () => workspace }));
vi.mock("../hooks/useMarque", () => ({
  useMarque: () => ({ nom: "Tantana" }),
  useMarqueDHabillage: () => ({ nom: "Tantana" }),
}));
vi.mock("../hooks/useBarresAuDefilement", () => ({ useBarresAuDefilement: () => false }));
vi.mock("../lib/notificationsLues", () => ({
  useNotificationsLues: () => ({
    etats: new Map(),
    marquerVues: () => {},
    marquerLues: () => {},
  }),
  compterNonVues: () => 0,
  estNonLue: () => false,
}));
vi.mock("../lib/supabase", () => ({ supabase: {} }));

window.matchMedia ??= (q: string) =>
  ({
    matches: false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }) as unknown as MediaQueryList;

afterEach(() => {
  cleanup();
  workspace.memberPermissions = null;
  auth.signOut.mockReset();
});

async function afficher(
  props: { onOuvrirMonCompte?: () => void; surPhoto?: boolean; sansBarreLaterale?: boolean } = {},
) {
  const { Header } = await import("./Header");
  const setActiveTab = vi.fn();
  render(
    <Header
      activeTab="dashboard"
      setActiveTab={setActiveTab}
      settings={{ storeName: "Boutique" } as StoreSettings}
      tresorerie={0}
      seuilAlerte={0}
      onOuvrirIdentiteBoutique={() => {}}
      notifications={[]}
      sidebarCollapsed={false}
      onToggleSidebar={() => {}}
      {...props}
    />,
  );
  return { setActiveTab };
}

describe("barre du haut — menu du profil", () => {
  it("n'a plus de roue dentée : les Paramètres sont dans le menu de l'avatar", async () => {
    const { setActiveTab } = await afficher();
    expect(screen.queryByRole("button", { name: "Paramètres" })).toBeNull();
    const avatar = screen.getByRole("button", { name: "Menu du profil" });
    // L'avatar de la personne connectée, tiré de son nom.
    expect(avatar.querySelector(".avatar-personne")?.getAttribute("title")).toBe("Mamy Rakoto");

    fireEvent.click(avatar);
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Paramètres" }));
    expect(setActiveTab).toHaveBeenCalledWith("settings");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("cache « Paramètres » sans la permission, garde « Mon profil »", async () => {
    workspace.memberPermissions = ["ventes"];
    const onOuvrirMonCompte = vi.fn();
    await afficher({ onOuvrirMonCompte });
    fireEvent.click(screen.getByRole("button", { name: "Menu du profil" }));
    expect(screen.queryByRole("menuitem", { name: "Paramètres" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Mon profil" }));
    expect(onOuvrirMonCompte).toHaveBeenCalledTimes(1);
  });

  it("se referme sur Échap", async () => {
    await afficher();
    fireEvent.click(screen.getByRole("button", { name: "Menu du profil" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("ne déconnecte qu'après confirmation", async () => {
    await afficher();
    fireEvent.click(screen.getByRole("button", { name: "Menu du profil" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Se déconnecter" }));
    expect(auth.signOut).not.toHaveBeenCalled();
    const confirmer = await screen.findByRole("button", { name: "Se déconnecter" });
    fireEvent.click(confirmer);
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
  });

  it("se pose sur la photo du tableau de bord, puis reprend son fond en descendant", async () => {
    await afficher({ surPhoto: true });
    const barre = document.querySelector("header")!;
    expect(barre.className).toContain("sur-photo");
    expect(barre.className).toContain("transparente");

    Object.defineProperty(window, "scrollY", { value: 300, configurable: true });
    fireEvent.scroll(window);
    expect(barre.className).toContain("sur-photo");
    expect(barre.className).not.toContain("transparente");
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  });

  it("garde son fond hors du tableau de bord", async () => {
    await afficher();
    expect(document.querySelector("header")!.className).not.toContain("sur-photo");
  });

  it("retire la navigation latérale pendant les Paramètres", async () => {
    await afficher();
    expect(document.querySelector("aside.coq-side")).not.toBeNull();
    cleanup();
    await afficher({ sansBarreLaterale: true });
    expect(document.querySelector("aside.coq-side")).toBeNull();
  });

  it("« Créer une boutique » ouvre une création, plus une duplication", async () => {
    await afficher();
    fireEvent.click(screen.getAllByRole("button", { name: "Changer d'espace de travail" })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: "Créer une boutique" })[0]);
    const fenetre = screen.getByRole("dialog");
    expect(fenetre.textContent).not.toMatch(/dupliquer|copie/i);
    // L'activité d'abord : pas encore de champ pour le nom.
    expect(fenetre.textContent).toContain("Quelle est son activité ?");
    expect(screen.queryByLabelText("Nom de la pharmacie")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Pharmacie/ }));
    // Puis le nom, aux mots du métier, et ce que devient l'abonnement.
    expect(fenetre.textContent).toContain("Votre pharmacie");
    expect(fenetre.textContent).toContain("activé à vie");
    expect((screen.getByLabelText("Nom de la pharmacie") as HTMLInputElement).value).toBe("");
  });
});
