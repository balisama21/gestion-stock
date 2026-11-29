/**
 * « 15:00 » : L'HEURE D'UN INSTANT, SANS RECRÉER LE FORMATEUR
 *
 * `toLocaleTimeString` construit un formateur à chaque appel, ce qui
 * coûte une cinquantaine de fois l'écriture elle-même. L'agenda et le
 * journal de l'Accueil écrivent une heure par ligne : un formateur
 * unique, gardé ici, les sert toutes. Même résultat, caractère pour
 * caractère (voir `formateurNombre.ts` pour les montants).
 */

let formateurHeure: Intl.DateTimeFormat | null = null;

export function heureMinute(instant: Date | string | number): string {
  const d = instant instanceof Date ? instant : new Date(instant);
  // `format` lève une erreur sur une date invalide ; `toLocaleTimeString`
  // écrivait « Invalid Date ». On garde ce comportement.
  if (Number.isNaN(d.getTime())) return String(d);
  formateurHeure ??= new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return formateurHeure.format(d);
}
