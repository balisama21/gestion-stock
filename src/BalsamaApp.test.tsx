import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const { auth, precharger, modules } = vi.hoisted(() => ({
  auth: {
    user: null as { id: string } | null,
    profile: null as { pin_hash: string } | null,
    loading: false,
    isPasswordRecovery: false,
  },
  precharger: vi.fn(),
  modules: { importe: 0 },
}));

vi.mock("./hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("./lib/lectureEspace", () => ({ prechargerEspace: precharger }));
vi.mock("./hooks/useSessionTimeout", () => ({ useSessionTimeout: () => {} }));
vi.mock("./components/ui/sonner", () => ({ Toaster: () => null }));
vi.mock("./components/AuthPage", () => ({
  AuthPage: () => <h1>Accueil public fictif</h1>,
}));
vi.mock("./components/PinLockScreen", () => ({
  PinLockScreen: ({ onUnlock }: { onUnlock: () => void }) => (
    <button onClick={onUnlock}>Déverrouiller</button>
  ),
}));
vi.mock("./EspaceBoutique", () => {
  modules.importe += 1;
  return { default: () => <h1>Espace de la boutique fictive</h1> };
});

import App from "./BalsamaApp";

describe("Démarrage de Tantana et de ses marques", () => {
  beforeEach(() => {
    auth.user = null;
    auth.profile = null;
    auth.loading = false;
    auth.isPasswordRecovery = false;
    precharger.mockClear();
  });
  afterEach(cleanup);

  it("affiche la vitrine sans charger le code de la boutique", async () => {
    render(<App />);
    expect(await screen.findByText("Accueil public fictif")).toBeTruthy();
    expect(modules.importe).toBe(0);
    expect(precharger).not.toHaveBeenCalled();
  });

  it("ne monte pas l'espace pendant une réinitialisation", async () => {
    auth.user = { id: "recuperation-fictive" };
    auth.isPasswordRecovery = true;
    render(<App />);
    expect(await screen.findByText("Réinitialisation de mot de passe en cours")).toBeTruthy();
    expect(screen.queryByText("Espace de la boutique fictive")).toBeNull();
    expect(modules.importe).toBe(0);
  });

  it("charge l'espace avec une session et préserve le verrou PIN", async () => {
    auth.user = { id: "demo" };
    auth.profile = { pin_hash: "test" };
    let { container } = render(<App />);
    const contenu = await screen.findByText("Espace de la boutique fictive");
    expect(modules.importe).toBe(1);
    expect(precharger).toHaveBeenCalledWith("demo");
    expect(contenu.closest("[inert]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Déverrouiller" }));
    expect(container.querySelector("[inert]")).toBeNull();
    expect(screen.getByText("Espace de la boutique fictive")).toBe(contenu);
  });
});
