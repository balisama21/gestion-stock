import type { Conditionnement, ConditionnementDeLigne } from "./lib/conditionnements";

export type LocaleSetting = "FR" | "US";

export interface Product {
  id: string; // UUID interne (relations, clé primaire)
  numero: string; // ID court d'affichage, e.g. P001, P002
  designation: string; // Base name e.g. "cahier"
  variantSuffix: string; // Subscript price e.g. "₁₀₀₀" or "[Fournisseur A]"
  displayName: string; // e.g. "cahier₁₀₀₀"
  prixAchatACompleter?: boolean;
  prixAchat: number;
  prixVenteDefaut: number; // Default selling price
  fournisseur: string;
  stockInitial: number;
  stockActuel: number;
  stockReserve: number;
  stockDisponible: number;
  seuilAlerte: number;
  // Ajoutes a l etape 4. Purement descriptifs : ils ne touchent ni au
  // stock ni au prix, et s ecrivent donc hors du chemin RPC.
  sku: string | null;
  codeBarres: string | null;
  categoryId: string | null;
  supplierId: string | null;
  description: string | null;
  unite: string | null;
  tvaRate: number | null;
  stockMax: number | null;
  typeProduit: string;
  statut: string;
  /**
   * « auto » : le prix de vente suit le prix d'achat. « manuel » : il est
   * figé, et aucun achat ne le recalculera.
   */
  modePrix: string;
  /** Le taux propre a ce produit. Null = herite de sa categorie, puis de la boutique. */
  tauxMarge: number | null;
  /**
   * Carton, sac, pack… propres a ce produit. Le stock reste compte en
   * `unite` ; voir `lib/conditionnements.ts`.
   */
  conditionnements: Conditionnement[];
}

export interface Purchase {
  id: string; // UUID interne
  numero: string; // ID court d'affichage, e.g. ACH001
  date: string; // YYYY-MM-DD
  productId: string;
  designation: string;
  quantite: number;
  prixAchatUnit: number;
  totalAchat: number;
  fournisseur: string; // Nom saisi a la main, conserve
  supplierId: string | null; // Fiche fournisseur, quand l achat y est rattache
  impactTresorerie: number;
  // Ajoutes a l etape 5. Entretenus par la base : montantPaye est la
  // somme des reglements verses, les deux autres en decoulent.
  montantPaye: number;
  soldeDu: number;
  statutPaiement: string;
  dateEcheance: string | null;
  /** Qui a enregistre la ligne. Sert au journal d activite. */
  auteurId?: string | null;
  /** Achete au carton, au sac… `quantite` reste en unites de base. */
  conditionnement?: ConditionnementDeLigne | null;
}

export interface Sale {
  id: string; // UUID interne
  numero: string; // ID court d'affichage, e.g. V001
  date: string; // YYYY-MM-DD
  productId: string;
  designation: string;
  quantite: number;
  prixVenteUnit: number; // Manually editable per sale
  totalVente: number;
  prixAchatUnitRef: number;
  totalAchatRef: number;
  margeEnAttente?: boolean;
  margeTotale: number;
  vendeur: string; // Selected seller
  clientCredit?: string; // Optional credit client (nom libre)
  clientId?: string | null; // Optional link to a Client record
  // Ajoute a l etape 6. Les lignes passees ensemble au comptoir partagent
  // ce lien. Nul = vendue seule, ce qui est le cas de toutes les ventes
  // enregistrees avant cette etape.
  ticketId?: string | null;
  /**
   * La part que la boutique garde sur une prestation.
   *
   * Elle est COMPRISE dans `totalVente` : elle ne s'y ajoute pas, et
   * ne change donc ni la caisse ni la marge. Zéro sur une vente
   * ordinaire, c'est-à-dire presque partout.
   */
  commission: number;
  montantPaye: number;
  montantRembourse: number;
  /**
   * La part du total annulée par des avoirs (`sales.montant_avoire`). Le
   * reste dû en tient compte en base : solde = total − payé − avoiré.
   */
  montantAvoire: number;
  soldeDu: number;
  statutCredit: "Payé" | "Partiel" | "Impayé";
  /** Qui a enregistre la ligne (`sales.owner_id`). Sert au journal d activite. */
  auteurId?: string | null;
  /**
   * « commande » pour une ligne issue d'une commande livrée, fabriquée pour
   * les calculs (voir `lignesDesCommandesLivrees`). Absent : une vraie vente.
   */
  origine?: "commande";
  /**
   * Quand la ligne a ete ecrite, horodatage complet.
   *
   * A ne pas confondre avec `date`, qui est le jour COMMERCIAL de la
   * vente. Les deux coincident presque toujours, mais pas quand on
   * saisit la journee apres la fermeture : une boutique qui ferme a
   * minuit passe enregistre ses ventes du 14 a une heure du matin le
   * 15. L'affichage doit donc comparer les deux avant d'annoncer une
   * heure, sans quoi il daterait la vente de sa saisie.
   */
  saisieLe?: string;
  /** Vendue au carton, au sac… `quantite` reste en unites de base. */
  conditionnement?: ConditionnementDeLigne | null;
}

export interface Payment {
  id: string; // UUID interne
  numero: string; // ID court d'affichage, e.g. PAY001
  orderId: string | null;
  saleId: string | null;
  montant: number;
  methode: string;
  reference: string | null;
  note: string | null;
  createdAt: string;
}

