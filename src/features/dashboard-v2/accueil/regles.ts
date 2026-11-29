import { aUneEquipe } from "../../../lib/vendeurs";
import type { Seller } from "../../../types";

/**
 * LES RÈGLES DE L'ACCUEIL : CE QUI N'A RIEN À DIRE NE S'AFFICHE PAS
 *
 * Un bloc, une tuile ou un bouton sans données ni geste utile prend de
 * la place pour rien. Chaque règle ci-dessous dit quand une partie de
 * l'Accueil a quelque chose à montrer ; sinon, elle est cachée.
 */

/** Le vendeur en tête, s'il y a une équipe et qu'elle a vendu. */
export function vendeurEnTete(
  vendeurs: Pick<Seller, "nom" | "nature" | "totalVentesMontant">[],
): { nom: string; part: number } | null {
  // Pas d'équipe invitée : la tuile Équipe n'a rien à comparer.
  if (!aUneEquipe(vendeurs)) return null;
  const total = vendeurs.reduce((acc, v) => acc + Math.max(0, v.totalVentesMontant), 0);
  if (total <= 0) return null;
  const premier = [...vendeurs].sort((a, b) => b.totalVentesMontant - a.totalVentesMontant)[0];
  if (!premier || premier.totalVentesMontant <= 0) return null;
  return { nom: premier.nom, part: (premier.totalVentesMontant / total) * 100 };
}

/** Le bilan du mois n'a de sens que si le mois, ou le précédent, a bougé. */
export function bilanAMontrer(r: {
  marge: number;
  depenses: number;
  beneficePrecedent: number;
}): boolean {
  return r.marge !== 0 || r.depenses !== 0 || r.beneficePrecedent !== 0;
}

/** « Encaisser » ne sert que si un client doit encore quelque chose. */
export function resteAEncaisser(p: { aRecevoir: number; enRetard: number }): boolean {
  return p.aRecevoir + p.enRetard > 0;
}

/** Les entrées et sorties d'argent ne s'ouvrent que si de l'argent a bougé. */
export function argentAEteBouge(sources: {
  ventes: number;
  achats: number;
  depenses: number;
  reglements: number;
}): boolean {
  return sources.ventes + sources.achats + sources.depenses + sources.reglements > 0;
}

const MOIS_COURTS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

/** Le mois précédent, en abrégé : « oct. » pour un jour de novembre. */
export function moisPrecedentCourt(jour: string): string {
  const mois = Number(jour.slice(5, 7)) - 1;
  return MOIS_COURTS[(mois + 11) % 12];
}
