import { describe, expect, it } from "vitest";
import { choisirPortraitVentes } from "./portraitVentes";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const utilisateur = "utilisateur-a";
const perso = { portraitVentes: { version: "v5", boutiqueId: A } };
const boutique = { id: A, marque_id: null, personnalisation: perso };

describe("choisirPortraitVentes", () => {
  it("renvoie le chemin privé uniquement pour la boutique configurée sur Tantana", () => {
    expect(choisirPortraitVentes(boutique, utilisateur, "www.tantana-suite.com")).toEqual({
      utilisateurId: utilisateur,
      chemin: `${A}/habillage/ventes/portrait-v5.webp`,
    });
  });

  it.each(["mg-kinvest.com", "kinvest.mg", "tantana-preview.netlify.app", "localhost", ""])(
    "ignore le réglage sur le domaine %s",
    (hote) => expect(choisirPortraitVentes(boutique, utilisateur, hote)).toBeUndefined(),
  );

  it("ignore une copie, une boutique en marque blanche et l'absence de session", () => {
    expect(choisirPortraitVentes({ ...boutique, id: B }, utilisateur, "tantana-suite.com")).toBeUndefined();
    expect(choisirPortraitVentes({ ...boutique, marque_id: "kinvest" }, utilisateur, "tantana-suite.com")).toBeUndefined();
    expect(choisirPortraitVentes(boutique, null, "tantana-suite.com")).toBeUndefined();
  });

  it("n'accepte aucun chemin ou URL arbitraire dans le réglage", () => {
    expect(choisirPortraitVentes({ ...boutique, personnalisation: { portraitVentes: "https://cdn.example/portrait.webp" } }, utilisateur, "tantana-suite.com")).toBeUndefined();
    expect(choisirPortraitVentes({ ...boutique, personnalisation: { portraitVentes: { ...perso.portraitVentes, chemin: `${B}/photo.webp` } } }, utilisateur, "tantana-suite.com")?.chemin)
      .toBe(`${A}/habillage/ventes/portrait-v5.webp`);
  });
});
