/**
 * LA PAGE D'IMPRESSION D'UN DOCUMENT v2
 *
 * Une feuille sort sur une A4 sans marge : les marges vivent dans le
 * bloc lui-même. Un ROULEAU sort sur une page à sa largeur (80 ou
 * 58 mm) et à la hauteur exacte du ticket, mesurée : il se termine avec
 * le dernier trait, sans page blanche ni code-barres rejeté plus loin.
 *
 * DEUX ERREURS CORRIGÉES ICI, constatées sur téléphone :
 *
 * — la règle était retirée juste après `window.print()`. Sur un PC,
 *   l'appel bloque jusqu'à la fin de l'impression et cela marchait ;
 *   sur Android il rend la main AUSSITÔT, et la règle disparaissait
 *   avant que la page ne soit mise en pages : le ticket sortait sur une
 *   A4. La règle reste donc posée tant que la fenêtre du document est
 *   ouverte — `retirerPageDImpression`, appelée quand elle se ferme ;
 * — `size: 80mm auto` n'est pas une valeur valide (`auto` ne se
 *   combine pas avec une longueur) : le navigateur ignorait la
 *   déclaration entière. La hauteur est maintenant celle du ticket.
 *
 * La règle est dans `@media print` : à l'écran, elle ne fait rien.
 *
 * L'application garde sa propre fonction `imprimerDocument`
 * (`src/lib/documentExport.ts`) pour les documents de la v1.
 *
 * Fichier à part et non dans `DocumentPreview` : un module qui
 * exporte à la fois un composant et une fonction casse le
 * rechargement à chaud de React.
 */

const ID = "page-d-impression-document";

/** Un pixel CSS vaut 1/96 de pouce, soit 25,4/96 mm. */
const MM_PAR_PX = 25.4 / 96;

export interface Rouleau {
  largeurMm: number;
  /** Le ticket affiché, pour en mesurer la hauteur. */
  ticket: HTMLElement | null;
}

/**
 * La règle `@page` du document : une A4 sans marge, ou un rouleau à la
 * hauteur du ticket. `offsetHeight` ignore la mise à l'échelle de
 * l'aperçu : c'est bien la hauteur réelle du ticket.
 */
export function reglePage(rouleau?: Rouleau | null): string {
  if (!rouleau) return "size: A4; margin: 0;";
  const hauteurPx = rouleau.ticket?.offsetHeight ?? 0;
  // Deux millimètres de rab : un arrondi ne doit pas pousser la
  // dernière ligne sur une seconde page.
  const hauteurMm = hauteurPx > 0 ? Math.ceil(hauteurPx * MM_PAR_PX) + 2 : null;
  return hauteurMm
    ? `size: ${rouleau.largeurMm}mm ${hauteurMm}mm; margin: 0;`
    : `size: ${rouleau.largeurMm}mm 297mm; margin: 0;`;
}

/** Pose (ou remplace) la page d'impression du document affiché. */
export function poserPageDImpression(rouleau?: Rouleau | null): void {
  let style = document.getElementById(ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = ID;
    document.head.appendChild(style);
  }
  style.textContent = `@media print { @page { ${reglePage(rouleau)} } }`;
}

/** À la fermeture de la fenêtre du document : la page redevient celle de l'application. */
export function retirerPageDImpression(): void {
  document.getElementById(ID)?.remove();
}

/**
 * Imprime le document affiché. La page est reposée au moment du clic —
 * le ticket a pu changer de hauteur depuis (logo chargé, devise
 * changée) — puis laissée en place : voir plus haut.
 *
 * Avec une simple largeur (ticket de pharmacie, relevé de caisse, bons
 * du bar) : il n'y a pas de fenêtre de document pour la retirer à la
 * fermeture. Le ticket mesuré est le `.printable-receipt` affiché, et la
 * règle part après l'impression (`afterprint`) — jamais avant.
 */
export function imprimerFeuille(rouleau?: Rouleau | number | null): void {
  if (typeof rouleau === "number") {
    poserPageDImpression({
      largeurMm: rouleau,
      ticket: document.querySelector<HTMLElement>(".printable-receipt"),
    });
    const style = document.getElementById(ID);
    window.addEventListener(
      "afterprint",
      () => {
        if (document.getElementById(ID) === style) style?.remove();
      },
      { once: true },
    );
  } else {
    poserPageDImpression(rouleau);
  }
  window.print();
}
