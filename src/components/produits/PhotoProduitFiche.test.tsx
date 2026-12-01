import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PhotoProduitFiche } from "./PhotoProduitFiche";
import { envoyerFichier, supprimerFichier } from "../../lib/stockageFichiers";
import type { Database } from "../../lib/database.types";

vi.mock("../../lib/stockageFichiers", () => ({
  adresseImageProduit: (p: string) => `/photos/${p}`,
  envoyerFichier: vi.fn(async () => ({ chemin: "boutique/produits/p/nouveau.png", error: null })),
  supprimerFichier: vi.fn(async () => ({ error: null })),
}));
vi.mock("./DetourerPhoto", () => ({ DetourerPhoto: () => null }));
const image = {
  id: "ancienne",
  product_id: "p",
  chemin: "boutique/produits/p/ancienne.png",
  ordre: 0,
} as Database["public"]["Tables"]["product_images"]["Row"];
const base = {
  nom: "Savon",
  productId: "p",
  storeId: "boutique",
  images: [image],
  modifiable: true,
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("photos depuis la fiche produit", () => {
  it("ne propose aucune écriture sans permission de modification", () => {
    render(<PhotoProduitFiche {...base} modifiable={false} onAdd={vi.fn()} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByText("Voir les photos"));
    expect(screen.queryByText("Remplacer")).toBeNull();
    expect(screen.queryByText("Importer")).toBeNull();
    expect(screen.queryByText("Supprimer la photo")).toBeNull();
  });
  it("envoie dans la boutique et le produit courants avant de retirer l’ancienne image", async () => {
    const ordre: string[] = [];
    const onAdd = vi.fn(async () => {
      ordre.push("ajout");
      return { error: null };
    });
    const onDelete = vi.fn(async () => {
      ordre.push("retrait");
      return { error: null };
    });
    render(<PhotoProduitFiche {...base} onAdd={onAdd} onDelete={onDelete} />);
    fireEvent.click(screen.getByText("Changer la photo"));
    fireEvent.click(screen.getByText("Remplacer"));
    const input = document.querySelector('input[type="file"]')!;
    const fichier = new File(["photo"], "savon.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [fichier] } });
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith("ancienne"));
    expect(envoyerFichier).toHaveBeenCalledWith("produits", "boutique", "produits/p", fichier);
    expect(onAdd).toHaveBeenCalledWith("p", "boutique/produits/p/nouveau.png", 0);
    expect(ordre).toEqual(["ajout", "retrait"]);
  });
  it("conserve l’original si le rattachement de la nouvelle photo échoue", async () => {
    const onDelete = vi.fn();
    render(
      <PhotoProduitFiche
        {...base}
        onAdd={async () => ({ error: "Enregistrement refusé" })}
        onDelete={onDelete}
      />,
    );
    fireEvent.click(screen.getByText("Changer la photo"));
    fireEvent.click(screen.getByText("Remplacer"));
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], "photo.png", { type: "image/png" })] },
    });
    await screen.findByText("Enregistrement refusé");
    expect(onDelete).not.toHaveBeenCalled();
    expect(supprimerFichier).toHaveBeenCalledWith("produits", "boutique/produits/p/nouveau.png");
  });
  it("une annulation de la confirmation ne supprime rien", async () => {
    const onDelete = vi.fn();
    render(<PhotoProduitFiche {...base} onAdd={vi.fn()} onDelete={onDelete} />);
    fireEvent.click(screen.getByText("Changer la photo"));
    fireEvent.click(screen.getByText("Supprimer la photo"));
    fireEvent.click(await screen.findByText("Annuler"));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(onDelete).not.toHaveBeenCalled();
  });
});
