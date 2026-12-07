import { PiedActions } from "./shared/PiedActions";
import { FicheBilan } from "./shared/Fiche";
import "./shared/fiches-integrees.css";
import React, { useState, useMemo } from "react";
import { montantCommande, resteDuCommande } from "../lib/commandes";
import {
  ShoppingBag,
  Check,
  Plus,
  CreditCard,
  Package,
  Clock,
  XCircle,
  Truck,
  AlertCircle,
  ChevronDown,
  X,
  User,
  Calendar,
  History,
  Trash2,
} from "lucide-react";
import { formatCurrency, getProductLabel, getSaleLabel, quantiteEnMots } from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import { StatCol } from "./shared/StatBar";
import { ParcoursFiltres, ParcoursReperes, ParcoursSelect } from "./shared/ParcoursLecture";
import { Modal } from "./shared/Modal";
import type { StoreSettings } from "../types";
import { Printer } from "lucide-react";
import { FiletDeSecurite } from "../features/documents/FiletDeSecurite";
import { SortieDocument } from "../features/documents/SortieDocument";
import { documentDeCommande } from "../features/documents/lib/buildDocument";
import type { ReglagesDocuments } from "../features/documents/lib/reglages";

/**
 * Adaptateur : le type Product ici vient directement de Supabase (snake_case),
 * alors que getProductLabel attend le format camelCase du front. On convertit
 * à la volée sans toucher au reste du code.
 */
function getProdLabel(
  prod: { designation: string; prix_achat: number },
  allProducts: Product[],
): string {
  return getProductLabel(
    { designation: prod.designation, prixAchat: prod.prix_achat },
    allProducts.map((p) => ({ designation: p.designation, prixAchat: p.prix_achat })),
  );
}

/**
 * Même chose pour un article de commande (order_items), qui utilise son
 * propre prix d'achat de référence pour se différencier des autres variantes.
 */
function getOrderItemLabel(
  item: { designation: string; prix_achat_unit: number },
  allProducts: Product[],
): string {
  return getSaleLabel(
    { designation: item.designation, prixAchatUnitRef: item.prix_achat_unit },
    allProducts.map((p) => ({ designation: p.designation, prixAchat: p.prix_achat })),
  );
}
import type { Database } from "../lib/database.types";
import { useFicheInitiale, useFiltreInitial, useRechercheInitiale } from "../lib/cibleRecherche";
import { AvisIntrouvable } from "./shared/AvisIntrouvable";
import { AideLigneLibre, LIBELLE_LIGNE_LIBRE } from "./shared/LigneLibre";
import { SelecteurProduit } from "./shared/SelecteurProduit";
import { DateJour, Deux, Texte } from "./shared/Cellules";
import { useEcranTableau } from "../hooks/useEcranTableau";
import { useConfirmation } from "../hooks/useConfirmation";
import { signalerErreur } from "../lib/messages";
import { useDefilerVers } from "../hooks/useDefilerVers";

type Order = Database["public"]["Tables"]["orders"]["Row"] & {
  client?: Database["public"]["Tables"]["clients"]["Row"] | null;
  items?: Database["public"]["Tables"]["order_items"]["Row"][];
};
type Client = Database["public"]["Tables"]["clients"]["Row"];
type Product = Database["public"]["Tables"]["products"]["Row"];
type OrderStatus = Database["public"]["Enums"]["order_status"];
type PaymentStatus = Database["public"]["Enums"]["payment_status"];

interface CommandesViewProps {
  orders: Order[];
  /**
   * Les nouveaux documents, et les réglages de la boutique.
   *
   * Les commandes n'avaient AUCUNE impression jusqu'ici : le bon de
   * commande client est une nouveauté entière. Drapeau baissé, le
   * bouton n'apparaît simplement pas, et cet écran reste ce qu'il
   * était.
   */
  documentsV2?: boolean;
  reglagesDocuments?: ReglagesDocuments;
  /** L identite de la boutique, pour l en-tete du bon. Lecture seule. */
  settings?: StoreSettings;
  clients: Client[];
  products: Product[];
  isOwner: boolean;
  onAddOrder: (
    orderData: { client_id: string | null; note: string | null; date_livraison: string | null },
    items: {
      product_id: string | null;
      designation: string;
      quantite: number;
      prix_vente_unit: number;
      prix_achat_unit: number;
    }[],
  ) => Promise<{ order: Order | null; error: string | null }>;
  onUpdateOrder: (
    id: string,
    data: Database["public"]["Tables"]["orders"]["Update"],
  ) => Promise<{ error: string | null }>;
  onAddPayment: (
    orderId: string,
    data: Omit<
      Database["public"]["Tables"]["payments"]["Insert"],
      "order_id" | "sale_id" | "store_id" | "recorded_by"
    >,
  ) => Promise<{ error: string | null }>;
  // PHASE 1 : remboursement traçable (ne supprime jamais le paiement d'origine).
  onRefundOrder: (
    orderId: string,
    montant: number,
    reason?: string,
  ) => Promise<{ error: string | null }>;
  // Suppression manuelle d'une commande (quel que soit son statut) pour
  // nettoyer la liste. Ne touche jamais au stock déjà sorti/réservé.
  onDeleteOrder?: (orderId: string) => Promise<{ error: string | null }>;
}