export interface Expense {
  id: string; // UUID interne
  numero: string; // ID court d'affichage, e.g. DEP001
  date: string; // YYYY-MM-DD
  vendeur: string;
  type: "Achat de stock" | "Retrait d'argent" | "Autre dépense";
  montant: number;
  note: string;
  impactTresorerieGlobale: number;
  // Ajoutes a l etape 9. Le poste dit a quoi l argent a servi, le
  // prestataire a qui il a ete verse. Nuls = depense non rangee, ce
  // qui est le cas de toutes celles enregistrees avant.
  categoryId?: string | null;
  providerId?: string | null;
  /** Le compte, ou la fiche hors equipe, de qui a effectue la depense. */
  membreId?: string | null;
  personneId?: string | null;
  /** Le chemin de la photo du recu dans le seau documents. */
  justificatif?: string | null;
  /** Qui a enregistre la ligne (`expenses.owner_id`). Sert au journal d activite. */
  auteurId?: string | null;
}

export interface CapitalApport {
  id: string;
  date: string; // YYYY-MM-DD
  montant: number;
  source: string; // e.g. "Apport Associé", "Injection Trésorerie"
  note?: string;
  /** Qui a enregistre la ligne. Sert au journal d activite. */
  auteurId?: string | null;
}

/**
 * Qui est un « vendeur » pour la boutique.
 *
 *  - `responsable` : celui qui tient le compte. Il vend aussi, mais ce
 *    qu'il encaisse est déjà dans sa caisse : il n'a pas de « poche » à
 *    rendre, et ne doit pas être présenté comme un vendeur de l'équipe.
 *  - `membre` : un collaborateur invité, avec son compte et son rôle.
 *  - `sans_compte` : un nom écrit sur des ventes ou des dépenses, sans
 *    compte derrière — un ancien membre, ou un nom saisi à la main.
 */
export type NatureVendeur = "responsable" | "membre" | "sans_compte";

export interface Seller {
  id: string;
  nom: string;
  /** Absente : traité comme un membre, comme avant que la nature existe. */
  nature?: NatureVendeur;
  /** Le rôle d'un membre invité : « vendeur », « manager »… */
  role?: string | null;
  statut: "Actif" | "Inactif";
  totalVentesMontant: number;
  totalVentesNombre: number;
  totalDepenses: number;
  /** Ce qu'il a déjà rendu à la caisse. */
  totalRemis: number;
  /**
   * Les avances sur salaire qu'il a prises sur la caisse qu'il détenait.
   *
   * Il garde alors de l'argent qu'il avait encaissé : il en détient
   * d'autant moins pour la boutique. Une avance payée depuis le coffre
   * ne compte pas ici — elle sort de la trésorerie sans toucher sa
   * poche.
   */
  totalAvancesSurCaisse: number;
  /**
   * Ce qu'il détient encore et n'a pas rendu.
   *
   * Ventes encaissées − ses dépenses − ses remises − ses avances prises
   * sur sa caisse. Un solde négatif est légitime : il veut dire que la
   * boutique lui doit de l'argent, parce qu'il a payé une dépense de sa
   * propre poche.
   */
  soldeNetEnPoche: number;
}

export interface CapitalSummary {
  capitalInitial: number;
  apportsTotal: number;
  ventesTotalEncaisse: number;
  achatsTotal: number;
  depensesVendeursTotal: number;
  /**
   * Ce qui est ressorti de la caisse par un remboursement.
   *
   * Déjà déduit de `tresorerieGlobaleActuelle` depuis toujours, mais
   * il n'était pas rendu : les cinq postes ci-dessus ne retombaient
   * donc PAS sur le total dès qu'un remboursement existait, et l'écran
   * Capital affichait une addition fausse. Aucun calcul n'a changé,
   * c'est la même valeur, simplement exposée.
   */
  remboursementsTotal: number;
  /** Les salaires et avances versés : de l'argent sorti de la caisse. */
  salairesTotal: number;
  tresorerieGlobaleActuelle: number;
  seuilAlerteTresorerie: number;
}

export interface StoreSettings {
  /** Présent uniquement sur une boutique Tantana éligible au modèle optique. */
  boutiqueFactureOptiqueId?: string;
  storeName: string;
  subtitle: string;
  suppliers: string[];
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  nifStat?: string;
  receiptFooter?: string;
  currencySymbol?: string;
  tvaRate?: number;
  enablePinSecurity?: boolean;
  masterPin?: string;
}

export type ActiveTab =
  | "dashboard"
  | "salle"
  | "inventaire"
  | "consigne"
  | "peremptions"
  | "ordonnancier"
  | "organismes"
  | "caisse"
  | "capital"
  | "produits"
  | "achats"
  | "factures_achat"
  | "agenda"
  | "vue_equipe"
  | "taches"
  | "rappels"
  | "devis"
  | "livraisons"
  | "ventes"
  | "facturation"
  | "vendeurs"
  | "salaires"
  | "depenses"
  | "notes_frais"
  | "statistiques"
  | "historique"
  | "rapports"
  | "assistant_ia"
  | "settings"
  | "nouveaux_produits"
  | "apports"
  | "ventes_jour"
  | "ventes_mois"
  | "commandes"
  | "clients"
  | "fournisseurs"
  | "prestataires"
  | "paiements";
