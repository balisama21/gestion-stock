import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FilActivite, type ActiviteAffichee } from "./FilActivite";
const lignes: ActiviteAffichee[] = Array.from({ length: 9 }, (_, i) => ({
  id: i,
  jour: `2026-12-${String(20 - i).padStart(2, "0")}`,
  heure: "12:00",
  texte: `Vente ${i}`,
  montant: i ? 6500 : 0,
  famille: "vente",
  action: "creation",
  acteur: "Vous",
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("activité compacte", () => {
  it("affiche trois puis six entrées au maximum et conserve toute l'activité", () => {
    const voir = vi.fn();
    const { container } = render(
      <FilActivite activites={lignes} montantsVisibles onToutVoir={voir} limite={99} />,
    );
    expect(container.querySelectorAll(".acc-evenement")).toHaveLength(3);
    expect(container.querySelectorAll(".acc-evenement-droite")).toHaveLength(0);
    expect(container.querySelectorAll(".acc-montant-discret")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Voir plus" }));
    expect(container.querySelectorAll(".acc-evenement")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: /Voir toute l/ }));
    expect(voir).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Voir moins" }));
    expect(container.querySelectorAll(".acc-evenement")).toHaveLength(3);
  });
  it("replie uniquement quand le bloc sort de l'écran et nettoie l'observateur", () => {
    let notify!: IntersectionObserverCallback;
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: IntersectionObserverCallback) {
          notify = cb;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const { container, unmount } = render(<FilActivite activites={lignes} montantsVisibles />);
    fireEvent.click(screen.getByRole("button", { name: "Voir plus" }));
    act(() =>
      notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver),
    );
    expect(container.querySelectorAll(".acc-evenement")).toHaveLength(6);
    act(() =>
      notify([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver),
    );
    expect(container.querySelectorAll(".acc-evenement")).toHaveLength(3);
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });
  it("ne propose pas plus avec peu d'actions et respecte les montants masqués", () => {
    const { container } = render(
      <FilActivite activites={lignes.slice(0, 2)} montantsVisibles={false} />,
    );
    expect(screen.queryByRole("button", { name: "Voir plus" })).toBeNull();
    expect(container.querySelectorAll(".acc-montant-discret")).toHaveLength(0);
  });
  it("réinitialise le nombre visible lors du changement de filtre", () => {
    const { container } = render(<FilActivite activites={lignes} montantsVisibles />);
    fireEvent.click(screen.getByRole("button", { name: "Voir plus" }));
    fireEvent.click(screen.getByRole("button", { name: "Ventes" }));
    expect(container.querySelectorAll(".acc-evenement")).toHaveLength(3);
  });
});

it("ouvre la ligne exacte et respecte les destinations interdites", () => {
  const ouvrir = vi.fn();
  const { rerender } = render(
    <FilActivite activites={lignes.slice(0, 1)} montantsVisibles onOuvrir={ouvrir} />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Vente 0/ }));
  expect(ouvrir).toHaveBeenCalledWith(lignes[0]);
  rerender(
    <FilActivite
      activites={lignes.slice(0, 1)}
      montantsVisibles
      onOuvrir={ouvrir}
      peutOuvrir={() => false}
    />,
  );
  expect(screen.queryByRole("button", { name: /Vente 0/ })).toBeNull();
});
it("les lignes d'un groupe ouvrent chacune leur propre action", () => {
  const ouvrir = vi.fn();
  const groupe = lignes
    .slice(0, 2)
    .map((l) => ({ ...l, jour: "2026-12-20", action: "modification" as const }));
  render(<FilActivite activites={groupe} montantsVisibles onOuvrir={ouvrir} />);
  fireEvent.click(screen.getByRole("button", { name: /2 ventes modifiées/ }));
  expect(ouvrir).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /Vente 1/ }));
  expect(ouvrir).toHaveBeenCalledWith(groupe[1]);
});
