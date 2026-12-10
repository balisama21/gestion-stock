import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VitrineVentes } from "./VitrineVentes";

afterEach(cleanup);

describe("portrait de la vitrine Ventes", () => {
  it("conserve l'affichage ordinaire tant qu'une photo privée n'est pas chargée", () => {
    const { container } = render(<VitrineVentes onNouvelleVente={() => {}} />);
    expect(container.querySelector(".vv-personnage--photo")).toBeNull();
    expect(container.querySelector(".vv-decor:not(.vv-decor--portrait)")).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Suivi commandes" })).toBeTruthy();
  });

  it("conserve le cercle V5 et déplace seulement le raccourci Encaisser", () => {
    const encaisser = vi.fn();
    const { container } = render(<VitrineVentes portraitSrc="blob:photo-privee" onNouvelleVente={() => {}}
      onEncaisser={encaisser} chiffreAffaires={100} />);
    expect(container.querySelector(".vv-decor--portrait .vv-disque")).toBeTruthy();
    expect(container.querySelector(".vv-vendeur")?.getAttribute("src")).toBe("blob:photo-privee");
    const bouton = screen.getByRole("button", { name: "Encaisser" });
    expect(bouton.classList.contains("vv-cercle--encaisser-deplace")).toBe(true);
    fireEvent.click(bouton);
    expect(encaisser).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Suivi commandes" })).toBeNull();
    expect(screen.getByRole("region", { name: "Ventes en un coup d’œil" })).toBeTruthy();
  });
});
