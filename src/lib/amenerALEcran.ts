/**
 * AMENER UN BLOC À L'ÉCRAN, EN ENTIER, SOUS LES BARRES
 *
 * Ouvrir une fiche ne sert à rien si elle s'affiche hors de l'écran : sur
 * téléphone, elle vient SOUS la liste, et l'on restait en haut de la page
 * sans voir ce qu'on venait d'ouvrir. Sur PC, une fiche posée en haut de
 * sa colonne pouvait de même rester au-dessus d'une liste déjà parcourue.
 *
 * La règle, partout la même :
 *  — déjà entièrement visible entre l'en-tête et la barre du bas : on ne
 *    bouge rien (rien de plus agaçant qu'une page qui saute pour rien) ;
 *  — sinon, le DÉBUT du bloc vient se poser juste sous l'en-tête. Une
 *    fiche plus haute que l'écran se lit alors depuis son titre.
 *
 * L'en-tête collant et la barre de navigation du bas (téléphone) sont
 * mesurés à chaque appel : leur hauteur change avec l'encoche du
 * téléphone, et la barre du bas n'existe pas sur PC.
 *
 * Mouvement réduit demandé par le système : on y va d'un coup, sans
 * glisser. `instant` et non `auto` : `auto` suivrait le
 * `scroll-behavior: smooth` posé sur la page, et glisserait quand même.
 */

/** L'air laissé entre le bloc et les barres. */
const MARGE = 12;

function hauteurBarre(selecteur: string): number {
  const barre = document.querySelector<HTMLElement>(selecteur);
  if (!barre) return 0;
  if (getComputedStyle(barre).display === "none") return 0;
  return barre.getBoundingClientRect().height;
}

export function mouvementReduit(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * `suite` : un voisin qui prolonge le bloc et doit tenir à l'écran avec
 * lui — la ligne dépliée sous une ligne de tableau.
 */
export function amenerALEcran(
  element: HTMLElement | null | undefined,
  suite?: HTMLElement | null,
): void {
  if (!element) return;
  const haut = hauteurBarre(".app-bar-haut") + MARGE;
  const bas = window.innerHeight - hauteurBarre(".app-bar-bas") - MARGE;
  const r = element.getBoundingClientRect();
  const fin = suite ? suite.getBoundingClientRect().bottom : r.bottom;
  // Un bloc pas encore mis en page (hauteur nulle) n'a pas de position
  // fiable ; un bloc déjà tout entier à l'écran n'a pas à bouger.
  if (r.height > 0 && r.top >= haut && fin <= bas) return;
  // La marge haute suit l'en-tête réel : c'est elle que `scrollIntoView`
  // respecte pour poser le bloc sous la barre plutôt que derrière.
  element.style.scrollMarginTop = `${haut}px`;
  element.scrollIntoView?.({
    behavior: mouvementReduit() ? "instant" : "smooth",
    block: "start",
  });
}
