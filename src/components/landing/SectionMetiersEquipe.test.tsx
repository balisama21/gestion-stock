import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SectionMetiersEquipe } from "./SectionMetiersEquipe";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Carrousel des métiers", () => {
  const boutons = () => within(screen.getByRole("navigation", { name: "Choisir un métier" }));

  it("affiche les trois activités disponibles et garde le détail de l’équipe", () => {
    render(<SectionMetiersEquipe />);
    expect(boutons().getAllByRole("button")).toHaveLength(3);
    expect(
      boutons().getByRole("button", { name: "Boutique standard" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByRole("heading", { name: "Tenez votre stock sans deviner" })).toBeTruthy();
    expect(screen.getByText("Voir les rôles disponibles")).toBeTruthy();
    expect(screen.queryByText("Autres métiers")).toBeNull();
    expect(screen.queryByText(/Illustrations générées/)).toBeNull();
    expect(within(screen.getByRole("article")).getByText(/Données fictives/)).toBeTruthy();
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

  it("reste sur la scène choisie sans défilement automatique et garde les flèches", () => {
    vi.useFakeTimers();
    render(<SectionMetiersEquipe />);
    act(() => vi.advanceTimersByTime(30_000));
    expect(
      boutons().getByRole("button", { name: "Boutique standard" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.queryByRole("button", { name: /défilement|pause/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Métier suivant" }));
    act(() => vi.advanceTimersByTime(30_000));
    expect(boutons().getByRole("button", { name: "Pharmacie" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Métier précédent" }));
    expect(
      boutons().getByRole("button", { name: "Boutique standard" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });
});
