/**
 * L'ÉCRITURE FRANÇAISE D'UN NOMBRE, SANS RECRÉER LE FORMATEUR
 *
 * Créer un `Intl.NumberFormat` coûte cher : une cinquantaine de fois le
 * prix de son `format`. Le recréer pour chaque montant affiché — et une
 * page Stock en affiche quelque 400 — ralentissait chaque ouverture de
 * page. Un seul formateur par réglage de décimales, gardé ici, sert
 * désormais tous les montants de l'application.
 */

const formateurs = new Map<string, Intl.NumberFormat>();

function formateur(min: number | undefined, max: number): Intl.NumberFormat {
  const cle = `${min ?? ""}|${max}`;
  let f = formateurs.get(cle);
  if (!f) {
    f = new Intl.NumberFormat(
      "fr-FR",
      min === undefined
        ? { maximumFractionDigits: max }
        : { minimumFractionDigits: min, maximumFractionDigits: max },
    );
    formateurs.set(cle, f);
  }
  return f;
}

/**
 * « 12 500 », « 2,50 » : le nombre écrit à la française.
 *
 * L'espace fine insécable U+202F que place la locale française entre
 * les milliers ne survit ni à un encodage sur un octet ni à tous les
 * éditeurs ; elle devient l'espace insécable ordinaire U+00A0, qui se
 * voit pareil et garde « 6 » et « 500 » sur la même ligne.
 *
 * Sans `min`, les décimales vont jusqu'à `max` sans traînée de zéros.
 */
export function ecrireNombre(valeur: number, max: number, min?: number): string {
  return formateur(min, max)
    .format(valeur)
    .replace(/\u202f/g, "\u00a0");
}
