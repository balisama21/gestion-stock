import { useCallback, useEffect, useState } from "react";
import { amenerALEcran } from "../lib/amenerALEcran";

/**
 * Amener un élément à l'écran APRÈS le rendu qui l'affiche.
 *
 * Ouvrir une fiche, c'est d'abord un changement d'état (la sélection),
 * puis un rendu qui fait apparaître la fiche. Un défilement demandé au
 * moment du changement d'état — même dans un `requestAnimationFrame` —
 * part souvent avant ce rendu : l'élément n'existe pas encore, et sur
 * téléphone, où la fiche est SOUS la liste, on restait en haut de la page
 * sans voir ce qu'on venait d'ouvrir. L'effet, lui, s'exécute après.
 *
 * Le défilement lui-même (sous l'en-tête, au-dessus de la barre du bas,
 * sans glisser si le système demande moins de mouvement) est celui de
 * `amenerALEcran`. Les fiches en `<Fiche>` n'ont pas besoin de ce hook :
 * elles se montrent seules à chaque ouverture.
 */
export function useDefilerVers(): (idElement: string) => void {
  const [demande, setDemande] = useState<{ id: string; n: number } | null>(null);

  useEffect(() => {
    if (!demande) return;
    // Un élément peut se prolonger dans un voisin : la ligne d'un tableau
    // et sa ligne dépliée (`<id>-suite`). Les deux doivent tenir à l'écran.
    amenerALEcran(
      document.getElementById(demande.id),
      document.getElementById(`${demande.id}-suite`),
    );
  }, [demande]);

  return useCallback((id: string) => setDemande((d) => ({ id, n: (d?.n ?? 0) + 1 })), []);
}
