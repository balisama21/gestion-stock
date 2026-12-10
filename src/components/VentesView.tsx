import { ProgressionPaiement } from "./shared/ProgressionPaiement";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { Sale, Product, Seller, LocaleSetting, StoreSettings } from "../types";
import { aUneEquipe } from "../lib/vendeurs";
import type { Database } from "../lib/database.types";
import { BoutonScan } from "./shared/BoutonScan";
import { useMarque } from "../hooks/useMarque";
import {
  DollarSign,
  Lock,
  Minus,
  Plus,
  UserCheck,
  AlertCircle,
  Search,
  LayoutGrid,
  CircleCheck,
  Clock3,
  Save,
  XCircle,
  Edit3,
  Percent,
  Trash2,
  Image as ImageIcon,
  Printer,
  Receipt,
  FileText,
  X,
  Eye,
  Download,
  Building,
  Phone,
  Mail,
  Check,
} from "lucide-react";
import {
  formatCurrency,
  formatDateLocale,
  getProductLabel,
  getSaleLabel,
  getSaleVariant,
  quantiteEnMots,
} from "../utils/formulas";
import { VariantBadge } from "./shared/VariantBadge";
import { PageHeader } from "./shared/PageHeader";
import { SelecteurPersonne } from "./shared/SelecteurPersonne";
import { SelecteurProduit, versProduitAChoisir } from "./shared/SelecteurProduit";
import { categorieEtSesEnfants, nomsDesCategories } from "../lib/detailsProduit";
import {
  auPluriel,
  libelleUnite,
  prixVenteDe,
  quantiteDeLigne,
  stockEnConditionnements,
  trouverParCode,
} from "../lib/conditionnements";
import type { Personne } from "../lib/personnes";
import "./ventes/RegistreVentes.css";
import { DataList, type DataListItem, libelleDuJour } from "./shared/DataList";
import { VignetteProduit, vignettesParProduit } from "./shared/VignetteProduit";
import { DateJour, Deux, Marge, Montant, Texte } from "./shared/Cellules";
import { StatCol } from "./shared/StatBar";
import { Modal } from "./shared/Modal";
import { VitrineVentes } from "./ventes/VitrineVentes";
import { useInvoicePrefs } from "../lib/invoicePrefs";
import { exporterPdf, exporterImage, imprimerDocument, nomDeFichier } from "../lib/documentExport";
import { reprendreApresDeploiement, messageDErreurExport } from "../lib/chunkRecovery";
import {
  PAPER_FORMATS,
  getPaperFormat,
  paperFromLegacyFormat,
  type PaperFormatId,
} from "../lib/paperFormats";
import { dateDuJour } from "../lib/dates";
import {
  FILTRE_CREATION,
  useFiltreInitial,
  useOuvertureFiche,
  useRechercheInitiale,
} from "../lib/cibleRecherche";
import { FiletDeSecurite } from "../features/documents/FiletDeSecurite";
import { SortieDocument } from "../features/documents/SortieDocument";
import { documentDeVente } from "../features/documents/lib/buildDocument";
import { Equivalents, texteEquivalents, useDevisesAffichees } from "../lib/contexteDevises";
import type { ReglagesDocuments } from "../features/documents/lib/reglages";
import { symboleDeSaisie } from "../lib/affichageDevise";
import { AvatarPersonne } from "./shared/AvatarPersonne";
import {
  avoirsDesVentes,
  chiffreAffairesNet,
  effetDesAvoirsSurLaMarge,
  commissionParDefaut,
  erreurDeCommission,
  preparerModificationVente,
  totauxDesLignes,
  type AvoirDeVente,
} from "../lib/ventes";
import { useConfirmation } from "../hooks/useConfirmation";
import { texteFiscal } from "../lib/nifStat";
import type { PortraitVentesActif } from "./ventes/portraitVentes";
import { usePortraitVentes } from "./ventes/usePortraitVentes";

const AUCUNE_COMMANDE: Sale[] = [];
const AUCUN_AVOIR: AvoirDeVente[] = [];

type Client = Database["public"]["Tables"]["clients"]["Row"];

/** Le statut de règlement, seule couleur de la ligne. */
const badgePaiement = (statut: string) => (
  <span
    className={`app-badge ${
      statut === "Payé"
        ? "app-badge-success"
        : statut === "Partiel"
          ? "app-badge-warning"
          : "app-badge-danger"
    }`}
  >
    {statut}
  </span>
);

/**
 * Un produit posé dans le panier, avec son prix tel qu'il sera vendu.
 *
 * Vendu au carton, au pack… : `quantite` compte alors des cartons et
 * `prixVenteUnit` est le prix d'UN carton. Le même produit peut tenir
 * deux lignes — 1 carton et 3 pièces —, mais une seule par conditionnement.
 */
interface LignePanier {
  productId: string;
  quantite: number;
  prixVenteUnit: number;
  /** Vide : à l'unité de base. */
  conditionnementId?: string;
}

const cleDeLigne = (l: { productId: string; conditionnementId?: string }) =>
  `${l.productId}|${l.conditionnementId ?? ""}`;

interface VentesViewProps {
  sales: Sale[];
  portraitVentes?: PortraitVentesActif;
  /**
   * Les commandes livrées, en lignes de vente (`lignesDesCommandesLivrees`).
   * Elles comptent dans le chiffre d'affaires et la marge de l'en-tête —
   * la même règle que le tableau de bord et le Bilan —, pas dans la liste.
   */
  commandesLivrees?: Sale[];
  /** Les factures dont l'avoir a remis les articles en stock. */
  facturesRemisesEnStock?: ReadonlySet<string>;
  /** Les avoirs sur ces ventes : le chiffre d'affaires de l'en-tête en est net. */
  avoirs?: AvoirDeVente[];
  products: Product[];
  /**
   * Les catégories de produits : la caisse les montre sous chaque produit
   * et la liste des ventes se filtre par elles. Absentes, rien ne change.
   */
  categories?: Database["public"]["Tables"]["categories"]["Row"][];
  /**
   * Les photos des produits, pour que la caisse montre l'article plutot
   * que son seul nom. Absentes : le carre a initiale prend la place.
   */
  productImages?: { product_id: string | null; chemin: string; ordre: number }[];
  /** Les fiches clients de la boutique, pour rattacher la vente à l'une d'elles. */
  clients: Client[];
  sellers: Seller[];
  /** Qui peut être le vendeur : le responsable du compte et l'équipe invitée. */
  personnes: Personne[];
  /** Le nom de qui tient la caisse : le vendeur proposé d'office. */
  moiNom?: string;
  /**
   * Le vendeur, quand celui qui tient la caisse n'a pas le droit d'en
   * choisir un autre : un invité vend toujours à son propre nom. Seul
   * le responsable du compte choisit.
   */
  vendeurImpose?: string | null;
  locale: LocaleSetting;
  settings?: StoreSettings;
  /**
   * Les nouveaux documents, et les réglages de la boutique.
   *
   * Drapeau baissé, cet écran se comporte exactement comme avant :
   * le reçu et la facture d'aujourd'hui, au caractère près. C'est la
   * garantie qui permet de déployer sans rien risquer.
   */
  documentsV2?: boolean;
  reglagesDocuments?: ReglagesDocuments;
  /**
   * Enregistre un panier : une ligne par produit, reliées par un ticket.
   * Un seul produit reste un panier d'une ligne — un seul chemin, donc
   * un seul endroit où le stock et le paiement sont vérifiés.
   */
  onAddSaleTicket: (panier: {
    date: string;
    vendeur: string;
    clientCredit?: string | null;
    /** La fiche client, quand la vente est rattachée à l'une d'elles. */
    clientId?: string | null;
    montantPaye: number;
    lignes: {
      productId: string;
      /** En unités de base, toujours : c'est ce qui sort du stock. */
      quantite: number;
      prixVenteUnit: number;
      /** Vendue au carton : la base relit le facteur et prend le total exact. */
      conditionnementId?: string;
      nombre?: number;
      prixConditionnement?: number;
    }[];
  }) => Promise<{ ventes: Sale[]; error: string | null }>;
  /**
   * Un panier préparé ailleurs — les lignes d'un devis accepté, par
   * exemple. Sa seule arrivée ouvre la caisse, déjà remplie.
   */
  panierInitial?: {
    lignes: { productId: string; quantite: number; prixVenteUnit: number }[];
    clientNom?: string | null;
    clientId?: string | null;
    /** Le devis dont vient ce panier, rendu avec la vente qui en naît. */
    origine?: string | null;
  } | null;
  /** Prévient que le panier préparé a été repris, pour l'oublier. */
  onPanierRepris?: () => void;
  /**
   * Le ticket de la vente qui vient d'être enregistrée, et le devis dont
   * venait son panier — nul pour une vente saisie à la caisse.
   */
  onVenteEnregistree?: (ticketId: string | null, origine: string | null) => void;
  /** Rend l'erreur à la modale, qui reste alors ouverte. */
  onEditSale?: (updatedSale: Sale) => Promise<{ error: string | null }>;
  /**
   * Fixer la part que la boutique garde sur une prestation.
   *
   * Absent quand la personne n'a pas le droit de modifier une vente.
   */
  onFixerCommission?: (saleId: string, montant: number) => Promise<{ error: string | null }>;
  /** Taux de commission de la boutique (Paramètres → Réglages métier), proposé à la saisie. */
  tauxCommission?: number;
  onDeleteSale?: (saleId: string) => void;
  /**
   * true si l'utilisateur n'a pas la permission "Ventes" complète : la
   * liste ne contient déjà QUE ses propres ventes (filtrée en amont dans
   * BalsamaApp.tsx) — ce flag sert uniquement à afficher un bandeau
   * explicatif, pas à refiltrer quoi que ce soit ici.
   */
  restrictedToOwnSales?: boolean;
  /**
   * Champs visibles pour l'utilisateur courant — `null`/`undefined` = tout
   * visible (propriétaire). Pour un collaborateur restreint, masque les
   * colonnes et totaux sensibles plutôt que de cacher tout l'onglet.
   * Clés possibles : montant, paiement, solde, benefice, marge
   * (voir src/lib/permissions.ts).
   */
  visibleFields?: string[] | null;
  /**
   * Les raccourcis de l'en-tête illustré : Paiements à recevoir,
   * Facturation, Commandes. Absents quand la personne n'a pas accès à
   * l'écran : le cercle reste visible mais pâli.
   */
  onEncaisser?: () => void;
  onVoirFactures?: () => void;
  onSuivreCommandes?: () => void;
}

