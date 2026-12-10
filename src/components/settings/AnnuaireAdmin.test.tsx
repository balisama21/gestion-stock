import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AnnuaireAdmin, type CompteConnecte, type PageConnectes, type SourceAnnuaire } from "./AnnuaireAdmin";

const opticien: CompteConnecte = {
  id: "opticien", nom: "Profil de démo", email: "optique@example.test",
  inscrit_le: "2026-08-06T09:10:00+03:00", nb_boutiques: 1,
  boutiques_connues: [{ nom: "Optique Mika", possede: true }, { nom: "Optique Annexe", possede: false }],
};
const sansBoutique: CompteConnecte = {
  ...opticien, id: "second", email: "second@example.test", nb_boutiques: 0, boutiques_connues: [],
};

function afficher() {
  const source = {
    liste: vi.fn<SourceAnnuaire["liste"]>().mockResolvedValue({ lignes: [], suite: false }),
    connectes: vi.fn<SourceAnnuaire["connectes"]>().mockResolvedValue({ lignes: [opticien], suite: false }),
    fiche: vi.fn<SourceAnnuaire["fiche"]>().mockResolvedValue(null),
    ip: vi.fn<SourceAnnuaire["ip"]>().mockResolvedValue(null),
  };
  render(<AnnuaireAdmin source={source} />);
  const bouton = () => screen.getByRole("button", { name: "E-mails et boutiques" });
  const panneau = () => screen.getByRole("region", { name: "Comptes déjà connectés" });
  const champ = () => within(panneau()).getByRole("searchbox");
  return { source, bouton, panneau, champ };
}

afterEach(cleanup);

describe("sélecteur e-mail unique", () => {
  it("n’appelle la liste d’e-mails qu’à l’ouverture et ouvre la fiche directement", async () => {
    const { source, bouton, panneau } = afficher();
    expect(bouton().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(opticien.email)).toBeNull();
    expect(source.connectes).not.toHaveBeenCalled();

    fireEvent.click(bouton());
    expect(bouton().getAttribute("aria-expanded")).toBe("true");
    const option = await within(panneau()).findByRole("button", { name: /optique@example.test/ });
    expect(option.textContent).toContain("Optique Mika · Optique Annexe (équipe)");
    expect(within(panneau()).queryByRole("combobox")).toBeNull();
    fireEvent.click(option);

    const titre = await screen.findByRole("heading", { name: "Profil de démo" });
    expect(document.activeElement).toBe(titre);
    expect(source.fiche).toHaveBeenCalledWith(opticien.id, expect.any(AbortSignal));
    expect(source.ip).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Retour aux comptes" }));
    expect(bouton().getAttribute("aria-expanded")).toBe("false");
  });

  it("cherche par boutique à la saisie sans laisser les anciens résultats sélectionnables", async () => {
    const { source, bouton, panneau, champ } = afficher();
    source.connectes.mockImplementation(async (q) => ({
      lignes: q === "absent" ? [] : q === "Optique Mika" ? [opticien] : [opticien, sansBoutique], suite: false,
    }));
    fireEvent.change(screen.getByLabelText("Statut de la boutique"), { target: { value: "actif" } });
    fireEvent.click(bouton());
    await within(panneau()).findByText("Sans boutique");
    fireEvent.change(champ(), { target: { value: "Optique Mika" } });
    expect(within(panneau()).queryByText(sansBoutique.email)).toBeNull();
    await within(panneau()).findByText(opticien.email);
    expect(source.connectes).toHaveBeenCalledWith("Optique Mika", 0, expect.any(AbortSignal));
    fireEvent.change(champ(), { target: { value: "absent" } });
    await within(panneau()).findByText("Aucun compte trouvé.");
  });

  it("ferme au clic extérieur ou à Échap, et abandonne une réponse encore en vol", async () => {
    const { source, bouton, champ } = afficher();
    let signal: AbortSignal | undefined;
    source.connectes.mockImplementationOnce((_q, _page, ajout) => {
      signal = ajout;
      return new Promise<PageConnectes>(() => {});
    });
    fireEvent.click(bouton());
    champ().focus();
    fireEvent.keyDown(champ(), { key: "Escape" });
    expect(document.activeElement).toBe(bouton());
    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole("region", { name: "Comptes déjà connectés" })).toBeNull();
    fireEvent.click(bouton());
    await screen.findByText(opticien.email);
    fireEvent.pointerDown(screen.getByRole("heading", { name: "Comptes et boutiques" }));
    expect(bouton().getAttribute("aria-expanded")).toBe("false");
  });

  it("conserve la pagination et permet de relancer une page en erreur", async () => {
    const { source, bouton, panneau } = afficher();
    source.connectes
      .mockResolvedValueOnce({ lignes: [opticien], suite: true })
      .mockRejectedValueOnce(new Error("indisponible"))
      .mockResolvedValueOnce({ lignes: [sansBoutique], suite: false });
    fireEvent.click(bouton());
    fireEvent.click(await within(panneau()).findByRole("button", { name: "Suivant" }));
    await within(panneau()).findByRole("alert");
    fireEvent.click(within(panneau()).getByRole("button", { name: "Réessayer" }));
    await within(panneau()).findByText(sansBoutique.email);
    expect(within(panneau()).getByText("Page 2")).toBeTruthy();
    fireEvent.click(within(panneau()).getByRole("button", { name: "Précédent" }));
    await waitFor(() => expect(source.connectes).toHaveBeenLastCalledWith("", 0, expect.any(AbortSignal)));
  });
});
