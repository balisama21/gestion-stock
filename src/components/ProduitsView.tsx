import React, { useState, useMemo } from "react";
import { Product, LocaleSetting, type StoreSettings } from "../types";
import {
  Camera,
  Check,
  ChevronDown,
  Truck,
  SlidersHorizontal,
  TrendingUp,
  Package,
  Plus,
  Search,
  X,
  AlertTriangle,
  ListFilter,
  LayoutGrid,
  ClipboardList,
  Save,
  RefreshCw,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  formatCurrency,
  getProductLabel,
  getProductVariant,
  quantiteEnMots,
} from "../utils/formulas";
import { VariantBadge } from "./shared/VariantBadge";
import { DataList, type DataListItem } from "./shared/DataList";
import { VignetteProduit, vignettesParProduit } from "./shared/VignetteProduit";
import { Deux } from "./shared/Cellules";
import "./produits/RepertoireProduits.css";
import { Modal } from "./shared/Modal";
import { PhotoProduitFiche } from "./produits/PhotoProduitFiche";
import { DetailsProduit } from "./produits/DetailsProduit";
import { ChampPrixAchat, ChoixUnite, PrixDeVenteDuProduit } from "./produits/UniteEtPrix";
import { PRIX_AUTO_DEFAUT, type ReglagesPrixAuto } from "../lib/prixAuto";
import { SelecteurFournisseur } from "./shared/SelecteurFournisseur";
import {
  DETAILS_VIDES,
  detailsVersBase,
  categorieEtSesEnfants,
  nomsDesCategories,
  optionsCategories,
  type ValeursDetails,
} from "../lib/detailsProduit";
import {
  PRIX_VIDES,
  contenuDe,
  depuisFiche,
  erreurDeLaFiche,
  saisieUniteVide,
  uniteDuStock,
  versFiche,
  type PrixSaisis,
  type SaisieUnite,
} from "../lib/uniteDeVente";
import {
  libelleConditionnement,
  libelleUnite,
  prixVenteDe,
  stockEnConditionnements,
} from "../lib/conditionnements";
import { envoyerFichier, supprimerFichier } from "../lib/stockageFichiers";
import type { Database } from "../lib/database.types";
import { useFiltreInitial, useOuvertureFiche, useRechercheInitiale } from "../lib/cibleRecherche";
import {
  estARecommander,
  estEnRupture,
  estSousLeSeuil,
  stockEstSuivi,
  type ReglagesAlertesStock,
} from "../lib/prealerteStock";
import { lignesDeReappro, niveauCibleParRegle } from "../lib/reapprovisionnement";
import type { ProduitARecommander } from "../lib/bonDeCommande";
import { ReapproVue } from "./produits/ReapproVue";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { VitrineProduits } from "./produits/VitrineProduits";
import { symboleDeSaisie } from "../lib/affichageDevise";

/**
 * LE QUATRIÈME FILTRE N'EXISTE QUE SI LA PRÉALERTE EST ACTIVE.
 *
 * « Alertes » montre ce qui est déjà sous le seuil ; « À recommander »
 * y ajoute ce qui s'en approche, et c'est la liste qu'on envoie au
 * fournisseur. Tant que la boutique n'a pas activé la préalerte, les
 * deux diraient la même chose : le bouton n'apparaît donc pas, et
 * l'écran reste exactement celui d'avant.
 */
const FILTRE_A_RECOMMANDER = "A recommander";
type FiltreStock = "Prix" | "Tous" | "OK" | "Alerte" | typeof FILTRE_A_RECOMMANDER;

interface ProduitsViewProps {
  /** Bouton d'import (fichier CSV, Excel, Word ; PDF et images avec l'IA). */
  importer?: React.ReactNode;
  products: Product[];
  locale: LocaleSetting;
  /**
   * Les réglages de préalerte de la boutique, tenus par `BalsamaApp`.
   *
   * Préalerte éteinte, `niveauDePrealerte` rend zéro et le quatrième
   * filtre disparaît : rien ne change pour qui ne s'en sert pas.
   */
  reglagesAlertes: ReglagesAlertesStock;
  /**
   * Ce qu'il faut pour créer un produit.
   *
   * Une forme explicite, et non un `Omit<Product, …>` : la création
   * passe par une fonction verrouillée côté base parce qu'elle touche
   * au stock et aux prix, et cette fonction n'accepte que ces
   * champs-là. Les informations descriptives s'écrivent juste après,
   * par `onEditProductDetails`, sur l'identifiant renvoyé ici.
   *
   * `id` est donc indispensable : sans lui, le formulaire de création
   * ne pourrait pas enregistrer la fiche qu'il vient de faire remplir.
   */
  onAddProduct: (newProduct: {
    designation: string;
    prixAchat: number;
    prixAchatACompleter?: boolean;
    prixVenteDefaut: number;
    fournisseur: string;
    stockInitial: number;
    stockActuel: number;
    seuilAlerte: number;
  }) => Promise<{ error: string | null; id?: string | null }>;
  onEditProduct?: (
    id: string,
    data: {
      designation: string;
      prixAchat: number;
      prixVenteDefaut: number;
      fournisseur: string;
      seuilAlerte: number;
    },
  ) => Promise<{ error: string | null }>;
  onDeleteProducts?: (ids: string[]) => Promise<{ error: string | null }>;
  /**
   * Corriger le stock d'un produit.
   *
   * `delta` est un ÉCART et non un nouveau total : c'est ce qui permet
   * d'écrire le mouvement correspondant dans le journal du stock. Un
   * nouveau total ne dirait pas ce qui s'est passé — il faudrait le
   * déduire, et la déduction serait fausse dès qu'une vente s'intercale.
   *
   * Absent quand l'action « adjust_stock » n'est pas accordée.
   */
  onAjusterStock?: (
    id: string,
    delta: number,
    note?: string | null,
  ) => Promise<{ error: string | null }>;
  /**
   * Les informations descriptives de la fiche produit.
   *
   * Séparées de `onEditProduct` à dessein : celui-ci passe par une
   * fonction verrouillée côté base parce qu'il touche au stock et aux
   * prix. Rien de ce qui suit n'y touche.
   */
  categories?: Database["public"]["Tables"]["categories"]["Row"][];
  /** Absente, le sélecteur ne propose pas d'ajouter. */
  onCreerCategorie?: (nom: string) => Promise<{ id: string | null; error: string | null }>;
  /** Le calcul du prix de vente, réglé par la boutique. Absent = désactivé. */
  prixAuto?: ReglagesPrixAuto;
  fournisseurs?: Database["public"]["Tables"]["suppliers"]["Row"][];
  onAddFournisseur?: (data: { nom: string; telephone?: string | null }) => Promise<{
    supplier: Database["public"]["Tables"]["suppliers"]["Row"] | null;
    error: string | null;
  }>;
  onUpdateFournisseur?: (
    id: string,
    data: { telephone: string },
  ) => Promise<{ error: string | null }>;
  productImages?: Database["public"]["Tables"]["product_images"]["Row"][];
  storeId?: string | null;
  onEditProductDetails?: (id: string, data: any) => Promise<{ error: string | null }>;
  onAddProductImage?: (
    productId: string,
    chemin: string,
    ordre?: number,
  ) => Promise<{ error: string | null }>;
  onDeleteProductImage?: (id: string) => Promise<{ error: string | null }>;
  /**
   * Champs visibles pour l'utilisateur courant — `null`/`undefined` = tout
   * visible (propriétaire). Pour un collaborateur restreint, masque
   * concrètement les colonnes sensibles (prix d'achat, fournisseur,
   * valeur totale du stock) plutôt que de cacher tout l'onglet.
   * Clés possibles : nom, prix_vente, prix_achat, stock_disponible,
   * valeur_stock, fournisseur (voir src/lib/permissions.ts).
   */
  visibleFields?: string[] | null;
  /**
   * Actions autorisées — `null`/`undefined` = toutes (propriétaire).
   * Clés possibles : view, create, edit, delete, adjust_stock, inventory.
   */
  allowedActions?: string[] | null;
  /** Actifs, hors services : la base de l'écran Réapprovisionnement. */
  produitsARecommander?: ProduitARecommander[];
  settings?: StoreSettings;
}

