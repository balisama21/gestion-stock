/** Sérialise les lectures : une rafale en cours demande une seule relecture.
 * La relecture commence après la rafale, pour inclure les écritures récentes.
 * Créer une instance par compte/boutique ; ne jamais partager les résultats.
 */
export function regrouperLectures(lire: () => Promise<void>): () => Promise<void> {
  let enCours: Promise<void> | null = null;
  let redemande = false;
  return () => {
    redemande = true;
    if (!enCours) {
      enCours = Promise.resolve().then(async () => {
        try {
          while (redemande) {
            redemande = false;
            await lire();
          }
        } finally {
          enCours = null;
        }
      });
    }
    return enCours;
  };
}
