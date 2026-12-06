import { supabase } from "./supabase";

/**
 * LA GRATUITÉ DE LANCEMENT, VUE DE L'APPLICATION.
 *
 * La décision vit en base, dans `reglages_plateforme` (migration
 * 20261206120000_gratuite_de_lancement) : `store_is_locked()` la lit avant
 * toute autre règle. Ce fichier la reproduit pour que l'interface sache,
 * comme le serveur, si une boutique est ouverte — il ne protège rien.
 *
 *   debut nul        : pas de gratuité, règles habituelles ;
 *   fin nulle        : gratuité « jusqu'à nouvel ordre » ;
 *   fin passée       : chacun garde DELAI_REPRISE_JOURS pour s'abonner,
 *                      puis les règles habituelles reprennent.
 *
 * Si la règle change en base, elle change ici, dans le même geste.
 */
export interface EtatGratuite {
  debut: string | null;
  fin: string | null;
}

/** Le délai laissé à chacun pour s'abonner, une fois la gratuité finie. */
export const DELAI_REPRISE_JOURS = 30;

const JOUR_MS = 86_400_000;

export type PhaseGratuite =
  /** Pas de gratuité : essais et abonnements comme avant. */
  | { phase: "aucune" }
  /** Tout est ouvert. `fin` : la date annoncée, ou null si rien n'est annoncé. */
  | { phase: "en-cours"; fin: Date | null }
  /** La gratuité est finie ; tout reste ouvert jusqu'à `abonnerAvant`. */
  | { phase: "reprise"; abonnerAvant: Date };

export function phaseGratuite(
  etat: EtatGratuite | null | undefined,
  maintenant: number = Date.now(),
): PhaseGratuite {
  if (!etat?.debut || new Date(etat.debut).getTime() > maintenant) return { phase: "aucune" };
  if (!etat.fin) return { phase: "en-cours", fin: null };

  const fin = new Date(etat.fin);
  if (maintenant < fin.getTime()) return { phase: "en-cours", fin };

  const abonnerAvant = new Date(fin.getTime() + DELAI_REPRISE_JOURS * JOUR_MS);
  if (maintenant < abonnerAvant.getTime()) return { phase: "reprise", abonnerAvant };
  return { phase: "aucune" };
}

/** Vrai tant que la gratuité, ou le délai qui la suit, garde les boutiques ouvertes. */
export function gratuiteOuvreLesBoutiques(
  etat: EtatGratuite | null | undefined,
  maintenant: number = Date.now(),
): boolean {
  return phaseGratuite(etat, maintenant).phase !== "aucune";
}

/**
 * L'échéance à annoncer (cloche, facturation), une fois la gratuité prise
 * en compte : aucune pendant la gratuité, au plus tôt la fin du délai de
 * reprise ensuite. Une échéance nulle (activation à vie) le reste.
 */
export function echeanceEffective(
  echeance: Date | null,
  etat: EtatGratuite | null | undefined,
  maintenant: number = Date.now(),
): Date | null {
  if (!echeance) return null;
  const p = phaseGratuite(etat, maintenant);
  if (p.phase === "en-cours") return null;
  if (p.phase === "reprise" && echeance.getTime() < p.abonnerAvant.getTime()) {
    return p.abonnerAvant;
  }
  return echeance;
}

/**
 * Lit le réglage en base. Toute erreur — migration pas encore appliquée,
 * réseau — vaut « pas de gratuité » : l'interface retombe sur les règles
 * habituelles, celles que la base appliquait avant.
 */
export async function lireEtatGratuite(): Promise<EtatGratuite | null> {
  try {
    const { data, error } = await supabase.rpc("etat_gratuite");
    if (error || !data || data.length === 0) return null;
    return { debut: data[0].gratuite_debut, fin: data[0].gratuite_fin };
  } catch {
    return null;
  }
}
