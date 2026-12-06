import { resteDuCommande } from "./commandes";

/**
 * CE QUE POSSÈDE LA BOUTIQUE, AUJOURD'HUI.
 *
 * Le compte de résultat dit ce que la boutique GAGNE sur une période ;
 * il ne dit pas ce qu'elle a. Une boutique peut être bénéficiaire et
 * n'avoir presque rien en caisse : l'argent dort dans le stock, ou chez
 * des clients qui n'ont pas encore payé. Ce calcul le montre.
 *
 *     argent en caisse
 *   + stock, au prix d'achat
 *   + ce que les clients doivent encore
 *   − ce qui reste à payer aux fournisseurs
 *   = valeur nette
 *
 * Chaque ligne reprend exactement le calcul de l'écran qui la détaille,
 * pour que les chiffres se recoupent d'un écran à l'autre :
 *   caisse        → `calculerTresorerie` (écran Capital & trésorerie)
 *   stock         → stock actuel × prix d'achat (écran Produits)
 *   à recevoir    → soldes des ventes et des commandes (Paiements à recevoir)
 *   à payer       → soldes des achats (écran Achats)
 *
 * Un stock négatif (vente enregistrée avant l'achat) ne compte pas comme
 * une dette : il vaut zéro ici, il se corrige à l'inventaire.
 */
export interface SourcesPatrimoine {
  caisse: number;
  produits: { stockActuel: number; prixAchat: number }[];
  ventes: { soldeDu: number }[];
  commandes: { statut_commande: string | null; reste_a_payer: number | null }[];
  achats: { soldeDu: number }[];
}

export interface Patrimoine {
  caisse: number;
  stock: number;
  aRecevoir: number;
  aPayer: number;
  valeurNette: number;
}

const positif = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function calculerPatrimoine(s: SourcesPatrimoine): Patrimoine {
  const stock = s.produits.reduce(
    (total, p) => total + positif(p.stockActuel) * positif(p.prixAchat),
    0,
  );
  const aRecevoir =
    s.ventes.reduce((total, v) => total + positif(v.soldeDu), 0) +
    s.commandes.reduce((total, c) => total + resteDuCommande(c), 0);
  const aPayer = s.achats.reduce((total, a) => total + positif(a.soldeDu), 0);

  return {
    caisse: s.caisse,
    stock,
    aRecevoir,
    aPayer,
    valeurNette: s.caisse + stock + aRecevoir - aPayer,
  };
}