export const ProduitsView: React.FC<ProduitsViewProps> = ({
  importer,
  products,
  locale,
  reglagesAlertes,
  onAddProduct,
  onEditProduct,
  onDeleteProducts,
  categories = [],
  onCreerCategorie,
  prixAuto = PRIX_AUTO_DEFAUT,
  fournisseurs = [],
  onAddFournisseur,
  onUpdateFournisseur,
  productImages = [],
  storeId = null,
  onEditProductDetails,
  onAddProductImage,
  onDeleteProductImage,
  onAjusterStock,
  visibleFields,
  allowedActions,
  produitsARecommander = [],
  settings,
}) => {
  // null/undefined = tout visible (propriétaire). Sinon, seuls les champs
  // explicitement listés sont montrés.
  const showField = (key: string) => !visibleFields || visibleFields.includes(key);
  const showPrixAchat = showField("prix_achat");
  const showFournisseur = showField("fournisseur");
  const showValeurStock = showField("valeur_stock");

  /** Quelle photo represente chaque produit, calculee une fois. */
  const vignettes = useMemo(() => vignettesParProduit(productImages), [productImages]);

  const canDo = (key: string) => !allowedActions || allowedActions.includes(key);
  const canCreate = canDo("create");
  const canEdit = canDo("edit");
  const canDelete = canDo("delete");

  const [searchTerm, setSearchTerm] = useState("");
  // Une notification peut viser une ligne précise : la recherche
  // s'ouvre alors remplie dessus. Voir `src/lib/cibleRecherche.ts`.
  useRechercheInitiale("produits", setSearchTerm);
  const [stockFilter, setStockFilter] = useState<FiltreStock>("Tous");

  // Une notification de préalerte ouvre cet écran DÉJÀ FILTRÉ sur ce
  // qu'il faut commander. Voir `src/lib/cibleRecherche.ts`.
  useFiltreInitial("produits", (f) => setStockFilter(f as FiltreStock));
  const [supplierFilter, setSupplierFilter] = useState<string>("Tous");
  /** « Tous », « aucune », ou l'identifiant d'une catégorie. */
  const [categoryFilter, setCategoryFilter] = useState<string>("Tous");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [vueReappro, setVueReappro] = useState(false);
  const reapproVisible = reglagesAlertes.reapproActive && vueReappro;
  const nbSousLeSeuil = useMemo(
    () =>
      reglagesAlertes.reapproActive
        ? lignesDeReappro(produitsARecommander, reglagesAlertes).length
        : 0,
    [produitsARecommander, reglagesAlertes],
  );
  const [saving, setSaving] = useState(false);

  // Form State for new product
  //
  // Tout part de zéro. Le formulaire proposait 1 000 / 1 500, un stock
  // initial de 20 et un seuil de 5 : un produit enregistré sans relire
  // entrait avec vingt unités qui n'existaient pas, et des prix inventés.
  const [designation, setDesignation] = useState("");
  /**
   * L'unité et les prix, saisis comme on les dit — « un paquet de 12,
   * acheté 12 000 » — puis rangés en unité de stock par `versFiche`.
   */
  const [addUnite, setAddUnite] = useState<SaisieUnite>(saisieUniteVide);
  const [addPrix, setAddPrix] = useState<PrixSaisis>(PRIX_VIDES);
  /**
   * Un produit créé ici part en « manuel » : son prix par défaut est un
   * nombre écrit à la main. Toucher un bouton de taux le passe en auto.
   */
  const [modePrix, setModePrix] = useState<"auto" | "manuel">("manuel");
  const [tauxProduit, setTauxProduit] = useState<number | null>(null);
  const [fournisseur, setFournisseur] = useState("");
  const [stockInitial, setStockInitial] = useState(0);
  const [seuilAlerte, setSeuilAlerte] = useState(0);
  // La fiche descriptive, renseignable dès la création : c'est tout
  // l'objet de l'harmonisation. Les photos, elles, restent visibles mais
  // inertes tant que le produit n'existe pas — il n'y a pas encore
  // d'identifiant auquel les rattacher.
  const [addDetails, setAddDetails] = useState<ValeursDetails>(DETAILS_VIDES);
  /**
   * Les photos choisies avant que le produit n'existe.
   *
   * Elles partent juste apres sa creation, quand il y a enfin un
   * identifiant auquel les rattacher. Voir `envoyerLesPhotos`.
   */
  const [addPhotos, setAddPhotos] = useState<File[]>([]);
  const [choixCout, setChoixCout] = useState<"attente" | "gratuit" | null>(null);
  const gratuit = choixCout === "gratuit" && addPrix.achat === 0;
  const enAttente =
    addPrix.achat === 0 && !gratuit && (stockInitial === 0 || choixCout === "attente");
  const [addErreur, setAddErreur] = useState<string | null>(null);

  /** Le niveau intermédiaire de l'héritage produit > catégorie > boutique. */
  const tauxDeLaCategorie = (categoryId: string): number | null =>
    categoryId ? (categories.find((c) => c.id === categoryId)?.taux_marge ?? null) : null;

  // Modale Modifier
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [confirmerGratuit, setConfirmerGratuit] = useState(false);
  const [editModePrix, setEditModePrix] = useState<"auto" | "manuel">("manuel");
  const [editTauxProduit, setEditTauxProduit] = useState<number | null>(null);
  const [editDesignation, setEditDesignation] = useState("");
  const [editUnite, setEditUnite] = useState<SaisieUnite>(saisieUniteVide);
  const [editPrix, setEditPrix] = useState<PrixSaisis>(PRIX_VIDES);
  const [editFournisseur, setEditFournisseur] = useState("");
  const [editSeuilAlerte, setEditSeuilAlerte] = useState(0);
  const [editSaving, setEditSaving] = useState(false);
  /**
   * La correction de stock, pendant qu'on modifie la fiche.
   *
   * Un ÉCART et non un nouveau total : on dit « j'en ajoute 5 » ou « j'en
   * retire 3 ». Saisir le total obligerait à faire la soustraction de
   * tête, et cette soustraction serait fausse si une vente passait
   * pendant la saisie.
   *
   * La quantité repart à vide à chaque ouverture : on ne veut pas qu'un
   * chiffre oublié s'applique au prochain enregistrement.
   */
  const [editStockSens, setEditStockSens] = useState<"ajouter" | "retirer">("ajouter");
  const [editStockQte, setEditStockQte] = useState("");
  const [editStockNote, setEditStockNote] = useState("");
  const [editDetails, setEditDetails] = useState<ValeursDetails>(DETAILS_VIDES);
  const [editErreur, setEditErreur] = useState<string | null>(null);

  // Modale Confirmer suppression (unique ou multiple)
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Unique suppliers
  const uniqueSuppliers = useMemo(() => {
    const list = new Set<string>();
    products.forEach((p) => {
      if (p.fournisseur) list.add(p.fournisseur);
    });
    return Array.from(list);
  }, [products]);

  /**
   * Les catégories, avec leur chemin : « Alimentaire › Huiles ».
   *
   * Une sous-catégorie filtre aussi sur elle-même seulement ; sa famille,
   * elle, ramène tout ce qui est rangé dessous — c'est ce qu'on attend en
   * cherchant « Alimentaire ».
   */
  const optionsCategorie = useMemo(() => optionsCategories(categories), [categories]);
  const nomCategorie = useMemo(() => nomsDesCategories(categories), [categories]);
  const categoriesVisees = useMemo(
    () =>
      categoryFilter === "Tous" || categoryFilter === "aucune"
        ? null
        : categorieEtSesEnfants(categories, categoryFilter),
    [categoryFilter, categories],
  );

  // Dynamic Filtering
  const { filteredProducts, compteurs } = useMemo(() => {
    const compteurs = { tous: 0, alertes: 0, reappro: 0 };
    const cherche = searchTerm.trim().toLowerCase();
    const filteredProducts = products.filter((p) => {
      // Le nom, la référence, le fournisseur, mais aussi ce qu'on a
      // sous la main au rayon : le code-barres — du produit ou de son
      // carton — et la catégorie.
      const matchSearch =
        !cherche ||
        getProductLabel(p, products).toLowerCase().includes(cherche) ||
        p.numero.toLowerCase().includes(cherche) ||
        p.id.toLowerCase().includes(cherche) ||
        p.fournisseur.toLowerCase().includes(cherche) ||
        (p.sku ?? "").toLowerCase().includes(cherche) ||
        (p.codeBarres ?? "").toLowerCase().includes(cherche) ||
        p.conditionnements.some((c) => (c.codeBarres ?? "").toLowerCase().includes(cherche)) ||
        (p.categoryId ? (nomCategorie.get(p.categoryId) ?? "") : "")
          .toLowerCase()
          .includes(cherche);

      const matchCategorie =
        categoryFilter === "Tous" ||
        (categoryFilter === "aucune"
          ? !p.categoryId || !nomCategorie.has(p.categoryId)
          : Boolean(p.categoryId && categoriesVisees?.has(p.categoryId)));

      const matchSupplier = supplierFilter === "Tous" || p.fournisseur === supplierFilter;
      if (!matchSearch || !matchSupplier || !matchCategorie) return false;

      const isLow =
        stockEstSuivi(p) &&
        (estSousLeSeuil(p.stockActuel, p.seuilAlerte) || estEnRupture(p.stockActuel));
      // « À recommander » englobe les DEUX niveaux : ce qui est déjà
      // sous le seuil et ce qui s'en approche. La règle est écrite une
      // seule fois, dans `prealerteStock`, et le bon de commande la
      // relit — les deux listes doivent être la même.
      const aRecommander =
        stockEstSuivi(p) && estARecommander(p.stockActuel, p.seuilAlerte, reglagesAlertes);
      compteurs.tous++;
      if (isLow) compteurs.alertes++;
      if (aRecommander) compteurs.reappro++;

      return (
        stockFilter === "Tous" ||
        (stockFilter === "Prix" && showPrixAchat && p.prixAchatACompleter) ||
        (stockFilter === "OK" && !isLow) ||
        (stockFilter === "Alerte" && isLow) ||
        (stockFilter === FILTRE_A_RECOMMANDER && aRecommander)
      );
    });
    return { filteredProducts, compteurs };
  }, [
    products,
    searchTerm,
    stockFilter,
    showPrixAchat,
    supplierFilter,
    reglagesAlertes,
    categoryFilter,
    categoriesVisees,
    nomCategorie,
  ]);

  // Key KPI Computations
  const totalReferences = products.length;
  const aCompleter = showPrixAchat ? products.filter((p) => p.prixAchatACompleter) : [];
  const totalValeurStock = products.reduce((acc, p) => acc + p.stockActuel * p.prixAchat, 0);
  const suivis = products.filter(stockEstSuivi);
  const totalAlertesStock = suivis.filter(
    (p) => estSousLeSeuil(p.stockActuel, p.seuilAlerte) || estEnRupture(p.stockActuel),
  ).length;
  const etats = [
    { key: "Tous", label: "Tous", count: compteurs.tous, Icon: LayoutGrid, ton: "text-muted-foreground" },
    { key: "OK", label: "En stock", count: compteurs.tous - compteurs.alertes, Icon: Package, ton: "t-success" },
    { key: "Alerte", label: "Alertes", count: compteurs.alertes, Icon: AlertTriangle, ton: "t-danger" },
    ...(reglagesAlertes.prealerteActive
      ? [{ key: FILTRE_A_RECOMMANDER, label: "À recommander", count: compteurs.reappro, Icon: ClipboardList, ton: "text-primary" }] as const
      : []),
  ] satisfies { key: FiltreStock; label: string; count: number; Icon: typeof Package; ton: string }[];
  const libelleEtat = stockFilter === "Prix" ? "Prix à compléter"
    : stockFilter === "Tous" ? "Tous les états"
    : etats.find((etat) => etat.key === stockFilter)?.label ?? "Tous les états";

  /**
   * Envoie les photos gardées pendant la saisie, une fois le produit né.
   *
   * Rend le message du premier échec, ou `null` si tout est passé. Le
   * fichier parti sans sa ligne en base est retiré du stockage : sinon
   * il occuperait de la place sans que rien ne puisse plus le désigner —
   * même prudence que dans la fiche produit.
   */
  const envoyerLesPhotos = async (productId: string, fichiers: File[]): Promise<string | null> => {
    if (!storeId || !onAddProductImage) return null;
    for (let i = 0; i < fichiers.length; i += 1) {
      const { chemin, error } = await envoyerFichier(
        "produits",
        storeId,
        `produits/${productId}`,
        fichiers[i],
      );
      if (error || !chemin) return error ?? "Cette image n'a pas pu être envoyée.";
      const suite = await onAddProductImage(productId, chemin, i);
      if (suite.error) {
        await supprimerFichier("produits", chemin);
        return suite.error;
      }
    }
    return null;
  };

  const apercu = versFiche(addUnite, addPrix);
  const achatManquant = stockInitial > 0 && !(apercu.prixAchat > 0) && !gratuit && !enAttente;
  const messageAchat =
    addPrix.achat > 0
      ? "Le prix par unité est arrondi à zéro. Vérifiez le prix du lot."
      : "Sans prix d’achat, choisissez comment continuer.";
  const doublon = useMemo(() => {
    if (!isAddModalOpen) return null;
    const code = addDetails.code_barres.trim();
    const nom = designation.trim().toLocaleLowerCase("fr");
    if (
      code &&
      products.some(
        (p) => p.codeBarres === code || p.conditionnements?.some((c) => c.codeBarres === code),
      )
    )
      return "Ce code-barres est déjà utilisé. Vérifiez le produit avant de continuer.";
    if (nom && products.some((p) => p.designation.trim().toLocaleLowerCase("fr") === nom))
      return "Ce nom existe déjà. Vérifiez qu’il s’agit bien d’une variante.";
    return null;
  }, [isAddModalOpen, products, designation, addDetails.code_barres]);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !designation.trim()) return;

    // Avant toute écriture : un carton « de 0 pièce » serait refusé par
    // la base APRÈS la création du produit, qui naîtrait sans sa fiche.
    const erreurCond = erreurDeLaFiche(addUnite, addPrix);
    if (erreurCond) {
      setAddErreur(erreurCond);
      return;
    }
    if (achatManquant) {
      document.getElementById("prod-add-prix-achat")?.scrollIntoView?.({ block: "center" });
      return;
    }
    const fiche = apercu;
    const details: ValeursDetails = {
      ...addDetails,
      unite: fiche.unite,
      conditionnements: fiche.conditionnements,
    };

    setSaving(true);
    setAddErreur(null);

    // Deux écritures, dans cet ordre, et pour la même raison qu'à la
    // modification : la première passe par une fonction verrouillée côté
    // base parce qu'elle touche au stock et aux prix ; la seconde n'écrit
    // que des informations descriptives, sur l'identifiant que la
    // première vient de rendre.
    const result = await onAddProduct({
      designation: designation.trim(),
      prixAchat: fiche.prixAchat,
      prixAchatACompleter: enAttente,
      prixVenteDefaut: fiche.prixVenteDefaut,
      fournisseur: fournisseur.trim(),
      stockInitial: Number(stockInitial),
      stockActuel: Number(stockInitial),
      seuilAlerte: Number(seuilAlerte),
    });
    if (result.error) {
      setSaving(false);
      setAddErreur(result.error);
      return;
    }

    // Rien n'est envoyé si la fiche n'a pas été touchée : un produit
    // créé au comptoir en trois champs ne doit pas déclencher une
    // écriture de plus pour n'y inscrire que des valeurs par défaut.
    // Mode et taux sont descriptifs : écrits hors du chemin verrouillé.
    const prixARegler = prixAuto.actif && (modePrix === "auto" || tauxProduit !== null);
    const ficheRemplie = JSON.stringify(details) !== JSON.stringify(DETAILS_VIDES) || prixARegler;
    if (ficheRemplie && onEditProductDetails && result.id) {
      const ecrit = await onEditProductDetails(result.id, {
        ...detailsVersBase(details),
        ...(prixAuto.actif ? { mode_prix: modePrix, taux_marge: tauxProduit } : {}),
      });
      if (ecrit.error) {
        setSaving(false);
        // Le produit existe : le dire, sinon l'utilisateur croirait
        // avoir tout perdu et le créerait une seconde fois.
        setAddErreur(`${ecrit.error} Le produit, lui, a bien été créé.`);
        return;
      }
    }

    // Les photos en dernier : elles sont le plus lourd et le plus
    // faillible — un réseau qui lâche ne doit pas emporter le produit.
    if (addPhotos.length > 0 && result.id) {
      const echec = await envoyerLesPhotos(result.id, addPhotos);
      if (echec) {
        setSaving(false);
        setAddErreur(`${echec} Le produit, lui, a bien été créé.`);
        return;
      }
    }

    setSaving(false);
    remettreCreationAZero();
    setIsAddModalOpen(false);
  };

  /**
   * La fiche de création repart vide — prix, stock, seuil, fournisseur
   * compris. Sans cela, le produit suivant héritait du stock initial et
   * des prix du précédent.
   */
  const remettreCreationAZero = () => {
    setChoixCout(null);
    setDesignation("");
    setAddUnite(saisieUniteVide());
    setAddPrix(PRIX_VIDES);
    setModePrix("manuel");
    setTauxProduit(null);
    setFournisseur("");
    setStockInitial(0);
    setSeuilAlerte(0);
    setAddDetails(DETAILS_VIDES);
    setAddPhotos([]);
  };

  /**
   * Fermer la création remet la fiche à blanc.
   *
   * Sans cela, un code-barres saisi puis abandonné se retrouverait sur
   * le produit suivant — et personne ne comprendrait d'où il vient.
   */
  const fermerCreation = () => {
    setIsAddModalOpen(false);
    remettreCreationAZero();
    setAddErreur(null);
  };

  const openEditModal = (p: Product) => {
    setConfirmerGratuit(false);
    setEditingProduct(p);
    setEditDesignation(p.designation);
    const relu = depuisFiche(p);
    setEditUnite(relu.saisie);
    setEditPrix(relu.prix);
    setEditFournisseur(p.fournisseur);
    setEditModePrix(p.modePrix === "auto" ? "auto" : "manuel");
    setEditTauxProduit(p.tauxMarge);
    setEditSeuilAlerte(p.seuilAlerte);
    setEditStockSens("ajouter");
    setEditStockQte("");
    setEditStockNote("");
    setEditErreur(null);
    setEditDetails({
      sku: p.sku ?? "",
      code_barres: p.codeBarres ?? "",
      category_id: p.categoryId ?? "",
      supplier_id: p.supplierId ?? "",
      description: p.description ?? "",
      unite: p.unite ?? "",
      tva_rate: p.tvaRate === null ? "" : String(p.tvaRate),
      stock_max: p.stockMax === null ? "" : String(p.stockMax),
      type_produit: p.typeProduit ?? "revendu",
      statut: p.statut ?? "actif",
      conditionnements: p.conditionnements,
    });
  };

  /**
   * Où l'on arrive si l'on enregistre maintenant.
   *
   * Nul tant qu'aucune quantité n'est saisie : il n'y a alors rien à
   * annoncer, et afficher « stock après : 12 » quand rien ne change
   * ferait croire qu'on s'apprête à écrire quelque chose.
   */
  const stockApresCorrection = useMemo(() => {
    if (!editingProduct) return null;
    const qte = Math.abs(Math.trunc(Number(editStockQte) || 0));
    if (qte === 0) return null;
    return editingProduct.stockActuel + (editStockSens === "retirer" ? -qte : qte);
  }, [editingProduct, editStockQte, editStockSens]);

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !onEditProduct || editSaving || !editDesignation.trim()) return;

    const erreurCond = erreurDeLaFiche(editUnite, editPrix);
    if (erreurCond) {
      setEditErreur(erreurCond);
      return;
    }
    const fiche = versFiche(editUnite, editPrix);
    if (editingProduct.prixAchatACompleter && editPrix.achat > 0 && !fiche.prixAchat) {
      setEditErreur("Le coût unitaire est arrondi à zéro. Vérifiez le prix du lot.");
      return;
    }

    setEditSaving(true);
    setEditErreur(null);

    // Deux écritures, dans cet ordre, et pour une raison : la première
    // passe par une fonction verrouillée côté base parce qu'elle touche
    // au stock et aux prix ; la seconde n'écrit que des informations
    // descriptives. Si la première échoue, rien n'a bougé et la seconde
    // n'a pas lieu d'être tentée.
    const result = await onEditProduct(editingProduct.id, {
      designation: editDesignation.trim(),
      prixAchat: fiche.prixAchat,
      prixVenteDefaut: fiche.prixVenteDefaut,
      fournisseur: editFournisseur.trim(),
      seuilAlerte: Number(editSeuilAlerte),
    });
    if (result.error) {
      setEditSaving(false);
      setEditErreur(result.error);
      return;
    }

    if (onEditProductDetails) {
      const details = await onEditProductDetails(editingProduct.id, {
        ...detailsVersBase({
          ...editDetails,
          unite: fiche.unite,
          conditionnements: fiche.conditionnements,
        }),
        ...(editingProduct.prixAchatACompleter &&
        confirmerGratuit &&
        editPrix.achat === 0 &&
        showPrixAchat
          ? { prix_achat_a_completer: false }
          : {}),
        ...(prixAuto.actif ? { mode_prix: editModePrix, taux_marge: editTauxProduit } : {}),
      });
      if (details.error) {
        setEditSaving(false);
        // Le premier enregistrement a bien eu lieu : le dire, sinon
        // l'utilisateur croirait avoir tout perdu et recommencerait.
        setEditErreur(`${details.error} Les prix et le seuil, eux, ont bien été enregistrés.`);
        return;
      }
    }

    // La correction de stock en dernier, et seulement si une quantité a
    // été saisie. En dernier parce qu'elle écrit dans le journal du
    // stock : si les prix devaient échouer, mieux vaut que le journal
    // n'ait rien enregistré que l'inverse.
    const qte = Math.abs(Math.trunc(Number(editStockQte) || 0));
    if (qte > 0 && onAjusterStock) {
      const delta = editStockSens === "retirer" ? -qte : qte;
      const stock = await onAjusterStock(editingProduct.id, delta, editStockNote.trim() || null);
      if (stock.error) {
        setEditSaving(false);
        // Le reste est passé : le dire, sinon l'utilisateur croirait
        // avoir tout perdu et recommencerait la fiche entière.
        setEditErreur(`${stock.error} Le reste de la fiche a bien été enregistré.`);
        setEditStockQte("");
        return;
      }
    }

    setEditSaving(false);
    setEditingProduct(null);
  };

  const productsToDelete = useMemo(
    () => products.filter((p) => confirmDeleteIds?.includes(p.id)),
    [products, confirmDeleteIds],
  );
  const stockRemainingCount = productsToDelete.filter((p) => p.stockActuel > 0).length;

  const handleConfirmDelete = async () => {
    if (!confirmDeleteIds || !onDeleteProducts || deleting) return;
    setDeleting(true);
    const result = await onDeleteProducts(confirmDeleteIds);
    setDeleting(false);
    if (result.error) return;

    setConfirmDeleteIds(null);
  };

  /** Une ligne de la liste ; sert aussi à ouvrir la fiche visée par une notification. */
  const versItemProduit = (p: Product): DataListItem => {
    const suivi = stockEstSuivi(p);
    const rupture = suivi && estEnRupture(p.stockActuel);
    const bas = suivi && !rupture && estSousLeSeuil(p.stockActuel, p.seuilAlerte);
    const categorie = p.categoryId ? (nomCategorie.get(p.categoryId) ?? null) : null;
    const enCartons = stockEnConditionnements(p.stockActuel, p.unite, p.conditionnements);
    return {
      id: p.id,
      // La vignette seule, pour reconnaitre la ligne qu'on lit.
      // La case a cocher qui l'accompagnait est partie avec la
      // selection multiple : on supprime un produit depuis sa
      // propre ligne, ce qui laisse voir lequel on supprime.
      leading:
        p.prixAchatACompleter && showPrixAchat && canEdit && onEditProduct ? (
          <button
            className="app-btn-icon"
            type="button"
            aria-label={"Compléter le prix de " + p.designation}
            onClick={() => openEditModal(p)}
          >
            <Pencil size={17} />
          </button>
        ) : (
          <VignetteProduit nom={getProductLabel(p, products)} chemin={vignettes.get(p.id)} />
        ),
      primary: (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{getProductLabel(p, products)}</span>
          <VariantBadge prix={getProductVariant(p, products)} autorise={showPrixAchat} />
        </span>
      ),
      meta: [
        p.numero,
        categorie,
        showFournisseur ? p.fournisseur || null : null,
        `Seuil ${p.seuilAlerte}`,
      ],
      amount: formatCurrency(p.prixVenteDefaut),
      amountHint: showPrixAchat
        ? p.prixAchatACompleter
          ? "Prix à compléter"
          : `Achat : ${formatCurrency(p.prixAchat)}`
        : undefined,
      badge: (
        <span
          className={`app-badge ${
            rupture ? "app-badge-danger" : bas ? "app-badge-warning" : "app-badge-success"
          }`}
        >
          <Package className="h-3.5 w-3.5" aria-hidden="true" />
          {rupture ? "Rupture" : `${quantiteEnMots(p.stockActuel, p.unite)} en stock`}
        </span>
      ),
      sousTitre: [p.numero, categorie, showFournisseur ? p.fournisseur : null]
        .filter(Boolean)
        .join(" · "),
      cellules: {
        vente: <Deux haut={formatCurrency(p.prixVenteDefaut)} />,
        achat:
          showPrixAchat && p.prixAchatACompleter ? (
            <span className="app-badge app-badge-warning">Prix à compléter</span>
          ) : showPrixAchat ? (
            <Deux
              haut={formatCurrency(p.prixAchat)}
              bas={
                p.prixVenteDefaut > 0
                  ? `Marge ${Math.round(((p.prixVenteDefaut - p.prixAchat) / p.prixVenteDefaut) * 100)} %`
                  : undefined
              }
              tonBas={p.prixVenteDefaut >= p.prixAchat ? "succes" : "danger"}
            />
          ) : null,
        stock: suivi ? (
          <Deux
            haut={rupture ? "Rupture" : quantiteEnMots(p.stockActuel, p.unite)}
            tonHaut={rupture ? "danger" : bas ? "alerte" : "neutre"}
            bas={[enCartons, bas ? `Seuil : ${p.seuilAlerte}` : null].filter(Boolean).join(" · ")}
          />
        ) : (
          <span className="app-cellule-bas">Non suivi</span>
        ),
        reserve:
          p.stockReserve > 0 ? (
            <Deux haut={p.stockDisponible} bas={`${p.stockReserve} réservé(s)`} />
          ) : null,
      },
      detailTitle: getProductLabel(p, products),
      detailSubtitle: p.numero,
      detailBody: (
        <>
          <PhotoProduitFiche
            key={storeId + ":" + p.id}
            nom={getProductLabel(p, products)}
            productId={p.id}
            storeId={storeId}
            images={productImages}
            modifiable={canEdit}
            onAdd={onAddProductImage}
            onDelete={onDeleteProductImage}
          />
          <span
            className={
              "app-badge " +
              (rupture ? "app-badge-danger" : bas ? "app-badge-warning" : "app-badge-success")
            }
          >
            {!suivi
              ? "Stock non suivi"
              : rupture
                ? "Rupture de stock"
                : bas
                  ? "Stock faible"
                  : "Stock suffisant"}
          </span>
        </>
      ),
      details: [
        { label: "Référence", value: p.numero },
        {
          group: "Disponibilité",
          label: "Stock actuel",
          value: `${quantiteEnMots(p.stockActuel, p.unite)}${enCartons ? ` (${enCartons})` : ""}`,
        },
        {
          group: "Disponibilité",
          label: "Stock réservé",
          value: `${p.stockReserve}`,
          hideIfEmpty: true,
        },
        { group: "Disponibilité", label: "Stock disponible", value: `${p.stockDisponible}` },
        { group: "Disponibilité", label: "Seuil d'alerte", value: `${p.seuilAlerte}` },
        ...(showPrixAchat
          ? [
              {
                group: "Prix et rentabilité",
                label: "Prix d'achat",
                value: p.prixAchatACompleter ? "Prix à compléter" : formatCurrency(p.prixAchat),
              },
            ]
          : []),
        {
          prominent: true,
          label: p.unite ? `Prix de vente (${p.unite})` : "Prix de vente",
          value: formatCurrency(p.prixVenteDefaut),
        },
        ...(showPrixAchat && !p.prixAchatACompleter && showField("prix_vente")
          ? [
              {
                group: "Prix et rentabilité",
                label: "Marge brute unitaire",
                value: formatCurrency(p.prixVenteDefaut - p.prixAchat),
              },
            ]
          : []),
        ...p.conditionnements.map((c) => ({
          group: "Conditionnements",
          label: c.nom.charAt(0).toUpperCase() + c.nom.slice(1),
          value: `${libelleConditionnement(c, p.unite)} · ${formatCurrency(prixVenteDe(c, p))}`,
        })),
        { group: "Informations", label: "Catégorie", value: categorie ?? "", hideIfEmpty: true },
        ...(showFournisseur
          ? [
              {
                group: "Informations",
                label: "Fournisseur",
                value: p.fournisseur || "-",
                hideIfEmpty: true,
              },
            ]
          : []),
      ],
      actions: (
        <>
          {onEditProduct && canEdit && (
            <button onClick={() => openEditModal(p)} className="app-btn-secondary">
              <Pencil className="w-4 h-4" />
              Modifier
            </button>
          )}
          {onDeleteProducts && canDelete && (
            <button onClick={() => setConfirmDeleteIds([p.id])} className="app-btn-danger">
              <Trash2 className="w-4 h-4" />
              Supprimer
            </button>
          )}
        </>
      ),
    };
  };

  const ficheAOuvrir = useOuvertureFiche("produits", (id) => {
    // La fiche s'ouvre depuis le catalogue : on y revient s'il le faut.
    setVueReappro(false);
    const trouve = products.find((x) => x.id === id);
    return trouve ? versItemProduit(trouve) : null;
  });

  return (
    <div className="space-y-6">
      {/* En-tête illustré : actions, écrans et chiffres de la boutique */}
      <VitrineProduits
        importer={importer}
        peutCreer={!!canCreate}
        onNouveauProduit={() => setIsAddModalOpen(true)}
        reapproActive={reglagesAlertes.reapproActive}
        vueReappro={vueReappro}
        onChoisirVue={setVueReappro}
        nbSousLeSeuil={nbSousLeSeuil}
        totalReferences={totalReferences}
        totalValeurStock={totalValeurStock}
        montrerValeurStock={showValeurStock}
        totalAlertesStock={totalAlertesStock}
      />

      {reapproVisible && (
        <ReapproVue
          produits={produitsARecommander}
          reglages={reglagesAlertes}
          settings={settings}
          montrerFournisseur={showFournisseur}
        />
      )}

      {!reapproVisible && (
        <section className="produits-repertoire" aria-label="Liste des produits">
          {aCompleter.length > 0 && (
            <div className="mb-3 rounded-xl border border-border p-3 text-sm">
              <button
                type="button"
                className="flex w-full items-center gap-2 text-left font-medium"
                aria-pressed={stockFilter === "Prix"}
                onClick={() => {
                  setStockFilter(stockFilter === "Prix" ? "Tous" : "Prix");
                  setSearchTerm("");
                  setCategoryFilter("Tous");
                  setSupplierFilter("Tous");
                }}
              >
                <AlertTriangle size={17} />
                {aCompleter.length} prix d’achat à compléter{" "}
                <span className="ml-auto text-xs t-success">
                  {stockFilter === "Prix" ? "Tous les produits" : "Voir la liste"}
                </span>
              </button>
              {showValeurStock && aCompleter.some((p) => p.stockActuel > 0) && (
                <p className="mt-1 text-xs text-muted-foreground">
                  La valeur du stock est partielle.
                </p>
              )}
            </div>
          )}
          <div className="produits-repertoire-barre">
            <div className="produits-repertoire-recherche">
              <Search className="h-4 w-4" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Rechercher un produit, une référence…"
                aria-label="Rechercher un produit, une référence, un fournisseur"
              />
            </div>
            {optionsCategorie.length > 0 && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Catégorie"
              >
                <option value="Tous">Toutes les catégories</option>
                {optionsCategorie.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.libelle}
                  </option>
                ))}
                <option value="aucune">Sans catégorie</option>
              </select>
            )}
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              aria-label="Fournisseur"
            >
              <option value="Tous">Tous les fournisseurs</option>
              {uniqueSuppliers.map((sup) => (
                <option key={sup} value={sup}>
                  {sup}
                </option>
              ))}
            </select>
          </div>

          <div className="produits-repertoire-outils">
            <div className="produits-repertoire-resultat">
              <span role="status">
                {filteredProducts.length} produit{filteredProducts.length > 1 ? "s" : ""}
              </span>
              {(stockFilter !== "Tous" ||
                supplierFilter !== "Tous" ||
                categoryFilter !== "Tous" ||
                searchTerm) && (
                <button
                  type="button"
                  onClick={() => {
                    setStockFilter("Tous");
                    setSupplierFilter("Tous");
                    setCategoryFilter("Tous");
                    setSearchTerm("");
                  }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" /> Réinitialiser
                </button>
              )}
            </div>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button type="button" className="produits-filtre-etat">
                  <ListFilter size={17} aria-hidden="true" />
                  {libelleEtat}
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" collisionPadding={12} className="w-56 rounded-xl">
                <DropdownMenuRadioGroup value={stockFilter} onValueChange={(value) => setStockFilter(value as FiltreStock)}>
                  {etats.map(({ key, label, count, Icon, ton }) => (
                    <DropdownMenuRadioItem
                      key={key}
                      value={key}
                      textValue={label}
                      aria-label={`${label}, ${count} produit${count > 1 ? "s" : ""}`}
                      className="min-h-11 cursor-pointer gap-2 rounded-lg pr-3 data-[state=checked]:bg-muted"
                    >
                      <Icon className={`size-4 ${ton}`} aria-hidden="true" />
                      {label}
                      <span className="ml-auto text-xs text-muted-foreground tabular-nums">{count}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <DataList
            emptyLabel="Aucun produit ne correspond à ces filtres."
            allure="produit"
            ouvrir={ficheAOuvrir}
            titrePrincipal="Produit"
            colonnes={[
              { cle: "vente", titre: "Prix de vente", align: "droite" as const },
              ...(showPrixAchat
                ? [{ cle: "achat", titre: "Prix d'achat", align: "droite" as const }]
                : []),
              { cle: "stock", titre: "Stock", align: "droite" as const, largeur: "9rem" },
              { cle: "reserve", titre: "Disponible", align: "droite" as const, large: true },
            ]}
            items={filteredProducts.map(versItemProduit)}
          />
        </section>
      )}

      {/* ── Nouveau produit ── */}
      <Modal
        open={isAddModalOpen}
        onClose={fermerCreation}
        size="3xl"
        enTeteEnLigne
        icon={<Package size={19} />}
        title="Nouveau produit"
        dismissible={!saving}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-3">
            {addErreur && (
              <p role="alert" className="min-w-0 flex-1 text-sm t-danger">
                {addErreur}
              </p>
            )}
            <button
              type="submit"
              form="product-add-form"
              disabled={saving}
              className="app-btn-primary w-full sm:w-auto"
              style={{ background: "var(--primary)", color: "var(--primary-foreground)" }}
            >
              <Check size={18} />
              {saving ? "Enregistrement…" : "Créer le produit"}
            </button>
          </div>
        }
      >
        <form id="product-add-form" onSubmit={handleSubmit}>
          <DetailsProduit
            valeurs={addDetails}
            onChange={setAddDetails}
            categories={categories}
            onCreerCategorie={onCreerCategorie}
            codeBarresLot={
              contenuDe(addUnite)
                ? {
                    nom: addUnite.unite.trim(),
                    valeur: addUnite.codeBarresLot,
                    onChange: (code) => setAddUnite((u) => ({ ...u, codeBarresLot: code })),
                  }
                : undefined
            }
            // Le produit n'existe pas encore, donc aucune image ne lui
            // est rattachee : celles qu'on choisit ici attendent dans
            // `addPhotos` et partent des sa creation.
            images={[]}
            storeId={storeId}
            productId={null}
            reappro={
              reglagesAlertes.reapproActive
                ? {
                    seuil: Number(seuilAlerte),
                    cibleParDefaut: niveauCibleParRegle(Number(seuilAlerte), reglagesAlertes),
                  }
                : undefined
            }
            photosEnAttente={onAddProductImage ? addPhotos : undefined}
            onPhotosEnAttenteChange={onAddProductImage ? setAddPhotos : undefined}
            onAddImage={onAddProductImage ?? (async () => ({ error: "Envoi indisponible." }))}
            onDeleteImage={
              onDeleteProductImage ?? (async () => ({ error: "Suppression indisponible." }))
            }
            dispositionCreation={({ categorie, codes, avance, photos, vignette, ajouterPhoto }) => (
              <fieldset disabled={saving} className="grid min-w-0 gap-4 md:grid-cols-2 md:gap-x-6">
                <div className="min-w-0 space-y-3 md:col-start-1 md:row-start-1">
                  <h4 className="hidden font-semibold md:block">Produit</h4>
                  <div className="flex items-end gap-3">
                    {ajouterPhoto && (
                      <button
                        type="button"
                        onClick={ajouterPhoto}
                        aria-label="Ajouter une photo"
                        className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-success-border bg-success-soft t-success"
                      >
                        {vignette ? (
                          <img alt="" src={vignette} className="h-full w-full object-cover" />
                        ) : (
                          <Camera size={21} />
                        )}
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor="prod-add-designation"
                        className="mb-1.5 block text-sm font-medium text-foreground"
                      >
                        Nom du produit
                      </label>
                      <input
                        id="prod-add-designation"
                        type="text"
                        required
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        placeholder="Ex. Cahier A5"
                        className="app-field"
                      />
                    </div>
                  </div>
                  {photos}
                  <ChoixUnite
                    id="prod-add"
                    categorie={categorie}
                    valeur={addUnite}
                    onChange={(u) => {
                      setChoixCout(null);
                      setAddUnite(u);
                    }}
                  />
                  {codes}
                  {doublon && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {doublon}
                    </p>
                  )}
                </div>
                <div className="min-w-0 space-y-4 md:col-start-2 md:row-start-1 md:row-span-2 md:border-l md:border-border md:pl-5">
                  <h4 className="hidden font-semibold md:block">Prix et stock</h4>
                  <div
                    className={
                      contenuDe(addUnite) || prixAuto.actif
                        ? "grid gap-3"
                        : "grid grid-cols-2 gap-3"
                    }
                  >
                    <ChampPrixAchat
                      id="prod-add-prix-achat"
                      facultatif
                      saisie={addUnite}
                      valeur={addPrix.achat}
                      onChange={(achat) => {
                        setChoixCout(null);
                        setAddPrix((p) => ({ ...p, achat }));
                      }}
                    />
                    <PrixDeVenteDuProduit
                      id="prod-add-prix-vente"
                      afficherMarge={false}
                      libelleCourt
                      saisie={addUnite}
                      prix={addPrix}
                      onPrix={setAddPrix}
                      mode={modePrix}
                      onMode={setModePrix}
                      tauxProduit={tauxProduit}
                      onTauxProduit={setTauxProduit}
                      tauxCategorie={tauxDeLaCategorie(addDetails.category_id)}
                      reglages={prixAuto}
                    />
                  </div>
                  {showPrixAchat &&
                    showField("prix_vente") &&
                    (apercu.prixAchat > 0 || gratuit) &&
                    (apercu.prixVenteDefaut > 0 || apercu.prixAchat > 0) && (
                      <div
                        className={
                          "flex flex-wrap items-center gap-2 rounded-xl p-3 text-sm " +
                          (apercu.prixVenteDefaut < apercu.prixAchat
                            ? "bg-danger-soft t-danger"
                            : "bg-success-soft t-success")
                        }
                      >
                        <TrendingUp size={16} />
                        {apercu.prixVenteDefaut < apercu.prixAchat
                          ? "Vente à perte"
                          : "Marge"} par {apercu.unite || "unité"}
                        <strong className="ml-auto">
                          {formatCurrency(apercu.prixVenteDefaut - apercu.prixAchat)}
                        </strong>
                      </div>
                    )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="prod-add-stock"
                        className="mb-1.5 block text-sm font-medium text-foreground"
                      >
                        Stock initial ({libelleUnite(uniteDuStock(addUnite) || null, 2)})
                      </label>
                      <input
                        id="prod-add-stock"
                        type="number"
                        required
                        min="0"
                        value={stockInitial}
                        onChange={(e) => {
                          setStockInitial(Number(e.target.value));
                          setChoixCout(null);
                        }}
                        className="app-field font-mono"
                      />
                      {contenuDe(addUnite) && Number(stockInitial) > 0 && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {stockEnConditionnements(
                            Number(stockInitial),
                            uniteDuStock(addUnite),
                            versFiche(addUnite, addPrix).conditionnements,
                          ) ?? "Moins d'un " + addUnite.unite.trim()}
                        </p>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="prod-add-seuil"
                        className="mb-1.5 block text-sm font-medium text-foreground"
                      >
                        Seuil d'alerte ({libelleUnite(uniteDuStock(addUnite) || null, 2)})
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        id="prod-add-seuil"
                        value={seuilAlerte}
                        onChange={(e) => setSeuilAlerte(Number(e.target.value))}
                        className="app-field font-mono"
                      />
                    </div>
                  </div>
                  {stockInitial === 0 && enAttente && (
                    <p className="text-xs text-muted-foreground">
                      Sans prix d’achat, la fiche sera marquée « Prix à compléter ».
                    </p>
                  )}
                  {stockInitial > 0 && !(apercu.prixAchat > 0) && (
                    <div className="space-y-2 rounded-xl border border-border p-3 text-sm">
                      {achatManquant && (
                        <p role="alert" className="flex items-start gap-2">
                          <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                          {messageAchat}
                        </p>
                      )}
                      {addPrix.achat === 0 && (
                        <fieldset className="space-y-1">
                          <legend className="sr-only">Prix d’achat non renseigné</legend>
                          {(["attente", "gratuit"] as const).map((choix) => (
                            <label
                              key={choix}
                              className="flex min-h-10 items-center gap-2 font-medium"
                            >
                              <input
                                type="radio"
                                name="cout-initial"
                                className="h-5 w-5 accent-primary"
                                checked={choixCout === choix}
                                onChange={() => setChoixCout(choix)}
                              />
                              {choix === "attente"
                                ? "Renseigner le prix plus tard"
                                : "Produit reçu gratuitement"}
                            </label>
                          ))}
                          {enAttente && (
                            <p className="text-xs text-muted-foreground">
                              La vente restera possible. Sa marge sera calculée dès que vous aurez
                              renseigné le prix d’achat.
                            </p>
                          )}
                        </fieldset>
                      )}
                    </div>
                  )}
                  <div className="hidden border-t border-border pt-4 md:block">
                    <h4 className="mb-3 font-semibold">Aperçu dans le catalogue</h4>
                    <div className="flex items-center gap-3 rounded-xl bg-muted p-4">
                      {vignette ? (
                        <img src={vignette} alt="" className="h-16 w-16 rounded-lg object-cover" />
                      ) : (
                        <Package className="shrink-0 t-success" size={34} />
                      )}
                      <div className="min-w-0 break-words">
                        <div className="text-xs text-muted-foreground">
                          {nomCategorie.get(addDetails.category_id) || "Sans catégorie"}
                        </div>
                        <strong>{designation.trim() || "Nom du produit"}</strong>
                        {showField("prix_vente") && (
                          <div className="text-sm t-success">
                            {formatCurrency(apercu.prixVenteDefaut)} / {apercu.unite || "unité"}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="min-w-0 md:col-start-1 md:row-start-2 md:self-start">
                  <details className="border-t border-border">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-medium">
                      <Truck size={17} />
                      Fournisseur{" "}
                      <span className="min-w-0 truncate text-muted-foreground">{fournisseur}</span>
                      <ChevronDown size={16} className="ml-auto shrink-0" />
                    </summary>
                    <div className="pb-3">
                      {" "}
                      <SelecteurFournisseur
                        label="Choisir un fournisseur"
                        fournisseurs={fournisseurs}
                        valeur={addDetails.supplier_id || null}
                        onChange={(id, nom) => {
                          // L'identifiant pour le rattachement, le nom pour la
                          // colonne texte que la fonction de création écrit toujours.
                          setAddDetails((d) => ({ ...d, supplier_id: id ?? "" }));
                          setFournisseur(nom);
                        }}
                        onCreer={onAddFournisseur}
                        onCompleter={onUpdateFournisseur}
                      />
                    </div>
                  </details>
                  <details className="border-t border-border">
                    <summary className="flex cursor-pointer list-none items-center gap-2 py-3 text-sm font-medium">
                      <SlidersHorizontal size={17} />{" "}
                      <span>
                        Avancé
                        <small className="block font-normal text-muted-foreground">
                          Référence, TVA, description et autres détails
                        </small>
                      </span>
                      <ChevronDown size={16} className="ml-auto" />
                    </summary>
                    {avance}
                  </details>
                </div>
              </fieldset>
            )}
          />
        </form>
      </Modal>

      {/* ── Modification d'un produit ── */}
      {editingProduct && (
        <Modal
          open
          onClose={() => setEditingProduct(null)}
          size="md"
          icon={<Pencil className="h-4 w-4" />}
          title={getProductLabel(editingProduct, products)}
          description="Modifier la fiche produit."
          footer={
            <>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="app-btn-secondary"
              >
                Annuler
              </button>
              <button
                type="submit"
                form="product-edit-form"
                disabled={editSaving}
                className="app-btn-primary"
              >
                <Save className="h-4 w-4" />
                {editSaving ? "Enregistrement…" : "Enregistrer"}
              </button>
            </>
          }
        >
          {editingProduct.stockActuel > 0 && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-warning-border bg-warning-soft px-3 py-2.5 text-xs t-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Ce produit a encore{" "}
                <strong>{quantiteEnMots(editingProduct.stockActuel, editingProduct.unite)}</strong>{" "}
                en stock. Vous pouvez modifier ses informations sans risque : les ventes et achats
                déjà enregistrés ne sont pas affectés.
              </span>
            </div>
          )}

          {/* ── Corriger le stock ──
              On saisit un ÉCART, pas un nouveau total : « j'en ajoute 5 »
              plutôt que « il y en a 47 ». C'est ce que le journal du
              stock enregistre, et c'est aussi ce qu'on a en tête en
              rangeant un carton ou en constatant une casse.

              Le stock après correction s'affiche sous le champ : on voit
              où l'on arrive avant d'enregistrer, sans faire l'addition. */}
          {onAjusterStock && (
            <div className="mb-4 rounded-xl border border-border p-3">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-foreground">Corriger le stock</span>
                <span className="text-xs text-muted-foreground">
                  actuellement {quantiteEnMots(editingProduct.stockActuel, editingProduct.unite)}
                  {editingProduct.stockReserve > 0 && (
                    <> · dont {editingProduct.stockReserve} réservé</>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editStockSens}
                  onChange={(e) => setEditStockSens(e.target.value as "ajouter" | "retirer")}
                  className="app-field"
                  aria-label="Ajouter ou retirer du stock"
                >
                  <option value="ajouter">Ajouter</option>
                  <option value="retirer">Retirer</option>
                </select>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={editStockQte}
                  onChange={(e) => setEditStockQte(e.target.value)}
                  placeholder="Quantité"
                  className="app-field"
                  aria-label="Quantité à ajouter ou retirer"
                />
              </div>

              {stockApresCorrection !== null && (
                <p
                  className={`mt-2 text-xs ${stockApresCorrection < editingProduct.stockReserve ? "t-danger" : "text-muted-foreground"}`}
                >
                  Stock après correction : <strong>{stockApresCorrection}</strong>
                  {stockApresCorrection < 0 && " — impossible, il n'y en a pas tant"}
                  {stockApresCorrection >= 0 &&
                    stockApresCorrection < editingProduct.stockReserve &&
                    ` — impossible, ${editingProduct.stockReserve} sont réservés par des commandes`}
                </p>
              )}

              <input
                type="text"
                value={editStockNote}
                onChange={(e) => setEditStockNote(e.target.value)}
                placeholder="Motif : inventaire, casse, perte… (facultatif)"
                className="app-field mt-2"
                aria-label="Motif de la correction"
              />
            </div>
          )}

          <form id="product-edit-form" onSubmit={handleEditSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Désignation
              </label>
              <input
                type="text"
                required
                value={editDesignation}
                onChange={(e) => setEditDesignation(e.target.value)}
                className="app-field"
              />
            </div>

            <ChoixUnite id="prod-edit" valeur={editUnite} onChange={setEditUnite} />
            {/* Le stock n'est pas converti quand l'unité de compte change :
                « 4 paquets » deviendrait « 4 pièces ». On le dit avant. */}
            {editingProduct.stockActuel !== 0 &&
              (uniteDuStock(editUnite) || "") !== (editingProduct.unite?.trim() ?? "") && (
                <p
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-soft px-3 py-2.5 text-xs t-warning"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Le stock n&apos;est pas converti : «{" "}
                    {quantiteEnMots(editingProduct.stockActuel, editingProduct.unite)} » se lira «{" "}
                    {quantiteEnMots(editingProduct.stockActuel, uniteDuStock(editUnite) || null)} ».
                    Corrigez-le au-dessus si besoin.
                  </span>
                </p>
              )}

            {editingProduct.prixAchatACompleter && showPrixAchat && (
              <div className="space-y-2 text-sm">
                <p>
                  Le premier coût confirmé servira aussi à calculer les marges en attente de ce
                  produit.
                </p>
                {editPrix.achat === 0 && onEditProductDetails && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={confirmerGratuit}
                      onChange={(e) => setConfirmerGratuit(e.target.checked)}
                    />
                    Produit reçu gratuitement
                  </label>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ChampPrixAchat
                id="prod-edit-prix-achat"
                saisie={editUnite}
                valeur={editPrix.achat}
                onChange={(achat) => {
                  setConfirmerGratuit(false);
                  setEditPrix((p) => ({ ...p, achat }));
                }}
              />
              <PrixDeVenteDuProduit
                id="prod-edit-prix-vente"
                saisie={editUnite}
                prix={editPrix}
                onPrix={setEditPrix}
                mode={editModePrix}
                onMode={setEditModePrix}
                tauxProduit={editTauxProduit}
                onTauxProduit={setEditTauxProduit}
                tauxCategorie={tauxDeLaCategorie(editDetails.category_id)}
                reglages={prixAuto}
              />
            </div>

            <SelecteurFournisseur
              fournisseurs={fournisseurs}
              valeur={editDetails.supplier_id || null}
              onChange={(id, nom) => {
                setEditDetails((d) => ({ ...d, supplier_id: id ?? "" }));
                setEditFournisseur(nom);
              }}
              onCreer={onAddFournisseur}
              onCompleter={onUpdateFournisseur}
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Seuil d'alerte
              </label>
              <input
                type="number"
                required
                value={editSeuilAlerte}
                onChange={(e) => setEditSeuilAlerte(Number(e.target.value))}
                className="app-field font-mono"
              />
            </div>

            <DetailsProduit
              valeurs={editDetails}
              onChange={setEditDetails}
              categories={categories}
              onCreerCategorie={onCreerCategorie}
              codeBarresLot={
                contenuDe(editUnite)
                  ? {
                      nom: editUnite.unite.trim(),
                      valeur: editUnite.codeBarresLot,
                      onChange: (code) => setEditUnite((u) => ({ ...u, codeBarresLot: code })),
                    }
                  : undefined
              }
              images={productImages.filter((i) => i.product_id === editingProduct.id)}
              storeId={storeId}
              productId={editingProduct.id}
              reappro={
                reglagesAlertes.reapproActive
                  ? {
                      seuil: Number(editSeuilAlerte),
                      cibleParDefaut: niveauCibleParRegle(Number(editSeuilAlerte), reglagesAlertes),
                    }
                  : undefined
              }
              onAddImage={onAddProductImage ?? (async () => ({ error: "Envoi indisponible." }))}
              onDeleteImage={
                onDeleteProductImage ?? (async () => ({ error: "Suppression indisponible." }))
              }
            />

            {editErreur && (
              <p
                role="alert"
                className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-3 text-sm t-danger"
              >
                {editErreur}
              </p>
            )}
          </form>
        </Modal>
      )}

      {/* ── Confirmation de suppression (une ou plusieurs fiches) ── */}
      {confirmDeleteIds && (
        <Modal
          open
          onClose={() => setConfirmDeleteIds(null)}
          size="md"
          tone="danger"
          icon={<Trash2 className="h-4 w-4" />}
          title={`Supprimer ${productsToDelete.length} produit${productsToDelete.length > 1 ? "s" : ""} ?`}
          description="Cette action est définitive."
          dismissible={!deleting}
          footer={
            <>
              <button
                type="button"
                onClick={() => setConfirmDeleteIds(null)}
                className="app-btn-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="app-btn-danger"
              >
                {deleting ? "Suppression..." : `Supprimer (${productsToDelete.length})`}
              </button>
            </>
          }
        >
          <div className="app-list max-h-48 overflow-y-auto rounded-lg border border-border">
            {productsToDelete.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="app-list-primary">{getProductLabel(p, products)}</span>
                {p.stockActuel > 0 && (
                  <span className="app-badge app-badge-warning shrink-0">
                    {p.stockActuel} en stock
                  </span>
                )}
              </div>
            ))}
          </div>

          {stockRemainingCount > 0 && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-warning-border bg-warning-soft px-3 py-2.5 text-xs t-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {stockRemainingCount} de ces produits ont encore du stock. Ce stock ne sera plus
                suivi après suppression.
              </span>
            </div>
          )}

          <p className="mt-4 text-xs text-muted-foreground">
            Les ventes et achats déjà enregistrés pour{" "}
            {productsToDelete.length > 1 ? "ces produits" : "ce produit"} resteront visibles dans
            l'historique, mais ne seront plus liés à une fiche produit.
          </p>
        </Modal>
      )}
    </div>
  );
};
