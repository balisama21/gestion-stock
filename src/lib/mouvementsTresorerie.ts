import type { CapitalApport, Expense, Payment, Purchase, Sale } from "../types";
import type { Database } from "./database.types";
import { dateDuJour } from "./dates";

type Tables = Database["public"]["Tables"];
export interface PiecesTresorerie {
  apports: CapitalApport[];
  ventes: Pick<
    Sale,
    "id" | "numero" | "date" | "designation" | "montantPaye" | "montantRembourse"
  >[];
  commandes: Pick<
    Tables["orders"]["Row"],
    "id" | "numero" | "montant_paye" | "montant_rembourse"
  >[];
  achats: Pick<Purchase, "id" | "numero" | "date" | "designation" | "montantPaye">[];
  depenses: Pick<Expense, "id" | "numero" | "date" | "type" | "note" | "montant">[];
  salaires: Pick<
    Tables["paiements_salaire"]["Row"],
    "id" | "numero" | "statut" | "montant" | "verse_le" | "employe" | "type"
  >[];
  paiements: Pick<
    Payment,
    "id" | "saleId" | "orderId" | "numero" | "createdAt" | "montant" | "methode"
  >[];
  fournisseurs: Pick<
    Tables["supplier_payments"]["Row"],
    "id" | "purchase_id" | "montant" | "date" | "methode"
  >[];
}

type Mouvement = {
  id: string;
  date: string | null;
  poste: "Apport" | "Vente" | "Commande" | "Achat" | "Dépense" | "Salaire" | "Remboursement";
  reference: string;
  detail: string;
  montant: number;
};
type Reglement = { id: string; date: string | null; montant: number; detail: string };

function jour(instant: string | null) {
  if (!instant) return null;
  const d = new Date(instant);
  return Number.isNaN(d.valueOf()) ? null : dateDuJour(d);
}

/** Même périmètre que calculerTresorerie. Les règlements expliquent le payé
 * de leur pièce, ils ne constituent jamais un second encaissement. */
export function mouvementsTresorerie(s: PiecesTresorerie) {
  const lignes: Mouvement[] = [];
  const reglements = new Map<string, Reglement[]>();
  function rattacher(cle: string, r: Reglement) {
    if (!r.montant) return;
    const existants = reglements.get(cle);
    if (existants) existants.push(r);
    else reglements.set(cle, [r]);
  }
  for (const p of s.paiements) {
    const cle = p.saleId ? "vente-" + p.saleId : p.orderId ? "commande-" + p.orderId : null;
    if (cle)
      rattacher(cle, {
        id: p.id,
        date: jour(p.createdAt),
        montant: p.montant,
        detail: [p.numero, p.methode].filter(Boolean).join(" · "),
      });
  }
  for (const p of s.fournisseurs) {
    rattacher("achat-" + p.purchase_id, {
      id: p.id,
      date: p.date,
      montant: -p.montant,
      detail: p.methode,
    });
  }
  function piece(m: Mouvement, rembourse = 0) {
    const paiements = reglements.get(m.id);
    if (m.montant) {
      if (
        paiements &&
        Math.abs(paiements.reduce((a, p) => a + p.montant, 0) - m.montant) < 0.000001
      ) {
        for (const p of paiements)
          lignes.push({
            ...m,
            id: m.id + "-" + p.id,
            date: p.date,
            montant: p.montant,
            detail: [m.detail, p.detail].filter(Boolean).join(" · "),
          });
      } else {
        // Anciens dossiers ou historique partiel. Ne pas inventer la date du versement.
        lignes.push({
          ...m,
          detail: [m.detail, "Cumul payé sur la pièce"].filter(Boolean).join(" · "),
        });
      }
    }
    if (rembourse)
      lignes.push({
        id: "retour-" + m.id,
        date: null,
        poste: "Remboursement",
        reference: m.reference,
        detail: m.poste + " · total remboursé",
        montant: -rembourse,
      });
  }
  for (const a of s.apports)
    if (a.montant)
      lignes.push({
        id: "apport-" + a.id,
        date: a.date,
        poste: "Apport",
        reference: a.source,
        detail: a.note ?? "",
        montant: a.montant,
      });
  for (const v of s.ventes)
    piece(
      {
        id: "vente-" + v.id,
        date: null,
        poste: "Vente",
        reference: v.numero,
        detail: v.designation,
        montant: v.montantPaye,
      },
      v.montantRembourse ?? 0,
    );
  for (const c of s.commandes)
    piece(
      {
        id: "commande-" + c.id,
        date: null,
        poste: "Commande",
        reference: c.numero,
        detail: "",
        montant: c.montant_paye,
      },
      c.montant_rembourse,
    );
  for (const a of s.achats)
    piece({
      id: "achat-" + a.id,
      date: null,
      poste: "Achat",
      reference: a.numero,
      detail: a.designation,
      montant: -a.montantPaye,
    });
  for (const d of s.depenses)
    if (d.montant)
      lignes.push({
        id: "depense-" + d.id,
        date: d.date,
        poste: "Dépense",
        reference: d.numero,
        detail: d.note || d.type,
        montant: -d.montant,
      });
  for (const p of s.salaires)
    if (p.statut === "versee" && Number(p.montant))
      lignes.push({
        id: "salaire-" + p.id,
        date: jour(p.verse_le),
        poste: "Salaire",
        reference: p.numero ?? "",
        detail: [p.employe, p.type].filter(Boolean).join(" · "),
        montant: -Number(p.montant),
      });
  return lignes.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}
