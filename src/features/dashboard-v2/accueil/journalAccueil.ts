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
    jour: dateDuJour(instant),
    heure: heureMinute(instant),
    texte: quoi ? `${NOM_DE[l.entite]} · ${quoi}` : NOM_DE[l.entite],
    montant: l.montant,
    famille,
    action,
    acteur: nomDeLActeur(l.acteur_id),
  };
}
