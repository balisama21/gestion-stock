import { DOMAINES_PAR_DEFAUT, normaliserHote } from "../../lib/marque";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PortraitVentesActif {
  utilisateurId: string;
  chemin: string;
}

/**
 * Ne transporte qu'un chemin du stockage privé. Le réglage est lié à une
 * boutique précise : ni une copie des réglages, ni le même propriétaire
 * dans une autre boutique ne suffit à activer ce visuel.
 */
export function choisirPortraitVentes(
  boutique: { id: string; marque_id?: string | null; personnalisation: unknown } | null,
  utilisateurId: string | null | undefined,
  hote: string,
): PortraitVentesActif | undefined {
  if (!utilisateurId || !boutique || boutique.marque_id !== null ||
      !UUID.test(boutique.id) || !DOMAINES_PAR_DEFAUT.includes(normaliserHote(hote))) return;
  const perso = boutique.personnalisation;
  if (!perso || typeof perso !== "object" || Array.isArray(perso) || !("portraitVentes" in perso)) return;
  const portrait = perso.portraitVentes;
  if (!portrait || typeof portrait !== "object" || Array.isArray(portrait) ||
      !("boutiqueId" in portrait) || portrait.boutiqueId !== boutique.id ||
      !("version" in portrait) || portrait.version !== "v5") return;
  return { utilisateurId, chemin: `${boutique.id}/habillage/ventes/portrait-v5.webp` };
}