const statusConfig: Record<
  OrderStatus,
  { label: string; icon: React.ReactNode; color: string; badge: string }
> = {
  en_attente: {
    label: "En attente",
    icon: <Clock className="w-3.5 h-3.5" />,
    color: "t-warning",
    badge: "app-badge-warning",
  },
  en_cours: {
    label: "En cours",
    icon: <Package className="w-3.5 h-3.5" />,
    color: "t-info",
    badge: "app-badge-info",
  },
  livre: {
    label: "Livré",
    icon: <Truck className="w-3.5 h-3.5" />,
    color: "t-success",
    badge: "app-badge-success",
  },
  annule: {
    label: "Annulé",
    icon: <XCircle className="w-3.5 h-3.5" />,
    color: "t-danger",
    badge: "app-badge-danger",
  },
};

const paymentConfig: Record<PaymentStatus, { label: string; color: string; badge: string }> = {
  impaye: { label: "Impayé", color: "t-danger", badge: "app-badge-danger" },
  partiel: {
    label: "Partiel",
    color: "t-warning",
    badge: "app-badge-warning",
  },
  paye: {
    label: "Payé",
    color: "t-success",
    badge: "app-badge-success",
  },
};

export const CommandesView: React.FC<CommandesViewProps> = ({
  orders,
  documentsV2 = false,
  reglagesDocuments,
  settings,
  clients,
  products,
  isOwner,
  onAddOrder,
  onUpdateOrder,
  onAddPayment,
  onRefundOrder,
  onDeleteOrder,
}) => {
  const { confirmer, modaleConfirmation } = useConfirmation();
  const [search, setSearch] = useState("");
  // Une notification peut viser une ligne précise : la recherche
  // s'ouvre alors remplie dessus. Voir `src/lib/cibleRecherche.ts`.
  useRechercheInitiale("commandes", setSearch);
  const [filterStatus, setFilterStatus] = useState<OrderStatus | "all">("all");
  const [filterPayment, setFilterPayment] = useState<PaymentStatus | "all">("all");
  // Une étape du suivi des commandes (tableau de bord) arrive avec le
  // statut à afficher : « en_attente » pour les reçues, « en_cours »
  // pour celles en préparation.
  useFiltreInitial("commandes", (f) => {
    if (f === "en_attente" || f === "en_cours" || f === "livre" || f === "annule") {
      setFilterStatus(f);
      setFilterPayment("all");
    }
  });
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // La commande dont parle une notification : filtres retirés, ligne
  // dépliée et amenée à l'écran. Supprimée : on le dit.
  const defilerVers = useDefilerVers();
  const [introuvable, setIntrouvable] = useState(false);
  useFicheInitiale("commandes", (id) => {
    const commande = orders.find((o) => o.id === id);
    if (!commande) {
      setIntrouvable(true);
      return;
    }
    setFilterStatus("all");
    setFilterPayment("all");
    setSelectedOrder(commande);
    defilerVers(`commande-${commande.id}`);
  });

  // Une commande dépliée près du bas de l'écran montrait son détail hors
  // de vue : on l'amène en entier, ligne et détail (`-suite` sur PC).
  const basculerCommande = (commande: Order, deplie: boolean) => {
    setSelectedOrder(deplie ? null : commande);
    if (!deplie) defilerVers(`commande-${commande.id}`);
  };

  /*
   * LE BON DE COMMANDE CLIENT.
   *
   * Imprimer ce bon ne crée RIEN en base : il lit la commande telle
   * qu'elle y est enregistrée, montants compris, et s'arrête là.
   * Le repli automatique vaut ici comme ailleurs — si la v2 tombe, le
   * bouton disparaît plutôt que de vider l'écran.
   */
  const [bonAImprimer, setBonAImprimer] = useState<Order | null>(null);
  const [v2Tombee, setV2Tombee] = useState(false);
  const bonImprimable = documentsV2 && !v2Tombee && Boolean(reglagesDocuments);

  const documentDuBon =
    bonImprimable && bonAImprimer && reglagesDocuments
      ? documentDeCommande({
          commande: bonAImprimer,
          lignes: bonAImprimer.items ?? [],
          client: bonAImprimer.client ?? null,
          boutique: settings,
          reglages: reglagesDocuments,
        })
      : null;
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("especes");
  const [paymentNote, setPaymentNote] = useState("");
  const [paymentAttemptKey, setPaymentAttemptKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Commande à annuler dont le paiement doit être traité (montant_paye > 0)
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelling, setCancelling] = useState(false);
  // PHASE 1 : protection UI secondaire contre le double-clic (livraison/annulation
  // rapide). La garantie réelle est côté base (set_order_status est idempotent),
  // mais désactiver le bouton pendant l'appel évite aussi les doubles requêtes
  // réseau inutiles et donne un retour visuel immédiat.
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);

  const requestCancel = async (order: Order) => {
    if (order.montant_paye > 0) {
      setCancelTarget(order);
    } else {
      setProcessingOrderId(order.id);
      await onUpdateOrder(order.id, { statut_commande: "annule" });
      setProcessingOrderId(null);
    }
  };

  const handleDeliver = async (order: Order) => {
    setProcessingOrderId(order.id);
    await onUpdateOrder(order.id, { statut_commande: "livre" });
    setProcessingOrderId(null);
  };

  const confirmCancelRefund = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    const result = await onUpdateOrder(cancelTarget.id, { statut_commande: "annule" });
    if (result.error) {
      signalerErreur("Erreur lors de l'annulation : " + result.error);
      setCancelling(false);
      return;
    }
    setCancelling(false);
    setCancelTarget(null);
  };

  // New order form state
  const [newOrder, setNewOrder] = useState({
    client_id: "",
    note: "",
    date_livraison: "",
    statut_commande: "en_attente" as OrderStatus,
  });
  const [orderItems, setOrderItems] = useState<
    {
      product_id: string;
      designation: string;
      quantite: number;
      prix_vente_unit: number;
      prix_achat_unit: number;
    }[]
  >([]);

  /** Les colonnes du PC deviennent des lignes compactes sur téléphone. */
  const ecranTableau = useEcranTableau();

  const filtered = useMemo(() => {
    let result = orders;
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (o) =>
          o.numero.toLowerCase().includes(q) ||
          o.client?.nom?.toLowerCase().includes(q) ||
          o.note?.toLowerCase().includes(q),
      );
    }
    if (filterStatus !== "all") result = result.filter((o) => o.statut_commande === filterStatus);
    if (filterPayment !== "all") result = result.filter((o) => o.statut_paiement === filterPayment);
    return result;
  }, [orders, search, filterStatus, filterPayment]);

  // Summary stats
  const stats = useMemo(
    () => ({
      total: orders.length,
      enCours: orders.filter(
        (o) => o.statut_commande === "en_cours" || o.statut_commande === "en_attente",
      ).length,
      livrees: orders.filter((o) => o.statut_commande === "livre").length,
      // Une commande annulée ne doit plus rien et ne fait pas de chiffre.
      montantImpayes: orders.reduce((s, o) => s + resteDuCommande(o), 0),
      totalCA: orders.reduce((s, o) => s + montantCommande(o), 0),
      totalPaye: orders.reduce((s, o) => s + o.montant_paye, 0),
    }),
    [orders],
  );

  const addItem = () => {
    setOrderItems((prev) => [
      ...prev,
      { product_id: "", designation: "", quantite: 1, prix_vente_unit: 0, prix_achat_unit: 0 },
    ]);
  };

  const updateItem = (idx: number, field: string, value: any) => {
    setOrderItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      if (field === "product_id" && value) {
        const prod = products.find((p) => p.id === value);
        if (prod) {
          next[idx].designation = getProdLabel(prod, products);
          next[idx].prix_vente_unit = prod.prix_vente_defaut;
          next[idx].prix_achat_unit = prod.prix_achat;
        }
      }
      return next;
    });
  };

  const removeItem = (idx: number) => setOrderItems((prev) => prev.filter((_, i) => i !== idx));

  const totalOrder = orderItems.reduce((s, i) => s + i.quantite * i.prix_vente_unit, 0);

  // RÈGLE 2 : impossible de commander plus que le stock disponible.
  // On agrège par produit au cas où plusieurs lignes visent le même
  // article, puis on compare au stock réel.
  const stockErrors = useMemo(() => {
    const neededByProduct = new Map<string, number>();
    for (const item of orderItems) {
      if (!item.product_id) continue;
      neededByProduct.set(
        item.product_id,
        (neededByProduct.get(item.product_id) ?? 0) + item.quantite,
      );
    }
    const errors: string[] = [];
    for (const [productId, needed] of neededByProduct) {
      const prod = products.find((p) => p.id === productId);
      if (!prod) continue;
      const disponible =
        prod.stock_disponible ?? Math.max(prod.stock_actuel - (prod.stock_reserve ?? 0), 0);
      if (disponible <= 0) {
        errors.push(
          `${getProdLabel(prod, products)} : aucun stock disponible (tout le stock est réservé ou épuisé).`,
        );
      } else if (needed > disponible) {
        errors.push(
          `${getProdLabel(prod, products)} : stock disponible insuffisant. Disponible ${disponible}, demandé ${needed}.`,
        );
      }
    }
    return errors;
  }, [orderItems, products]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (orderItems.length === 0) {
      setError("Ajoutez au moins un produit.");
      return;
    }
    if (stockErrors.length > 0) {
      setError(stockErrors[0]);
      return;
    }
    setSaving(true);
    setError(null);
    const items = orderItems.map((i) => ({
      product_id: i.product_id || null,
      designation: i.designation,
      quantite: i.quantite,
      prix_vente_unit: i.prix_vente_unit,
      prix_achat_unit: i.prix_achat_unit,
    }));
    // PHASE 1 : montant_total est désormais calculé côté serveur à partir des
    // lignes (p_items) par la RPC create_order_with_items ; montant_paye
    // démarre toujours à 0 et statut_commande à 'en_attente' par défaut en base.
    const { error: err } = await onAddOrder(
      {
        client_id: newOrder.client_id || null,
        note: newOrder.note || null,
        date_livraison: newOrder.date_livraison || null,
      },
      items,
    );
    setSaving(false);
    if (err) {
      setError(err);
      return;
    }
    setShowNewOrder(false);
    setNewOrder({ client_id: "", note: "", date_livraison: "", statut_commande: "en_attente" });
    setOrderItems([]);
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !paymentAmount) return;
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      setError("Montant invalide.");
      return;
    }
    if (amount > (selectedOrder.reste_a_payer ?? 0)) {
      setError(
        `Montant trop élevé. Reste à payer : ${formatCurrency(selectedOrder.reste_a_payer ?? 0)}`,
      );
      return;
    }
    setSaving(true);
    setError(null);
    const { error: err } = await onAddPayment(selectedOrder.id, {
      montant: amount,
      methode: paymentMethod,
      reference: null,
      note: paymentNote || null,
      idempotency_key: paymentAttemptKey || undefined,
    });
    setSaving(false);
    if (err) {
      setError(err);
      return;
    }
    setShowPaymentModal(false);
    setPaymentAmount("");
    setPaymentNote("");
    setPaymentMethod("especes");
    setPaymentAttemptKey("");
  };

  /**
   * Le détail d'une commande, déplié sous sa ligne : produits, règlement,
   * actions. Le même sur téléphone (sous la carte) et sur PC (sous la
   * ligne du tableau).
   */
  const detailCommande = (order: Order) => (
    <section
      className="fiche-integree fiche-integree-commande"
      aria-label={"Détail de la commande " + order.numero}
    >
      <FicheBilan
        libelle="Total de la commande"
        total={formatCurrency(order.montant_total)}
        regle={order.montant_paye}
        reste={order.reste_a_payer ?? 0}
        libelleRegle="Déjà payé"
        libelleReste="Reste à payer"
        format={formatCurrency}
      />
      {/* Items */}
      {order.items && order.items.length > 0 && (
        <div>
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Produits commandés
          </div>
          <div className="fiche-integree-articles">
            {order.items.map((item) => (
              <div key={item.id} className="fiche-integree-article">
                <span className="min-w-0 break-words text-foreground font-medium">
                  {getOrderItemLabel(item, products)} ·{" "}
                  {quantiteEnMots(
                    item.quantite,
                    products.find((x) => x.id === item.product_id)?.unite,
                  )}
                </span>
                <span className="font-mono text-foreground">
                  {formatCurrency(item.total_vente)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {order.note && <p className="text-xs text-muted-foreground italic">{order.note}</p>}

      {/* Actions */}
      <div className="fiche-integree-actions">
        <PiedActions key={order.id} rangerDanger>
          {(order.reste_a_payer ?? 0) > 0 && (
            <button
              onClick={() => {
                setSelectedOrder(order);
                setPaymentAttemptKey(
                  typeof crypto !== "undefined" && crypto.randomUUID
                    ? crypto.randomUUID()
                    : `payment-${Date.now()}-${Math.random()}`,
                );
                setShowPaymentModal(true);
              }}
              className="app-btn-primary text-xs"
            >
              <CreditCard className="w-3.5 h-3.5" />
              Enregistrer paiement
            </button>
          )}
          {order.statut_commande !== "livre" && order.statut_commande !== "annule" && (
            <button
              onClick={() => handleDeliver(order)}
              disabled={processingOrderId === order.id}
              className="app-btn-secondary text-xs"
            >
              <Truck className="w-3.5 h-3.5" />
              {processingOrderId === order.id ? "..." : "Marquer livré"}
            </button>
          )}
          {isOwner && order.statut_commande !== "annule" && (
            <button
              onClick={() => requestCancel(order)}
              disabled={processingOrderId === order.id}
              className="app-btn-danger text-xs"
            >
              <XCircle className="w-3.5 h-3.5" />
              {processingOrderId === order.id ? "..." : "Annuler"}
            </button>
          )}
        </PiedActions>
      </div>
    </section>
  );

  return (
    <div className="parcours-page space-y-5">
      <PageHeader
        icon={<ShoppingBag className="w-5 h-5 t-info" />}
        module="commandes"
        title={`Commandes (${orders.length})`}
        subtitle="Suivez vos commandes clients et leurs paiements."
        actions={
          <button
            onClick={() => setShowNewOrder(true)}
            className="app-btn-primary w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            Nouvelle commande
          </button>
        }
      />

      <ParcoursReperes
        page="commandes"
        items={[
          {
            label: "Commandes",
            value: stats.total,
            detail: `${stats.livrees} livrée${stats.livrees === 1 ? "" : "s"}`,
          },
          { label: "À traiter", value: stats.enCours, detail: "En attente ou en cours" },
          {
            label: "Reste à encaisser",
            value: formatCurrency(stats.montantImpayes),
            detail: "Hors commandes annulées",
          },
        ]}
      />
      <dl
        aria-label="Montants des commandes"
        className="flex flex-wrap items-baseline gap-x-7 gap-y-2 border-b border-border px-1 pb-3 text-sm"
      >
        <div className="flex flex-wrap items-baseline gap-x-2">
          <dt className="text-muted-foreground">Chiffre d’affaires livré</dt>
          <dd className="font-semibold tabular-nums">{formatCurrency(stats.totalCA)}</dd>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <dt className="text-muted-foreground">Encaissé</dt>
          <dd className="font-semibold tabular-nums">{formatCurrency(stats.totalPaye)}</dd>
        </div>
      </dl>

      <ParcoursFiltres
        search={search}
        onSearch={setSearch}
        placeholder="Rechercher une commande, un client…"
        onReset={
          search || filterStatus !== "all" || filterPayment !== "all"
            ? () => {
                setSearch("");
                setFilterStatus("all");
                setFilterPayment("all");
              }
            : undefined
        }
      >
        <ParcoursSelect label="Statut" value={filterStatus} onChange={setFilterStatus}>
          <option value="all">Tous statuts</option>
          <option value="en_attente">En attente</option>
          <option value="en_cours">En cours</option>
          <option value="livre">Livré</option>
          <option value="annule">Annulé</option>
        </ParcoursSelect>
        <ParcoursSelect label="Paiement" value={filterPayment} onChange={setFilterPayment}>
          <option value="all">Tous paiements</option>
          <option value="impaye">Impayé</option>
          <option value="partiel">Partiel</option>
          <option value="paye">Payé</option>
        </ParcoursSelect>
      </ParcoursFiltres>

      <section className="parcours-liste" aria-labelledby="liste-commandes-titre">
        <header className="mb-2 flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-1 pb-2">
          <h2 id="liste-commandes-titre" className="text-base font-semibold">
            Liste des commandes
          </h2>
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {filtered.length} commande{filtered.length === 1 ? "" : "s"}
          </p>
        </header>
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <ShoppingBag className="w-12 h-12 mx-auto mb-3 text-muted-foreground opacity-30" />
            <p className="text-muted-foreground text-sm">Aucune commande trouvée.</p>
            <button
              onClick={() => setShowNewOrder(true)}
              className="mt-3 t-success text-sm hover:underline"
            >
              + Créer une commande
            </button>
          </div>
        ) : ecranTableau ? (
          /* ── Sur PC : un tableau ──
           Une ligne par commande, ses statuts en colonnes ; le clic la
           déplie sur place, comme la ligne sur téléphone. */
          <div className="overflow-hidden">
            <div className="app-grille-cadre">
              <table className="app-grille">
                <thead>
                  <tr>
                    <th scope="col">Commande</th>
                    <th scope="col">Client</th>
                    <th scope="col" style={{ width: "8.5rem" }}>
                      Date
                    </th>
                    <th scope="col" className="a-droite app-grille-large">
                      Articles
                    </th>
                    <th scope="col" className="a-centre">
                      Livraison
                    </th>
                    <th scope="col" className="a-centre">
                      Paiement
                    </th>
                    <th scope="col" className="a-droite">
                      Total
                    </th>
                    <th scope="col" className="a-droite">
                      Reste
                    </th>
                    <th scope="col" aria-label="Actions" style={{ width: "5.5rem" }} />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((order) => {
                    const sc = statusConfig[order.statut_commande] ?? statusConfig.en_attente;
                    const pc = paymentConfig[order.statut_paiement] ?? paymentConfig.impaye;
                    const isSelected = selectedOrder?.id === order.id;
                    const reste = order.reste_a_payer ?? 0;
                    return (
                      <React.Fragment key={order.id}>
                        <tr
                          id={`commande-${order.id}`}
                          className="est-cliquable"
                          aria-expanded={isSelected}
                          onClick={() => basculerCommande(order, isSelected)}
                        >
                          <td className="app-grille-principal app-grille-court">
                            <button
                              type="button"
                              className="app-grille-titre font-mono"
                              onClick={(e) => {
                                e.stopPropagation();
                                basculerCommande(order, isSelected);
                              }}
                            >
                              {order.numero}
                            </button>
                          </td>
                          <td>
                            <Texte valeur={order.client?.nom ?? null} />
                          </td>
                          <td>
                            <DateJour iso={order.created_at.slice(0, 10)} locale="FR" />
                          </td>
                          <td className="a-droite app-grille-large tabular-nums text-muted-foreground">
                            {order.items?.length ?? 0}
                          </td>
                          <td className="a-centre">
                            <span className={`app-badge ${sc.badge}`}>
                              {sc.icon}
                              {sc.label}
                            </span>
                          </td>
                          <td className="a-centre">
                            <span className={`app-badge ${pc.badge}`}>{pc.label}</span>
                          </td>
                          <td className="a-droite">
                            <Deux haut={formatCurrency(order.montant_total)} />
                          </td>
                          <td className="a-droite">
                            {reste > 0 ? (
                              <Deux haut={formatCurrency(reste)} tonHaut="danger" />
                            ) : (
                              <span className="app-grille-vide">—</span>
                            )}
                          </td>
                          <td className="a-droite" onClick={(e) => e.stopPropagation()}>
                            <span className="inline-flex items-center gap-1">
                              {bonImprimable && (
                                <button
                                  type="button"
                                  onClick={() => setBonAImprimer(order)}
                                  className="app-btn-icon h-8 w-8"
                                  title="Imprimer le bon de commande"
                                  aria-label={`Imprimer le bon de la commande ${order.numero}`}
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {onDeleteOrder && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (
                                      await confirmer(
                                        `Supprimer définitivement la commande ${order.numero} ?\n\nCeci ne modifie pas le stock (le produit reste sorti si la commande avait déjà été livrée).`,
                                        { danger: true, libelle: "Supprimer" },
                                      )
                                    ) {
                                      onDeleteOrder(order.id);
                                    }
                                  }}
                                  className="app-btn-icon h-8 w-8"
                                  title="Supprimer la commande"
                                  aria-label={`Supprimer la commande ${order.numero}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </span>
                          </td>
                        </tr>
                        {isSelected && (
                          <tr id={`commande-${order.id}-suite`} className="app-grille-deplie">
                            <td colSpan={9}>{detailCommande(order)}</td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((order) => {
              const sc = statusConfig[order.statut_commande] ?? statusConfig.en_attente;
              const pc = paymentConfig[order.statut_paiement] ?? paymentConfig.impaye;
              const isSelected = selectedOrder?.id === order.id;
              return (
                <div
                  key={order.id}
                  id={`commande-${order.id}`}
                  className={`min-w-0 transition-colors ${isSelected ? "bg-muted/30" : ""}`}
                >
                  <div className="flex min-w-0 items-center gap-2 px-2 py-3">
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md text-left outline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                      aria-expanded={isSelected}
                      onClick={() => basculerCommande(order, isSelected)}
                    >
                      <span className="flex min-w-0 flex-1 basis-44 flex-col gap-1.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold">{order.numero}</span>
                          <span className={`app-badge ${sc.badge}`}>
                            {sc.icon}
                            {sc.label}
                          </span>
                          <span className={`app-badge ${pc.badge}`}>{pc.label}</span>
                        </span>
                        <span className="break-words text-xs text-muted-foreground">
                          {order.client?.nom ?? "Client non spécifié"} ·{" "}
                          {new Date(order.created_at).toLocaleDateString("fr-FR")}
                          {order.items &&
                            order.items.length > 0 &&
                            ` · ${order.items.length} article(s)`}
                        </span>
                      </span>
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="min-w-0">
                          <span className="block break-words text-sm font-bold tabular-nums">
                            {formatCurrency(order.montant_total)}
                          </span>
                          {(order.reste_a_payer ?? 0) > 0 && (
                            <span className="block break-words text-xs t-danger">
                              Reste : {formatCurrency(order.reste_a_payer ?? 0)}
                            </span>
                          )}
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isSelected ? "rotate-180" : ""}`}
                        />
                      </span>
                    </button>
                    {(bonImprimable || onDeleteOrder) && (
                      <div className="flex shrink-0 flex-wrap justify-end gap-1.5 self-start">
                        {bonImprimable && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setBonAImprimer(order);
                            }}
                            className="p-1.5 text-muted-foreground hover:text-foreground bg-muted rounded-lg transition-colors"
                            title="Imprimer le bon de commande"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteOrder && (
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (
                                await confirmer(
                                  `Supprimer définitivement la commande ${order.numero} ?\n\nCeci ne modifie pas le stock (le produit reste sorti si la commande avait déjà été livrée).`,
                                  { danger: true, libelle: "Supprimer" },
                                )
                              ) {
                                onDeleteOrder(order.id);
                              }
                            }}
                            className="p-1.5 text-muted-foreground hover:t-danger bg-muted hover:bg-red-500/10 rounded-lg transition-colors"
                            title="Supprimer la commande"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Expanded detail */}
                  {isSelected && detailCommande(order)}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Annulation avec remboursement ── */}
      {cancelTarget && (
        <Modal
          open
          onClose={() => setCancelTarget(null)}
          size="md"
          tone="danger"
          icon={<AlertCircle className="h-4 w-4" />}
          title="Annuler la commande"
          description={`Commande ${cancelTarget.numero}`}
          dismissible={!cancelling}
          footer={
            <>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
                className="app-btn-secondary"
              >
                Retour, ne rien faire
              </button>
              <button
                type="button"
                onClick={confirmCancelRefund}
                disabled={cancelling}
                className="app-btn-danger"
              >
                {cancelling ? "Annulation en cours..." : "Rembourser et annuler"}
              </button>
            </>
          }
        >
          <p className="text-sm text-muted-foreground">
            Cette commande a déjà reçu{" "}
            <strong className="font-mono text-foreground">
              {formatCurrency(cancelTarget.montant_paye)}
            </strong>{" "}
            de paiement. L'annulation remboursera automatiquement le montant réellement encaissé
            dans la même transaction, sans supprimer le paiement d'origine.
          </p>

          <div className="app-statbar mt-4 grid-cols-1">
            <StatCol
              label="À rembourser"
              value={formatCurrency(
                cancelTarget.montant_paye - (cancelTarget.montant_rembourse ?? 0),
              )}
            />
          </div>
        </Modal>
      )}

      {/* ── Encaissement d'une commande ── */}
      {documentDuBon && (
        <FiletDeSecurite secours={null} onErreur={() => setV2Tombee(true)}>
          <SortieDocument
            document={documentDuBon}
            reglages={reglagesDocuments!}
            onFermer={() => setBonAImprimer(null)}
            /* Un bon de commande se remet ou s'envoie : il ne sort pas
               d'une imprimante de comptoir. */
            formats={["a4"]}
            titre="Bon de commande"
          />
        </FiletDeSecurite>
      )}

      {showPaymentModal && selectedOrder && (
        <Modal
          open
          onClose={() => {
            setShowPaymentModal(false);
            setError(null);
          }}
          size="md"
          icon={<CreditCard className="h-4 w-4" />}
          title="Enregistrer un paiement"
          description={`Commande ${selectedOrder.numero} — reste à payer ${formatCurrency(selectedOrder.reste_a_payer ?? 0)}`}
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  setError(null);
                }}
                className="app-btn-secondary"
              >
                Annuler
              </button>
              <button
                type="submit"
                form="order-payment-form"
                disabled={saving}
                className="app-btn-primary"
              >
                <Check className="h-4 w-4" />
                {saving ? "Enregistrement…" : "Confirmer le paiement"}
              </button>
            </>
          }
        >
          {error && (
            <div className="mb-4 rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-sm t-danger">
              {error}
            </div>
          )}

          <form id="order-payment-form" onSubmit={handleAddPayment} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Montant reçu
              </label>
              <input
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                max={selectedOrder.reste_a_payer ?? 0}
                className="app-field font-mono"
                placeholder="0"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Mode de paiement
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="app-field"
              >
                <option value="especes">Espèces</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="virement">Virement</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Note (optionnel)
              </label>
              <input
                type="text"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                className="app-field"
                placeholder="Référence, note..."
              />
            </div>
          </form>
        </Modal>
      )}

      {/* ── Nouvelle commande ── */}
      <Modal
        open={showNewOrder}
        onClose={() => {
          setShowNewOrder(false);
          setError(null);
          setOrderItems([]);
        }}
        size="2xl"
        icon={<Plus className="h-4 w-4" />}
        title="Nouvelle commande"
        description="Une commande réserve le stock jusqu'à sa livraison."
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setShowNewOrder(false);
                setError(null);
                setOrderItems([]);
              }}
              className="app-btn-secondary"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="order-create-form"
              disabled={saving || stockErrors.length > 0}
              className="app-btn-primary"
            >
              <ShoppingBag className="h-4 w-4" />
              {saving ? "Création…" : "Créer la commande"}
            </button>
          </>
        }
      >
        {error && (
          <div className="mb-4 rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-sm t-danger">
            {error}
          </div>
        )}

        <form id="order-create-form" onSubmit={handleCreateOrder} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Client</label>
              <select
                value={newOrder.client_id}
                onChange={(e) => setNewOrder((p) => ({ ...p, client_id: e.target.value }))}
                className="app-field"
              >
                <option value="">Sélectionner un client...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Statut initial
              </label>
              <select
                value={newOrder.statut_commande}
                onChange={(e) =>
                  setNewOrder((p) => ({ ...p, statut_commande: e.target.value as OrderStatus }))
                }
                className="app-field"
              >
                <option value="en_attente">En attente</option>
                <option value="en_cours">En cours</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Livraison prévue
              </label>
              <input
                type="date"
                value={newOrder.date_livraison}
                onChange={(e) => setNewOrder((p) => ({ ...p, date_livraison: e.target.value }))}
                className="app-field font-mono"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Note</label>
              <input
                type="text"
                value={newOrder.note}
                onChange={(e) => setNewOrder((p) => ({ ...p, note: e.target.value }))}
                className="app-field"
                placeholder="Note optionnelle..."
              />
            </div>
          </div>

          {/* Lignes de la commande.
              Elles tenaient sur une grille de douze colonnes, y compris
              sur téléphone où chaque champ se réduisait à trente pixels.
              Chaque ligne est maintenant un bloc qui s'empile en dessous
              de 640 px et retrouve sa grille au-delà. */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h4 className="app-section-title">Produits</h4>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter un produit
              </button>
            </div>

            {orderItems.length === 0 && (
              <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Aucun produit pour l'instant. Ajoutez-en un pour continuer.
              </div>
            )}

            <div className="space-y-3">
              {orderItems.map((item, idx) => {
                const selectedProduct = products.find((p) => p.id === item.product_id);
                const isOut = selectedProduct ? selectedProduct.stock_actuel <= 0 : false;
                const isInsufficient =
                  selectedProduct && !isOut && item.quantite > selectedProduct.stock_actuel;

                return (
                  <div key={idx} className="rounded-xl border border-border bg-muted/40 p-3">
                    <div className="flex items-start gap-2">
                      <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground sm:col-span-2">
                          <label htmlFor={`cmd-ligne-${idx}-produit`}>Produit</label>
                          <AideLigneLibre />
                        </span>
                        <div className="sm:col-span-2">
                          <SelecteurProduit
                            id={`cmd-ligne-${idx}-produit`}
                            compact
                            produits={products.map((p) => ({
                              id: p.id,
                              nom: getProdLabel(p, products),
                              numero: p.numero,
                              prix: p.prix_vente_defaut,
                              stock: p.stock_actuel,
                              seuil: p.seuil_alerte,
                              codes: [p.sku, p.code_barres],
                            }))}
                            valeur={item.product_id}
                            libelleVide={LIBELLE_LIGNE_LIBRE}
                            onChange={(id) => updateItem(idx, "product_id", id)}
                          />
                        </div>

                        {!item.product_id && (
                          <input
                            type="text"
                            value={item.designation}
                            onChange={(e) => updateItem(idx, "designation", e.target.value)}
                            placeholder="Désignation"
                            className="app-field-sm sm:col-span-2"
                          />
                        )}

                        <label className="block">
                          <span className="mb-1 block text-[11px] text-muted-foreground">
                            Quantité
                          </span>
                          <input
                            type="number"
                            value={item.quantite}
                            onChange={(e) =>
                              updateItem(idx, "quantite", parseInt(e.target.value) || 1)
                            }
                            min={1}
                            className="app-field-sm font-mono"
                          />
                        </label>

                        <label className="block">
                          <span className="mb-1 block text-[11px] text-muted-foreground">
                            Prix unitaire
                          </span>
                          <input
                            type="number"
                            value={item.prix_vente_unit}
                            onChange={(e) =>
                              updateItem(idx, "prix_vente_unit", parseFloat(e.target.value) || 0)
                            }
                            className="app-field-sm font-mono"
                            placeholder="Prix"
                          />
                        </label>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="app-btn-icon h-9 w-9 shrink-0"
                        title="Retirer cette ligne"
                        aria-label="Retirer cette ligne"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-2">
                      <span className="text-xs text-muted-foreground">Sous-total</span>
                      <span className="app-list-amount">
                        {formatCurrency(item.quantite * item.prix_vente_unit)}
                      </span>
                    </div>

                    {(isOut || isInsufficient) && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs t-danger">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {isOut
                          ? "Ce produit est en rupture de stock."
                          : `Stock insuffisant : il reste ${selectedProduct?.stock_actuel} unité(s).`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {orderItems.length > 0 && (
            <div className="app-statbar grid-cols-1">
              <StatCol label="Total de la commande" value={formatCurrency(totalOrder)} />
            </div>
          )}
        </form>
      </Modal>
      {modaleConfirmation}

      <AvisIntrouvable open={introuvable} onClose={() => setIntrouvable(false)} />
    </div>
  );
};
