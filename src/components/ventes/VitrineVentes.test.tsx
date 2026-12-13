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

describe("résumé compact des ventes", () => {
  it("compare les deux montants de paiement indépendamment du chiffre d’affaires net", () => {
    const { container } = render(
      <VitrineVentes onNouvelleVente={() => {}} chiffreAffaires={1250}
        marge={250} encaisse={700} resteAEncaisser={300} />,
    );
    expect(screen.getByText("1 250 Ar")).toBeTruthy();
    expect(screen.getByText("+250 Ar")).toBeTruthy();
    expect(screen.getByText("700 Ar")).toBeTruthy();
    expect(screen.getByText("300 Ar")).toBeTruthy();
    const parts = container.querySelectorAll<HTMLElement>(".vv-repartition span");
    expect([...parts].map((part) => part.style.flexGrow)).toEqual(["700", "300"]);
  });

  it("ne révèle aucun montant masqué par la barre ou les légendes", () => {
    const { container, rerender } = render(
      <VitrineVentes onNouvelleVente={() => {}} chiffreAffaires={900} encaisse={600} />,
    );
    expect(container.querySelector(".vv-repartition")).toBeNull();
    expect(screen.queryByText("Reste à encaisser")).toBeNull();
    expect(screen.queryByText("Marge")).toBeNull();
    rerender(<VitrineVentes onNouvelleVente={() => {}} resteAEncaisser={300} />);
    expect(screen.queryByText("Encaissé")).toBeNull();
    expect(container.querySelector(".vv-repartition")).toBeNull();
    expect(screen.getByText("300 Ar")).toBeTruthy();
  });

  it("garde le signe de la marge et ne dessine pas de part pour un montant nul", () => {
    const { container, rerender } = render(
      <VitrineVentes onNouvelleVente={() => {}} marge={-500} encaisse={0} resteAEncaisser={0} />,
    );
    expect(screen.getByText("-500 Ar")).toBeTruthy();
    expect(container.querySelector(".vv-repartition")).toBeNull();
    rerender(<VitrineVentes onNouvelleVente={() => {}} encaisse={900} resteAEncaisser={0} />);
    expect(container.querySelectorAll(".vv-repartition span")).toHaveLength(1);
    expect(container.querySelector(".vv-repartition .vv-reste")).toBeNull();
  });
});
