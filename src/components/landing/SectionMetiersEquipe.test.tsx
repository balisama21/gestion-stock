import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionMetiersEquipe } from "./SectionMetiersEquipe";

let reduire = false;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", undefined);
  vi.stubGlobal("matchMedia", () => ({
    matches: reduire,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  reduire = false;
});

describe("Carrousel des métiers", () => {
  const boutons = () => within(screen.getByRole("navigation", { name: "Choisir un métier" }));
  const avance = () => act(() => vi.advanceTimersByTime(8_500));

  it("affiche les trois activités disponibles et garde le détail de l’équipe", () => {
    render(<SectionMetiersEquipe />);
    expect(boutons().getAllByRole("button")).toHaveLength(3);
    expect(
      boutons().getByRole("button", { name: "Boutique standard" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByRole("heading", { name: "Tenez votre stock sans deviner" })).toBeTruthy();
    expect(screen.getByText("Voir les rôles disponibles")).toBeTruthy();
    expect(screen.getByText("Restaurant / bar · Bientôt")).toBeTruthy();
  });

  it("change de métier au clic, aux flèches et au balayage", () => {
    const { container } = render(<SectionMetiersEquipe />);
    const pharmacie = boutons().getByRole("button", { name: "Pharmacie" });
    fireEvent.click(pharmacie);
    expect(screen.getByRole("heading", { name: "Repérez les lots à surveiller" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Pharmacie, 2 sur 3");
    fireEvent.keyDown(pharmacie, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { name: "Gardez un œil sur chaque table" })).toBeTruthy();
    const viewport = container.querySelector(".viewport")!;
    fireEvent.touchStart(viewport, { changedTouches: [{ clientX: 200, clientY: 70 }] });
    fireEvent.touchEnd(viewport, { changedTouches: [{ clientX: 110, clientY: 72 }] });
    expect(screen.getByRole("heading", { name: "Tenez votre stock sans deviner" })).toBeTruthy();
    expect(container.querySelectorAll("article[inert]")).toHaveLength(2);
  });

  it("défile, peut être arrêté et s’arrête après une sélection manuelle", () => {
    render(<SectionMetiersEquipe />);
    avance();
    expect(boutons().getByRole("button", { name: "Pharmacie" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Mettre le défilement en pause" }));
    avance();
    expect(boutons().getByRole("button", { name: "Pharmacie" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Lancer le défilement automatique" }));
    avance();
    expect(
      boutons().getByRole("button", { name: "Bar-karaoké" }).getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(boutons().getByRole("button", { name: "Boutique standard" }));
    avance();
    expect(
      boutons().getByRole("button", { name: "Boutique standard" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("désactive le défilement avec la préférence de mouvement réduit", () => {
    reduire = true;
    render(<SectionMetiersEquipe />);
    avance();
    expect(
      boutons().getByRole("button", { name: "Boutique standard" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.queryByRole("button", { name: "Mettre le défilement en pause" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Métier suivant" }));
    expect(boutons().getByRole("button", { name: "Pharmacie" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });
});
