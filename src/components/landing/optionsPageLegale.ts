import { redirect } from "@tanstack/react-router";
import { hoteDuRendu, marqueCourante } from "../../lib/marque";
import { lienCanonique } from "../../lib/seo";
import type { TexteLegal } from "./textesLegaux";

/**
 * En-tête et garde d'une page légale de la vitrine.
 *
 * Ces pages décrivent le service de l'éditeur : sur le domaine d'une
 * marque cliente, elles renvoient à son accueil plutôt que d'afficher
 * l'éditeur sous sa marque.
 */
export function optionsPageLegale(texte: TexteLegal, chemin: string) {
  return {
    beforeLoad: () => {
      if (!marqueCourante().parDefaut) throw redirect({ to: "/" });
    },
    head: () => {
      const canonique = lienCanonique(marqueCourante(), hoteDuRendu(), chemin);
      return {
        meta: [
          { title: texte.titreDePage },
          { name: "description", content: texte.description },
          { property: "og:title", content: texte.titreDePage },
          { property: "og:description", content: texte.description },
          { property: "og:url", content: canonique },
        ],
        links: [{ rel: "canonical", href: canonique }],
      };
    },
  };
}
