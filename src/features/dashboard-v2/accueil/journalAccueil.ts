import { destinationDe } from "../../../lib/routageNotifications";
import type { Payment } from "../../../types";
import { ENTITES } from "../../../lib/activite";
import { dateDuJour } from "../../../lib/dates";
import { heureMinute } from "../../../lib/formateurDate";
import type { ActionActivite, ActiviteAffichee, FamilleActivite } from "./FilActivite";

/* ── Lecture du journal ──
   Le journal de la base (`journal_activite`) dit l'entité, l'action et
   l'auteur ; cette fonction en fait une ligne du fil. */

const FAMILLE_DE: Record<string, FamilleActivite> = {
  sales: "vente",
  orders: "vente",
  quotes: "vente",
  payments: "reglement",
  capital_apports: "reglement",
  purchases: "achat",
  expenses: "depense",
  products: "stock",
  clients: "client",
  deliveries: "livraison",
};

const NOM_DE: Record<string, string> = {
  sales: "Vente",
  orders: "Commande",
  quotes: "Devis",
  payments: "Règlement",
  capital_apports: "Apport",
  purchases: "Achat",
  expenses: "Dépense",
  products: "Produit",
  clients: "Client",
  deliveries: "Livraison",
};

export interface LigneJournalBrute {
  id: number;
  cree_le: string;
  entite: string;
  entite_id?: string | null;
  action: string;
  etiquette: string | null;
  montant: number | null;
  acteur_id: string | null;
}

export function versActivite(
  l: LigneJournalBrute,
  nomDeLActeur: (id: string | null) => string | null,
): ActiviteAffichee | null {
  const famille = FAMILLE_DE[l.entite];
  if (!famille) return null;
  const action: ActionActivite =
    l.action === "suppression"
      ? "suppression"
      : l.action === "modification"
        ? "modification"
        : "creation";
  const instant = new Date(l.cree_le);
  const quoi = l.etiquette?.trim();
  return {
    id: l.id,
    cible: ENTITES[l.entite]
      ? {
          onglet: ENTITES[l.entite].onglet,
          module: ENTITES[l.entite].module,
          reference: l.etiquette?.trim() ?? "",
          id: l.entite_id ?? undefined,
        }
      : undefined,
    jour: dateDuJour(instant),
    heure: heureMinute(instant),
    texte: quoi ? `${NOM_DE[l.entite]} · ${quoi}` : NOM_DE[l.entite],
    montant: l.montant,
    famille,
    action,
    acteur: nomDeLActeur(l.acteur_id),
  };
}

/** Le nom d'une famille au pluriel, et s'il s'accorde au féminin. */
const PLURIEL: Record<FamilleActivite, { nom: string; feminin: boolean }> = {
  vente: { nom: "ventes", feminin: true },
  reglement: { nom: "règlements", feminin: false },
  achat: { nom: "achats", feminin: false },
  depense: { nom: "dépenses", feminin: true },
  stock: { nom: "produits", feminin: false },
  client: { nom: "clients", feminin: false },
  livraison: { nom: "livraisons", feminin: true },
  autre: { nom: "éléments", feminin: false },
};

/** Plusieurs gestes identiques qui se suivent, montrés en une ligne. */
export interface PaquetActivite {
  cle: string;
  lignes: ActiviteAffichee[];
}

/**
 * Les gestes qui se suivent, de même famille, même action, même auteur
 * et même jour, rangés dans un même paquet. L'ordre est gardé.
 */
export function regrouperActivites(lignes: ActiviteAffichee[]): PaquetActivite[] {
  const paquets: PaquetActivite[] = [];
  for (const l of lignes) {
    const dernier = paquets[paquets.length - 1];
    const tete = dernier?.lignes[0];
    if (
      tete &&
      tete.jour === l.jour &&
      tete.famille === l.famille &&
      tete.action === l.action &&
      tete.acteur === l.acteur
    ) {
      dernier.lignes.push(l);
    } else {
      paquets.push({ cle: String(l.id), lignes: [l] });
    }
  }
  return paquets;
}

/** « 6 produits supprimés », « 3 ventes modifiées », « 4 ventes ». */
export function resumePaquet(lignes: ActiviteAffichee[]): string {
  const { famille, action } = lignes[0];
  const { nom, feminin } = PLURIEL[famille];
  const accord = feminin ? "es" : "s";
  const participe =
    action === "suppression"
      ? `supprimé${accord}`
      : action === "modification"
        ? `modifié${accord}`
        : famille === "stock" || famille === "client" || famille === "autre"
          ? `ajouté${accord}`
          : "";
  return `${lignes.length} ${nom}${participe ? ` ${participe}` : ""}`;
}

export type PaiementActivite = Partial<Pick<Payment, "id" | "numero" | "saleId" | "orderId">>;

/** Un règlement n'a pas de fiche autonome. Sa vente ou commande est déjà dans la portée visible. */
export function destinationActivite(a: ActiviteAffichee, paiements: PaiementActivite[]) {
  const cible = a.cible;
  if (!cible || (!cible.id && !cible.reference) || a.action === "suppression") return null;
  if (cible.onglet !== "paiements") {
    return destinationDe({ onglet: cible.onglet, cibleId: cible.id, reference: cible.reference });
  }
  const paiement = paiements.find((p) =>
    cible.id ? p.id === cible.id : p.numero === cible.reference,
  );
  if (paiement?.saleId) return destinationDe({ onglet: "ventes", cibleId: paiement.saleId });
  if (paiement?.orderId) return destinationDe({ onglet: "commandes", cibleId: paiement.orderId });
  return null;
}