export const VentesView: React.FC<VentesViewProps> = ({
  sales,
  portraitVentes,
  commandesLivrees = AUCUNE_COMMANDE,
  facturesRemisesEnStock,
  avoirs = AUCUN_AVOIR,
  products,
  categories = [],
  productImages = [],
  clients,
  sellers,
  personnes,
  moiNom,
  vendeurImpose = null,
  locale,
  settings,
  documentsV2 = false,
  reglagesDocuments,
  onAddSaleTicket,
  panierInitial,
  onPanierRepris,
  onVenteEnregistree,
  onEditSale,
  onFixerCommission,
  tauxCommission = 5,
  onDeleteSale,
  restrictedToOwnSales,
  visibleFields,
  onEncaisser,
  onVoirFactures,
  onSuivreCommandes,
}) => {
  const { confirmer, modaleConfirmation } = useConfirmation();
  const marque = useMarque();
  const portraitVentesSrc = usePortraitVentes(portraitVentes);
  // null/undefined = tout visible (propriétaire). Sinon, seuls les champs
  // explicitement listés sont montrés.
  /** Quelle photo représente chaque produit, calculée une fois. */
  const vignettes = useMemo(() => vignettesParProduit(productImages), [productImages]);

  const showField = (key: string) => !visibleFields || visibleFields.includes(key);
  const showMontant = showField("montant");
  const showPaiement = showField("paiement");
  const showSolde = showField("solde");
  // Marge par ligne = "marge". Les cumuls (marge brute totale de la
  // boutique) révèlent la rentabilité globale : ils exigent EN PLUS la
  // permission "benefice", sinon un vendeur autorisé à voir la marge
  // d'une vente déduirait le bénéfice de toute l'entreprise.
  const showMargeLigne = showField("marge");
  const showMargeCumulee = showMargeLigne && showField("benefice");

  const [isModalOpen, setIsModalOpen] = useState(false);
  // « Nouvelle vente » depuis l'Accueil : la caisse s'ouvre en arrivant.
  useFiltreInitial("ventes", (f) => {
    if (f === FILTRE_CREATION) setIsModalOpen(true);
  });
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [erreurModification, setErreurModification] = useState<string | null>(null);
  const [modificationEnCours, setModificationEnCours] = useState(false);
  const [commissionEnCours, setCommissionEnCours] = useState(false);

  const ouvrirModification = (vente: Sale) => {
    setErreurModification(null);
    setEditingSale(vente);
  };

  /**
   * Enregistrer une vente modifiée : la quantité et le client, rien
   * d'autre — voir `preparerModificationVente`. La modale ne se ferme
   * qu'une fois la base d'accord ; un refus (stock insuffisant, total
   * sous le déjà payé) s'affiche dedans, la saisie intacte.
   */
  const enregistrerModification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEditSale || !editingSale || modificationEnCours) return;
    const prepa = preparerModificationVente(editingSale, {
      quantite: editingSale.quantite,
      prixVenteUnit: editingSale.prixVenteUnit,
    });
    if ("erreur" in prepa) {
      setErreurModification(prepa.erreur);
      return;
    }
    setModificationEnCours(true);
    setErreurModification(null);
    const { error } = await onEditSale({
      ...editingSale,
      quantite: prepa.quantite,
      prixVenteUnit: prepa.prixVenteUnit,
      totalVente: prepa.totalVente,
    });
    setModificationEnCours(false);
    if (error) {
      setErreurModification(error);
      return;
    }
    setEditingSale(null);
  };
  /* La vente dont on règle la commission, et le montant en cours. */
  const [venteCommission, setVenteCommission] = useState<Sale | null>(null);
  const devisesAffichees = useDevisesAffichees();
  const [montantCommission, setMontantCommission] = useState(0);
  const [erreurCommission, setErreurCommission] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Receipt / Facture Modal state
  const [selectedReceiptSale, setSelectedReceiptSale] = useState<Sale | null>(null);
  /**
   * Les lignes du ticket qu'on vient d'encaisser.
   *
   * Elles arrivent en retour de l'enregistrement, avant que la liste
   * `sales` n'ait été rechargée : sans elles, le reçu d'un panier de
   * trois produits n'en montrerait qu'un pendant une seconde.
   */
  const [ventesRecu, setVentesRecu] = useState<Sale[] | null>(null);

  /** Toutes les lignes que le document doit montrer. */
  const ventesDuTicket = useMemo(() => {
    if (!selectedReceiptSale) return [];
    if (ventesRecu && ventesRecu.length > 0) return ventesRecu;
    const ticket = selectedReceiptSale.ticketId;
    if (!ticket) return [selectedReceiptSale];
    const lignes = sales.filter((v) => v.ticketId === ticket);
    return lignes.length > 0 ? lignes : [selectedReceiptSale];
  }, [selectedReceiptSale, ventesRecu, sales]);

  /**
   * Les totaux du document, additionnés sur tout le ticket. Une seule
   * ligne d'un panier de trois donnerait un total faux sur le reçu.
   */
  const totauxRecu = useMemo(() => totauxDesLignes(ventesDuTicket), [ventesDuTicket]);

  /**
   * Les préférences d'impression étaient réglables dans Paramètres →
   * Facturation, avec un aperçu qui les reflétait fidèlement… mais le
   * document réel ne les lisait nulle part. Cocher « ne pas imprimer le
   * logo » ou « afficher l'e-mail » n'avait donc aucun effet sur ce qui
   * sortait de l'imprimante. Elles pilotent désormais le reçu comme la
   * facture, `defaultFormat` compris.
   */
  const [invoicePrefs] = useInvoicePrefs();

  /**
   * Format de papier du document. Il détermine trois choses d'un coup :
   * la disposition (facture tabulaire ou ticket en pleine largeur), la
   * largeur exacte de l'aperçu, et le format que la boîte d'impression
   * proposera — donc aussi celui du PDF si l'utilisateur enregistre.
   */
  const [paperId, setPaperId] = useState<PaperFormatId>(
    paperFromLegacyFormat(invoicePrefs.defaultFormat),
  );
  const paper = getPaperFormat(paperId);
  const receiptMode = paper.layout === "invoice" ? "facture" : "ticket";

  // Le format par défaut est lu depuis le stockage local après le premier
  // rendu : on aligne l'état une fois qu'il est connu, tant qu'aucun reçu
  // n'est ouvert pour ne pas changer le format sous les yeux de
  // l'utilisateur.
  useEffect(() => {
    if (!selectedReceiptSale) setPaperId(paperFromLegacyFormat(invoicePrefs.defaultFormat));
  }, [invoicePrefs.defaultFormat, selectedReceiptSale]);

  /**
   * Lignes du document. Une vente ne porte aujourd'hui qu'un seul
   * produit, mais le document est écrit pour une liste : le jour où une
   * commande sera facturable, seule cette valeur changera.
   */
  const lignesDocument = useMemo(
    () =>
      ventesDuTicket.map((v) => ({
        id: v.id,
        designation: getSaleLabel(v, products),
        reference: products.find((p) => p.id === v.productId)?.numero ?? null,
        unite: products.find((p) => p.id === v.productId)?.unite ?? null,
        quantite: v.quantite,
        prixUnitaire: v.prixVenteUnit,
        total: v.totalVente,
      })),
    [ventesDuTicket, products],
  );

  /**
   * Le document exporté est une capture de l'élément ci-dessous, pas une
   * seconde mise en page : ce que l'utilisateur voit est exactement ce
   * qu'il télécharge.
   */
  /*
   * Le repli automatique. Si les nouveaux documents tombent — une
   * donnée inattendue, un modèle mal réglé —, on retient la chute et
   * l'ancien reçu reprend sa place, sans que personne n'ait rien à
   * faire. C'est le complément de l'interrupteur des Paramètres :
   * celui-là se coupe à la main, celui-ci se déclenche tout seul.
   */
  const [v2Tombee, setV2Tombee] = useState(false);
  const utiliserV2 = documentsV2 && !v2Tombee && Boolean(reglagesDocuments);

  const documentNouveau = useMemo(() => {
    if (!utiliserV2 || !reglagesDocuments || ventesDuTicket.length === 0) return null;
    return documentDeVente({
      ventes: ventesDuTicket,
      produits: products,
      client: clients.find((c) => c.id === selectedReceiptSale?.clientId) ?? null,
      boutique: settings,
      reglages: reglagesDocuments,
      locale,
    });
  }, [
    utiliserV2,
    reglagesDocuments,
    ventesDuTicket,
    products,
    clients,
    selectedReceiptSale,
    settings,
    locale,
  ]);

  const documentRef = useRef<HTMLDivElement>(null);
  const [exportEnCours, setExportEnCours] = useState<null | "pdf" | "image">(null);
  const [exportErreur, setExportErreur] = useState<string | null>(null);

  const exporter = async (type: "pdf" | "image") => {
    const noeud = documentRef.current;
    if (!noeud || !selectedReceiptSale || exportEnCours) return;
    setExportEnCours(type);
    setExportErreur(null);
    try {
      const nom = nomDeFichier(
        receiptMode === "facture" ? "Facture" : "Recu",
        selectedReceiptSale.numero,
      );
      if (type === "pdf") await exporterPdf(noeud, paper, nom);
      else await exporterImage(noeud, nom, "png");
    } catch (err) {
      // Un morceau manquant signifie que l'onglet exécute une version
      // périmée : la page se recharge d'elle-même, inutile d'afficher
      // une erreur technique que personne ne peut interpréter.
      if (reprendreApresDeploiement(err)) return;
      setExportErreur(messageDErreurExport(err));
    } finally {
      setExportEnCours(null);
    }
  };

  // Seule couleur du document : le statut de règlement, où elle informe.
  const badgeStatut =
    totauxRecu.statut === "Payé"
      ? "app-badge-success"
      : totauxRecu.statut === "Partiel"
        ? "app-badge-warning"
        : "app-badge-danger";

  // Form State for New Sale
  const [date, setDate] = useState(dateDuJour());
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || "");
  const [prixVenteUnit, setPrixVenteUnit] = useState<number>(products[0]?.prixVenteDefaut || 0);
  const nomsCategories = useMemo(() => nomsDesCategories(categories), [categories]);
  const [isCustomPrice, setIsCustomPrice] = useState(false);
  /** Vendu à l'unité ("") ou dans l'un des conditionnements du produit. */
  const [conditionnementVente, setConditionnementVente] = useState("");
  const [vendeur, setVendeur] = useState(vendeurImpose || moiNom || sellers[0]?.nom || "");
  const [clientCredit, setClientCredit] = useState("");
  // La fiche choisie. Vide = client de passage, et le nom se saisit à
  // la main comme avant : on ne force personne à créer une fiche pour
  // encaisser au comptoir.
  const [clientChoisi, setClientChoisi] = useState("");
  const [codeSaisi, setCodeSaisi] = useState("");
  const [messageCode, setMessageCode] = useState<string | null>(null);
  const [panier, setPanier] = useState<LignePanier[]>([]);
  /** Le devis dont vient le panier en cours, s'il en vient un. */
  const [origineDuPanier, setOrigineDuPanier] = useState<string | null>(null);

  /**
   * Un panier préparé ailleurs ouvre la caisse déjà remplie.
   *
   * On prévient aussitôt l'appelant qu'il a été repris : sans cela,
   * refermer la caisse puis revenir sur cet onglet la rouvrirait
   * indéfiniment sur le même panier.
   */
  useEffect(() => {
    if (!panierInitial || panierInitial.lignes.length === 0) return;
    setPanier(panierInitial.lignes);
    setOrigineDuPanier(panierInitial.origine ?? null);
    setClientCredit(panierInitial.clientNom ?? "");
    setClientChoisi(panierInitial.clientId ?? "");
    setMontantSaisi(false);
    setFormError(null);
    setIsModalOpen(true);
    onPanierRepris?.();
  }, [panierInitial, onPanierRepris]);
  const [montantPaye, setMontantPaye] = useState<number>(0);
  /**
   * Vrai dès qu'on a tapé le montant payé soi-même. Jusque-là il suit le
   * total du panier : une vente se paie comptant tant qu'on ne dit pas
   * le contraire.
   */
  const [montantSaisi, setMontantSaisi] = useState(false);

  /**
   * Retrouver un produit par son code-barres.
   *
   * Une douchette USB ou Bluetooth se comporte comme un clavier : elle
   * tape le code puis Entrée. Le champ marche donc sans caméra, et sans
   * douchette non plus — on peut taper le code à la main.
   */
  const chercherParCode = (code: string) => {
    const propre = code.trim();
    if (!propre) return;
    // Le code du produit, ou celui de son carton : le second dit qu'on
    // vend le carton entier.
    const resultat = trouverParCode(products, propre);
    if (!resultat) {
      setMessageCode(`Aucun produit ne porte le code « ${propre} ».`);
      return;
    }
    const { produit: trouve, conditionnement: cond } = resultat;
    setSelectedProductId(trouve.id);
    setConditionnementVente(cond?.id ?? "");
    setIsCustomPrice(false);
    setCodeSaisi("");
    // Scanner, c'est vouloir vendre : l'article part directement dans le
    // panier, et un second passage sur le même code l'y compte deux fois.
    const prix = cond ? prixVenteDe(cond, trouve) : trouve.prixVenteDefaut;
    if (ajouterAuPanier(trouve.id, 1, prix, cond?.id ?? "")) {
      setMessageCode(
        `${getProductLabel(trouve, products)}${cond ? ` (${cond.nom})` : ""} ajouté au panier.`,
      );
    } else {
      setMessageCode(null);
    }
  };

  const clientsTries = useMemo(
    () => [...clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
    [clients],
  );

  const nomDeLaFiche = (c: Client) => [c.nom, c.prenom].filter(Boolean).join(" ");

  /**
   * Le nom reste écrit sur la vente même quand une fiche est choisie :
   * c'est lui qui part sur le reçu, et il garde son sens si la fiche
   * est renommée ou supprimée plus tard.
   */
  const choisirClient = (id: string) => {
    setClientChoisi(id);
    const fiche = clients.find((c) => c.id === id);
    setClientCredit(fiche ? nomDeLaFiche(fiche) : "");
  };

  // Auto pre-fill default price when product changes (Demand 2)
  // — celui du conditionnement choisi, le carton n'ayant pas le prix
  // de la pièce.
  useEffect(() => {
    const prod = products.find((p) => p.id === selectedProductId);
    if (prod && !isCustomPrice) {
      const cond = prod.conditionnements.find((c) => c.id === conditionnementVente);
      setPrixVenteUnit(cond ? prixVenteDe(cond, prod) : prod.prixVenteDefaut);
    }
  }, [selectedProductId, products, isCustomPrice, conditionnementVente]);

  // Keep montantPaye updated to Total Vente by default unless partial credit
  const currentProduct = products.find((p) => p.id === selectedProductId);
  const condChoisi =
    currentProduct?.conditionnements.find((c) => c.id === conditionnementVente) ?? null;
  /** Une équipe vend avec le responsable : le nom du vendeur dit alors quelque chose. */
  const avecEquipe = aUneEquipe(sellers);
  const produitsAChoisir = useMemo(
    () => products.map((p) => versProduitAChoisir(p, products, { categories: nomsCategories })),
    [products, nomsCategories],
  );
  const produitDe = (id: string) => products.find((p) => p.id === id);
  /** Le conditionnement d'une ligne, ou rien pour l'unité de base. */
  const conditionnementDe = (l: { productId: string; conditionnementId?: string }) =>
    l.conditionnementId
      ? (produitDe(l.productId)?.conditionnements.find((c) => c.id === l.conditionnementId) ?? null)
      : null;
  const facteurDe = (l: LignePanier) => conditionnementDe(l)?.quantite ?? 1;
  /**
   * Ce que le panier fait sortir du stock pour un produit, toutes lignes
   * confondues, en unités de base. `remplacer` substitue une ligne par
   * une version modifiée, pour tester une quantité avant de l'accepter.
   */
  const sortieDuStock = (productId: string, remplacer?: LignePanier) => {
    const lignes = panier.filter((l) => l.productId === productId);
    const avec =
      remplacer && !lignes.some((l) => cleDeLigne(l) === cleDeLigne(remplacer))
        ? [...lignes, remplacer]
        : lignes.map((l) => (remplacer && cleDeLigne(l) === cleDeLigne(remplacer) ? remplacer : l));
    return avec.reduce((n, l) => n + l.quantite * facteurDe(l), 0);
  };
  /** Le message d'un stock insuffisant, dans l'unité du produit. */
  const messageStock = (prod: Product) => {
    const reste = quantiteEnMots(prod.stockDisponible, prod.unite);
    const enCartons = stockEnConditionnements(
      prod.stockDisponible,
      prod.unite,
      prod.conditionnements,
    );
    return prod.stockReserve > 0
      ? `Il ne reste que ${reste}${enCartons ? ` (${enCartons})` : ""} disponible(s) de « ${getProductLabel(prod, products)} » (${prod.stockReserve} réservée(s) par des commandes).`
      : `Il ne reste que ${reste}${enCartons ? ` (${enCartons})` : ""} de « ${getProductLabel(prod, products)} ».`;
  };
  const totalPanier = panier.reduce((n, l) => n + l.quantite * l.prixVenteUnit, 0);
  const equivalentsPanier = texteEquivalents(totalPanier, devisesAffichees);

  /*
   * Le montant payé suit le total tant qu'on n'y a pas touché.
   *
   * Il se figeait dès qu'un nom de client était posé : choisir le client
   * AVANT de remplir le panier laissait le montant à zéro, et une vente
   * payée comptant partait en crédit pour la totalité. Seule une saisie
   * à la main l'arrête désormais.
   */
  useEffect(() => {
    if (!montantSaisi) setMontantPaye(totalPanier);
  }, [totalPanier, montantSaisi]);

  /**
   * Poser un produit dans le panier.
   *
   * Un produit déjà présent voit sa quantité augmenter au lieu d'ouvrir
   * une seconde ligne : deux lignes du même produit passeraient chacune
   * le contrôle de stock alors qu'ensemble elles le dépassent. C'est
   * aussi le geste attendu quand on scanne deux fois le même article.
   */
  const ajouterAuPanier = (
    productId: string,
    ajout: number,
    prix: number,
    conditionnementId = "",
  ) => {
    const prod = produitDe(productId);
    if (!prod || ajout <= 0) return false;
    const cle = cleDeLigne({ productId, conditionnementId });
    const existante = panier.find((l) => cleDeLigne(l) === cle);
    const nouvelle: LignePanier = existante
      ? { ...existante, quantite: existante.quantite + ajout }
      : { productId, quantite: ajout, prixVenteUnit: prix, conditionnementId };
    // Le carton et les pièces du même produit puisent dans le même stock.
    if (sortieDuStock(productId, nouvelle) > prod.stockDisponible) {
      setFormError(messageStock(prod));
      return false;
    }
    setFormError(null);
    setPanier((lignes) =>
      existante ? lignes.map((l) => (cleDeLigne(l) === cle ? nouvelle : l)) : [...lignes, nouvelle],
    );
    return true;
  };

  const changerQuantite = (cle: string, quantite: number) => {
    const ligne = panier.find((l) => cleDeLigne(l) === cle);
    if (!ligne) return;
    const prod = produitDe(ligne.productId);
    if (quantite <= 0) {
      setPanier((lignes) => lignes.filter((l) => cleDeLigne(l) !== cle));
      // Un panier vidé n'est plus celui du devis.
      if (panier.length <= 1) setOrigineDuPanier(null);
      return;
    }
    // Tapée dans le panier, une quantité trop forte se dit au lieu de
    // rester sans effet.
    if (prod && sortieDuStock(prod.id, { ...ligne, quantite }) > prod.stockDisponible) {
      setFormError(messageStock(prod));
      return;
    }
    setFormError(null);
    setPanier((lignes) => lignes.map((l) => (cleDeLigne(l) === cle ? { ...l, quantite } : l)));
  };

  /**
   * Passer une ligne de la pièce au carton, ou l'inverse. Le prix suit
   * le conditionnement ; une ligne déjà ouverte pour lui s'y ajoute.
   */
  const changerConditionnement = (cle: string, conditionnementId: string) => {
    const ligne = panier.find((l) => cleDeLigne(l) === cle);
    const prod = ligne ? produitDe(ligne.productId) : undefined;
    if (!ligne || !prod) return;
    const cond = prod.conditionnements.find((c) => c.id === conditionnementId) ?? null;
    const prix = cond ? prixVenteDe(cond, prod) : prod.prixVenteDefaut;
    const cible = cleDeLigne({ productId: prod.id, conditionnementId });
    const dejaLa = panier.find((l) => cleDeLigne(l) === cible);
    const apres = dejaLa
      ? panier
          .filter((l) => cleDeLigne(l) !== cle)
          .map((l) =>
            cleDeLigne(l) === cible ? { ...l, quantite: l.quantite + ligne.quantite } : l,
          )
      : panier.map((l) =>
          cleDeLigne(l) === cle ? { ...l, conditionnementId, prixVenteUnit: prix } : l,
        );
    const sortie = apres
      .filter((l) => l.productId === prod.id)
      .reduce((n, l) => n + l.quantite * facteurDe(l), 0);
    if (sortie > prod.stockDisponible) {
      setFormError(messageStock(prod));
      return;
    }
    setFormError(null);
    setPanier(apres);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (panier.length === 0) {
      setFormError("Ajoutez au moins un produit au panier.");
      return;
    }
    if (!(vendeurImpose || vendeur)) {
      setFormError("Choisissez le vendeur.");
      return;
    }

    // Le stock est revérifié en base, produit par produit et sous verrou.
    // Ce contrôle-ci sert à répondre tout de suite, pas à faire autorité.
    for (const ligne of panier) {
      const prod = produitDe(ligne.productId);
      if (prod && sortieDuStock(prod.id) > prod.stockDisponible) {
        setFormError(
          `${messageStock(prod)} Le panier en demande ${quantiteEnMots(sortieDuStock(prod.id), prod.unite)}.`,
        );
        return;
      }
    }

    const paye = Number(montantPaye);
    if (paye < 0 || paye > totalPanier) {
      setFormError("Le montant payé doit être compris entre zéro et le total du panier.");
      return;
    }

    setSaving(true);
    const result = await onAddSaleTicket({
      date,
      vendeur: vendeurImpose || vendeur,
      clientCredit: clientCredit.trim() || null,
      clientId: clientChoisi || null,
      montantPaye: paye,
      // La quantité part toujours en unités de base ; une ligne au carton
      // porte en plus de quoi la base relit le facteur et le prix exact.
      lignes: panier.map((l) => {
        const cond = conditionnementDe(l);
        return cond
          ? {
              productId: l.productId,
              quantite: l.quantite * cond.quantite,
              prixVenteUnit: l.prixVenteUnit / cond.quantite,
              conditionnementId: cond.id,
              nombre: l.quantite,
              prixConditionnement: l.prixVenteUnit,
            }
          : { productId: l.productId, quantite: l.quantite, prixVenteUnit: l.prixVenteUnit };
      }),
    });
    setSaving(false);

    if (result.error || result.ventes.length === 0) {
      setFormError(result.error ?? "La vente n'a pas pu être enregistrée.");
      return;
    }

    const origine = origineDuPanier;
    setIsModalOpen(false);
    setIsCustomPrice(false);
    setPanier([]);
    setOrigineDuPanier(null);
    setMontantSaisi(false);
    setClientCredit("");
    setClientChoisi("");
    setCodeSaisi("");
    setMessageCode(null);
    setFormError(null);
    // Le reçu porte sur tout le ticket : on garde les lignes renvoyées
    // par la base, la liste `sales` n'étant pas encore rechargée.
    setVentesRecu(result.ventes);
    setSelectedReceiptSale(result.ventes[0]);
    onVenteEnregistree?.(result.ventes[0].ticketId ?? null, origine);
  };

  const [searchQuery, setSearchQuery] = useState("");
  // Une notification peut viser une ligne précise : la recherche
  // s'ouvre alors remplie dessus. Voir `src/lib/cibleRecherche.ts`.
  useRechercheInitiale("ventes", setSearchQuery);
  const [selectedSellerFilter, setSelectedSellerFilter] = useState("Tous");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState("Tous");
  /** « Tous », ou l'identifiant d'une catégorie (sous-catégories comprises). */
  const [categorieFiltre, setCategorieFiltre] = useState("Tous");
  const produitsDeLaCategorie = useMemo(() => {
    if (categorieFiltre === "Tous") return null;
    const visees = categorieEtSesEnfants(categories, categorieFiltre);
    return new Set(
      products.filter((p) => p.categoryId && visees.has(p.categoryId)).map((p) => p.id),
    );
  }, [categorieFiltre, categories, products]);

  // Filtered sales logic
  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      const matchSearch =
        s.designation.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.numero.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.productId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.clientCredit && s.clientCredit.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchSeller = selectedSellerFilter === "Tous" || s.vendeur === selectedSellerFilter;

      const matchStatus =
        selectedStatusFilter === "Tous" || s.statutCredit === selectedStatusFilter;

      const matchCategorie = !produitsDeLaCategorie || produitsDeLaCategorie.has(s.productId);

      return matchSearch && matchSeller && matchStatus && matchCategorie;
    });
  }, [sales, searchQuery, selectedSellerFilter, selectedStatusFilter, produitsDeLaCategorie]);

  /**
   * Les lignes passées ensemble ne font qu'une entrée.
   *
   * Le regroupement se fait APRÈS le filtre, sur les seules lignes
   * retenues : une recherche qui ne touche qu'un article d'un ticket
   * montre cet article seul, et le total affiché reste celui de ce
   * qu'on voit. Chaque groupe garde la place de sa première ligne,
   * donc l'ordre de la liste ne bouge pas.
   */
  const ventesGroupees = useMemo(() => {
    const groupes: Sale[][] = [];
    const parTicket = new Map<string, Sale[]>();
    for (const v of filteredSales) {
      if (!v.ticketId) {
        groupes.push([v]);
        continue;
      }
      const deja = parTicket.get(v.ticketId);
      if (deja) {
        deja.push(v);
        continue;
      }
      const nouveau = [v];
      parTicket.set(v.ticketId, nouveau);
      groupes.push(nouveau);
    }
    return groupes;
  }, [filteredSales]);

  /** Une vente seule, telle qu'elle s'est toujours affichée. */
  const itemVente = (s: Sale): DataListItem => {
    const prod = products.find((p) => p.id === s.productId);
    const nom = prod ? getProductLabel(prod, products) : getSaleLabel(s, products);
    // « 1 carton · 12 pièces » : la quantité telle qu'on l'a vendue.
    const qte = quantiteDeLigne(s.quantite, prod?.unite, s.conditionnement);
    const prixAffiche = s.conditionnement
      ? `${formatCurrency(s.totalVente / s.conditionnement.nombre)} / ${s.conditionnement.nom}`
      : `${formatCurrency(s.prixVenteUnit)} / u`;
    return {
      id: s.id,
      groupe: libelleDuJour(s.date),
      leading: (
        <VignetteProduit nom={nom} chemin={s.productId ? vignettes.get(s.productId) : null} />
      ),
      primary: (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{nom}</span>
          {/* Le prix d'achat révèle la marge dès lors que le prix
              de vente est visible : même permission. */}
          <VariantBadge prix={getSaleVariant(s, products)} autorise={showMargeLigne} />
        </span>
      ),
      meta: [
        // La quantite descend dans le rang secondaire et se dit en
        // toutes lettres : collee au nom, « ×20 » se lisait comme un
        // format de catalogue plutot que comme une quantite.
        qte.principal,
        // La date est le titre du groupe : pas sur chaque ligne.
        // Seul, le responsable lirait son propre nom sur chaque ligne.
        avecEquipe ? s.vendeur : null,
        showMontant ? prixAffiche : null,
        showMargeLigne ? `marge +${formatCurrency(s.margeTotale)}` : null,
        s.clientCredit || null,
      ],
      amount: showMontant ? formatCurrency(s.totalVente) : undefined,
      amountHint:
        showSolde && s.soldeDu > 0 ? (
          <span className="t-warning">reste {formatCurrency(s.soldeDu)}</span>
        ) : undefined,
      badge: (
        <span
          className={`app-badge ${
            s.statutCredit === "Payé"
              ? "app-badge-success"
              : s.statutCredit === "Partiel"
                ? "app-badge-warning"
                : "app-badge-danger"
          }`}
        >
          {s.statutCredit}
        </span>
      ),
      sousTitre: qte.detail ? `${qte.principal} · ${qte.detail}` : qte.principal,
      cellules: {
        date: <DateJour iso={s.date} locale={locale} />,
        client: <Texte valeur={s.clientCredit || (avecEquipe && s.vendeur) || null} note={avecEquipe && s.clientCredit ? s.vendeur : undefined} />,
        pu: showMontant ? (
          s.conditionnement ? (
            <Deux haut={prixAffiche} bas={`${formatCurrency(s.prixVenteUnit)} / u`} />
          ) : (
            <Deux haut={formatCurrency(s.prixVenteUnit)} />
          )
        ) : null,
        marge: showMargeLigne ? <Marge marge={s.margeTotale} total={s.totalVente} /> : null,
        total: showMontant ? (
          <Montant
            valeur={s.totalVente}
            note={showSolde && s.soldeDu > 0 ? `reste ${formatCurrency(s.soldeDu)}` : undefined}
            tonNote="alerte"
          />
        ) : null,
        statut: badgePaiement(s.statutCredit),
      },
      detailTitle: nom,
      detailSubtitle: "Vente " + s.numero,
      detailBody: (
        <>
          {showPaiement && showSolde && (
            <ProgressionPaiement paye={s.montantPaye} reste={s.soldeDu} />
          )}
          {s.productId && (
            <div className="detail-photo-produit">
              <VignetteProduit nom={nom} chemin={vignettes.get(s.productId)} taille={72} />
              <span className="min-w-0 text-sm">{nom}</span>
            </div>
          )}
        </>
      ),
      details: [
        { label: "Date", value: formatDateLocale(s.date, locale) },
        { label: "Référence", value: s.numero },
        { group: "Produit", label: "Code produit", value: prod?.numero ?? "—" },
        {
          group: "Produit",
          label: "Quantité",
          value: qte.detail ? `${qte.principal} (${qte.detail})` : qte.principal,
        },
        ...(showMontant
          ? [
              { group: "Produit", label: "Prix unitaire", value: formatCurrency(s.prixVenteUnit) },
              {
                group: "Paiement",
                prominent: true,
                label: "Total",
                value: formatCurrency(s.totalVente),
              },
            ]
          : []),
        ...(showMargeLigne
          ? [
              {
                group: "Paiement",
                label: "Marge",
                value: <span className="t-success">+{formatCurrency(s.margeTotale)}</span>,
              },
            ]
          : []),
        { group: "Intervenants", label: "Vendeur", value: s.vendeur },
        {
          group: "Intervenants",
          label: "Client",
          value: s.clientCredit ? (
            <span className="inline-flex items-center gap-2">
              <AvatarPersonne nom={s.clientCredit} taille={24} />
              {s.clientCredit}
            </span>
          ) : (
            "-"
          ),
          hideIfEmpty: true,
        },
        ...(showMontant && s.montantAvoire > 0
          ? [
              {
                group: "Paiement",
                label: "Annulé par avoir",
                value: formatCurrency(s.montantAvoire),
              },
            ]
          : []),
        ...(showPaiement
          ? [{ group: "Paiement", label: "Payé", value: formatCurrency(s.montantPaye) }]
          : []),
        ...(showSolde && s.soldeDu > 0
          ? [
              {
                group: "Paiement",
                label: "Reste à payer",
                value: <span className="t-warning">{formatCurrency(s.soldeDu)}</span>,
              },
            ]
          : []),
        { group: "Paiement", label: "Statut", value: s.statutCredit },
      ],
      actions: (
        <>
          <button
            onClick={() => {
              setVentesRecu(null);
              setSelectedReceiptSale(s);
            }}
            className="app-btn-secondary"
          >
            <Receipt className="w-4 h-4" />
            Reçu
          </button>
          {onEditSale && (
            <button onClick={() => ouvrirModification(s)} className="app-btn-secondary">
              <Edit3 className="w-4 h-4" />
              Modifier
            </button>
          )}
          {/* La commission ne change aucun montant : elle dit quelle
              part du total déjà encaissé revient à la boutique, pour
              que la facture puisse la détailler. */}
          {onFixerCommission && (
            <button
              onClick={() => {
                setErreurCommission(null);
                setMontantCommission(
                  s.commission > 0
                    ? s.commission
                    : commissionParDefaut(s.totalVente, tauxCommission),
                );
                setVenteCommission(s);
              }}
              className="app-btn-secondary"
            >
              <Percent className="w-4 h-4" />
              {s.commission > 0 ? "Commission" : "Ajouter une commission"}
            </button>
          )}
          {onDeleteSale && (
            <button
              onClick={async () => {
                if (
                  await confirmer(`Supprimer la vente ${s.numero} (${nom}) ?`, {
                    danger: true,
                    libelle: "Supprimer",
                  })
                ) {
                  onDeleteSale(s.id);
                }
              }}
              className="app-btn-danger"
            >
              <Trash2 className="w-4 h-4" />
              Supprimer
            </button>
          )}
        </>
      ),
    };
  };

  /**
   * Un ticket : les lignes passées ensemble, sur une seule entrée.
   *
   * Ce qu'on cherche dans un historique, c'est un passage en caisse,
   * pas chacun de ses articles. Le détail des produits reste à un
   * clic, avec les actions de chaque ligne — sans quoi regrouper
   * retirerait la possibilité d'en corriger une.
   */
  const itemTicket = (lignes: Sale[]): DataListItem => {
    const premiere = lignes[0];
    const noms = lignes
      .map((v) => {
        const prod = products.find((p) => p.id === v.productId);
        return prod ? getProductLabel(prod, products) : getSaleLabel(v, products);
      })
      .join(", ");
    const articles = lignes.reduce((n, v) => n + v.quantite, 0);
    const { total, paye, du, marge, statut } = totauxDesLignes(lignes);

    return {
      id: premiere.ticketId ?? premiere.id,
      groupe: libelleDuJour(premiere.date),
      primary: <span className="block truncate">{noms}</span>,
      meta: [
        avecEquipe ? premiere.vendeur : null,
        `${lignes.length} produits · ${articles} articles`,
        showMargeLigne ? `marge +${formatCurrency(marge)}` : null,
        premiere.clientCredit || null,
      ],
      amount: showMontant ? formatCurrency(total) : undefined,
      amountHint:
        showSolde && du > 0 ? (
          <span className="t-warning">reste {formatCurrency(du)}</span>
        ) : undefined,
      badge: (
        <span
          className={`app-badge ${
            statut === "Payé"
              ? "app-badge-success"
              : statut === "Partiel"
                ? "app-badge-warning"
                : "app-badge-danger"
          }`}
        >
          {statut}
        </span>
      ),
      sousTitre: `${lignes.length} produits · ${articles} articles`,
      cellules: {
        date: <DateJour iso={premiere.date} locale={locale} />,
        client: <Texte valeur={premiere.clientCredit || (avecEquipe && premiere.vendeur) || null} note={avecEquipe && premiere.clientCredit ? premiere.vendeur : undefined} />,
        marge: showMargeLigne ? <Marge marge={marge} total={total} /> : null,
        total: showMontant ? (
          <Montant
            valeur={total}
            note={showSolde && du > 0 ? `reste ${formatCurrency(du)}` : undefined}
            tonNote="alerte"
          />
        ) : null,
        statut: badgePaiement(statut),
      },
      detailTitle: `${lignes.length} produits`,
      detailSubtitle: `Vente du ${formatDateLocale(premiere.date, locale)}`,
      detailBody: (
        <div>
          {showPaiement && showSolde && <ProgressionPaiement paye={paye} reste={du} />}
          {lignes.map((v) => {
            const prod = products.find((p) => p.id === v.productId);
            const nom = prod ? getProductLabel(prod, products) : getSaleLabel(v, products);
            return (
              <div key={v.id} className="app-list-row flex-col items-stretch gap-1.5">
                <div className="flex w-full items-center justify-between gap-3">
                  <span className="app-list-primary min-w-0 flex-1">{nom}</span>
                  {showMontant && (
                    <span className="app-list-amount">{formatCurrency(v.totalVente)}</span>
                  )}
                </div>
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="app-list-secondary truncate">
                    {quantiteDeLigne(v.quantite, prod?.unite, v.conditionnement).principal} ·{" "}
                    {v.numero}
                    {showMontant
                      ? v.conditionnement
                        ? ` · ${formatCurrency(v.totalVente / v.conditionnement.nombre)} / ${v.conditionnement.nom}`
                        : ` · ${formatCurrency(v.prixVenteUnit)} / u`
                      : ""}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {onEditSale && (
                      <button
                        type="button"
                        onClick={() => ouvrirModification(v)}
                        className="app-btn-icon h-7 w-7"
                        aria-label={`Modifier la vente ${v.numero}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {onDeleteSale && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            await confirmer(`Supprimer la vente ${v.numero} (${nom}) ?`, {
                              danger: true,
                              libelle: "Supprimer",
                            })
                          ) {
                            onDeleteSale(v.id);
                          }
                        }}
                        className="app-btn-icon h-7 w-7"
                        aria-label={`Supprimer la vente ${v.numero}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ),
      details: [
        { label: "Date", value: formatDateLocale(premiere.date, locale) },
        { label: "Vendeur", value: premiere.vendeur },
        {
          label: "Client",
          value: premiere.clientCredit ? (
            <span className="inline-flex items-center gap-2">
              <AvatarPersonne nom={premiere.clientCredit} taille={24} />
              {premiere.clientCredit}
            </span>
          ) : (
            "-"
          ),
          hideIfEmpty: true,
        },
        ...(showMontant
          ? [{ group: "Paiement", prominent: true, label: "Total", value: formatCurrency(total) }]
          : []),
        ...(showMargeLigne
          ? [
              {
                group: "Paiement",
                label: "Marge",
                value: <span className="t-success">+{formatCurrency(marge)}</span>,
              },
            ]
          : []),
        ...(showPaiement
          ? [{ group: "Paiement", label: "Payé", value: formatCurrency(paye) }]
          : []),
        ...(showSolde && du > 0
          ? [
              {
                group: "Paiement",
                label: "Reste à payer",
                value: <span className="t-warning">{formatCurrency(du)}</span>,
              },
            ]
          : []),
        { group: "Paiement", label: "Statut", value: statut },
      ],
      actions: (
        <button
          onClick={() => {
            setVentesRecu(null);
            setSelectedReceiptSale(premiere);
          }}
          className="app-btn-secondary"
        >
          <Receipt className="w-4 h-4" />
          Reçu du ticket
        </button>
      ),
    };
  };

  // Net des avoirs : la même règle que le tableau de bord et Facturation.
  // Les commandes livrées comptent aussi, à leur date de livraison.
  const totalVentesCA =
    chiffreAffairesNet(sales, avoirsDesVentes(avoirs, sales)) +
    commandesLivrees.reduce((acc, c) => acc + c.totalVente, 0);
  // Nette des avoirs : même règle que le tableau de bord et le Bilan.
  const totalMarges =
    [...sales, ...commandesLivrees].reduce((acc, s) => acc + s.margeTotale, 0) -
    effetDesAvoirsSurLaMarge(avoirsDesVentes(avoirs, sales), sales, facturesRemisesEnStock);
  const totalPayeEncaisse = sales.reduce((acc, s) => acc + s.montantPaye, 0);
  const totalSoldeDuCredit = sales.reduce((acc, s) => acc + s.soldeDu, 0);

  // La vente dont parle une notification : un identifiant de vente ou de
  // ticket. Une ligne qui appartient à un ticket ouvre le ticket entier,
  // comme dans la liste.
  const ficheAOuvrir = useOuvertureFiche("ventes", (id) => {
    const vente = sales.find((v) => v.id === id);
    const ticket = vente ? vente.ticketId : id;
    const lignes = ticket ? sales.filter((v) => v.ticketId === ticket) : [];
    if (lignes.length > 1) return itemTicket(lignes);
    if (lignes.length === 1) return itemVente(lignes[0]);
    return vente ? itemVente(vente) : null;
  });

  return (
    <div className="space-y-6">
      {restrictedToOwnSales && (
        <div className="flex items-center gap-3 bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 text-sm text-amber-600 dark:t-warning">
          <Lock className="w-5 h-5 shrink-0" />
          <span>
            Vous n'avez pas accès à l'historique complet des ventes de la boutique — seules{" "}
            <strong>vos propres ventes</strong> sont affichées ci-dessous.
          </span>
        </div>
      )}
      {/* Header */}
      <PageHeader
        icon={<DollarSign className="w-5 h-5 t-info" />}
        module="ventes"
        title="Ventes"
        subtitle="Enregistrez vos ventes et suivez les paiements de vos clients."
      />

      {/* En-tête illustré : les quatre raccourcis et les chiffres des ventes */}
      <VitrineVentes
        portraitSrc={portraitVentesSrc}
        onNouvelleVente={() => setIsModalOpen(true)}
        onEncaisser={onEncaisser}
        onVoirFactures={onVoirFactures}
        onSuivreCommandes={onSuivreCommandes}
        chiffreAffaires={showMontant ? totalVentesCA : undefined}
        marge={showMargeCumulee ? totalMarges : undefined}
        encaisse={showPaiement ? totalPayeEncaisse : undefined}
        resteAEncaisser={showSolde ? totalSoldeDuCredit : undefined}
      />

      <section className="ventes-repertoire" aria-label="Liste des ventes">
        <div className="ventes-repertoire-barre">
          <div className="ventes-repertoire-recherche">
            <Search className="h-4 w-4" aria-hidden="true" />
            <input
              type="search"
              aria-label="Rechercher un produit, un client, une référence"
              placeholder="Rechercher un produit, un client, une référence…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          {avecEquipe && (
            <select aria-label="Vendeur" value={selectedSellerFilter} onChange={(e) => setSelectedSellerFilter(e.target.value)}>
              <option value="Tous">Tous les vendeurs</option>
              {sellers.map((s) => <option key={s.id} value={s.nom}>{s.nom}</option>)}
            </select>
          )}
          {nomsCategories.size > 0 && (
            <select aria-label="Catégorie" value={categorieFiltre} onChange={(e) => setCategorieFiltre(e.target.value)}>
              <option value="Tous">Toutes les catégories</option>
              {[...nomsCategories].map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
            </select>
          )}
        </div>

        <div className="ventes-repertoire-outils">
          <div className="ventes-repertoire-statut" role="group" aria-label="Statut du paiement">
            {[
              { value: "Tous", label: "Tous", Icon: LayoutGrid, ton: "neutre" },
              { value: "Payé", label: "Payé", Icon: CircleCheck, ton: "stock" },
              { value: "Partiel", label: "Partiel", Icon: Clock3, ton: "partiel" },
              { value: "Impayé", label: "Impayé", Icon: AlertCircle, ton: "alerte" },
            ].map(({ value, label, Icon, ton }) => (
              <button
                key={value}
                type="button"
                data-ton={ton}
                aria-pressed={selectedStatusFilter === value}
                onClick={() => setSelectedStatusFilter(value)}
              >
                <Icon className="ventes-statut-icone" aria-hidden="true" />
                <span className="ventes-statut-libelle">{label}</span>
              </button>
            ))}
          </div>
          <div className="ventes-repertoire-resultat">
            <span role="status">{ventesGroupees.length} vente{ventesGroupees.length > 1 ? "s" : ""}</span>
            {(searchQuery || selectedSellerFilter !== "Tous" || selectedStatusFilter !== "Tous" || categorieFiltre !== "Tous") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedSellerFilter("Tous");
                  setSelectedStatusFilter("Tous");
                  setCategorieFiltre("Tous");
                }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" /> Réinitialiser
              </button>
            )}
          </div>
        </div>

        <DataList
          emptyLabel="Aucune vente ne correspond à ces filtres."
          allure="produit"
          ouvrir={ficheAOuvrir}
          titrePrincipal="Produit"
          colonnes={[
            { cle: "date", titre: "Date", largeur: "8.5rem" },
            { cle: "client", titre: avecEquipe ? "Client / vendeur" : "Client" },
            ...(showMontant
              ? [{ cle: "pu", titre: "Prix unitaire", align: "droite" as const, large: true }]
              : []),
            ...(showMargeLigne ? [{ cle: "marge", titre: "Marge", align: "droite" as const }] : []),
            ...(showMontant ? [{ cle: "total", titre: "Total", align: "droite" as const }] : []),
            { cle: "statut", titre: "Paiement", align: "centre" as const, largeur: "7rem" },
          ]}
          items={ventesGroupees.map((groupe) =>
            groupe.length === 1 ? itemVente(groupe[0]) : itemTicket(groupe),
          )}
        />
      </section>

      {/* ── Nouvelle vente ── */}
      <Modal
        open={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setFormError(null);
        }}
        size="lg"
        icon={<DollarSign className="h-4 w-4" />}
        title="Nouvelle vente"
        description="Le prix de vente est libre : il est prérempli, puis modifiable."
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setFormError(null);
              }}
              className="app-btn-secondary"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="sale-add-form"
              disabled={saving}
              className="app-btn-primary"
            >
              <Check className="h-4 w-4" />
              {saving ? "Enregistrement…" : "Valider la vente"}
            </button>
          </>
        }
      >
        <form id="sale-add-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="app-field font-mono"
              />
            </div>

            {/* Seul le NOM s'écrit : la vente passe par
                `create_sale_ticket`, qu'on ne modifie pas pour un
                confort de saisie. */}
            <SelecteurPersonne
              label="Vendeur"
              personnes={personnes}
              valeur={vendeurImpose || vendeur}
              requis
              desactive={Boolean(vendeurImpose)}
              aide={
                vendeurImpose
                  ? "La vente est à votre nom. Seul le responsable du compte choisit un autre vendeur."
                  : undefined
              }
              onChange={(choix) => setVendeur(choix.nom)}
            />
          </div>

          <div>
            <label
              htmlFor="vente-code"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Code-barres
            </label>
            <div className="flex gap-2">
              <input
                id="vente-code"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Scannez ou tapez le code, puis Entrée"
                className="app-field font-mono"
                value={codeSaisi}
                onChange={(e) => {
                  setCodeSaisi(e.target.value);
                  setMessageCode(null);
                }}
                onKeyDown={(e) => {
                  // Entrée cherche le produit au lieu d'envoyer le
                  // formulaire : une douchette termine toujours par là,
                  // et la vente partirait avant d'être remplie.
                  if (e.key === "Enter") {
                    e.preventDefault();
                    chercherParCode(codeSaisi);
                  }
                }}
              />
              <BoutonScan
                onCode={chercherParCode}
                libelle="Scanner le code-barres du produit à vendre"
                titre="Scanner le produit"
              />
            </div>
            {messageCode && (
              <p
                role="status"
                className={`mt-1 text-xs ${
                  messageCode.startsWith("Aucun") ? "t-danger" : "t-success"
                }`}
              >
                {messageCode}
              </p>
            )}
          </div>

          {/* Pas de quantité ici : chaque ajout pose une unité, et le
              nombre se règle dans le panier, où il se voit. */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <SelecteurProduit
              id="vente-produit"
              label="Produit"
              produits={produitsAChoisir}
              valeur={selectedProductId}
              onChange={(id) => {
                setSelectedProductId(id);
                setConditionnementVente("");
                setIsCustomPrice(false);
              }}
              aide={
                currentProduct && currentProduct.stockReserve > 0
                  ? `${currentProduct.stockReserve} réservé(s) par des commandes, sur ${currentProduct.stockActuel} en stock.`
                  : undefined
              }
            />

            <div>
              <label
                htmlFor="vente-prix"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                {condChoisi ? `Prix du ${condChoisi.nom}` : "Prix unitaire"}
              </label>
              <input
                id="vente-prix"
                type="number"
                required
                min="0"
                value={prixVenteUnit}
                onChange={(e) => {
                  setPrixVenteUnit(Number(e.target.value));
                  setIsCustomPrice(true);
                }}
                className="app-field font-mono"
              />
              <Equivalents montant={prixVenteUnit} className="mt-1" saisie />
              {isCustomPrice && currentProduct && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Référence :{" "}
                  {formatCurrency(
                    condChoisi
                      ? prixVenteDe(condChoisi, currentProduct)
                      : currentProduct.prixVenteDefaut,
                  )}
                </p>
              )}
            </div>
          </div>

          {/* Vendu à la pièce, ou au carton : seulement pour un produit
              qui déclare des conditionnements. */}
          {currentProduct && currentProduct.conditionnements.length > 0 && (
            <div>
              <p id="vente-par" className="mb-1.5 block text-sm font-medium text-foreground">
                Vendu par
              </p>
              <div role="radiogroup" aria-labelledby="vente-par" className="flex flex-wrap gap-2">
                {[
                  {
                    id: "",
                    libelle: libelleUnite(currentProduct.unite, 1),
                    prix: currentProduct.prixVenteDefaut,
                    note: null as string | null,
                  },
                  ...currentProduct.conditionnements.map((c) => ({
                    id: c.id,
                    libelle: c.nom,
                    prix: prixVenteDe(c, currentProduct),
                    note: quantiteEnMots(c.quantite, currentProduct.unite),
                  })),
                ].map((o) => (
                  <button
                    key={o.id || "unite"}
                    type="button"
                    role="radio"
                    aria-checked={conditionnementVente === o.id}
                    onClick={() => {
                      setConditionnementVente(o.id);
                      setIsCustomPrice(false);
                    }}
                    className={`rounded-full border px-3.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                      conditionnementVente === o.id
                        ? "border-success-border bg-success-soft t-success"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {o.libelle.charAt(0).toUpperCase() + o.libelle.slice(1)}
                    {o.note && (
                      <>
                        {" "}
                        <span className="font-normal opacity-80">de {o.note}</span>
                      </>
                    )}{" "}
                    <span className="font-normal opacity-80">· {formatCurrency(o.prix)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (
                ajouterAuPanier(
                  selectedProductId,
                  1,
                  Number(prixVenteUnit),
                  condChoisi ? condChoisi.id : "",
                )
              ) {
                setIsCustomPrice(false);
              }
            }}
            disabled={!selectedProductId}
            className="app-btn-secondary w-full"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Ajouter au panier
          </button>

          {/* ── Le panier ── */}
          <div className="border-t border-border pt-4">
            <h4 className="app-section-title mb-2">
              Panier {panier.length > 0 ? `(${panier.length})` : ""}
            </h4>
            {panier.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
                Scannez un code-barres, ou choisissez un produit ci-dessus et ajoutez-le.
              </p>
            ) : (
              <div className="app-list rounded-xl border border-border">
                {panier.map((ligne) => {
                  const prod = produitDe(ligne.productId);
                  const nom = prod ? getProductLabel(prod, products) : ligne.productId;
                  const cle = cleDeLigne(ligne);
                  const cond = conditionnementDe(ligne);
                  // Les libellés d'accessibilité nomment le carton, pour
                  // distinguer « 1 carton » de « 3 pièces » du même produit.
                  const nomLigne = cond ? `${nom} (${cond.nom})` : nom;
                  return (
                    <div key={cle} className="app-list-row flex-col items-stretch gap-2">
                      <div className="flex w-full items-center gap-2.5">
                        <VignetteProduit
                          nom={nom}
                          chemin={vignettes.get(ligne.productId)}
                          taille={32}
                        />
                        <span className="app-list-primary min-w-0 flex-1 truncate">{nom}</span>
                        <span className="app-list-amount">
                          {formatCurrency(ligne.quantite * ligne.prixVenteUnit)}
                          <Equivalents montant={ligne.quantite * ligne.prixVenteUnit} />
                        </span>
                      </div>
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => changerQuantite(cle, ligne.quantite - 1)}
                            className="app-btn-icon h-7 w-7"
                            aria-label={`Une unité de moins de ${nomLigne}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          {/* Se tape aussi : quarante cartons ne se
                              comptent pas au « + ». */}
                          <input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            max={
                              prod ? Math.floor(prod.stockDisponible / facteurDe(ligne)) : undefined
                            }
                            value={ligne.quantite}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (e.target.value !== "" && Number.isFinite(n) && n > 0) {
                                changerQuantite(cle, n);
                              }
                            }}
                            aria-label={`Quantité de ${nomLigne}`}
                            className="h-7 w-14 rounded-lg border border-border bg-transparent text-center font-mono text-sm tabular-nums [appearance:textfield] focus:outline-none focus:ring-2 focus:ring-ring [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              ajouterAuPanier(
                                ligne.productId,
                                1,
                                ligne.prixVenteUnit,
                                ligne.conditionnementId ?? "",
                              )
                            }
                            className="app-btn-icon h-7 w-7"
                            aria-label={`Une unité de plus de ${nomLigne}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </span>
                        <span className="app-list-secondary truncate">
                          {formatCurrency(ligne.prixVenteUnit)} /{" "}
                          {cond ? cond.nom : prod?.unite || "u"}
                          {cond && (
                            <> · {quantiteEnMots(ligne.quantite * cond.quantite, prod?.unite)}</>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => changerQuantite(cle, 0)}
                          className="app-btn-icon h-7 w-7"
                          aria-label={`Retirer ${nomLigne} du panier`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {/* Passer la ligne de la pièce au carton, sans la refaire. */}
                      {prod && prod.conditionnements.length > 0 && (
                        <div
                          role="radiogroup"
                          aria-label={`Conditionnement de ${nom}`}
                          className="flex flex-wrap gap-1.5"
                        >
                          {[
                            { id: "", libelle: libelleUnite(prod.unite, 1) },
                            ...prod.conditionnements.map((c) => ({ id: c.id, libelle: c.nom })),
                          ].map((o) => (
                            <button
                              key={o.id || "unite"}
                              type="button"
                              role="radio"
                              aria-checked={(ligne.conditionnementId ?? "") === o.id}
                              onClick={() => changerConditionnement(cle, o.id)}
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                (ligne.conditionnementId ?? "") === o.id
                                  ? "border-success-border bg-success-soft t-success"
                                  : "border-border text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {o.libelle}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-border pt-4">
            <h4 className="app-section-title">Client et règlement</h4>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="vente-client"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Client
                </label>
                <select
                  id="vente-client"
                  value={clientChoisi}
                  onChange={(e) => choisirClient(e.target.value)}
                  className="app-field"
                >
                  <option value="">Client de passage</option>
                  {clientsTries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {nomDeLaFiche(c)}
                      {c.entreprise ? ` — ${c.entreprise}` : ""}
                    </option>
                  ))}
                </select>
                {clientChoisi === "" ? (
                  <input
                    type="text"
                    value={clientCredit}
                    onChange={(e) => setClientCredit(e.target.value)}
                    placeholder="Nom du client, si vous voulez le noter"
                    className="app-field mt-2"
                    aria-label="Nom du client de passage"
                  />
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    La vente apparaîtra dans la fiche de ce client.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  Montant payé comptant
                </label>
                <input
                  type="number"
                  min={0}
                  value={montantPaye}
                  onChange={(e) => {
                    setMontantSaisi(true);
                    setMontantPaye(Number(e.target.value));
                  }}
                  className="app-field font-mono"
                  aria-label="Montant payé comptant"
                />
              </div>
            </div>
          </div>

          {/* Récapitulatif */}
          <div className="app-statbar grid-cols-2">
            <StatCol
              label="Total du panier"
              value={formatCurrency(totalPanier)}
              hint={equivalentsPanier ? `≈ ${equivalentsPanier}` : undefined}
            />
            <StatCol
              label="Reste à payer"
              value={formatCurrency(totalPanier - montantPaye)}
              alert={totalPanier - montantPaye > 0}
              hint={totalPanier - montantPaye > 0 ? "Vente à crédit" : undefined}
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-sm t-danger"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              {formError}
            </div>
          )}
        </form>
      </Modal>

      {/* ── Commission d'une vente ── */}
      {venteCommission && onFixerCommission && (
        <Modal
          open
          onClose={() => setVenteCommission(null)}
          size="sm"
          icon={<Percent className="h-4 w-4" />}
          title={`Commission · vente ${venteCommission.numero}`}
          description="La part de ce total qui revient à la boutique. Le montant encaissé ne change pas : la facture le détaille, voilà tout."
          footer={
            <>
              <button
                type="button"
                onClick={() => setVenteCommission(null)}
                className="app-btn-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={commissionEnCours}
                onClick={async () => {
                  const montant = Number(montantCommission);
                  const invalide = erreurDeCommission(montant, venteCommission.totalVente);
                  if (invalide) {
                    setErreurCommission(invalide);
                    return;
                  }
                  setCommissionEnCours(true);
                  const res = await onFixerCommission(venteCommission.id, montant);
                  setCommissionEnCours(false);
                  if (res.error) setErreurCommission(res.error);
                  else setVenteCommission(null);
                }}
                className="app-btn-primary"
              >
                {commissionEnCours ? "Enregistrement…" : "Enregistrer"}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            {erreurCommission && (
              <p
                role="alert"
                className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm t-danger"
              >
                {erreurCommission}
              </p>
            )}
            <div>
              <label
                htmlFor="vente-commission"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Commission
              </label>
              <input
                id="vente-commission"
                type="number"
                min={0}
                value={montantCommission}
                onChange={(e) => setMontantCommission(Number(e.target.value))}
                className="app-field font-mono"
              />
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Sur un total de {formatCurrency(venteCommission.totalVente)}. À zéro, la facture
                n&apos;en parle pas.
              </p>
              <button
                type="button"
                onClick={() =>
                  setMontantCommission(
                    commissionParDefaut(venteCommission.totalVente, tauxCommission),
                  )
                }
                className="mt-1 text-xs font-medium text-primary hover:underline"
              >
                Appliquer le taux de la boutique ({tauxCommission} %)
              </button>
            </div>
          </div>
        </Modal>
      )}

      {editingSale && (
        <Modal
          open
          onClose={() => setEditingSale(null)}
          size="lg"
          icon={<Edit3 className="h-4 w-4" />}
          title={`Vente ${editingSale.numero}`}
          description={getSaleLabel(editingSale, products)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setEditingSale(null)}
                className="app-btn-secondary"
              >
                Annuler
              </button>
              <button
                type="submit"
                form="sale-edit-form"
                disabled={modificationEnCours}
                className="app-btn-primary"
              >
                <Save className="h-4 w-4" />
                {modificationEnCours ? "Enregistrement…" : "Enregistrer"}
              </button>
            </>
          }
        >
          {/* Se modifient : la quantité et le client (`update_sale_quantity`),
              et le prix unitaire (`corriger_prix_vente`, 19 octobre). La date,
              le vendeur et le montant payé se lisent sans se modifier : un
              règlement passe par « Paiements à recevoir » ou Facturation. */}
          <form id="sale-edit-form" onSubmit={enregistrerModification} className="space-y-4">
            <div className="app-statbar grid-cols-2 sm:grid-cols-4">
              <StatCol label="Date" value={formatDateLocale(editingSale.date, locale)} />
              <StatCol label="Vendeur" value={editingSale.vendeur || "—"} />
              <StatCol label="Déjà payé" value={formatCurrency(editingSale.montantPaye)} />
              <StatCol
                label="Nouveau total"
                value={formatCurrency(
                  Math.round(editingSale.quantite * editingSale.prixVenteUnit * 100) / 100,
                )}
              />
            </div>

            <div>
              <label
                htmlFor="vente-modif-prix"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Prix unitaire ({symboleDeSaisie()})
              </label>
              <input
                id="vente-modif-prix"
                type="number"
                required
                min="0"
                value={editingSale.prixVenteUnit}
                onChange={(e) =>
                  setEditingSale({ ...editingSale, prixVenteUnit: Number(e.target.value) })
                }
                className="app-field font-mono"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="vente-modif-quantite"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Quantité
                </label>
                <input
                  id="vente-modif-quantite"
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={editingSale.quantite}
                  onChange={(e) =>
                    setEditingSale({ ...editingSale, quantite: Number(e.target.value) })
                  }
                  className="app-field font-mono"
                />
                {editingSale.conditionnement && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Vendue en {editingSale.conditionnement.nombre}{" "}
                    {auPluriel(editingSale.conditionnement.nom, editingSale.conditionnement.nombre)}{" "}
                    de {editingSale.conditionnement.facteur} : la quantité se corrige en{" "}
                    {libelleUnite(produitDe(editingSale.productId)?.unite, 2)}.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="vente-modif-client"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Client
                </label>
                <select
                  id="vente-modif-client"
                  value={editingSale.clientId ?? ""}
                  onChange={(e) => {
                    const fiche = clients.find((c) => c.id === e.target.value);
                    setEditingSale({
                      ...editingSale,
                      clientId: fiche?.id ?? null,
                      clientCredit: fiche ? nomDeLaFiche(fiche) : editingSale.clientCredit,
                    });
                  }}
                  className="app-field"
                >
                  <option value="">Client de passage</option>
                  {clientsTries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {nomDeLaFiche(c)}
                      {c.entreprise ? ` — ${c.entreprise}` : ""}
                    </option>
                  ))}
                </select>
                {!editingSale.clientId && (
                  <input
                    type="text"
                    value={editingSale.clientCredit || ""}
                    onChange={(e) =>
                      setEditingSale({
                        ...editingSale,
                        clientCredit: e.target.value || undefined,
                      })
                    }
                    placeholder="Nom du client, si vous voulez le noter"
                    className="app-field mt-2"
                    aria-label="Nom du client de passage"
                  />
                )}
              </div>
            </div>

            <div className="app-statbar grid-cols-2">
              <StatCol
                label="Nouveau total"
                value={formatCurrency(
                  (Number(editingSale.quantite) || 0) * editingSale.prixVenteUnit,
                )}
              />
              <StatCol
                label="Reste à payer"
                value={formatCurrency(
                  Math.max(
                    0,
                    (Number(editingSale.quantite) || 0) * editingSale.prixVenteUnit -
                      editingSale.montantPaye,
                  ),
                )}
              />
            </div>

            {erreurModification && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-sm t-danger"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {erreurModification}
              </div>
            )}
          </form>
        </Modal>
      )}
      {/* ── Le nouveau document, quand le drapeau est levé ──
          L'ancienne modale reste juste en dessous, inchangée : c'est
          elle qui reprend si le drapeau retombe ou si la v2 échoue. */}
      {selectedReceiptSale && documentNouveau && (
        <FiletDeSecurite secours={null} onErreur={() => setV2Tombee(true)}>
          <SortieDocument
            document={documentNouveau}
            reglages={reglagesDocuments!}
            onFermer={() => {
              setSelectedReceiptSale(null);
              setVentesRecu(null);
            }}
          />
        </FiletDeSecurite>
      )}

      {/* Receipt / Facture Preview & Printing Modal */}
      {selectedReceiptSale && !documentNouveau && (
        <Modal
          open
          onClose={() => {
            setSelectedReceiptSale(null);
            setVentesRecu(null);
          }}
          size="2xl"
          icon={<Receipt className="w-4 h-4" />}
          title={receiptMode === "facture" ? "Facture" : "Reçu de caisse"}
          description={`N° ${selectedReceiptSale.numero} · ${paper.label}`}
          bodyClassName="space-y-4"
          headerAside={
            <label className="flex items-center gap-2">
              <span className="sr-only">Format du papier</span>
              <select
                value={paperId}
                onChange={(e) => setPaperId(e.target.value as PaperFormatId)}
                className="app-field-sm w-auto min-w-[9.5rem]"
                title="Format de papier — détermine aussi le format du PDF enregistré"
              >
                {PAPER_FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          }
          footer={
            <>
              <button onClick={() => imprimerDocument(paper)} className="app-btn-secondary">
                <Printer className="h-4 w-4" />
                Imprimer
              </button>
              <button
                onClick={() => exporter("image")}
                disabled={exportEnCours !== null}
                className="app-btn-secondary"
                title="Télécharger une image, pratique à envoyer par messagerie"
              >
                <ImageIcon className="h-4 w-4" />
                {exportEnCours === "image" ? "Création..." : "Image"}
              </button>
              <button
                onClick={() => exporter("pdf")}
                disabled={exportEnCours !== null}
                className="app-btn-primary"
                title={`Télécharger le PDF au format ${paper.label}`}
              >
                <Download className="h-4 w-4" />
                {exportEnCours === "pdf" ? "Création..." : "PDF"}
              </button>
            </>
          }
        >
          {/* ── Documents imprimables ──
                Couleurs figées en `slate` et non en jetons de thème : une
                feuille de reçu est du papier blanc, en mode clair comme
                en mode sombre. Le vert n'apparaît que sur le badge de
                statut, seul endroit où il porte une information.

                Le fond de l'aperçu est blanc, comme le papier : ce qui
                s'affiche est exactement ce qui s'imprime. */}
          {/* Le format choisi pilote la page nommée : la boîte
                d'impression s'ouvre déjà calée dessus, et « Enregistrer au
                format PDF » produit donc un PDF exactement à ce format. */}
          <p className="no-print text-xs text-muted-foreground">
            {paper.hint} · Pour un PDF, choisissez « Enregistrer au format PDF » dans la boîte
            d'impression : le fichier sortira exactement à ce format.
          </p>

          {exportErreur && (
            <p className="no-print rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-sm t-danger">
              {exportErreur}
            </p>
          )}

          <div className="receipt-viewport flex items-start justify-start overflow-x-auto rounded-xl border border-border bg-background p-4">
            {receiptMode === "ticket" ? (
              /* ── Reçu de caisse ── */
              <div
                ref={documentRef}
                className={`printable-receipt mx-auto min-w-0 w-full rounded-lg border border-slate-200 bg-white p-4 font-mono leading-relaxed text-slate-900 shadow-sm ${paperId === "t58" ? "text-[10px]" : "text-[11px]"}`}
                style={{ maxWidth: paper.previewWidth }}
              >
                {/* En-tête boutique */}
                <div className="space-y-0.5 text-center">
                  {invoicePrefs.showLogo && settings?.logoUrl && (
                    <img
                      src={settings.logoUrl}
                      alt=""
                      className="mx-auto mb-2 h-12 w-12 rounded object-contain"
                    />
                  )}
                  <h2 className="text-[13px] font-bold uppercase tracking-wide text-slate-900">
                    {settings?.storeName || marque.nom}
                  </h2>
                  {invoicePrefs.showAddress && (
                    <p className="text-[10px] text-slate-500">
                      {settings?.address || "Lot IVG 124, Antananarivo 101"}
                    </p>
                  )}
                  {invoicePrefs.showPhone && (
                    <p className="text-[10px] text-slate-500">
                      Tél. {settings?.phone || "+261 34 12 345 67"}
                    </p>
                  )}
                  {invoicePrefs.showEmail && settings?.email && (
                    <p className="text-[10px] text-slate-500">{settings.email}</p>
                  )}
                  {invoicePrefs.showNif && settings?.nifStat && (
                    <p className="text-[9px] text-slate-400">{texteFiscal(settings.nifStat)}</p>
                  )}
                </div>

                <div className="my-3 border-t border-dashed border-slate-300" />

                {/* Références */}
                <dl className="space-y-0.5 text-[10px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Reçu n°</dt>
                    <dd className="font-bold text-slate-900">{selectedReceiptSale.numero}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Date</dt>
                    <dd className="text-slate-900">
                      {formatDateLocale(selectedReceiptSale.date, locale)}
                    </dd>
                  </div>
                  {invoicePrefs.showSeller && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Vendeur</dt>
                      <dd className="text-slate-900">{selectedReceiptSale.vendeur}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Client</dt>
                    <dd className="min-w-0 text-right text-slate-900">
                      {selectedReceiptSale.clientCredit || "Comptoir"}
                    </dd>
                  </div>
                </dl>

                <div className="my-3 border-t border-dashed border-slate-300" />

                {/* Articles.
                      Sur 80 mm, quatre colonnes serrées deviennent
                      illisibles. La désignation prend donc toute la
                      largeur, et la ligne de calcul se lit en dessous —
                      c'est la disposition des tickets de caisse. */}
                <div className="space-y-2">
                  {lignesDocument.map((l) => (
                    <div key={l.id}>
                      <p className="font-semibold text-slate-900">{l.designation}</p>
                      <div className="flex justify-between gap-3 text-[10px] text-slate-600">
                        <span>
                          {quantiteEnMots(l.quantite, l.unite)} × {formatCurrency(l.prixUnitaire)}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {formatCurrency(l.total)}
                        </span>
                      </div>
                      {l.reference && (
                        <p className="text-[9px] text-slate-400">Réf. {l.reference}</p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="my-3 border-t border-dashed border-slate-300" />

                {/* Totaux */}
                <div className="space-y-1 text-[10px]">
                  <div className="flex justify-between gap-3 border-b border-slate-900 pb-1 text-[13px] font-bold text-slate-900">
                    <span>TOTAL</span>
                    <span>{formatCurrency(totauxRecu.total)}</span>
                  </div>
                  <div className="flex justify-between gap-3 pt-1 text-slate-600">
                    <span>Payé</span>
                    <span className="text-slate-900">{formatCurrency(totauxRecu.paye)}</span>
                  </div>
                  {totauxRecu.du > 0 && (
                    <div className="flex justify-between gap-3 font-semibold text-slate-900">
                      <span>Reste à payer</span>
                      <span>{formatCurrency(totauxRecu.du)}</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 text-center">
                  <span className={`app-badge ${badgeStatut} text-[9px]`}>{totauxRecu.statut}</span>
                </div>

                {invoicePrefs.showFooter && (
                  <>
                    <div className="my-3 border-t border-dashed border-slate-300" />
                    <p className="text-center text-[9px] italic text-slate-500">
                      {settings?.receiptFooter ||
                        "Merci pour votre confiance ! Ni repris, ni échangé après 48h."}
                    </p>
                  </>
                )}
              </div>
            ) : (
              /* ── Facture A4 ── */
              <div
                ref={documentRef}
                className={`printable-receipt mx-auto min-w-0 w-full rounded-lg border border-slate-200 bg-white font-sans text-xs text-slate-900 shadow-sm ${paperId === "a5" ? "p-6" : "p-8"}`}
                style={{ maxWidth: paper.previewWidth }}
              >
                {/* En-tête : identité à gauche, référence du document à
                      droite. `flex-wrap` pour que le second bloc passe
                      dessous plutôt que de se serrer sur écran étroit. */}
                <header className="flex flex-wrap items-start justify-between gap-6 pb-6">
                  <div className="min-w-0 space-y-2">
                    {invoicePrefs.showLogo && settings?.logoUrl && (
                      <img
                        src={settings.logoUrl}
                        alt=""
                        className="h-14 w-14 rounded object-contain"
                      />
                    )}
                    <div className="space-y-0.5">
                      <p className="text-base font-bold uppercase tracking-tight text-slate-900">
                        {settings?.storeName || marque.nom}
                      </p>
                      {settings?.subtitle && (
                        <p className="text-[11px] text-slate-500">{settings.subtitle}</p>
                      )}
                      {invoicePrefs.showAddress && (
                        <p className="text-[11px] text-slate-500">
                          {settings?.address || "Lot IVG 124, Antananarivo 101"}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500">
                        {[
                          invoicePrefs.showPhone
                            ? `Tél. ${settings?.phone || "+261 34 12 345 67"}`
                            : null,
                          invoicePrefs.showEmail ? settings?.email : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {invoicePrefs.showNif && settings?.nifStat && (
                        <p className="text-[10px] text-slate-400">
                          {texteFiscal(settings.nifStat)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Référence du document : le numéro domine, la date
                        et le vendeur restent discrets sous lui. */}
                  <div className="min-w-0 space-y-1 sm:text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                      Facture
                    </p>
                    <p className="font-mono text-xl font-bold tracking-tight text-slate-900">
                      {selectedReceiptSale.numero}
                    </p>
                    <dl className="space-y-0.5 pt-1 text-[11px] text-slate-500">
                      <div className="flex gap-2 sm:justify-end">
                        <dt>Émise le</dt>
                        <dd className="font-medium text-slate-700">
                          {formatDateLocale(selectedReceiptSale.date, locale)}
                        </dd>
                      </div>
                      {invoicePrefs.showSeller && (
                        <div className="flex gap-2 sm:justify-end">
                          <dt>Vendeur</dt>
                          <dd className="font-medium text-slate-700">
                            {selectedReceiptSale.vendeur}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                </header>

                {/* Client et statut, sur un fond très léger qui les
                      détache du reste sans peser à l'impression. */}
                <section className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Facturé à
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {selectedReceiptSale.clientCredit || "Client comptoir"}
                    </p>
                  </div>
                  <div className="min-w-0 sm:text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Statut
                    </p>
                    <span className={`app-badge mt-1 ${badgeStatut}`}>{totauxRecu.statut}</span>
                  </div>
                </section>

                {/* Articles */}
                <table className="mt-6 w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-300 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Désignation</th>
                      <th className="py-2 px-2 text-center font-semibold">Qté</th>
                      <th className="py-2 px-2 text-right font-semibold">Prix unitaire</th>
                      <th className="py-2 pl-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignesDocument.map((l, i) => (
                      <tr
                        key={l.id}
                        className={`border-b border-slate-100 ${i % 2 === 1 ? "bg-slate-50/70" : ""}`}
                      >
                        <td className="py-2.5 pr-3">
                          <span className="font-medium text-slate-900">{l.designation}</span>
                          {l.reference && (
                            <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                              {l.reference}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-center tabular-nums text-slate-700">
                          {l.quantite}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {formatCurrency(l.prixUnitaire)}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono font-medium tabular-nums text-slate-900">
                          {formatCurrency(l.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Totaux, alignés à droite sous le tableau. */}
                <div className="mt-5 flex justify-end">
                  <dl className="w-full max-w-[16rem] space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-4 text-slate-500">
                      <dt>Total</dt>
                      <dd className="font-mono tabular-nums text-slate-700">
                        {formatCurrency(totauxRecu.total)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 text-slate-500">
                      <dt>Montant encaissé</dt>
                      <dd className="font-mono tabular-nums text-slate-700">
                        {formatCurrency(totauxRecu.paye)}
                      </dd>
                    </div>
                    {/* « Net à payer » porte le solde restant dû, et non
                          le total de la vente. C'est le sens de la mention
                          sur une facture : ce que le client doit encore
                          sortir. Elle répétait jusqu'ici le total, si bien
                          qu'un acompte de 3 000 sur 6 500 donnait
                          « encaissé 3 000 » suivi de « net à payer 6 500 » —
                          de quoi faire payer deux fois.
                          La ligne « Reste dû » disparaît : elle disait
                          désormais la même chose. */}
                    <div className="flex justify-between gap-4 border-t-2 border-slate-900 pt-2">
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                        Net à payer
                      </dt>
                      <dd className="font-mono text-base font-bold tabular-nums text-slate-900">
                        {formatCurrency(totauxRecu.du)}
                      </dd>
                    </div>
                  </dl>
                </div>

                {invoicePrefs.showFooter && (
                  <footer className="mt-8 border-t border-slate-200 pt-3 text-[10px] leading-relaxed text-slate-500">
                    <p className="font-semibold text-slate-600">Conditions de vente</p>
                    <p>
                      {settings?.receiptFooter ||
                        "Merci pour votre confiance ! Ni repris, ni échangé après 48h."}
                    </p>
                  </footer>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}
      {modaleConfirmation}
    </div>
  );
};
