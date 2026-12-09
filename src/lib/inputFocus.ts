/** Sur mobile/tactile, ouvrir un écran ne doit pas ouvrir le clavier logiciel. */
export function canAutoFocusInput(): boolean {
  if (typeof window === "undefined") return false;
  return !window.matchMedia?.("(pointer: coarse), (hover: none), (max-width: 1023px)").matches;
}

/** Réservé aux changements d'écran, ouvertures et réinitialisations de filtres.
 * Les interactions directes avec un champ et les raccourcis clavier restent natifs.
 */
export function focusInputIfAppropriate(element: HTMLElement | null, options?: FocusOptions): void {
  if (canAutoFocusInput()) element?.focus(options);
}

/** Radix choisit normalement le premier champ ; sur tactile, viser le panneau accessible. */
export function focusPanelOnTouch(event: Event): void {
  if (event.defaultPrevented || canAutoFocusInput()) return;
  event.preventDefault();
  if (event.currentTarget instanceof HTMLElement)
    event.currentTarget.focus({ preventScroll: true });
}
