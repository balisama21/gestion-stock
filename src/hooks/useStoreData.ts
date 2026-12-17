import { regrouperLectures } from "../lib/regrouperLectures";
import { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from "react";
import { lireToutesLesPages, type ResultatLecture } from "../lib/lirePages";
import { facturesRemisesEnStockDepuis } from "../lib/ventes";
import { supabase } from "../lib/supabase";
import type { Database } from "../lib/database.types";
import type { Sale as AppSale } from "../types";
import type { PaiementSalaire, Salaire, StatutPaiement, TypePaiement } from "../lib/salaires";
import { conditionnementDeLigne } from "../lib/conditionnements";

type Product = Database["public"]["Tables"]["products"]["Row"];
type Sale = Database["public"]["Tables"]["sales"]["Row"];
type Purchase = Database["public"]["Tables"]["purchases"]["Row"];
type Expense = Database["public"]["Tables"]["expenses"]["Row"];
type Order = Database["public"]["Tables"]["orders"]["Row"] & {
  client?: Database["public"]["Tables"]["clients"]["Row"] | null;
  items?: Database["public"]["Tables"]["order_items"]["Row"][];
};
type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
type Client = Database["public"]["Tables"]["clients"]["Row"];
type CapitalApport = Database["public"]["Tables"]["capital_apports"]["Row"];
type Payment = Database["public"]["Tables"]["payments"]["Row"];
type Supplier = Database["public"]["Tables"]["suppliers"]["Row"];
type Provider = Database["public"]["Tables"]["providers"]["Row"];
type ProviderService = Database["public"]["Tables"]["provider_services"]["Row"];
type CustomField = Database["public"]["Tables"]["custom_field_definitions"]["Row"];
type Categorie = Database["public"]["Tables"]["categories"]["Row"];
type PersonneExterne = Database["public"]["Tables"]["personnes_externes"]["Row"];
type ImageProduit = Database["public"]["Tables"]["product_images"]["Row"];
type ReglementFournisseur = Database["public"]["Tables"]["supplier_payments"]["Row"];
type SaleRow = Database["public"]["Tables"]["sales"]["Row"];
type Devis = Database["public"]["Tables"]["quotes"]["Row"];
type LigneDevis = Database["public"]["Tables"]["quote_items"]["Row"];
type FactureAchat = Database["public"]["Tables"]["supplier_invoices"]["Row"];
type LigneFactureAchat = Database["public"]["Tables"]["supplier_invoice_items"]["Row"];

/** Ce qu'une facture reçue porte, à la saisie comme à la correction. */
export interface SaisieFactureAchat {
  supplier_id?: string | null;
  fournisseur: string;
  numero_fournisseur?: string | null;
  date: string;
  date_echeance?: string | null;
  total: number;
  montant_paye?: number;
  note?: string | null;
  /** Le chemin dans le seau « documents », jamais une adresse signée. */
  piece_jointe?: string | null;
  lignes: {
    product_id?: string | null;
    designation: string;
    quantite: number;
    unite?: string | null;
    prix_unitaire: number;
  }[];
}
type LivraisonRow = Database["public"]["Tables"]["deliveries"]["Row"];
type LivraisonInsert = Database["public"]["Tables"]["deliveries"]["Insert"];
type LivraisonUpdate = Database["public"]["Tables"]["deliveries"]["Update"];

/** Une ligne de la table `sales` telle que l'application la lit. */
const versVente = (row: SaleRow): AppSale => ({
  id: row.id,
  numero: row.numero ?? "",
  date: row.date,
  productId: row.product_id ?? "",
  designation: row.designation,
  quantite: row.quantite,
  prixVenteUnit: row.prix_vente_unit,
  totalVente: row.total_vente,
  commission: row.commission ?? 0,
  prixAchatUnitRef: row.prix_achat_unit_ref,
  totalAchatRef: row.total_achat_ref,
  margeEnAttente: row.marge_en_attente,
  margeTotale: row.marge_totale,
  vendeur: row.vendeur,
  clientCredit: row.client_credit ?? undefined,
  clientId: row.client_id,
  ticketId: row.ticket_id,
  montantPaye: row.montant_paye,
  montantRembourse: row.montant_rembourse,
  montantAvoire: row.montant_avoire ?? 0,
  soldeDu: row.solde_du,
  statutCredit: row.statut_credit as AppSale["statutCredit"],
  saisieLe: row.created_at,
  conditionnement: conditionnementDeLigne(row),
});

/**
 * Un message lisible plutôt que le jargon de Postgres.
 *
 * La base refuse deux fournisseurs — ou deux prestataires — de même nom
 * dans une boutique, par un index unique posé sur (store_id, lower(nom)).
 * Sans cette traduction, l'utilisateur lirait « duplicate key value
 * violates unique constraint idx_suppliers_store_nom », ce qui ne lui dit
 * ni ce qui s'est passé ni quoi faire.
 */
const traduireErreurTiers = (
  error: { code?: string; message: string } | null,
  tiers: "fournisseur" | "prestataire",
): string | null => {
  if (!error) return null;
  if (error.code === "23505") {
    return `Un ${tiers} porte déjà ce nom dans cette boutique.`;
  }
  return error.message;
};

/**
 * Les refus de la base sur un champ personnalisé, dits en français.
 *
 * Trois garde-fous peuvent se déclencher : la clé déjà prise sur la même
 * entité, la forme de la clé, et une liste de choix vide. Le message brut
 * de Postgres nomme la contrainte, ce qui ne sert qu'à celui qui l'a
 * écrite.
 */
const traduireErreurChampPerso = (
  error: { code?: string; message: string } | null,
): string | null => {
  if (!error) return null;
  if (error.code === "23505") {
    return "Un champ porte déjà ce nom pour cette fiche.";
  }
  if (error.message?.includes("custom_field_liste_a_des_options")) {
    return "Un champ de type liste doit proposer au moins un choix.";
  }
  if (error.message?.includes("cle_check") || error.message?.includes("_cle_")) {
    return "Le nom technique du champ est invalide.";
  }
  if (error.code === "42501") {
    return "Seul le propriétaire de la boutique peut définir des champs.";
  }
  return error.message;
};

/**
 * Les refus de la base sur une catégorie, dits en français.
 *
 * Deux garde-fous se déclenchent en pratique : le nom déjà pris au même
 * niveau, et la profondeur — une sous-catégorie ne peut pas elle-même
 * être rangée sous une sous-catégorie. Le second remonte d'un
 * déclencheur, donc sous la forme d'un message et non d'un code.
 */
const traduireErreurCategorie = (
  error: { code?: string; message: string } | null,
): string | null => {
  if (!error) return null;
  if (error.code === "23505") {
    return "Une catégorie porte déjà ce nom à ce niveau.";
  }
  if (error.message?.includes("sous-catégorie")) return error.message;
  return error.message;
};

/**
 * Les refus de la base sur un produit.
 *
 * La référence et le code-barres sont uniques par boutique : deux
 * produits partageant l'un ou l'autre seraient indiscernables au
 * scanner. Le message brut nomme l'index, ce qui ne dit rien au
 * commerçant — il faut deviner lequel des deux est en cause.
 */
const traduireErreurProduit = (error: { code?: string; message: string } | null): string | null => {
  if (!error) return null;
  if (error.code === "23505") {
    if (error.message?.includes("code_barres")) {
      return "Un autre produit porte déjà ce code-barres.";
    }
    if (error.message?.includes("sku")) {
      return "Un autre produit porte déjà cette référence.";
    }
    return "Cette valeur est déjà utilisée par un autre produit.";
  }
  return error.message;
};

/**
 * Le garde-fou posé en base parle déjà français et cite les montants ;
 * on le laisse passer tel quel. Ne sont traduits que les refus dont le
 * message d'origine est technique.
 */
const traduireErreurReglement = (
  error: { code?: string; message: string } | null,
): string | null => {
  if (!error) return null;
  if (error.code === "23514" && error.message?.includes("montant")) {
    return "Le montant du règlement doit être supérieur à zéro.";
  }
  if (error.code === "42501" || error.message?.includes("row-level security")) {
    return "Vous n'avez pas le droit d'enregistrer un règlement dans cette boutique.";
  }
  return error.message;
};

export type CleLectureSecondaire = "providerServices" | "supplierInvoiceItems" | "salaires";

export type EtatLectureSecondaire =
  { statut: "chargement" | "prete"; erreur: null } | { statut: "erreur"; erreur: string };

type LecturesSecondaires = Record<CleLectureSecondaire, EtatLectureSecondaire>;

const EN_CHARGEMENT = { statut: "chargement", erreur: null } as const;
const LECTURE_PRETE = { statut: "prete", erreur: null } as const;
const LECTURES_INITIALES: LecturesSecondaires = {
  providerServices: EN_CHARGEMENT,
  supplierInvoiceItems: EN_CHARGEMENT,
  salaires: EN_CHARGEMENT,
};

type PorteeLecture = { storeId: string | null; userId: string | null };
type EtatLectures = {
  portee: PorteeLecture | null;
  principalesPretes: boolean;
  erreurPrincipale: string | null;
  secondaires: LecturesSecondaires;
};

const LISTE_VIDE: never[] = [];
const LIVRAISONS_VIDES = new Map<string, string>();
const FACTURES_VIDES = new Set<string>();

function messageLecture(erreur: unknown): string {
  if (
    typeof erreur === "object" &&
    erreur !== null &&
    "message" in erreur &&
    typeof erreur.message === "string" &&
    erreur.message.trim()
  )
    return erreur.message;
  return "La lecture des données a échoué.";
}

export interface StoreData {
  products: Product[];
  sales: Sale[];
  purchases: Purchase[];
  expenses: Expense[];
  orders: Order[];
  clients: Client[];
  apports: CapitalApport[];
  payments: Payment[];
  suppliers: Supplier[];
  providers: Provider[];
  providerServices: ProviderService[];
  customFields: CustomField[];
  categories: Categorie[];
  /** Les vendeurs et intervenants hors equipe. Des contacts, pas des comptes. */
  personnesExternes: PersonneExterne[];
  productImages: ImageProduit[];
  supplierPayments: ReglementFournisseur[];
  /** Les devis de la boutique, du plus récent au plus ancien. */
  quotes: Devis[];
  /** Les courses de la boutique, de la plus proche à la plus ancienne. */
  deliveries: LivraisonRow[];
  /**
   * L'argent rendu à la caisse par les vendeurs.
   *
   * Ne touche pas la trésorerie — la vente y était déjà comptée. Ces
   * lignes ne servent qu'à faire baisser le solde en poche de celui qui
   * a remis.
   */
  remises: Database["public"]["Tables"]["remises_vendeur"]["Row"][];
  addRemise: (data: {
    vendeur: string;
    montant: number;
    date: string;
    note?: string | null;
  }) => Promise<{ error: string | null }>;
  deleteRemise: (id: string) => Promise<{ error: string | null }>;

  /**
   * Corriger le stock d un produit a la main.
   *
   * `delta` est un ECART, pas un nouveau total : +5 ajoute cinq unites,
   * -3 en retire trois. La base ecrit le chiffre et sa ligne de journal
   * ensemble, ou refuse les deux.
   */
  ajusterStock: (
    productId: string,
    delta: number,
    note?: string | null,
  ) => Promise<{ error: string | null }>;

  /**
   * Les fiches de salaire, et l'argent verse au titre du salaire.
   *
   * Les regles de lecture sont en base : un employe ne recoit ici que
   * ses propres lignes, le responsable les recoit toutes. L'ecran n'a
   * donc rien a filtrer — ce qu'il ne doit pas voir n'arrive pas.
   */
  salaires: Salaire[];
  paiementsSalaire: PaiementSalaire[];
  /**
   * L'instant de livraison de chaque commande livrée : celui du mouvement
   * de stock « commande_livraison » que `set_order_status` écrit. C'est la
   * date à laquelle une commande entre dans le chiffre d'affaires (voir
   * `lignesDesCommandesLivrees`). `orders.updated_at` ne convient pas : un
   * paiement reçu après la livraison le déplace.
   */
  livraisonsCommandes: ReadonlyMap<string, string>;
  /**
   * Les numéros de facture dont un avoir a remis les articles en stock
   * (mouvement « ajustement » noté « Avoir sur … »). Leur coût d'achat
   * revient au stock : voir `effetDesAvoirsSurLaMarge`.
   */
  facturesRemisesEnStock: ReadonlySet<string>;
  modifierVente: (args: ModificationVente) => Promise<{ error: string | null }>;
  addSalaire: (data: {
    employe: string;
    poste?: string | null;
    montant: number;
    debut_le: string;
    user_id?: string | null;
    note?: string | null;
  }) => Promise<{ error: string | null }>;
  updateSalaire: (
    id: string,
    data: Partial<Pick<Salaire, "employe" | "poste" | "montant" | "debut_le" | "fin_le" | "note">>,
  ) => Promise<{ error: string | null }>;
  deleteSalaire: (id: string) => Promise<{ error: string | null }>;
  addPaiementSalaire: (data: {
    employe: string;
    type: TypePaiement;
    montant: number;
    periode: string;
    statut: StatutPaiement;
    user_id?: string | null;
    motif?: string | null;
    depuis_la_caisse_du_vendeur?: boolean;
  }) => Promise<{ error: string | null }>;
  /** Approuver, refuser, verser, annuler : tout passe par le statut. */
  updatePaiementSalaire: (
    id: string,
    data: Partial<
      Pick<PaiementSalaire, "statut" | "motif_refus" | "montant" | "periode"> & {
        depuis_la_caisse_du_vendeur: boolean;
      }
    >,
  ) => Promise<{ error: string | null }>;
  deletePaiementSalaire: (id: string) => Promise<{ error: string | null }>;

  addDelivery: (
    data: Omit<LivraisonInsert, "store_id" | "created_by">,
  ) => Promise<{ error: string | null }>;
  updateDelivery: (id: string, data: LivraisonUpdate) => Promise<{ error: string | null }>;
  deleteDelivery: (id: string) => Promise<{ error: string | null }>;
  /**
   * Le livreur repasse et rend l'argent : c'est CE geste qui écrit les
   * règlements, pas la remise du colis. Tout ou rien — la caisse ne
   * doit pas rester à moitié à jour après un seul passage.
   */
  remettreArgentLivraisons: (
    ids: string[],
  ) => Promise<{ courses: number; total: number; error: string | null }>;

  /** Toutes les lignes de tous les devis, à répartir par `quote_id`. */
  quoteItems: LigneDevis[];
  /** Les factures reçues des fournisseurs, et leur détail. */
  supplierInvoices: FactureAchat[];
  supplierInvoiceItems: LigneFactureAchat[];
  /** Les pages de détail attendent leur propre lecture, pas l'accueil. */
  lecturesSecondaires: LecturesSecondaires;
  /** Vrai seulement après une lecture complète pour cette boutique ET cet utilisateur. */
  donneesPrincipalesPretes: boolean;
  loading: boolean;
  error: string | null;

  // CRUD Products
  addProduct: (
    data: Omit<Database["public"]["Tables"]["products"]["Insert"], "store_id" | "owner_id">,
  ) => Promise<{ error: string | null; id?: string | null }>;

  updateProduct: (
    id: string,
    data: {
      designation: string;
      prixAchat: number;
      prixVenteDefaut: number;
      fournisseur: string;
      seuilAlerte: number;
    },
  ) => Promise<{ error: string | null }>;

  // Suppression d'un ou plusieurs produits en une seule fois (même fonction
  // pour une suppression unique). Ne touche jamais à l'historique des
  // achats/ventes/commandes (liens automatiquement mis à NULL en base).
  deleteProducts: (ids: string[]) => Promise<{ error: string | null }>;

  // CRUD Sales
  /**
   * Un panier : plusieurs produits vendus en une fois. Chaque ligne
   * reste une vente à part entière — c'est `ticket_id` qui les relie —
   * et tout se joue dans une seule transaction : si une ligne échoue,
   * aucune n'est écrite.
   */
  addSaleTicket: (data: {
    tentative?: string;
    date: string;
    vendeur: string;
    client_credit?: string | null;
    client_id?: string | null;
    montant_paye_total: number;
    methode?: string | null;
    lignes: {
      /** Vide pour une prestation : la base n'y touche alors ni au stock ni au catalogue. */
      product_id: string;
      quantite: number;
      prix_vente_unit: number;
      /** Le libellé d'une prestation. Ignoré quand la ligne porte un produit. */
      designation?: string;
    }[];
  }) => Promise<{ ventes: AppSale[]; error: string | null }>;

  updateSale: (
    id: string,
    data: {
      quantite: number;
      total_vente?: number | null;
      client_credit?: string | null;
      client_id?: string | null;
    },
  ) => Promise<{ error: string | null }>;

  deleteSale: (id: string) => Promise<{ error: string | null }>;

  addPaymentToSale: (
    saleId: string,
    data: Omit<
      Database["public"]["Tables"]["payments"]["Insert"],
      "sale_id" | "order_id" | "store_id" | "recorded_by"
    >,
  ) => Promise<{ error: string | null }>;

  // Remboursement traçable : crée une ligne dans `refunds` (jamais de DELETE
  // sur `payments`). Bloqué côté base si montant > montant remboursable restant.
  refundSale: (
    saleId: string,
    montant: number,
    reason?: string,
  ) => Promise<{ error: string | null }>;

  // CRUD Purchases
  addPurchase: (data: {
    date: string;
    product_id: string | null;
    new_product?: {
      designation: string;
      variant_suffix: string;
      display_name: string;
      prix_vente_defaut: number;
      seuil_alerte: number;
    } | null;
    quantite: number;
    prix_achat_unit: number;
    fournisseur: string;
    /** La fiche de l'annuaire, quand l'achat y est rattaché. */
    supplier_id?: string | null;
    /** Ce qui sort de la caisse maintenant. Omis = réglé en totalité. */
    montant_paye?: number | null;
    date_echeance?: string | null;
    /**
     * Acheté au carton, au sac… sur un produit qui existe (`product_id`).
     * La base relit le facteur sur la fiche ; le total est `nombre` × `prix`.
     */
    conditionnement?: { id: string; nombre: number; prix: number } | null;
  }) => Promise<{ error: string | null }>;

  deletePurchase: (id: string) => Promise<{ error: string | null }>;
  /**
   * Corriger un achat deja enregistre.
   *
   * `montantRegle` dit ce qui est reellement paye APRES correction. Nul,
   * les reglements ne bougent pas — et la base refuse alors de faire
   * passer le total sous ce qui a deja ete verse.
   */
  updatePurchase: (
    id: string,
    data: {
      date: string;
      quantite: number;
      prixAchatUnit: number;
      fournisseur: string;
      /** La fiche de l'annuaire. `undefined` = laisser le rattachement tel quel. */
      supplier_id?: string | null;
      montantRegle?: number | null;
    },
  ) => Promise<{ error: string | null }>;

  // CRUD Expenses
  addExpense: (
    data: Omit<Database["public"]["Tables"]["expenses"]["Insert"], "store_id" | "owner_id">,
  ) => Promise<{ error: string | null }>;

  updateExpense: (
    id: string,
    data: Database["public"]["Tables"]["expenses"]["Update"],
  ) => Promise<{ error: string | null }>;

  deleteExpense: (id: string) => Promise<{ error: string | null }>;

  // CRUD Orders
  // PHASE 1 : commande + lignes + réservation de stock = une seule opération
  // atomique côté base (RPC create_order_with_items). Le statut (livraison /
  // annulation) passe par set_order_status, idempotent (double-clic sans effet).
  addOrder: (
    orderData: {
      client_id: string | null;
      note: string | null;
      date_livraison: string | null;
    },
    items: {
      product_id: string | null;
      designation: string;
      quantite: number;
      prix_vente_unit: number;
      prix_achat_unit: number;
    }[],
  ) => Promise<{ order: Order | null; error: string | null }>;

  updateOrder: (
    id: string,
    data: {
      statut_commande: Database["public"]["Enums"]["order_status"];
    },
  ) => Promise<{ error: string | null }>;

  deleteOrder: (id: string) => Promise<{ error: string | null }>;

  addPaymentToOrder: (
    orderId: string,
    data: Omit<
      Database["public"]["Tables"]["payments"]["Insert"],
      "order_id" | "sale_id" | "store_id" | "recorded_by"
    >,
  ) => Promise<{ error: string | null }>;

  // Remboursement traçable : crée une ligne dans `refunds` (jamais de DELETE
  // sur `payments`). Le paiement d'origine reste visible dans l'historique.
  // Bloqué côté base si montant > montant remboursable restant (paiements - remboursements déjà faits).
  refundOrder: (
    orderId: string,
    montant: number,
    reason?: string,
  ) => Promise<{ error: string | null }>;

  // CRUD Clients
  addClient: (
    data: Omit<Database["public"]["Tables"]["clients"]["Insert"], "store_id" | "created_by">,
  ) => Promise<{ client: Client | null; error: string | null }>;

  updateClient: (
    id: string,
    data: Database["public"]["Tables"]["clients"]["Update"],
  ) => Promise<{ error: string | null }>;

  deleteClient: (id: string) => Promise<{ error: string | null }>;

  // CRUD Fournisseurs
  addSupplier: (
    data: Omit<Database["public"]["Tables"]["suppliers"]["Insert"], "store_id" | "created_by">,
  ) => Promise<{ supplier: Supplier | null; error: string | null }>;

  updateSupplier: (
    id: string,
    data: Database["public"]["Tables"]["suppliers"]["Update"],
  ) => Promise<{ error: string | null }>;

  deleteSupplier: (id: string) => Promise<{ error: string | null }>;

  // CRUD Prestataires
  addProvider: (
    data: Omit<Database["public"]["Tables"]["providers"]["Insert"], "store_id" | "created_by">,
  ) => Promise<{ provider: Provider | null; error: string | null }>;

  updateProvider: (
    id: string,
    data: Database["public"]["Tables"]["providers"]["Update"],
  ) => Promise<{ error: string | null }>;

  deleteProvider: (id: string) => Promise<{ error: string | null }>;

  addProviderService: (
    providerId: string,
    data: Omit<
      Database["public"]["Tables"]["provider_services"]["Insert"],
      "store_id" | "created_by" | "provider_id"
    >,
  ) => Promise<{ error: string | null }>;

  deleteProviderService: (id: string) => Promise<{ error: string | null }>;

  // Champs personnalisés — définir la structure est réservé au
  // propriétaire, la RLS le vérifie aussi côté base.
  addCustomField: (
    data: Omit<
      Database["public"]["Tables"]["custom_field_definitions"]["Insert"],
      "store_id" | "created_by"
    >,
  ) => Promise<{ error: string | null }>;

  updateCustomField: (
    id: string,
    data: Database["public"]["Tables"]["custom_field_definitions"]["Update"],
  ) => Promise<{ error: string | null }>;

  deleteCustomField: (id: string) => Promise<{ error: string | null }>;

  // CRUD Personnes externes
  addPersonneExterne: (
    data: Omit<
      Database["public"]["Tables"]["personnes_externes"]["Insert"],
      "store_id" | "created_by"
    >,
  ) => Promise<{ personne: PersonneExterne | null; error: string | null }>;

  updatePersonneExterne: (
    id: string,
    data: Database["public"]["Tables"]["personnes_externes"]["Update"],
  ) => Promise<{ error: string | null }>;

  // CRUD Catégories — c'est-à-dire, depuis la brique 0, toutes les
  // listes personnalisables de la boutique : `usage` dit laquelle.
  addCategorie: (data: {
    nom: string;
    parent_id?: string | null;
    /** « produit », « depense » ou « type_fournisseur ». */
    usage?: string;
    ordre?: number;
    taux_marge?: number | null;
  }) => Promise<{ categorie: Categorie | null; error: string | null }>;

  updateCategorie: (
    id: string,
    data: Database["public"]["Tables"]["categories"]["Update"],
  ) => Promise<{ error: string | null }>;

  deleteCategorie: (id: string) => Promise<{ error: string | null }>;

  /**
   * Les colonnes purement DESCRIPTIVES d'un produit.
   *
   * La création et la modification passent par des fonctions RPC qui
   * verrouillent la ligne et appliquent la variation de stock de façon
   * atomique. Rien de ce qui suit ne touche au stock, au prix ni à la
   * caisse : une écriture directe suffit, et évite d'aller modifier la
   * signature d'une fonction qui est sur le chemin de l'argent.
   */
  updateProductDetails: (
    id: string,
    data: Database["public"]["Tables"]["products"]["Update"],
  ) => Promise<{ error: string | null }>;

  addProductImage: (
    productId: string,
    chemin: string,
    ordre?: number,
  ) => Promise<{ error: string | null }>;

  deleteProductImage: (id: string) => Promise<{ error: string | null }>;

  /**
   * Enregistre un règlement versé à un fournisseur.
   *
   * Pas de modification ni de suppression : la base ne les accorde
   * pas non plus. Un règlement versé ne se rature pas — le corriger
   * passera par une écriture inverse, traçable.
   */
  addSupplierPayment: (data: {
    purchase_id: string;
    montant: number;
    methode: string;
    date?: string;
    reference?: string | null;
    note?: string | null;
  }) => Promise<{ error: string | null }>;

  // Devis
  /**
   * Un devis et ses lignes s'écrivent ensemble ou pas du tout : un
   * document à moitié écrit se relirait comme un devis à moins de
   * lignes, donc à un total faux, sans que rien ne le signale.
   */
  addQuote: (data: {
    client_id?: string | null;
    client_nom: string;
    date: string;
    valide_jusqu_au?: string | null;
    note?: string | null;
    /** « devis » ou « proforma ». Absent, c'est un devis. */
    type?: string;
    /** La durée promise, figée au moment où la pièce a été établie. */
    duree_validite_jours?: number | null;
    lignes: {
      product_id?: string | null;
      designation: string;
      quantite: number;
      prix_unitaire: number;
    }[];
  }) => Promise<{ quote: Devis | null; error: string | null }>;

  updateQuote: (
    id: string,
    data: {
      client_id?: string | null;
      client_nom: string;
      date: string;
      valide_jusqu_au?: string | null;
      note?: string | null;
      type?: string;
      duree_validite_jours?: number | null;
      lignes: {
        product_id?: string | null;
        designation: string;
        quantite: number;
        prix_unitaire: number;
      }[];
    },
  ) => Promise<{ quote: Devis | null; error: string | null }>;

  setQuoteStatus: (
    id: string,
    statut: string,
    venteTicketId?: string | null,
  ) => Promise<{ error: string | null }>;

  deleteQuote: (id: string) => Promise<{ error: string | null }>;

  addSupplierInvoice: (
    data: SaisieFactureAchat,
  ) => Promise<{ facture: FactureAchat | null; error: string | null }>;
  updateSupplierInvoice: (
    id: string,
    data: SaisieFactureAchat,
  ) => Promise<{ facture: FactureAchat | null; error: string | null }>;
  deleteSupplierInvoice: (id: string) => Promise<{ error: string | null }>;

  /**
   * La part que la boutique garde sur une prestation.
   *
   * Elle est comprise dans le total : cette écriture ne touche ni la
   * caisse, ni la marge, ni le stock. Elle ne fait que dire quelle
   * PART du montant déjà encaissé revient à la boutique, pour que la
   * facture puisse la détailler.
   */
  fixerCommission: (saleId: string, montant: number) => Promise<{ error: string | null }>;

  // Apports
  addApport: (
    data: Omit<Database["public"]["Tables"]["capital_apports"]["Insert"], "store_id" | "owner_id">,
  ) => Promise<{ error: string | null }>;

  deleteApport: (id: string) => Promise<{ error: string | null }>;

  // Refresh
  refresh: () => Promise<void>;
}

/**
 * La ligne qu'on vient de créer, ajoutée tout de suite à la liste.
 *
 * Sans elle, le sélecteur qui l'a créée la choisissait avant de la
 * connaître : le champ restait vide jusqu'au rechargement, et le nom
 * n'apparaissait pas dans la liste.
 */
export function ajouterSiAbsente<T extends { id: string }>(liste: T[], ligne: T): T[] {
  return liste.some((l) => l.id === ligne.id) ? liste : [...liste, ligne];
}

export function useStoreData(storeId: string | null, userId: string | null): StoreData {
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  /** Les remises de caisse : l argent qu un vendeur a rendu. */
  const [remises, setRemises] = useState<Database["public"]["Tables"]["remises_vendeur"]["Row"][]>(
    [],
  );
  /** Les fiches de salaire et l argent verse a ce titre. */
  const [salaires, setSalaires] = useState<Salaire[]>([]);
  const [paiementsSalaire, setPaiementsSalaire] = useState<PaiementSalaire[]>([]);
  const [livraisonsCommandes, setLivraisonsCommandes] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
  const [facturesRemisesEnStock, setFacturesRemisesEnStock] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [orders, setOrders] = useState<Order[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [apports, setApports] = useState<CapitalApport[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [providerServices, setProviderServices] = useState<ProviderService[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [categories, setCategories] = useState<Categorie[]>([]);
  const [personnesExternes, setPersonnesExternes] = useState<PersonneExterne[]>([]);
  const [productImages, setProductImages] = useState<ImageProduit[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<ReglementFournisseur[]>([]);
  const [quotes, setQuotes] = useState<Devis[]>([]);
  const [quoteItems, setQuoteItems] = useState<LigneDevis[]>([]);
  const [supplierInvoices, setSupplierInvoices] = useState<FactureAchat[]>([]);
  const [supplierInvoiceItems, setSupplierInvoiceItems] = useState<LigneFactureAchat[]>([]);
  const [deliveries, setDeliveries] = useState<LivraisonRow[]>([]);
  const portee = useMemo(() => ({ storeId, userId }), [storeId, userId]);
  const [lectures, setLectures] = useState<EtatLectures>({
    portee: null,
    principalesPretes: false,
    erreurPrincipale: null,
    secondaires: LECTURES_INITIALES,
  });
  const porteeActive = useRef<PorteeLecture | null>(null);
  const porteeInitialisee = useRef<PorteeLecture | null>(null);
  const porteePrincipalesPretes = useRef<PorteeLecture | null>(null);
  const derniereLecture = useRef(0);

  // La portée est changée au commit, avant la résolution d'une ancienne lecture
  // ou d'une mutation commencée dans la boutique précédente.
  useLayoutEffect(() => {
    porteeActive.current = portee;
    return () => {
      porteeActive.current = null;
    };
  }, [portee]);

  const lireDonnees = useCallback(async () => {
    if (porteeActive.current !== portee) return;
    const lecture = ++derniereLecture.current;
    const lectureCourante = () =>
      porteeActive.current === portee && derniereLecture.current === lecture;

    if (porteeInitialisee.current !== portee) {
      porteeInitialisee.current = portee;
      setProducts([]);
      setSales([]);
      setPurchases([]);
      setExpenses([]);
      setRemises([]);
      setSalaires([]);
      setPaiementsSalaire([]);
      setLivraisonsCommandes(new Map());
      setFacturesRemisesEnStock(new Set());
      setOrders([]);
      setClients([]);
      setApports([]);
      setPayments([]);
      setSuppliers([]);
      setProviders([]);
      setProviderServices([]);
      setCustomFields([]);
      setCategories([]);
      setProductImages([]);
      setSupplierPayments([]);
      setQuotes([]);
      setQuoteItems([]);
      setSupplierInvoices([]);
      setSupplierInvoiceItems([]);
      setDeliveries([]);
      setLectures({
        portee,
        principalesPretes: false,
        erreurPrincipale: null,
        secondaires: LECTURES_INITIALES,
      });
    } else {
      // Même boutique : gardons les résultats déjà confirmés et les formulaires montés.
      setLectures((ancien) => {
        if (ancien.portee !== portee) return ancien;
        if (
          !ancien.erreurPrincipale &&
          !Object.values(ancien.secondaires).some((e) => e.statut === "erreur")
        )
          return ancien;
        const secondaires = { ...ancien.secondaires };
        for (const cle of Object.keys(secondaires) as CleLectureSecondaire[]) {
          if (secondaires[cle].statut === "erreur") secondaires[cle] = EN_CHARGEMENT;
        }
        return { ...ancien, erreurPrincipale: null, secondaires };
      });
    }

    if (!storeId || !userId) return;

    const lirePrincipales = async () => {
      try {
        const [
          productsRes,
          salesRes,
          purchasesRes,
          expensesRes,
          ordersRes,
          clientsRes,
          apportsRes,
          paymentsRes,
          suppliersRes,
          providersRes,
          customFieldsRes,
          categoriesRes,
          personnesExternesRes,
          productImagesRes,
          supplierPaymentsRes,
          quotesRes,
          quoteItemsRes,
          facturesAchatRes,
          deliveriesRes,
          remisesRes,
          paiementsSalaireRes,
          livraisonsRes,
          retoursAvoirsRes,
        ] = await Promise.all([
          lireToutesLesPages((a, b) =>
            supabase
              .from("products")
              .select("*")
              .eq("store_id", storeId)
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("sales")
              .select("*")
              .eq("store_id", storeId)
              .order("date", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("purchases")
              .select("*")
              .eq("store_id", storeId)
              .order("date", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("expenses")
              .select("*")
              .eq("store_id", storeId)
              .order("date", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("orders")
              .select("*, client:clients(*), items:order_items(*)")
              .eq("store_id", storeId)
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("clients")
              .select("*")
              .eq("store_id", storeId)
              .order("nom")
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("capital_apports")
              .select("*")
              .eq("store_id", storeId)
              .order("date", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("payments")
              .select("*")
              .eq("store_id", storeId)
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("suppliers")
              .select("*")
              .eq("store_id", storeId)
              .order("nom")
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("providers")
              .select("*")
              .eq("store_id", storeId)
              .order("nom")
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("custom_field_definitions")
              .select("*")
              .eq("store_id", storeId)
              .order("ordre")
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("categories")
              .select("*")
              .eq("store_id", storeId)
              .order("ordre")
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("personnes_externes")
              .select("*")
              .eq("store_id", storeId)
              .order("nom")
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("product_images")
              .select("*")
              .eq("store_id", storeId)
              .order("ordre")
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("supplier_payments")
              .select("*")
              .eq("store_id", storeId)
              .order("date", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),
          lireToutesLesPages((a, b) =>
            supabase
              .from("quotes")
              .select("*")
              .eq("store_id", storeId)
              .order("date", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),
          lireToutesLesPages((a, b) =>
            supabase
              .from("quote_items")
              .select("*")
              .eq("store_id", storeId)
              .order("ordre", { ascending: true })
              .order("id")
              .range(a, b),
          ),
          lireToutesLesPages((a, b) =>
            supabase
              .from("supplier_invoices")
              .select("*")
              .eq("store_id", storeId)
              .order("date", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),
          lireToutesLesPages((a, b) =>
            supabase
              .from("deliveries")
              .select("*")
              .eq("store_id", storeId)
              .order("date_prevue", { ascending: false, nullsFirst: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("remises_vendeur")
              .select("*")
              .eq("store_id", storeId)
              .order("date", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("paiements_salaire")
              .select("*")
              .eq("store_id", storeId)
              .order("periode", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("stock_movements")
              .select("id, reference_id, created_at")
              .eq("store_id", storeId)
              .eq("type_mouvement", "commande_livraison")
              .order("created_at", { ascending: true })
              .order("id")
              .range(a, b),
          ),

          lireToutesLesPages((a, b) =>
            supabase
              .from("stock_movements")
              .select("id, note")
              .eq("store_id", storeId)
              .eq("type_mouvement", "ajustement")
              .like("note", "Avoir sur %")
              .order("id")
              .range(a, b),
          ),
        ]);
        const premiereErreur = [
          productsRes,
          salesRes,
          purchasesRes,
          expensesRes,
          ordersRes,
          clientsRes,
          apportsRes,
          paymentsRes,
          suppliersRes,
          providersRes,
          customFieldsRes,
          categoriesRes,
          personnesExternesRes,
          productImagesRes,
          supplierPaymentsRes,
          quotesRes,
          quoteItemsRes,
          facturesAchatRes,
          deliveriesRes,
          remisesRes,
          paiementsSalaireRes,
          livraisonsRes,
          retoursAvoirsRes,
        ].find((r) => r.error)?.error;
        // Sur erreur, pas de bilan partiel ni de zéro inventé. Une liste vide
        // renvoyée sans erreur par la base reste en revanche un résultat valide.
        if (premiereErreur) throw premiereErreur;
        const parCommande = new Map<string, string>();
        // Plusieurs lignes d'une commande sont livrées dans la même transaction.
        for (const m of livraisonsRes.data ?? [])
          if (m.reference_id && !parCommande.has(m.reference_id))
            parCommande.set(m.reference_id, m.created_at);
        const facturesRemises = facturesRemisesEnStockDepuis(
          (retoursAvoirsRes.data ?? []).map((m) => m.note),
        );
        return () => {
          porteePrincipalesPretes.current = portee;
          setProducts(productsRes.data ?? []);
          setSales(salesRes.data ?? []);
          setPurchases(purchasesRes.data ?? []);
          setExpenses(expensesRes.data ?? []);
          setOrders((ordersRes.data ?? []) as Order[]);
          setClients(clientsRes.data ?? []);
          setApports(apportsRes.data ?? []);
          setPayments(paymentsRes.data ?? []);
          setSuppliers(suppliersRes.data ?? []);
          setProviders(providersRes.data ?? []);
          setCustomFields(customFieldsRes.data ?? []);
          setCategories(categoriesRes.data ?? []);
          setPersonnesExternes(personnesExternesRes.data ?? []);
          setProductImages(productImagesRes.data ?? []);
          setSupplierPayments(supplierPaymentsRes.data ?? []);
          setQuotes(quotesRes.data ?? []);
          setQuoteItems(quoteItemsRes.data ?? []);
          setSupplierInvoices(facturesAchatRes.data ?? []);
          setDeliveries(deliveriesRes.data ?? []);
          setRemises(remisesRes.data ?? []);
          setPaiementsSalaire(paiementsSalaireRes.data ?? []);
          setLivraisonsCommandes(parCommande);
          setFacturesRemisesEnStock(facturesRemises);
          setLectures((ancien) =>
            ancien.portee === portee
              ? { ...ancien, principalesPretes: true, erreurPrincipale: null }
              : ancien,
          );
        };
      } catch (erreur) {
        return () =>
          setLectures((ancien) =>
            ancien.portee === portee
              ? { ...ancien, erreurPrincipale: messageLecture(erreur) }
              : ancien,
          );
      }
    };

    const lireSecondaire = async <T>(
      cle: CleLectureSecondaire,
      lire: () => Promise<ResultatLecture<T>>,
      appliquer: (data: T[]) => void,
    ) => {
      const statut = (etat: EtatLectureSecondaire) =>
        setLectures((ancien) => {
          if (
            ancien.portee !== portee ||
            ancien.secondaires[cle] === etat ||
            (etat.statut === "erreur" && ancien.secondaires[cle].statut === "prete")
          )
            return ancien;
          return { ...ancien, secondaires: { ...ancien.secondaires, [cle]: etat } };
        });
      try {
        const { data, error } = await lire();
        if (error) throw error;
        return () => {
          appliquer(data ?? []);
          statut(LECTURE_PRETE);
        };
      } catch (erreur) {
        return () => statut({ statut: "erreur", erreur: messageLecture(erreur) });
      }
    };

    // Toutes les lectures démarrent ensemble. Seules les principales
    // retiennent l'accueil et ses chiffres. refresh() attend toujours tout,
    // y compris pour les opérations qui attendent sa résolution.
    const premiereLecture = porteePrincipalesPretes.current !== portee;
    const lecturesLancees = [
      lirePrincipales(),
      lireSecondaire(
        "providerServices",
        () =>
          lireToutesLesPages((a, b) =>
            supabase
              .from("provider_services")
              .select("*")
              .eq("store_id", storeId)
              .order("libelle")
              .order("id")
              .range(a, b),
          ),
        setProviderServices,
      ),
      lireSecondaire(
        "supplierInvoiceItems",
        () =>
          lireToutesLesPages((a, b) =>
            supabase
              .from("supplier_invoice_items")
              .select("*")
              .eq("store_id", storeId)
              .order("created_at", { ascending: true })
              .order("id")
              .range(a, b),
          ),
        setSupplierInvoiceItems,
      ),
      // Les regles de lecture filtrent deja : un employe ne recoit que
      // ses propres lignes, un responsable les recoit toutes.
      lireSecondaire(
        "salaires",
        () =>
          lireToutesLesPages((a, b) =>
            supabase
              .from("salaires")
              .select("*")
              .eq("store_id", storeId)
              .order("debut_le", { ascending: false })
              .order("created_at", { ascending: false })
              .order("id")
              .range(a, b),
          ),
        setSalaires,
      ),
    ];
    if (premiereLecture) {
      await Promise.all(
        lecturesLancees.map(async (lecture) => {
          const appliquer = await lecture;
          if (lectureCourante()) appliquer();
        }),
      );
    } else {
      // Une facture et ses lignes déjà affichées restent ensemble au
      // rafraîchissement ; pas de nouvel état intermédiaire dans l'éditeur.
      const appliquer = await Promise.all(lecturesLancees);
      if (lectureCourante()) appliquer.forEach((f) => f());
    }
  }, [portee, storeId, userId]);

  const fetchAll = useMemo(() => regrouperLectures(lireDonnees), [lireDonnees]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  // PRODUCTS
  const addProduct = useCallback(
    async (data: any) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `product-${Date.now()}-${Math.random()}`;

      // La fonction renvoie la ligne créée en entier ; on ne gardait que
      // l'erreur. L'identifiant sert maintenant à écrire la fiche
      // descriptive juste après, sur le produit qui vient de naître —
      // sans lui, il faudrait le retrouver à tâtons dans la liste
      // rechargée, ou créer d'abord puis rouvrir pour compléter.
      const { data: cree, error } = await supabase.rpc("create_product", {
        p_store_id: storeId,
        p_designation: data.designation,
        p_prix_achat: data.prix_achat_a_completer ? null : data.prix_achat,
        p_prix_vente_defaut: data.prix_vente_defaut,
        p_fournisseur: data.fournisseur ?? "",
        p_stock_initial: data.stock_initial ?? data.stock_actuel ?? 0,
        p_seuil_alerte: data.seuil_alerte ?? 0,
        p_variant_suffix: data.variant_suffix ?? "",
        p_display_name: data.display_name ?? data.designation,
        p_idempotency_key: idempotencyKey,
      });

      if (!error) fetchAll();

      const id =
        cree && typeof cree === "object" && "id" in cree
          ? ((cree as { id: string }).id ?? null)
          : null;

      return { error: error?.message ?? null, id };
    },
    [storeId, userId, fetchAll],
  );

  const updateProduct = useCallback(
    async (
      id: string,
      data: {
        designation: string;
        prixAchat: number;
        prixVenteDefaut: number;
        fournisseur: string;
        seuilAlerte: number;
      },
    ) => {
      const { error } = await supabase.rpc("update_product", {
        p_product_id: id,
        p_designation: data.designation,
        p_prix_achat: data.prixAchat,
        p_prix_vente_defaut: data.prixVenteDefaut,
        p_fournisseur: data.fournisseur,
        p_seuil_alerte: data.seuilAlerte,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const deleteProducts = useCallback(
    async (ids: string[]) => {
      const { error } = await supabase.rpc("delete_products", {
        p_product_ids: ids,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // SALES — RPC atomiques (stock verrouillé côté base, jamais calculé en React)
  const addSaleTicket = useCallback(
    async (data: {
      tentative?: string;
      date: string;
      vendeur: string;
      client_credit?: string | null;
      client_id?: string | null;
      montant_paye_total: number;
      methode?: string | null;
      lignes: {
        /** Vide pour une prestation : la base n'y touche alors ni au stock ni au catalogue. */
        product_id: string;
        quantite: number;
        prix_vente_unit: number;
        /** Le libellé d'une prestation. Ignoré quand la ligne porte un produit. */
        designation?: string;
        /**
         * Vendue au carton, au sac… La base relit le facteur sur la fiche
         * du produit et fait sortir `nombre` × facteur unités du stock ;
         * le total est `nombre` × `prix_conditionnement`, au centime près.
         */
        conditionnement_id?: string;
        nombre?: number;
        prix_conditionnement?: number;
      }[];
    }) => {
      if (!storeId || !userId) return { ventes: [], error: "Non autorisé" };

      const idempotencyKey = data.tentative
        ? [storeId, userId, data.tentative].join(":")
        : globalThis.crypto?.randomUUID?.() ?? ("ticket-" + Date.now() + "-" + Math.random());

      const { data: result, error } = await supabase.rpc("create_sale_ticket", {
        p_store_id: storeId,
        p_date: data.date,
        p_vendeur: data.vendeur,
        p_client_credit: data.client_credit ?? null,
        p_client_id: data.client_id ?? null,
        p_montant_paye_total: data.montant_paye_total,
        p_methode: data.methode ?? null,
        p_lignes: data.lignes,
        p_idempotency_key: idempotencyKey,
      });

      if (error) return { ventes: [], error: error.message };

      const retour = result as { ticket_id: string; ventes: SaleRow[] | null } | null;
      if (!retour?.ventes) {
        return { ventes: [], error: "Le panier a été enregistré mais rien n'a été retourné." };
      }

      fetchAll();
      return { ventes: retour.ventes.map(versVente), error: null };
    },
    [storeId, userId, fetchAll],
  );

  const modifierVente = useCallback(
    async (args: ModificationVente) => {
      const { error } = await supabase.rpc("modifier_vente", args);
      if (!error) fetchAll();
      return { error: error?.code === "PGRST202" ? "La mise à jour des prix est en attente d’installation." : error?.message ?? null };
    },
    [fetchAll],
  );

  const updateSale = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.rpc("update_sale_quantity", {
        p_sale_id: id,
        p_new_quantite: data.quantite,
        p_new_total_vente: data.total_vente ?? null,
        p_client_credit: data.client_credit ?? null,
        p_client_id: data.client_id ?? null,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const deleteSale = useCallback(
    async (id: string) => {
      const { error } = await supabase.rpc("delete_sale", {
        p_sale_id: id,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // PURCHASES — RPC atomique : achat + (création produit ou incrément stock) + mouvement de stock
  const addPurchase = useCallback(
    async (data: any) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `purchase-${Date.now()}-${Math.random()}`;

      // Comme pour la création d'un produit, la fonction renvoie la
      // ligne écrite. On en garde le `product_id` : quand l'achat vient
      // de créer le produit, c'est le seul moyen d'enregistrer ensuite
      // sa fiche descriptive sans avoir à le retrouver dans la liste.
      // Au carton, au sac… : un produit qui existe déjà, et le total
      // exact du conditionnement. Voir `add_purchase_conditionne`.
      const { data: ecrit, error } = data.conditionnement
        ? await supabase.rpc("add_purchase_conditionne", {
            p_store_id: storeId,
            p_date: data.date,
            p_product_id: data.product_id,
            p_conditionnement_id: data.conditionnement.id,
            p_nombre: data.conditionnement.nombre,
            p_prix_conditionnement: data.conditionnement.prix,
            p_fournisseur: data.fournisseur ?? "",
            p_idempotency_key: idempotencyKey,
            p_montant_paye: data.montant_paye ?? undefined,
            p_date_echeance: data.date_echeance ?? undefined,
          })
        : await supabase.rpc("add_purchase", {
            p_store_id: storeId,
            p_date: data.date,
            p_product_id: data.product_id ?? null,
            p_new_designation: data.new_product?.designation ?? null,
            p_new_variant_suffix: data.new_product?.variant_suffix ?? null,
            p_new_display_name: data.new_product?.display_name ?? null,
            p_new_prix_vente_defaut: data.new_product?.prix_vente_defaut ?? null,
            p_new_seuil_alerte: data.new_product?.seuil_alerte ?? null,
            p_quantite: data.quantite,
            p_prix_achat_unit: data.prix_achat_unit,
            p_fournisseur: data.fournisseur,
            p_idempotency_key: idempotencyKey,
            // Non transmis, la base retient « réglé en totalité » —
            // exactement ce que faisait la version d'avant.
            p_montant_paye: data.montant_paye ?? null,
            p_date_echeance: data.date_echeance ?? null,
          });

      const productId =
        ecrit && typeof ecrit === "object" && "product_id" in ecrit
          ? ((ecrit as { product_id: string | null }).product_id ?? null)
          : null;
      const purchaseId =
        ecrit && typeof ecrit === "object" && "id" in ecrit
          ? ((ecrit as { id: string | null }).id ?? null)
          : null;

      // `add_purchase` est sur le chemin de l'argent : on ne touche pas
      // a sa signature pour une colonne descriptive. Un echec ici laisse
      // l'achat rattache par son nom, comme avant.
      if (!error && data.supplier_id) {
        if (purchaseId) {
          await supabase
            .from("purchases")
            .update({ supplier_id: data.supplier_id })
            .eq("id", purchaseId);
        }
        // Seulement si l'achat vient de creer le produit : un depannage
        // ponctuel ne change pas son fournisseur habituel.
        if (!data.product_id && productId) {
          await supabase
            .from("products")
            .update({ supplier_id: data.supplier_id })
            .eq("id", productId);
        }
      }

      if (!error) fetchAll();

      return { error: error?.message ?? null, productId };
    },
    [storeId, userId, fetchAll],
  );

  const deletePurchase = useCallback(
    async (id: string) => {
      const { error } = await supabase.rpc("delete_purchase", {
        p_purchase_id: id,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  /**
   * Corriger un achat.
   *
   * Tout passe par `modifier_achat` : le stock bouge du delta de
   * quantite, le total est recalcule, le reglement comptant est repris,
   * et le tout tient dans une seule transaction. Une ecriture directe
   * sur la table laisserait le stock et le reglement derriere.
   */
  const updatePurchase = useCallback(
    async (
      id: string,
      data: {
        date: string;
        quantite: number;
        prixAchatUnit: number;
        fournisseur: string;
        supplier_id?: string | null;
        montantRegle?: number | null;
      },
    ) => {
      const { error } = await supabase.rpc("modifier_achat", {
        p_purchase_id: id,
        p_date: data.date,
        p_quantite: data.quantite,
        p_prix_achat_unit: data.prixAchatUnit,
        p_fournisseur: data.fournisseur,
        p_montant_regle: data.montantRegle ?? undefined,
      });

      // `modifier_achat` deplace stock et tresorerie ; le rattachement
      // est descriptif. `undefined` = ne pas y toucher.
      if (!error && data.supplier_id !== undefined) {
        await supabase.from("purchases").update({ supplier_id: data.supplier_id }).eq("id", id);
      }

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // EXPENSES
  const addExpense = useCallback(
    async (data: any) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const { error } = await supabase
        .from("expenses")
        .insert({ ...data, store_id: storeId, owner_id: userId });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  /**
   * Un vendeur rend son argent à la caisse.
   *
   * Rien de financier ne se crée ici : la vente était déjà comptée en
   * trésorerie dès son enregistrement. La remise dit seulement que
   * l'argent est passé de la poche du vendeur au tiroir, et fait donc
   * baisser son solde en poche — le seul chiffre concerné.
   *
   * `recu_par` porte celui qui encaisse, et la politique de la base
   * exige que ce soit l'appelant : on ne peut pas enregistrer une
   * remise au nom de quelqu'un d'autre.
   */
  const addRemise = useCallback(
    async (data: { vendeur: string; montant: number; date: string; note?: string | null }) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const { error } = await supabase
        .from("remises_vendeur")
        .insert({ ...data, store_id: storeId, recu_par: userId });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  const deleteRemise = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("remises_vendeur").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  /**
   * Corriger le stock a la main.
   *
   * Passe par la fonction `ajuster_stock` et jamais par une ecriture
   * directe sur la colonne : le stock est le solde d un journal, et un
   * chiffre qu on reecrit sans ecrire le mouvement correspondant fait
   * diverger les deux pour toujours.
   */
  const ajusterStock = useCallback(
    async (productId: string, delta: number, note?: string | null) => {
      const { error } = await supabase.rpc("ajuster_stock", {
        p_product_id: productId,
        p_delta: delta,
        p_note: note ?? null,
      });
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  /**
   * Poser le salaire de quelqu un.
   *
   * C est le geste qui fait ENTRER la personne : le nom se saisit
   * librement, sans qu elle ait eu la moindre activite dans la boutique.
   * La base ferme d elle-meme la fiche precedente la veille, il n y a
   * donc rien a cloturer a la main.
   */
  const addSalaire = useCallback(
    async (data: {
      employe: string;
      poste?: string | null;
      montant: number;
      debut_le: string;
      user_id?: string | null;
      note?: string | null;
    }) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const { error } = await supabase
        .from("salaires")
        .insert({ ...data, store_id: storeId, cree_par: userId });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  const updateSalaire = useCallback(
    async (
      id: string,
      data: Partial<
        Pick<Salaire, "employe" | "poste" | "montant" | "debut_le" | "fin_le" | "note">
      >,
    ) => {
      const { error } = await supabase.from("salaires").update(data).eq("id", id);
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const deleteSalaire = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("salaires").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  /**
   * Une avance ou un solde de salaire.
   *
   * Le responsable enregistre un versement deja fait en un seul geste
   * (`statut` a `versee`) ; un employe ne peut qu ouvrir une demande
   * (`en_attente`), a son nom. Ce n est pas cette fonction qui l impose,
   * ce sont les regles de la base : un bouton absent est une politesse,
   * le refus est ailleurs.
   *
   * La tresorerie ne bouge que sur `versee` — le salaire lui-meme est un
   * engagement, pas une sortie d argent.
   */
  const addPaiementSalaire = useCallback(
    async (data: {
      employe: string;
      type: TypePaiement;
      montant: number;
      periode: string;
      statut: StatutPaiement;
      user_id?: string | null;
      motif?: string | null;
      depuis_la_caisse_du_vendeur?: boolean;
    }) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const { error } = await supabase
        .from("paiements_salaire")
        .insert({ ...data, store_id: storeId, demande_par: userId });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  const updatePaiementSalaire = useCallback(
    async (
      id: string,
      data: Partial<
        Pick<PaiementSalaire, "statut" | "motif_refus" | "montant" | "periode"> & {
          depuis_la_caisse_du_vendeur: boolean;
        }
      >,
    ) => {
      const { error } = await supabase.from("paiements_salaire").update(data).eq("id", id);
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const deletePaiementSalaire = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("paiements_salaire").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const updateExpense = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.from("expenses").update(data).eq("id", id);

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // ORDERS — RPC atomique : commande + lignes + réservation de stock en une seule opération.
  // Si le stock disponible est insuffisant pour un article, TOUTE la commande est rejetée
  // (aucun état partiel : ni commande, ni lignes, ni réservation).
  const addOrder = useCallback(
    async (orderData: any, items: any[]) => {
      if (!storeId || !userId) {
        return { order: null, error: "Non autorisé" };
      }

      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `order-${Date.now()}-${Math.random()}`;

      const { data: result, error } = await supabase.rpc("create_order_with_items", {
        p_store_id: storeId,
        p_client_id: orderData.client_id ?? null,
        p_note: orderData.note ?? null,
        p_date_livraison: orderData.date_livraison ?? null,
        p_items: items,
        p_idempotency_key: idempotencyKey,
      });

      if (error) return { order: null, error: error.message };

      fetchAll();

      return {
        order: (result as unknown as Order) ?? null,
        error: null,
      };
    },
    [storeId, userId, fetchAll],
  );

  // Transition de statut (livraison / annulation) : idempotente côté base
  // (un double-clic ou une répétition n'a aucun effet supplémentaire), et
  // gère elle-même la réservation/le stock physique selon la transition.
  const updateOrder = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.rpc("set_order_status", {
        p_order_id: id,
        p_new_status: data.statut_commande,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // Suppression volontaire d'une commande, quel que soit son statut.
  // Ne touche JAMAIS au stock (le produit reste considéré comme sorti
  // s'il avait déjà été livré) — sert uniquement à nettoyer la liste.
  const deleteOrder = useCallback(
    async (id: string) => {
      const { error } = await supabase.rpc("delete_order", {
        p_order_id: id,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const addPaymentToOrder = useCallback(
    async (orderId: string, data: any) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const idempotencyKey =
        data.idempotency_key ??
        (typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `payment-order-${Date.now()}-${Math.random()}`);

      const { error } = await supabase.rpc("add_payment", {
        p_store_id: storeId,
        p_order_id: orderId,
        p_sale_id: null,
        p_montant: data.montant,
        p_methode: data.methode ?? "especes",
        p_reference: data.reference ?? null,
        p_note: data.note ?? null,
        p_idempotency_key: idempotencyKey,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  // Remboursement traçable : le paiement d'origine n'est JAMAIS supprimé.
  // Bloqué côté base si le montant dépasse ce qui reste remboursable.
  // La base n'a que refund_order(p_order_id, p_montant, p_reason) : un
  // paramètre de plus et PostgREST ne trouve plus la fonction.
  const refundOrder = useCallback(
    async (orderId: string, montant: number, reason?: string) => {
      const { error } = await supabase.rpc("refund_order", {
        p_order_id: orderId,
        p_montant: montant,
        p_reason: reason ?? null,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const addPaymentToSale = useCallback(
    async (saleId: string, data: any) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const idempotencyKey =
        data.idempotency_key ??
        (typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `payment-sale-${Date.now()}-${Math.random()}`);

      const { error } = await supabase.rpc("add_payment", {
        p_store_id: storeId,
        p_order_id: null,
        p_sale_id: saleId,
        p_montant: data.montant,
        p_methode: data.methode ?? "especes",
        p_reference: data.reference ?? null,
        p_note: data.note ?? null,
        p_idempotency_key: idempotencyKey,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  const refundSale = useCallback(
    async (saleId: string, montant: number, reason?: string) => {
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `refund-sale-${Date.now()}-${Math.random()}`;

      const { error } = await supabase.rpc("refund_sale", {
        p_sale_id: saleId,
        p_montant: montant,
        p_reason: reason ?? null,
        p_idempotency_key: idempotencyKey,
      });

      if (error) {
        return { error: error.message };
      }

      // Recharger toutes les données après le remboursement
      await fetchAll();

      return { error: null };
    },
    [fetchAll],
  );
  // CLIENTS
  const addClient = useCallback(
    async (data: any) => {
      if (!storeId || !userId) {
        return { client: null, error: "Non autorisé" };
      }

      const { data: client, error } = await supabase
        .from("clients")
        .insert({
          ...data,
          store_id: storeId,
          created_by: userId,
        })
        .select("*")
        .single();

      if (!error && client && porteeActive.current === portee) {
        setClients((prev) => ajouterSiAbsente(prev, client));
      }
      if (!error) fetchAll();

      return {
        client: client ?? null,
        error: error?.message ?? null,
      };
    },
    [storeId, userId, fetchAll, portee],
  );

  const updateClient = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.from("clients").update(data).eq("id", id);

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const deleteClient = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("clients").delete().eq("id", id);

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // FOURNISSEURS
  const addSupplier = useCallback(
    async (data: any) => {
      if (!storeId || !userId) {
        return { supplier: null, error: "Non autorisé" };
      }

      const { data: supplier, error } = await supabase
        .from("suppliers")
        .insert({ ...data, store_id: storeId, created_by: userId })
        .select("*")
        .single();

      if (!error && supplier && porteeActive.current === portee) {
        setSuppliers((prev) => ajouterSiAbsente(prev, supplier));
      }
      if (!error) fetchAll();

      return { supplier: supplier ?? null, error: traduireErreurTiers(error, "fournisseur") };
    },
    [storeId, userId, fetchAll, portee],
  );

  const updateSupplier = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.from("suppliers").update(data).eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurTiers(error, "fournisseur") };
    },
    [fetchAll],
  );

  const deleteSupplier = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("suppliers").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurTiers(error, "fournisseur") };
    },
    [fetchAll],
  );

  // PRESTATAIRES
  const addProvider = useCallback(
    async (data: any) => {
      if (!storeId || !userId) return { provider: null, error: "Non autorisé" };
      const { data: provider, error } = await supabase
        .from("providers")
        .insert({ ...data, store_id: storeId, created_by: userId })
        .select("*")
        .single();
      if (!error && provider && porteeActive.current === portee) {
        setProviders((prev) => ajouterSiAbsente(prev, provider));
      }
      if (!error) fetchAll();
      return { provider: provider ?? null, error: traduireErreurTiers(error, "prestataire") };
    },
    [storeId, userId, fetchAll, portee],
  );

  const updateProvider = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.from("providers").update(data).eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurTiers(error, "prestataire") };
    },
    [fetchAll],
  );

  const deleteProvider = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("providers").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurTiers(error, "prestataire") };
    },
    [fetchAll],
  );

  const addProviderService = useCallback(
    async (providerId: string, data: any) => {
      if (!storeId || !userId) return { error: "Non autorisé" };
      const { error } = await supabase.from("provider_services").insert({
        ...data,
        provider_id: providerId,
        store_id: storeId,
        created_by: userId,
      });
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  const deleteProviderService = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("provider_services").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // CHAMPS PERSONNALISÉS
  const addCustomField = useCallback(
    async (data: any) => {
      if (!storeId || !userId) return { error: "Non autorisé" };
      const { error } = await supabase.from("custom_field_definitions").insert({
        ...data,
        store_id: storeId,
        created_by: userId,
      });
      if (!error) fetchAll();
      return { error: traduireErreurChampPerso(error) };
    },
    [storeId, userId, fetchAll],
  );

  const updateCustomField = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.from("custom_field_definitions").update(data).eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurChampPerso(error) };
    },
    [fetchAll],
  );

  const deleteCustomField = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("custom_field_definitions").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurChampPerso(error) };
    },
    [fetchAll],
  );

  // CATÉGORIES — la ligne créée est renvoyée : le sélecteur l'ajoute
  // puis la sélectionne, sans attendre le rechargement.
  const addCategorie = useCallback(
    async (data: {
      nom: string;
      parent_id?: string | null;
      usage?: string;
      ordre?: number;
      taux_marge?: number | null;
    }) => {
      if (!storeId || !userId) return { categorie: null, error: "Non autorisé" };
      const { data: creee, error } = await supabase
        .from("categories")
        .insert({
          nom: data.nom,
          parent_id: data.parent_id ?? null,
          usage: data.usage ?? "produit",
          ...(data.ordre === undefined ? {} : { ordre: data.ordre }),
          ...(data.taux_marge === undefined ? {} : { taux_marge: data.taux_marge }),
          store_id: storeId,
          created_by: userId,
        })
        .select("*")
        .single();
      if (!error && creee && porteeActive.current === portee) {
        setCategories((prev) => ajouterSiAbsente(prev, creee));
      }
      if (!error) fetchAll();
      return { categorie: creee ?? null, error: traduireErreurCategorie(error) };
    },
    [storeId, userId, fetchAll, portee],
  );

  const updateCategorie = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.from("categories").update(data).eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurCategorie(error) };
    },
    [fetchAll],
  );

  const deleteCategorie = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("categories").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurCategorie(error) };
    },
    [fetchAll],
  );

  // PERSONNES EXTERNES — un contact, jamais un compte.
  const addPersonneExterne = useCallback(
    async (
      data: Omit<
        Database["public"]["Tables"]["personnes_externes"]["Insert"],
        "store_id" | "created_by"
      >,
    ) => {
      if (!storeId || !userId) return { personne: null, error: "Non autorisé" };
      const { data: creee, error } = await supabase
        .from("personnes_externes")
        .insert({ ...data, store_id: storeId, created_by: userId })
        .select("*")
        .single();
      if (!error && creee && porteeActive.current === portee) {
        setPersonnesExternes((prev) => ajouterSiAbsente(prev, creee));
      }
      if (!error) fetchAll();
      return {
        personne: creee ?? null,
        error: error
          ? error.code === "23505"
            ? "Une personne porte déjà ce nom dans cette boutique."
            : error.message
          : null,
      };
    },
    [storeId, userId, fetchAll, portee],
  );

  const updatePersonneExterne = useCallback(
    async (id: string, data: Database["public"]["Tables"]["personnes_externes"]["Update"]) => {
      const { error } = await supabase.from("personnes_externes").update(data).eq("id", id);
      if (!error) fetchAll();
      return {
        error: error
          ? error.code === "23505"
            ? "Une personne porte déjà ce nom dans cette boutique."
            : error.message
          : null,
      };
    },
    [fetchAll],
  );

  // DÉTAILS ET IMAGES DES PRODUITS
  const updateProductDetails = useCallback(
    async (id: string, data: any) => {
      const { error } = await supabase.from("products").update(data).eq("id", id);
      if (!error) fetchAll();
      return { error: traduireErreurProduit(error) };
    },
    [fetchAll],
  );

  const addProductImage = useCallback(
    async (productId: string, chemin: string, ordre = 0) => {
      if (!storeId || !userId) return { error: "Non autorisé" };
      const { error } = await supabase.from("product_images").insert({
        product_id: productId,
        chemin,
        ordre,
        store_id: storeId,
        created_by: userId,
      });
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  const deleteProductImage = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("product_images").delete().eq("id", id);
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // RÈGLEMENTS FOURNISSEURS
  const addSupplierPayment = useCallback(
    async (data: {
      purchase_id: string;
      montant: number;
      methode: string;
      date?: string;
      reference?: string | null;
      note?: string | null;
    }) => {
      if (!storeId || !userId) return { error: "Non autorisé" };
      const { error } = await supabase.from("supplier_payments").insert({
        ...data,
        store_id: storeId,
        recorded_by: userId,
      });
      if (!error) fetchAll();
      return { error: traduireErreurReglement(error) };
    },
    [storeId, userId, fetchAll],
  );

  // DEVIS
  const addQuote = useCallback(
    async (data: {
      client_id?: string | null;
      client_nom: string;
      date: string;
      valide_jusqu_au?: string | null;
      note?: string | null;
      type?: string;
      duree_validite_jours?: number | null;
      lignes: {
        product_id?: string | null;
        designation: string;
        quantite: number;
        prix_unitaire: number;
      }[];
    }) => {
      if (!storeId) return { quote: null, error: "Non autorisé" };
      const { data: result, error } = await supabase.rpc("create_quote", {
        p_store_id: storeId,
        p_client_id: data.client_id ?? null,
        p_client_nom: data.client_nom,
        p_date: data.date,
        p_valide_jusqu_au: data.valide_jusqu_au ?? null,
        p_note: data.note ?? null,
        p_lignes: data.lignes,
        p_type: data.type ?? "devis",
        p_duree_validite_jours: data.duree_validite_jours ?? null,
      });
      if (error) return { quote: null, error: error.message };
      fetchAll();
      return { quote: result as unknown as Devis, error: null };
    },
    [storeId, fetchAll],
  );

  const updateQuote = useCallback(
    async (
      id: string,
      data: {
        client_id?: string | null;
        client_nom: string;
        date: string;
        valide_jusqu_au?: string | null;
        note?: string | null;
        type?: string;
        duree_validite_jours?: number | null;
        lignes: {
          product_id?: string | null;
          designation: string;
          quantite: number;
          prix_unitaire: number;
        }[];
      },
    ) => {
      const { data: result, error } = await supabase.rpc("update_quote", {
        p_quote_id: id,
        p_client_id: data.client_id ?? null,
        p_client_nom: data.client_nom,
        p_date: data.date,
        p_valide_jusqu_au: data.valide_jusqu_au ?? null,
        p_note: data.note ?? null,
        p_lignes: data.lignes,
        p_type: data.type ?? null,
        p_duree_validite_jours: data.duree_validite_jours ?? null,
      });
      if (error) return { quote: null, error: error.message };
      fetchAll();
      return { quote: result as unknown as Devis, error: null };
    },
    [fetchAll],
  );

  const setQuoteStatus = useCallback(
    async (id: string, statut: string, venteTicketId?: string | null) => {
      const { error } = await supabase.rpc("set_quote_status", {
        p_quote_id: id,
        p_statut: statut,
        p_vente_ticket_id: venteTicketId ?? null,
      });
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const deleteQuote = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("quotes").delete().eq("id", id);
      if (!error) fetchAll();
      return {
        error: error
          ? "Ce devis ne peut pas être supprimé : il a été accepté, ou vous n'en êtes pas l'auteur."
          : null,
      };
    },
    [fetchAll],
  );

  /* ── Les factures reçues des fournisseurs ────────────────────────
   *
   * La facture et ses lignes s'écrivent ensemble, par une fonction de
   * la base : deux appels laisseraient, à la première coupure, une
   * facture sans son détail.
   */
  const argumentsFactureAchat = (data: SaisieFactureAchat) => ({
    p_supplier_id: data.supplier_id ?? null,
    p_fournisseur: data.fournisseur,
    p_numero_fournisseur: data.numero_fournisseur ?? null,
    p_date: data.date,
    p_date_echeance: data.date_echeance ?? null,
    p_total: data.total,
    p_montant_paye: data.montant_paye ?? 0,
    p_note: data.note ?? null,
    p_piece_jointe: data.piece_jointe ?? null,
    p_lignes: data.lignes,
  });

  const addSupplierInvoice = useCallback(
    async (data: SaisieFactureAchat) => {
      if (!storeId) return { facture: null, error: "Non autorisé" };
      const { data: result, error } = await supabase.rpc("create_supplier_invoice", {
        p_store_id: storeId,
        ...argumentsFactureAchat(data),
      });
      if (error) return { facture: null, error: error.message };
      fetchAll();
      return { facture: result as unknown as FactureAchat, error: null };
    },
    [storeId, fetchAll],
  );

  const updateSupplierInvoice = useCallback(
    async (id: string, data: SaisieFactureAchat) => {
      const { data: result, error } = await supabase.rpc("update_supplier_invoice", {
        p_id: id,
        ...argumentsFactureAchat(data),
      });
      if (error) return { facture: null, error: error.message };
      fetchAll();
      return { facture: result as unknown as FactureAchat, error: null };
    },
    [fetchAll],
  );

  const deleteSupplierInvoice = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("supplier_invoices").delete().eq("id", id);
      if (!error) fetchAll();
      return {
        error: error
          ? "Cette facture ne peut pas être supprimée : vous n'en êtes pas l'auteur."
          : null,
      };
    },
    [fetchAll],
  );

  const fixerCommission = useCallback(
    async (saleId: string, montant: number) => {
      const { error } = await supabase.rpc("fixer_commission_de_vente", {
        p_sale_id: saleId,
        p_montant: montant,
      });
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  // LIVRAISONS
  const addDelivery = useCallback(
    async (data: Omit<LivraisonInsert, "store_id" | "created_by">) => {
      if (!storeId || !userId) return { error: "Non autorisé" };
      const { error } = await supabase.from("deliveries").insert({
        ...data,
        store_id: storeId,
        created_by: userId,
      });
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  const updateDelivery = useCallback(
    async (id: string, data: LivraisonUpdate) => {
      const { error } = await supabase.from("deliveries").update(data).eq("id", id);
      if (!error) fetchAll();
      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const deleteDelivery = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("deliveries").delete().eq("id", id);
      if (!error) fetchAll();
      return {
        error: error
          ? "Cette course ne peut plus être supprimée : elle a déjà été prise en charge."
          : null,
      };
    },
    [fetchAll],
  );

  const remettreArgentLivraisons = useCallback(
    async (ids: string[]) => {
      const { data, error } = await supabase.rpc("remettre_argent_livraisons", {
        p_delivery_ids: ids,
      });
      if (error) return { courses: 0, total: 0, error: error.message };
      fetchAll();
      const bilan = data as unknown as { courses: number; total: number } | null;
      return { courses: bilan?.courses ?? 0, total: bilan?.total ?? 0, error: null };
    },
    [fetchAll],
  );

  // APPORTS
  const addApport = useCallback(
    async (data: any) => {
      if (!storeId || !userId) return { error: "Non autorisé" };

      const { error } = await supabase.from("capital_apports").insert({
        ...data,
        store_id: storeId,
        owner_id: userId,
      });

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [storeId, userId, fetchAll],
  );

  const deleteApport = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("capital_apports").delete().eq("id", id);

      if (!error) fetchAll();

      return { error: error?.message ?? null };
    },
    [fetchAll],
  );

  const scopeValide = lectures.portee === portee && !!storeId && !!userId;
  const donneesPrincipalesPretes = scopeValide && lectures.principalesPretes;
  const erreurPrincipale = scopeValide ? lectures.erreurPrincipale : null;

  return {
    products: scopeValide ? products : LISTE_VIDE,
    sales: scopeValide ? sales : LISTE_VIDE,
    purchases: scopeValide ? purchases : LISTE_VIDE,
    expenses: scopeValide ? expenses : LISTE_VIDE,
    remises: scopeValide ? remises : LISTE_VIDE,
    addRemise,
    deleteRemise,
    ajusterStock,
    salaires: scopeValide ? salaires : LISTE_VIDE,
    paiementsSalaire: scopeValide ? paiementsSalaire : LISTE_VIDE,
    livraisonsCommandes: scopeValide ? livraisonsCommandes : LIVRAISONS_VIDES,
    facturesRemisesEnStock: scopeValide ? facturesRemisesEnStock : FACTURES_VIDES,
    modifierVente,
    addSalaire,
    updateSalaire,
    deleteSalaire,
    addPaiementSalaire,
    updatePaiementSalaire,
    deletePaiementSalaire,
    orders: scopeValide ? orders : LISTE_VIDE,
    clients: scopeValide ? clients : LISTE_VIDE,
    apports: scopeValide ? apports : LISTE_VIDE,
    payments: scopeValide ? payments : LISTE_VIDE,
    suppliers: scopeValide ? suppliers : LISTE_VIDE,
    personnesExternes: scopeValide ? personnesExternes : LISTE_VIDE,
    addPersonneExterne,
    updatePersonneExterne,
    providers: scopeValide ? providers : LISTE_VIDE,
    providerServices: scopeValide ? providerServices : LISTE_VIDE,
    customFields: scopeValide ? customFields : LISTE_VIDE,
    categories: scopeValide ? categories : LISTE_VIDE,
    productImages: scopeValide ? productImages : LISTE_VIDE,
    supplierPayments: scopeValide ? supplierPayments : LISTE_VIDE,
    quotes: scopeValide ? quotes : LISTE_VIDE,
    quoteItems: scopeValide ? quoteItems : LISTE_VIDE,
    deliveries: scopeValide ? deliveries : LISTE_VIDE,
    addDelivery,
    updateDelivery,
    deleteDelivery,
    remettreArgentLivraisons,
    addQuote,
    updateQuote,
    setQuoteStatus,
    deleteQuote,
    supplierInvoices: scopeValide ? supplierInvoices : LISTE_VIDE,
    supplierInvoiceItems: scopeValide ? supplierInvoiceItems : LISTE_VIDE,
    addSupplierInvoice,
    updateSupplierInvoice,
    deleteSupplierInvoice,
    fixerCommission,
    lecturesSecondaires: scopeValide ? lectures.secondaires : LECTURES_INITIALES,
    donneesPrincipalesPretes,
    loading: Boolean(storeId && userId && !donneesPrincipalesPretes && !erreurPrincipale),
    error: erreurPrincipale,
    addProduct,
    updateProduct,
    deleteProducts,
    addSaleTicket,
    updateSale,
    deleteSale,
    addPaymentToSale,
    refundSale,
    addPurchase,
    deletePurchase,
    updatePurchase,
    addExpense,
    updateExpense,
    deleteExpense,
    addOrder,
    updateOrder,
    deleteOrder,
    addPaymentToOrder,
    refundOrder,
    addClient,
    updateClient,
    deleteClient,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    addProvider,
    updateProvider,
    deleteProvider,
    addProviderService,
    deleteProviderService,
    addCustomField,
    updateCustomField,
    deleteCustomField,
    addCategorie,
    updateCategorie,
    deleteCategorie,
    updateProductDetails,
    addProductImage,
    deleteProductImage,
    addSupplierPayment,
    addApport,
    deleteApport,
    refresh: fetchAll,
  };
}

type ModificationVente = import("../lib/database.types").Database["public"]["Functions"]["modifier_vente"]["Args"];
