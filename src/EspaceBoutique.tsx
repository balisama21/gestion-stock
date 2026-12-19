import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import { Zap, X } from "lucide-react";
import { contexteCibleRecherche, useViserLigne } from "./lib/cibleRecherche";
import {
  LocaleSetting,
  ActiveTab,
  Product,
  Purchase,
  Sale,
  Expense,
  Seller,
  CapitalSummary,
  CapitalApport,
  StoreSettings,
  Payment,
} from "./types";
import type { Json, OrderStatus } from "./lib/database.types";
import { calculerTresorerie } from "./lib/tresorerie";
import { calculerPatrimoine } from "./lib/patrimoine";
import { avoirsDesVentes, chiffreAffairesNet } from "./lib/ventes";
import { formatCurrency, getProductLabel } from "./utils/formulas";
import {
  getModuleScope,
  isFieldVisible,
  hasModuleAction,
  ROLE_LABELS,
  type RoleKey,
} from "./lib/permissions";
import { Header } from "./components/Header";
import {
  NAV_GROUPS,
  ongletDeLaNature,
  universDe,
  visibleBottomTabs,
  visibleNavItems,
} from "./components/navigation";
import { avecLInterieur, natureDe } from "./lib/natures";
import { usePharmacie } from "./hooks/usePharmacie";
import { nomAffiche } from "./components/pharmacie/FormulaireMedicament";
import { chargerPolicePharmacie } from "./components/pharmacie/ui";
import { dateDuJour } from "./lib/dates";
import { adapterRubriquesAuBar } from "./lib/rubriquesBar";
import { SousNavigation } from "./components/shared/SousNavigation";
import { SquelettePage } from "./components/shared/SquelettePage";
import { construireNotifications, type ActionNotification } from "./lib/activite";
import { lignesDesCommandesLivrees } from "./lib/commandes";
import { avancesPrisesSurLaCaisse, demandesEnAttente } from "./lib/salaires";
import { delaisDeRappel } from "./lib/rappels";
import { useJournalActivite } from "./hooks/useJournalActivite";
import { useRafraichissementDiscret } from "./hooks/useRafraichissementDiscret";
import { useHorlogeRappels } from "./hooks/useHorlogeRappels";
import { useTempsReel } from "./hooks/useTempsReel";
import { useTaches } from "./hooks/useTaches";
import { useParametres } from "./hooks/useParametres";
import { useNotesDeFrais } from "./hooks/useNotesDeFrais";
import { lireParametre } from "./lib/parametres";
import { useDevises } from "./hooks/useDevises";
import { ficheDevise } from "./lib/devises";
import { FournisseurDevises, type DeviseAffichee } from "./lib/contexteDevises";
import { definirDevises } from "./lib/affichageDevise";
import { useEvenements } from "./hooks/useEvenements";
import { useRappels } from "./hooks/useRappels";
import { echeancesMetier } from "./lib/evenements";
import { urgenceDe } from "./lib/agenda";
import type { SettingsTab } from "./components/settings/SettingsLayout";
import { CreateStoreOnboarding } from "./components/CreateStoreOnboarding";
import { StoreLockedScreen } from "./components/StoreLockedScreen";
import { boutiqueEstVerrouillee, vueAffichee, VUE_VERROUILLEE } from "./lib/verrouillage";
import { echeanceEffective } from "./lib/periodeDeLancement";
import { AppLoader } from "./components/shared/AppLoader";
import { LimiteChargement } from "./components/shared/LimiteChargement";
import { MarqueDeLaBoutique, useMarque } from "./hooks/useMarque";
import { useAuth } from "./hooks/useAuth";
import { workspaceContext, useWorkspaceState, useWorkspace } from "./hooks/useWorkspace";
import { prechargerAuRepos, prechargerImage } from "./lib/prechargerAuRepos";
import { useStoreData } from "./hooks/useStoreData";
import { useStoreMembers } from "./hooks/useStoreMembers";
import { useReglagesAlertesStock } from "./hooks/useReglagesAlertesStock";
import { usePrealertesStock } from "./hooks/usePrealertesStock";
import { useDocumentsV2 } from "./features/documents/drapeau";
import { boutiqueFactureOptique } from "./features/documents/lib/factureOptique";
import { lireReglagesDocuments } from "./features/documents/lib/reglages";
import { ContexteReglagesDocuments } from "./features/documents/contexteReglages";
import type { ChampBoutique, ModifsBoutique } from "./features/documents/lib/boutiqueSurLaFeuille";
import { useFacturation } from "./hooks/useFacturation";
import { construireDocuments } from "./components/facturation/documents";
import { compterLesRetards } from "./components/facturation/indicateurs";
import { offresDeLaPortee, ventesDeLaPortee } from "./components/facturation/portee";
import { useNotificationPrefs } from "./lib/notificationPrefs";
import { useDashboardV2 } from "./features/dashboard-v2/drapeau";
import { useOrganisationV2 } from "./features/organisation-v2/drapeau";
import { ongletDeLaVue, ongletsVisibles, VUE_DE_L_ONGLET } from "./features/organisation-v2/vues";
import {
  contextePersonnalisation,
  lirePersonnalisation,
  moduleMasque,
  type Personnalisation,
} from "./lib/personnalisation";
import { libelleEffectuePar, lireReglagesListes } from "./lib/listes";
import { listerLesPersonnes } from "./lib/personnes";
import { lirePrixAuto } from "./lib/prixAuto";
import { FournisseurAvatarsPersonnes } from "./components/shared/FournisseurAvatarsPersonnes";
import { signalerAvertissement, signalerErreur } from "./lib/messages";
import { conditionnementDeLigne, lireConditionnements } from "./lib/conditionnements";
import { cibleDeLAchat } from "./lib/cibleAchat";
import { choisirPortraitVentes } from "./components/ventes/portraitVentes";

/**
 * Les écrans internes arrivent à la demande.
 *
 * Ils étaient tous rassemblés dans un seul fichier de près d'un
 * mégaoctet : un visiteur qui lisait la page d'accueil téléchargeait
 * l'écran des paramètres, celui des rapports et celui des commandes,
 * et un commerçant qui ouvrait l'application pour enregistrer une vente
 * téléchargeait les vingt autres écrans avec elle. Sur une connexion
 * mobile, cela se paie en secondes à chaque première visite.
 *
 * Ne restent chargés d'emblée que la coquille, l'en-tête et la page
 * d'accueil — ce qu'on voit avant même de savoir qui regarde.
 */
/**
 * Les pages qu'on ouvre le plus, et ce qu'elles montrent d'abord. Elles
 * restent séparées du premier chargement, mais sont demandées au repos
 * une fois l'espace ouvert (`prechargerAuRepos`) : le premier clic sur
 * Stock ou Ventes n'attend plus le réseau.
 */
const PAGES_PRINCIPALES = {
  ProduitsView: () => import("./components/ProduitsView"),
  VentesView: () => import("./components/VentesView"),
  AchatsView: () => import("./components/AchatsView"),
  ClientsView: () => import("./components/ClientsView"),
  DepensesView: () => import("./components/DepensesView"),
  // Stock l'affiche dans son en-tête.
  ImportAssistant: () => import("./features/import/ImportAssistant"),
};
/** Les images d'en-tête de ces pages, demandées avec elles. */
const IMAGES_DES_PAGES = [
  () => import("./assets/produits/vitrine-produits.webp"),
  () => import("./assets/ventes/vendeur.webp"),
  () => import("./assets/achats/acheteur.webp"),
];

const DashboardView = lazy(() =>
  import("./components/DashboardView").then((m) => ({ default: m.DashboardView })),
);
// Le tableau de bord v2, derriere son drapeau. Tant qu il est baisse,
// ce module n est meme pas telecharge : la refonte ne coute rien aux
// boutiques qui ne l ont pas demandee.
const DashboardV2Page = lazy(() =>
  import("./features/dashboard-v2/DashboardV2Page").then((m) => ({
    default: m.DashboardV2Page,
  })),
);
// L organisation v2, derriere son propre drapeau : meme principe.
const OrganisationV2Page = lazy(() =>
  import("./features/organisation-v2/OrganisationV2Page").then((m) => ({
    default: m.OrganisationV2Page,
  })),
);
const ReleveTresorerie = lazy(() => import("./components/ReleveTresorerie"));
const CapitalView = lazy(() =>
  import("./components/CapitalView").then((m) => ({ default: m.CapitalView })),
);
const ProduitsView = lazy(() =>
  PAGES_PRINCIPALES.ProduitsView().then((m) => ({ default: m.ProduitsView })),
);
const AchatsView = lazy(() =>
  PAGES_PRINCIPALES.AchatsView().then((m) => ({ default: m.AchatsView })),
);
const FacturesAchatView = lazy(() =>
  import("./components/FacturesAchatView").then((m) => ({ default: m.FacturesAchatView })),
);
const EspaceLivreur = lazy(() =>
  import("./components/EspaceLivreur").then((m) => ({ default: m.EspaceLivreur })),
);
const AgendaView = lazy(() =>
  import("./components/AgendaView").then((m) => ({ default: m.AgendaView })),
);
const TachesView = lazy(() =>
  import("./components/TachesView").then((m) => ({ default: m.TachesView })),
);
const RappelsView = lazy(() =>
  import("./components/RappelsView").then((m) => ({ default: m.RappelsView })),
);
const VueEquipeView = lazy(() =>
  import("./components/VueEquipeView").then((m) => ({ default: m.VueEquipeView })),
);
const LivraisonsView = lazy(() =>
  import("./components/LivraisonsView").then((m) => ({ default: m.LivraisonsView })),
);
const DevisView = lazy(() =>
  import("./components/DevisView").then((m) => ({ default: m.DevisView })),
);
const FacturationPage = lazy(() =>
  import("./components/FacturationPage").then((m) => ({ default: m.FacturationPage })),
);
const VentesView = lazy(() =>
  PAGES_PRINCIPALES.VentesView().then((m) => ({ default: m.VentesView })),
);
const InventaireView = lazy(() =>
  import("./components/bar/InventaireView").then((m) => ({ default: m.InventaireView })),
);
const ConsigneView = lazy(() =>
  import("./components/bar/ConsigneView").then((m) => ({ default: m.ConsigneView })),
);
const EntreesView = lazy(() =>
  import("./components/bar/EntreesView").then((m) => ({ default: m.EntreesView })),
);
const CaisseView = lazy(() =>
  import("./components/bar/CaisseView").then((m) => ({ default: m.CaisseView })),
);
const CarteView = lazy(() =>
  import("./components/bar/CarteView").then((m) => ({ default: m.CarteView })),
);
const OfficineView = lazy(() =>
  import("./components/pharmacie/OfficineView").then((m) => ({ default: m.OfficineView })),
);
const ComptoirView = lazy(() =>
  import("./components/pharmacie/ComptoirView").then((m) => ({ default: m.ComptoirView })),
);
const MedicamentsView = lazy(() =>
  import("./components/pharmacie/MedicamentsView").then((m) => ({ default: m.MedicamentsView })),
);
const ReceptionsView = lazy(() =>
  import("./components/pharmacie/ReceptionsView").then((m) => ({ default: m.ReceptionsView })),
);
const PeremptionsView = lazy(() =>
  import("./components/pharmacie/PeremptionsView").then((m) => ({ default: m.PeremptionsView })),
);
const OrdonnancierView = lazy(() =>
  import("./components/pharmacie/OrdonnancierView").then((m) => ({
    default: m.OrdonnancierView,
  })),
);
const PatientsView = lazy(() =>
  import("./components/pharmacie/PatientsView").then((m) => ({ default: m.PatientsView })),
);
const OrganismesView = lazy(() =>
  import("./components/pharmacie/OrganismesView").then((m) => ({ default: m.OrganismesView })),
);
const CaisseOfficineView = lazy(() =>
  import("./components/pharmacie/CaisseOfficineView").then((m) => ({
    default: m.CaisseOfficineView,
  })),
);
const JournalOfficineView = lazy(() =>
  import("./components/pharmacie/JournalOfficineView").then((m) => ({
    default: m.JournalOfficineView,
  })),
);
const BilanOfficineView = lazy(() =>
  import("./components/pharmacie/BilanOfficineView").then((m) => ({
    default: m.BilanOfficineView,
  })),
);
const HabituesView = lazy(() =>
  import("./components/bar/HabituesView").then((m) => ({ default: m.HabituesView })),
);
const EquipeBarView = lazy(() =>
  import("./components/bar/EquipeBarView").then((m) => ({ default: m.EquipeBarView })),
);
const BilanBarView = lazy(() =>
  import("./components/bar/BilanBarView").then((m) => ({ default: m.BilanBarView })),
);
const CeSoirView = lazy(() =>
  import("./components/bar/CeSoirView").then((m) => ({ default: m.CeSoirView })),
);
// La salle du bar-karaoké : chargée seulement par les boutiques de cette nature.
const SalleView = lazy(() =>
  import("./components/bar/SalleView").then((m) => ({ default: m.SalleView })),
);
const VendeursView = lazy(() =>
  import("./components/VendeursView").then((m) => ({ default: m.VendeursView })),
);
const NotesDeFraisView = lazy(() =>
  import("./components/NotesDeFraisView").then((m) => ({ default: m.NotesDeFraisView })),
);
const SalairesView = lazy(() =>
  import("./components/SalairesView").then((m) => ({ default: m.SalairesView })),
);
const MaPaieView = lazy(() =>
  import("./components/MaPaieView").then((m) => ({ default: m.MaPaieView })),
);
const DepensesView = lazy(() =>
  PAGES_PRINCIPALES.DepensesView().then((m) => ({ default: m.DepensesView })),
);
const StatistiquesView = lazy(() =>
  import("./components/StatistiquesView").then((m) => ({ default: m.StatistiquesView })),
);
const HistoriqueView = lazy(() =>
  import("./components/HistoriqueView").then((m) => ({ default: m.HistoriqueView })),
);
const RapportsView = lazy(() =>
  import("./components/RapportsView").then((m) => ({ default: m.RapportsView })),
);
const ParametresView = lazy(() =>
  import("./components/ParametresView").then((m) => ({ default: m.ParametresView })),
);
const CommandesView = lazy(() =>
  import("./components/CommandesView").then((m) => ({ default: m.CommandesView })),
);
const ClientsView = lazy(() =>
  PAGES_PRINCIPALES.ClientsView().then((m) => ({ default: m.ClientsView })),
);
// L'assistant d'import (CSV, Excel, Word ; PDF et images avec l'IA) :
// chargé avec le premier écran qui le montre.
const ImportAssistant = lazy(() =>
  PAGES_PRINCIPALES.ImportAssistant().then((m) => ({ default: m.ImportAssistant })),
);
const EspaceIAView = lazy(() =>
  import("./features/ia/EspaceIAView").then((m) => ({ default: m.EspaceIAView })),
);
const FournisseursView = lazy(() =>
  import("./components/FournisseursView").then((m) => ({ default: m.FournisseursView })),
);
const PrestatairesView = lazy(() =>
  import("./components/PrestatairesView").then((m) => ({ default: m.PrestatairesView })),
);
const PaiementsARecevoirView = lazy(() =>
  import("./components/PaiementsARecevoirView").then((m) => ({
    default: m.PaiementsARecevoirView,
  })),
);
/* Composé à la demande seulement ; il entraîne avec lui tout le moteur
   des documents, inutile pour ouvrir l'application. */
const BonDeCommande = lazy(() =>
  import("./components/produits/BonDeCommande").then((m) => ({ default: m.BonDeCommande })),
);
const MyActivityView = lazy(() =>
  import("./components/MyActivityView").then((m) => ({ default: m.MyActivityView })),
);

/**
 * Le temps qu un ecran arrive.
 *
 * Le mot « Chargement… » seul au milieu d une page blanche disait qu il
 * fallait attendre, sans dire ce qui venait. Un squelette montre la
 * forme de l ecran a venir et reserve sa place, si bien que rien ne
 * saute quand le contenu arrive — et il ne parait qu apres un quart de
 * seconde, le temps de laisser passer les chargements instantanes.
 */
const EcranQuiArrive = () => <SquelettePage />;

function AttendreLesDonnees({ reessayer }: { reessayer: () => void }) {
  return (
    <div className="mx-auto max-w-lg space-y-3 px-4 py-8 text-center">
      <p role="alert">Impossible de récupérer les données pour le moment.</p>
      <button type="button" className="app-btn-secondary" onClick={reessayer}>
        Réessayer
      </button>
    </div>
  );
}

// ─── AppInner : rendered inside both authContext & workspaceContext providers ───
function AppInner() {
  const { user, isFounder, profile, signOut } = useAuth();
  const workspace = useWorkspace();
  const marque = useMarque();

  /**
   * Un livreur ne charge pas les données de la boutique.
   *
   * `useStoreData` interroge dix-sept tables ; il n'a le droit d'en lire
   * aucune. Les demander quand même, ce serait dix-sept requêtes pour
   * dix-sept réponses vides, à chaque ouverture, sur une connexion
   * mobile. On passe donc `null` : le hook se met au repos.
   */
  const estLivreur = workspace.memberRole === "livreur";
  const storeData = useStoreData(
    estLivreur ? null : (workspace.activeStore?.id ?? null),
    user?.id ?? null,
  );
  const { lignes: journalActivite, recharger: rechargerJournal } = useJournalActivite(
    workspace.activeStore?.id ?? null,
  );
  const organisation = useTaches(workspace.activeStore?.id ?? null, user?.id ?? null);
  const parametresBoutique = useParametres(workspace.activeStore?.id ?? null, user?.id ?? null);
  const devisesBoutique = useDevises(
    estLivreur ? null : (workspace.activeStore?.id ?? null),
    user?.id ?? null,
  );
  const valeurDevises = useMemo(() => {
    const fp = devisesBoutique.fichePrincipale;
    const tenue: DeviseAffichee = {
      code: devisesBoutique.principale,
      symbole: fp?.symbole ?? "Ar",
      decimales: fp?.decimales ?? 0,
      taux: 1,
    };
    const versAffichee = (code: string): DeviseAffichee | null => {
      if (code === tenue.code) return tenue;
      const d = devisesBoutique.devises.find((x) => x.code === code && x.actif && !x.principale);
      const f = ficheDevise(devisesBoutique.catalogue, code);
      return d && f
        ? { code, symbole: f.symbole, decimales: f.decimales, taux: Number(d.taux) }
        : null;
    };
    const liste = (codes: string[]) =>
      codes
        .filter((c, i, t) => t.indexOf(c) === i)
        .map(versAffichee)
        .filter((x): x is DeviseAffichee => x !== null);
    const codeAffichage = lireParametre(parametresBoutique.valeurs, "devise_affichage");
    const affichage = codeAffichage ? versAffichee(codeAffichage) : null;
    const conversion = affichage && affichage.code !== tenue.code ? affichage : null;
    const codeVu = conversion?.code ?? tenue.code;
    // Sous un montant affiché : les autres devises, dont celle de tenue si l'on convertit.
    const autour = (codes: string[]) =>
      liste([...codes, ...(conversion ? [tenue.code] : [])].filter((c) => c !== codeVu));
    // Sous un champ de saisie, qui reste en devise de tenue : celle d'affichage d'abord.
    const sousSaisie = (codes: string[]) =>
      liste([...(conversion ? [conversion.code] : []), ...codes].filter((c) => c !== tenue.code));
    const ecran = lireParametre(parametresBoutique.valeurs, "devises_affichees");
    const documents = lireParametre(parametresBoutique.valeurs, "devises_documents");
    return {
      tenue,
      conversion,
      nomConversion: conversion
        ? (ficheDevise(devisesBoutique.catalogue, conversion.code)?.nom ?? conversion.code)
        : "",
      affichees: autour(ecran),
      saisie: sousSaisie(ecran),
      pourDocument: (type: string) => autour(documents[type] ?? []),
      disponibles: [
        tenue.code,
        ...devisesBoutique.devises.filter((x) => x.actif && !x.principale).map((x) => x.code),
      ]
        .filter((c, i, t) => t.indexOf(c) === i)
        .map((c) => {
          const d = versAffichee(c);
          const nom = ficheDevise(devisesBoutique.catalogue, c)?.nom ?? c;
          return d ? { ...d, nom } : null;
        })
        .filter((x): x is DeviseAffichee & { nom: string } => x !== null),
    };
  }, [
    devisesBoutique.devises,
    devisesBoutique.catalogue,
    devisesBoutique.principale,
    devisesBoutique.fichePrincipale,
    parametresBoutique.valeurs,
  ]);
  // Posé pendant le rendu : les écrans enfants formatent leurs montants dans la foulée.
  definirDevises(
    valeurDevises.tenue,
    valeurDevises.conversion
      ? { ...valeurDevises.conversion, nom: valeurDevises.nomConversion }
      : null,
  );
  const notesDeFrais = useNotesDeFrais(
    estLivreur ? null : (workspace.activeStore?.id ?? null),
    user?.id ?? null,
  );
  const calendrier = useEvenements(workspace.activeStore?.id ?? null, user?.id ?? null);
  const memos = useRappels(workspace.activeStore?.id ?? null, user?.id ?? null);
  const {
    members: storeMembers,
    proprietaire: proprietaireBoutique,
    removeMember: removeStoreMember,
  } = useStoreMembers(workspace.activeStore?.id ?? null);

  /**
   * La préalerte de stock : ses réglages, et ce que la base a laissé
   * sortir.
   *
   * Lus ICI et une seule fois, parce que trois écrans en dépendent —
   * les Paramètres qui les règlent, le catalogue Produits pour son
   * filtre « à recommander », la cloche pour sa notification. Trois
   * lectures séparées divergeraient dès qu'on enregistre.
   *
   * Boutique qui n'a rien activé : aucune ligne en base, donc les
   * valeurs par défaut et une liste vide. Rien ne change nulle part.
   */
  const alertesStock = useReglagesAlertesStock(workspace.activeStore?.id ?? null);
  const { prealertes, recharger: rechargerPrealertes } = usePrealertesStock(
    workspace.activeStore?.id ?? null,
  );

  /*
   * CE QUE FONT LES AUTRES ARRIVE SANS RECHARGER LA PAGE.
   *
   * Toutes les minutes tant que l'onglet est visible, et au retour au
   * premier plan : les données de la boutique, le journal des
   * corrections, les tâches, l'agenda, les rappels et les préalertes —
   * tout ce dont la cloche se nourrit. La lecture est silencieuse :
   * l'écran ouvert reste en place, un formulaire en cours aussi.
   */
  const { refresh: rafraichirBoutique } = storeData;
  const { recharger: rechargerTaches } = organisation;
  const { recharger: rechargerAgenda } = calendrier;
  const { recharger: rechargerRappels } = memos;
  useRafraichissementDiscret(
    () => {
      if (!estLivreur) void rafraichirBoutique();
      rechargerJournal();
      rechargerTaches();
      rechargerAgenda();
      rechargerRappels();
      rechargerPrealertes();
    },
    60_000,
    Boolean(workspace.activeStore?.id),
  );

  // Une écriture relit les données de la boutique : le journal des
  // corrections suit, sans quoi « Produit modifié » n'apparaissait
  // dans la cloche qu'au rechargement suivant.
  useEffect(() => {
    rechargerJournal();
  }, [
    rechargerJournal,
    storeData.products,
    storeData.sales,
    storeData.purchases,
    storeData.expenses,
    storeData.clients,
    storeData.orders,
    storeData.quotes,
    storeData.deliveries,
    storeData.apports,
  ]);

  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [cibleOfficine, setCibleOfficine] = useState<import("./lib/pharmacie").CibleOfficine>();
  useEffect(() => {
    if (activeTab !== "peremptions" && activeTab !== "achats") setCibleOfficine(undefined);
  }, [activeTab]);

  /*
   * ET TOUT DE SUITE, SUR LE TABLEAU DE BORD.
   *
   * Tant que le tableau de bord est à l'écran, une tâche cochée, une
   * commande qui avance ou une livraison qui part chez un collègue s'y
   * reflètent dans la seconde (Supabase Realtime, voir
   * `useTempsReel`). Ailleurs, le battement d'une minute suffit : le
   * canal n'est ouvert que là où il sert.
   */
  useTempsReel(workspace.activeStore?.id ?? null, true, [
    { table: "rappels", relire: rechargerRappels },
  ]);

  // L'espace ouvert, les pages principales et leurs images se préparent
  // au repos, l'une après l'autre. Voir `prechargerAuRepos`.
  const espacePret = !workspace.loading && !storeData.loading && Boolean(workspace.activeStore) && !estLivreur;
  useEffect(() => {
    if (!espacePret) return;
    return prechargerAuRepos([
      ...Object.values(PAGES_PRINCIPALES),
      ...IMAGES_DES_PAGES.map((image) => () => image().then((m) => prechargerImage(m.default))),
    ]);
  }, [espacePret]);
  useTempsReel(workspace.activeStore?.id ?? null, activeTab === "dashboard" && !estLivreur, [
    { table: "taches", relire: rechargerTaches },
    { table: "evenements", relire: rechargerAgenda },

    { table: "orders", relire: rafraichirBoutique },
    { table: "deliveries", relire: rafraichirBoutique },
    { table: "sales", relire: rafraichirBoutique },
    { table: "payments", relire: rafraichirBoutique },
    { table: "products", relire: rafraichirBoutique },
    { table: "quotes", relire: rafraichirBoutique },
  ]);
  /**
   * Ouvrir un écran EN VISANT une ligne, quand une notification en
   * désigne une : l'écran s'ouvre avec sa recherche remplie sur
   * « V025 », et sa liste n'affiche plus que cette ligne.
   *
   * Deux gestes se combinent ici parce que c'est le seul endroit où
   * les deux sont à portée : le changement d'écran, qui appartient à
   * la coquille, et la visée, qui vit dans son propre contexte pour
   * ne pas traverser quinze composants en propriété.
   */
  const viser = useViserLigne();
  const viserLigne = useCallback(
    (onglet: ActiveTab, texte: string, filtre?: string, id?: string) => {
      setActiveTab(onglet);
      viser(onglet, texte, filtre, id);
    },
    [viser],
  );

  /**
   * Ce que font les boutons posés sous une notification.
   *
   * « Préparer la commande » ouvre le catalogue DÉJÀ FILTRÉ sur ce
   * qu'il faut racheter — le seuil dépassé comme la bande de préalerte
   * —, la recherche vidée pour ne rien restreindre par-dessus. Une
   * notification qui ne mènerait qu'à la liste entière ferait refaire à
   * la main le tri qu'elle vient d'énoncer.
   */
  // Le détail recoupe les ventes, salaires et règlements de toute la boutique.
  // Un accès limité au Capital ne donne pas accès aux pièces des autres modules.
  const [releveBoutique, ouvrirReleve] = useState<string | null>(null);
  const idBoutique = workspace.activeStore?.id;
  const voirReleve = workspace.isOwner && idBoutique ? () => ouvrirReleve(idBoutique) : undefined;
  useEffect(() => ouvrirReleve(null), [idBoutique, activeTab, workspace.isOwner]);

  const [bonDeCommandeOuvert, setBonDeCommandeOuvert] = useState(false);
  // Monté à la première ouverture, puis gardé : sa fermeture reste animée.
  const [bonDeCommandeMonte, setBonDeCommandeMonte] = useState(false);
  useEffect(() => {
    if (bonDeCommandeOuvert) setBonDeCommandeMonte(true);
  }, [bonDeCommandeOuvert]);

  const actionNotification = useCallback(
    (action: ActionNotification) => {
      if (action === "preparer-la-commande") {
        setActiveTab("produits");
        viser("produits", "", "A recommander");
      } else if (action === "telecharger-la-liste") {
        // Rien à ouvrir, rien à chercher : le document se compose et se
        // télécharge depuis n'importe quel écran.
        setBonDeCommandeOuvert(true);
      }
    },
    [viser],
  );

  /**
   * Quel tableau de bord s affiche.
   *
   * Le drapeau se lit ici et nulle part ailleurs : c est le seul
   * endroit de l application ou l ecran d accueil se choisit. Voir
   * src/features/dashboard-v2/drapeau.ts pour les deux interrupteurs.
   */
  const dashboardV2 = useDashboardV2();
  // Meme principe pour l organisation : voir
  // src/features/organisation-v2/drapeau.ts.
  const organisationV2 = useOrganisationV2();

  // Sur quelle section ouvrir les Parametres a la prochaine arrivee.
  // La roue dentee ne dit rien et laisse « Mon compte » ; le logo de
  // l en-tete demande « Ma boutique », la ou se changent le logo et le
  // nom. La valeur se vide des qu on quitte l ecran, sinon un retour par
  // la roue dentee retomberait sur la section demandee la fois d avant.
  const [sectionParametres, setSectionParametres] = useState<SettingsTab | undefined>(undefined);

  const ouvrirIdentiteBoutique = useCallback(() => {
    setSectionParametres("boutique");
    setActiveTab("settings");
  }, []);

  // « Mon profil », dans le menu de l'avatar : toujours « Mon compte »,
  // même si l'on vient d'un autre onglet des Paramètres.
  const ouvrirMonCompte = useCallback(() => {
    setSectionParametres("compte");
    setActiveTab("settings");
  }, []);

  useEffect(() => {
    if (activeTab !== "settings" && sectionParametres) setSectionParametres(undefined);
  }, [activeTab, sectionParametres]);

  // L'écran d'où l'on est entré dans les Paramètres : sur ordinateur, la
  // navigation latérale s'efface pendant les réglages, et « Retour » y
  // ramène.
  const ongletAvantParametres = useRef<ActiveTab>("dashboard");
  useEffect(() => {
    if (activeTab !== "settings") ongletAvantParametres.current = activeTab;
  }, [activeTab]);
  const quitterParametres = useCallback(() => {
    setActiveTab(ongletAvantParametres.current);
  }, []);
  const [locale, setLocale] = useState<LocaleSetting>("FR");
  // Mode clair par défaut : c'est ce que voit un nouvel utilisateur au
  // tout premier chargement. Les utilisateurs existants ne sont pas
  // affectés — le useEffect ci-dessous relit leur choix dans
  // localStorage et le réapplique aussitôt.
  const [theme, setTheme] = useState<"dark" | "light">("light");

  // Sidebar repliée en mode icônes. L'état vit ici, et non dans Header,
  // parce que la largeur de la sidebar conditionne aussi le décalage du
  // <main> : les deux doivent bouger ensemble.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  /**
   * Le passage d'un devis à la caisse.
   *
   * Les deux écrans ne se parlent pas directement : le panier préparé
   * et le devis dont il vient vivent ici, le temps d'un aller-retour.
   * La vente enregistrée marque ensuite le devis accepté, avec le
   * ticket qui en est sorti.
   *
   * Le devis voyage AVEC le panier (`origine`) et revient avec la vente
   * qui en est née. Il était gardé ici à part : quitter la caisse sans
   * vendre le laissait en attente, et la vente suivante, quelle qu'elle
   * soit, marquait ce devis accepté et le reliait au mauvais ticket.
   */
  const [panierDepuisDevis, setPanierDepuisDevis] = useState<{
    lignes: { productId: string; quantite: number; prixVenteUnit: number }[];
    clientNom?: string | null;
    clientId?: string | null;
    origine?: string | null;
  } | null>(null);

  // Le vocabulaire et les modules retenus par la boutique active.
  const personnalisation = useMemo(
    () => lirePersonnalisation(workspace.activeStore?.personnalisation),
    [workspace.activeStore],
  );
  // Telle qu'elle s'affiche : complétée par l'intérieur de la nature de la
  // boutique (« Carte », « Caisse »… pour un bar-karaoké). Jamais réenregistrée :
  // les réglages s'écrivent depuis `personnalisation`.
  const personnalisationAffichee = useMemo(
    () => avecLInterieur(personnalisation),
    [personnalisation],
  );
  // Un bar-karaoké ouvre sur « Ce soir », une pharmacie sur « Officine » :
  // pas sur le tableau de bord d'un commerce.
  const nature = natureDe(personnalisation);
  const estBar = nature === "karaoke";
  const estPharmacie = nature === "pharmacie";
  const accueilDeNature = estBar || estPharmacie;
  // Les lots, fiches et organismes : chargés seulement dans une pharmacie.
  const pharma = usePharmacie(estPharmacie ? (workspace.activeStore?.id ?? null) : null);
  // L'habit de l'officine : toute l'application change de couleurs et
  // d'écriture quand la boutique ouverte est une pharmacie (pharmacie.css).
  useEffect(() => {
    const html = document.documentElement;
    if (estPharmacie) {
      html.dataset.nature = "pharmacie";
      chargerPolicePharmacie();
    } else {
      delete html.dataset.nature;
    }
  }, [estPharmacie]);

  /**
   * La base tranche la même question dans ses politiques d'insertion ;
   * ce calcul lui évite seulement de refuser, car un « + Ajouter » qui
   * échoue à chaque clic est pire qu'un « + Ajouter » absent.
   */
  /** Le calcul du prix de vente, réglé par la boutique. */
  const prixAuto = useMemo(() => lirePrixAuto(personnalisation), [personnalisation]);

  const peutCompleterLesListes = useMemo(() => {
    if (workspace.isOwner) return true;
    if (lireReglagesListes(personnalisation).ajoutDepuisFormulaire === "tous") return true;
    return workspace.memberRole === "admin" || workspace.memberRole === "manager";
  }, [workspace.isOwner, workspace.memberRole, personnalisation]);

  /** Le nom seul suffit : un achat ne s'interrompt pas pour quinze champs. */
  const creerFournisseurRapide = useCallback(
    (data: { nom: string; telephone?: string | null }) =>
      storeData.addSupplier({ nom: data.nom, telephone: data.telephone ?? null }),
    [storeData],
  );

  const completerFournisseur = useCallback(
    (id: string, data: { telephone: string }) => storeData.updateSupplier(id, data),
    [storeData],
  );

  /** Rend l'identifiant : le sélecteur ajoute puis sélectionne dans la foulée. */
  const creerValeurDeListe = useCallback(
    async (usage: string, nom: string) => {
      const { categorie, error } = await storeData.addCategorie({ nom, usage });
      return { id: categorie?.id ?? null, error };
    },
    [storeData],
  );

  const creerCategorieProduit = useCallback(
    (nom: string) => creerValeurDeListe("produit", nom),
    [creerValeurDeListe],
  );

  const creerTypeFournisseur = useCallback(
    (nom: string) => creerValeurDeListe("type_fournisseur", nom),
    [creerValeurDeListe],
  );

  const creerPosteDeDepense = useCallback(
    (nom: string) => creerValeurDeListe("depense", nom),
    [creerValeurDeListe],
  );

  /*
   * LES DOCUMENTS v2, ET L'INTERRUPTEUR QUI LES COMMANDE.
   *
   * Les réglages sont lus une seule fois ici, comme la
   * personnalisation dont ils font partie, et descendus aux trois
   * écrans qui impriment.
   *
   * `actif` est l'interrupteur de la BOUTIQUE : il se coupe depuis
   * Paramètres → Documents, donc depuis un téléphone, et il l'emporte
   * sur ce que le déploiement a décidé. C'est le seul moyen de
   * revenir aux anciennes factures sans redéployer.
   */
  const reglagesDocuments = useMemo(
    () => lireReglagesDocuments(personnalisation.documents),
    [personnalisation.documents],
  );
  const documentsV2 = useDocumentsV2(reglagesDocuments.actif);

  /* Les avoirs, les envois et les pieces deja emises. Charges a l
     ouverture de la page seulement : trois requetes de plus au
     demarrage ralentiraient toutes les boutiques, y compris celles
     qui n ouvrent jamais cet ecran. */
  /* La page est-elle seulement atteignable ? Le chargement suit cette
     reponse et non l onglet ouvert : le badge des retards doit etre
     juste des la premiere image, pas seulement apres une visite. */
  const voitLaFacturation =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("facturation");

  const facturationBrute = useFacturation(
    workspace.activeStore?.id ?? null,
    voitLaFacturation && !moduleMasque(personnalisationAffichee, "facturation"),
  );
  /*
   * Un avoir change la VENTE en base (montant avoiré, reste dû, parfois le
   * stock) : seule la liste des avoirs était relue. Ventes, Paiements à
   * recevoir et la fiche client gardaient l'ancien reste dû jusqu'au
   * rechargement suivant. On relit les données de la boutique après
   * chaque avoir enregistré.
   */
  const { refresh: relireBoutique } = storeData;
  const facturation = useMemo(
    () => ({
      ...facturationBrute,
      creerAvoir: async (...args: Parameters<typeof facturationBrute.creerAvoir>) => {
        const resultat = await facturationBrute.creerAvoir(...args);
        if (!resultat.error) void relireBoutique();
        return resultat;
      },
    }),
    [facturationBrute, relireBoutique],
  );

  const peutReglerLesDocuments =
    workspace.isOwner || workspace.memberRole === "admin" || workspace.memberRole === "manager";
  const reglagesModifiables = useMemo(
    () => ({
      peutRegler: peutReglerLesDocuments,
      storeId: workspace.activeStore?.id,
      reglages: reglagesDocuments,
      enregistrer: async (documents: typeof reglagesDocuments) => {
        if (!workspace.activeStore) return "Aucune boutique active.";
        const { error } = await workspace.updateStore(workspace.activeStore.id, {
          personnalisation: { ...personnalisation, documents } as unknown as Json,
        });
        return error;
      },
      enregistrerBoutique: async (m: ModifsBoutique) => {
        if (!workspace.activeStore) return "Aucune boutique active.";
        const colonnes: Record<ChampBoutique, string> = {
          storeName: "name",
          subtitle: "subtitle",
          address: "address",
          phone: "phone",
          email: "email",
          nifStat: "nif_stat",
        };
        const updates: Record<string, string | null> = {};
        for (const [k, v] of Object.entries(m) as [ChampBoutique, string][]) {
          // Le nom ne se vide pas : une boutique sans nom ne s'affiche plus nulle part.
          if (k === "storeName" && !v.trim()) continue;
          updates[colonnes[k]] = v.trim() || null;
        }
        if (Object.keys(updates).length === 0) return null;
        const { error } = await workspace.updateStore(workspace.activeStore.id, updates);
        return error;
      },
    }),
    [peutReglerLesDocuments, workspace, reglagesDocuments, personnalisation],
  );

  const handleSavePersonnalisation = async (p: Personnalisation) => {
    if (!workspace.activeStore) throw new Error("Aucune boutique active.");
    // Le type genere attend `Json` ; `Personnalisation` en est un
    // sous-ensemble, mais TypeScript ne le deduit pas seul faute de
    // signature d index sur l interface.
    const result = await workspace.updateStore(workspace.activeStore.id, {
      personnalisation: p as unknown as Json,
    });
    if (result.error) throw new Error(result.error);
  };

  // Combien de produits chaque catégorie range. Calculé ici plutôt que
  // dans l'écran de réglages : c'est ici que vivent les produits.
  const compteParCategorie = useMemo(() => {
    const table: Record<string, number> = {};
    for (const p of storeData.products) {
      if (p.category_id) table[p.category_id] = (table[p.category_id] ?? 0) + 1;
    }
    return table;
  }, [storeData.products]);

  /**
   * On n'archive pas une valeur sans savoir combien d'enregistrements la
   * portent. Les trois usages sont comptés ensemble : les identifiants
   * sont uniques.
   */
  const compteParValeurDeListe = useMemo(() => {
    const table: Record<string, number> = { ...compteParCategorie };
    for (const e of storeData.expenses) {
      if (e.category_id) table[e.category_id] = (table[e.category_id] ?? 0) + 1;
    }
    for (const f of storeData.suppliers) {
      if (f.type_id) table[f.type_id] = (table[f.type_id] ?? 0) + 1;
    }
    return table;
  }, [compteParCategorie, storeData.expenses, storeData.suppliers]);

  /**
   * Un onglet retiré ne doit pas rester ouvert.
   *
   * Le propriétaire peut retirer un module alors qu'il en regarde
   * l'écran, ou arriver dessus par un raccourci posé avant le
   * retrait. Sans ce retour au tableau de bord, il resterait devant
   * un écran que son menu ne sait plus rouvrir.
   */
  useEffect(() => {
    if (
      moduleMasque(personnalisationAffichee, activeTab) ||
      !ongletDeLaNature(activeTab, personnalisationAffichee)
    ) {
      setActiveTab("dashboard");
    }
  }, [personnalisationAffichee, activeTab]);

  /**
   * Un écran que le menu ne propose pas à ce membre ne s'ouvre pas non
   * plus par un autre chemin — une notification, un lien du tableau de
   * bord, la recherche. Les données restent de toute façon filtrées par
   * la base ; ceci évite seulement d'arriver sur un écran vide ou
   * trompeur. Les sous-écrans hors menu et les Paramètres (profil,
   * support, compte) gardent leurs propres règles.
   */
  useEffect(() => {
    const permissions = workspace.memberPermissions;
    if (permissions === null) return;
    const auMenu = NAV_GROUPS.some((g) => g.items.some((i) => i.id === activeTab));
    if (!auMenu) return;
    const visible = visibleNavItems(permissions, personnalisationAffichee).some(
      (i) => i.id === activeTab,
    );
    if (!visible) setActiveTab("dashboard");
  }, [workspace.memberPermissions, personnalisationAffichee, activeTab]);

  /**
   * Un raccourci vers un écran, seulement si cette personne peut l'ouvrir
   * — les mêmes règles que les deux gardes ci-dessus. Sinon `undefined` :
   * le bouton qui le porte se montre indisponible.
   */
  const lienVersOnglet = (onglet: ActiveTab): (() => void) | undefined => {
    if (moduleMasque(personnalisationAffichee, onglet)) return undefined;
    if (!ongletDeLaNature(onglet, personnalisationAffichee)) return undefined;
    const permissions = workspace.memberPermissions;
    if (
      permissions !== null &&
      !visibleNavItems(permissions, personnalisationAffichee).some((i) => i.id === onglet)
    ) {
      return undefined;
    }
    return () => setActiveTab(onglet);
  };

  // Préférences d'affichage des alertes (Paramètres → Notifications).
  const [notificationPrefs] = useNotificationPrefs();

  const [displayReady, setDisplayReady] = useState(false);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("balsama-theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
      setSidebarCollapsed(window.localStorage.getItem("balsama-sidebar") === "collapsed");
    } catch {
      // Les préférences restent disponibles en mémoire si le navigateur bloque le stockage.
    }
    setDisplayReady(true);
  }, []);

  const toggleSidebar = () => setSidebarCollapsed((prev) => !prev);

  useEffect(() => {
    if (!displayReady) return;
    try {
      window.localStorage.setItem("balsama-sidebar", sidebarCollapsed ? "collapsed" : "expanded");
    } catch {
      // Stockage indisponible ou saturé.
    }
  }, [displayReady, sidebarCollapsed]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    if (theme === "dark") {
      root.classList.add("dark");
      root.style.backgroundColor = "#020617";
    } else {
      // Doit correspondre au token --background du mode clair
      // (#f7f8f5) : une teinte légèrement différente créait un aplat
      // visible le temps du chargement.
      root.style.backgroundColor = "#f7f8f5";
    }
    if (!displayReady) return;
    try {
      window.localStorage.setItem("balsama-theme", theme);
    } catch {
      // Le thème choisi reste appliqué pour cette visite.
    }
  }, [theme, displayReady]);

  // Transform Database types → Local types for legacy components
  const products: Product[] = useMemo(
    () =>
      storeData.products.map((p) => ({
        id: p.id,
        numero: p.numero || `P-${p.id.slice(0, 6)}`,
        designation: p.designation,
        variantSuffix: p.variant_suffix,
        displayName: p.display_name,
        prixAchatACompleter: p.prix_achat_a_completer,
        prixAchat: p.prix_achat,
        prixVenteDefaut: p.prix_vente_defaut,
        fournisseur: p.fournisseur,
        stockInitial: p.stock_initial,
        stockActuel: p.stock_actuel,
        stockReserve: p.stock_reserve,
        stockDisponible: p.stock_disponible ?? p.stock_actuel - p.stock_reserve,
        seuilAlerte: p.seuil_alerte,
        sku: p.sku,
        codeBarres: p.code_barres,
        categoryId: p.category_id,
        supplierId: p.supplier_id,
        description: p.description,
        unite: p.unite,
        tvaRate: p.tva_rate,
        stockMax: p.stock_max,
        typeProduit: p.type_produit,
        statut: p.statut,
        modePrix: p.mode_prix,
        tauxMarge: p.taux_marge,
        conditionnements: lireConditionnements(p.conditionnements),
      })),
    [storeData.products],
  );

  /**
   * Le catalogue, réduit à ce que la phrase d'exemple des réglages
   * demande. Les produits sans seuil en sont exclus d'emblée : la
   * préalerte ne les concerne pas, et l'exemple ne doit pas tomber sur
   * l'un d'eux.
   */
  const produitsPourExemplePrealerte = useMemo(
    () =>
      products
        .filter((p) => p.seuilAlerte > 0 && p.statut === "actif" && p.typeProduit !== "service")
        .map((p) => ({ nom: p.displayName, seuil: p.seuilAlerte, stock: p.stockActuel })),
    [products],
  );

  /**
   * Le catalogue tel que le bon de commande le lit.
   *
   * Le tri de ce qui est à racheter n'est PAS fait ici : c'est
   * `lignesDuBonDeCommande` qui s'en charge, avec la même règle que le
   * filtre du catalogue. On ne fait ici que traduire les noms de
   * champs et écarter ce qui n'a pas de stock à suivre — un service ou
   * une fiche archivée n'entre pas dans un bon de commande.
   */
  const produitsARecommander = useMemo(
    () =>
      products
        .filter((p) => p.statut === "actif" && p.typeProduit !== "service")
        .map((p) => ({
          id: p.id,
          nom: p.displayName,
          numero: p.numero,
          sku: p.sku,
          stockActuel: p.stockActuel,
          seuilAlerte: p.seuilAlerte,
          fournisseur: p.fournisseur,
          prixAchat: p.prixAchat,
          unite: p.unite,
          niveauCible: p.stockMax,
        })),
    [products],
  );

  const sales: Sale[] = useMemo(
    () =>
      storeData.sales.map((s) => ({
        id: s.id,
        numero: s.numero || `V-${s.id.slice(0, 6)}`,
        date: s.date,
        productId: s.product_id || "",
        designation: s.designation,
        quantite: s.quantite,
        prixVenteUnit: s.prix_vente_unit,
        commission: s.commission ?? 0,
        totalVente: s.total_vente,
        prixAchatUnitRef: s.prix_achat_unit_ref,
        totalAchatRef: s.total_achat_ref,
        margeEnAttente: s.marge_en_attente,
        margeTotale: s.marge_totale,
        vendeur: s.vendeur,
        clientCredit: s.client_credit || undefined,
        clientId: s.client_id,
        ticketId: s.ticket_id,
        montantPaye: s.montant_paye,
        montantRembourse: s.montant_rembourse,
        montantAvoire: s.montant_avoire ?? 0,
        soldeDu: s.solde_du,
        statutCredit: s.statut_credit as any,
        auteurId: s.owner_id,
        saisieLe: s.created_at,
        conditionnement: conditionnementDeLigne(s),
      })),
    [storeData.sales],
  );

  const payments: Payment[] = useMemo(
    () =>
      storeData.payments.map((p) => ({
        id: p.id,
        numero: p.numero || `PAY-${p.id.slice(0, 6)}`,
        orderId: p.order_id,
        saleId: p.sale_id,
        montant: p.montant,
        methode: p.methode,
        reference: p.reference,
        note: p.note,
        createdAt: p.created_at,
      })),
    [storeData.payments],
  );

  const purchases: Purchase[] = useMemo(
    () =>
      storeData.purchases.map((p) => ({
        id: p.id,
        numero: p.numero || `ACH-${p.id.slice(0, 6)}`,
        date: p.date,
        productId: p.product_id || "",
        designation: p.designation,
        quantite: p.quantite,
        prixAchatUnit: p.prix_achat_unit,
        totalAchat: p.total_achat,
        fournisseur: p.fournisseur,
        supplierId: p.supplier_id,
        impactTresorerie: p.impact_tresorerie,
        montantPaye: p.montant_paye,
        // Colonnes calculees par la base : le generateur de types les
        // declare nullables, elles ne le sont jamais en pratique.
        soldeDu: p.solde_du ?? p.total_achat - p.montant_paye,
        statutPaiement: p.statut_paiement ?? "paye",
        dateEcheance: p.date_echeance,
        auteurId: p.owner_id,
        conditionnement: conditionnementDeLigne(p),
      })),
    [storeData.purchases],
  );

  const expenses: Expense[] = useMemo(
    () =>
      storeData.expenses.map((e) => ({
        id: e.id,
        numero: e.numero || `DEP-${e.id.slice(0, 6)}`,
        date: e.date,
        vendeur: e.vendeur,
        type: e.type as any,
        montant: e.montant,
        note: e.note || "",
        impactTresorerieGlobale: e.impact_tresorerie_globale,
        categoryId: e.category_id,
        providerId: e.provider_id,
        membreId: e.membre_id,
        personneId: e.personne_id,
        justificatif: e.justificatif,
        auteurId: e.owner_id,
      })),
    [storeData.expenses],
  );

  const apports: CapitalApport[] = useMemo(
    () =>
      storeData.apports.map((a) => ({
        id: a.id,
        date: a.date,
        montant: a.montant,
        source: a.source,
        note: a.note || undefined,
        auteurId: a.owner_id,
      })),
    [storeData.apports],
  );

  const storeSettings: StoreSettings = useMemo(
    () => ({
      boutiqueFactureOptiqueId: boutiqueFactureOptique(workspace.activeStore ?? null, typeof window === "undefined" ? "" : window.location.hostname),
      storeName: workspace.activeStore?.name || marque.nom,
      subtitle: workspace.activeStore?.subtitle || marque.slogan,
      suppliers: workspace.activeStore?.suppliers || [],
      currencySymbol: workspace.activeStore?.currency_symbol || "Ar",
      enablePinSecurity: workspace.activeStore?.enable_pin_security ?? true,
      tvaRate: workspace.activeStore?.tva_rate || 0,
      // Ces champs existent bien dans la table `stores` mais n'étaient
      // jamais mappés ici : les inputs "Ma Boutique" (adresse, téléphone,
      // e-mail, NIF/STAT, logo) restaient donc toujours vides à l'écran
      // même quand la valeur existait déjà en base.
      address: workspace.activeStore?.address || "",
      phone: workspace.activeStore?.phone || "",
      email: workspace.activeStore?.email || "",
      nifStat: workspace.activeStore?.nif_stat || "",
      logoUrl: workspace.activeStore?.logo_url || undefined,
      receiptFooter: workspace.activeStore?.receipt_footer || "",
    }),
    [workspace.activeStore, marque],
  );

  // Écriture réelle des paramètres de la boutique (onglet "Ma boutique" /
  // "Mon compte" côté ParametresView). Avant ce correctif, onUpdateSettings
  // était une fonction vide : aucun champ ne se sauvegardait jamais.
  const handleUpdateSettings = async (newSettings: Partial<StoreSettings>) => {
    if (!workspace.activeStore) {
      throw new Error("Impossible de mettre à jour la boutique : aucune boutique active.");
    }

    const updates: Record<string, any> = {};
    if (newSettings.storeName !== undefined) updates.name = newSettings.storeName;
    if (newSettings.subtitle !== undefined) updates.subtitle = newSettings.subtitle;
    if (newSettings.address !== undefined) updates.address = newSettings.address;
    if (newSettings.phone !== undefined) updates.phone = newSettings.phone;
    if (newSettings.email !== undefined) updates.email = newSettings.email;
    if (newSettings.nifStat !== undefined) updates.nif_stat = newSettings.nifStat;
    if (newSettings.logoUrl !== undefined) updates.logo_url = newSettings.logoUrl;
    if (newSettings.receiptFooter !== undefined) updates.receipt_footer = newSettings.receiptFooter;
    if (newSettings.currencySymbol !== undefined)
      updates.currency_symbol = newSettings.currencySymbol;
    if (newSettings.tvaRate !== undefined) updates.tva_rate = newSettings.tvaRate;
    // La colonne `suppliers` existait déjà et était lue (voir storeSettings
    // plus haut, et AchatsView) mais n'était jamais réécrite : la liste des
    // fournisseurs n'était donc modifiable nulle part.
    if (newSettings.suppliers !== undefined) updates.suppliers = newSettings.suppliers;
    if (newSettings.enablePinSecurity !== undefined)
      updates.enable_pin_security = newSettings.enablePinSecurity;

    if (Object.keys(updates).length === 0) return;

    const res = await workspace.updateStore(workspace.activeStore.id, updates);
    if (res.error) {
      throw new Error("Erreur lors de la mise à jour de la boutique : " + res.error);
    }
  };

  /**
   * L'équipe, les fiches « hors équipe », et les noms écrits avant que
   * les fiches n'existent — retirer ces derniers du choix reviendrait à
   * renommer le passé de quelqu'un.
   */
  const personnesDeLaBoutique = useMemo(() => {
    const membres = storeMembers.map((m) => ({
      id: m.user_id,
      nom: m.full_name || m.email,
      mention: null as string | null,
    }));
    // `store_members` ne contient que les collaborateurs invités.
    if (workspace.isOwner && user?.id) {
      membres.unshift({
        id: user.id,
        nom: (profile?.full_name || user.email || "Propriétaire").trim(),
        mention: null,
      });
    }
    return listerLesPersonnes({
      membres,
      externes: storeData.personnesExternes,
      nomsHerites: Array.from(
        new Set([...sales.map((v) => v.vendeur), ...expenses.map((e) => e.vendeur)]),
      ).filter((n) => n.trim() !== ""),
    });
  }, [
    storeMembers,
    workspace.isOwner,
    user,
    profile,
    storeData.personnesExternes,
    sales,
    expenses,
  ]);

  /**
   * Qui peut être le VENDEUR d'une vente ou d'une facture : le
   * responsable du compte et l'équipe invitée, chacun avec son rôle.
   * Ni les fiches « hors équipe » ni les noms d'anciennes saisies :
   * on vend sous le nom d'un compte, pas d'un contact.
   */
  const vendeursDeLEquipe = useMemo(() => {
    const membres = storeMembers.map((m) => ({
      id: m.user_id,
      nom: m.full_name || m.email,
      mention: ROLE_LABELS[m.role as RoleKey] ?? null,
    }));
    if (workspace.isOwner && user?.id) {
      membres.unshift({
        id: user.id,
        nom: (profile?.full_name || user.email || "Propriétaire").trim(),
        mention: "Responsable",
      });
    }
    return listerLesPersonnes({ membres, externes: [], nomsHerites: [] });
  }, [storeMembers, workspace.isOwner, user, profile]);

  /** Un contact, jamais un compte : aucun accès n'est créé. */
  const creerPersonneExterne = useCallback(
    async (data: { nom: string; telephone: string; role: string | null }) => {
      const { personne, error } = await storeData.addPersonneExterne({
        nom: data.nom,
        telephone: data.telephone,
        role: data.role,
      });
      return { personne: personne ? { id: personne.id, nom: personne.nom } : null, error };
    },
    [storeData],
  );

  const computedSellers = useMemo(() => {
    const memberNames = storeMembers.map((m) => m.full_name || m.email);
    const legacyNames = Array.from(
      new Set([...sales.map((s) => s.vendeur), ...expenses.map((e) => e.vendeur)]),
    ).filter((n) => !memberNames.includes(n));

    // Le propriétaire (founder) de la boutique doit TOUJOURS pouvoir être
    // sélectionné comme vendeur, même s'il n'a invité personne et n'a
    // encore réalisé aucune vente. Il n'apparaît jamais dans storeMembers
    // (cette table ne contient que les collaborateurs invités), donc on
    // l'ajoute manuellement à la liste ici.
    const ownerName = (profile?.full_name || user?.email || "Propriétaire").trim();
    // Le nom du responsable, connu aussi d'un invité : sans lui, ses
    // ventes passeraient pour celles d'un vendeur sans compte.
    const nomDuResponsable = workspace.isOwner ? ownerName : (proprietaireBoutique?.nom ?? null);
    const namesSet = new Set<string>([...memberNames, ...legacyNames]);
    if (workspace.isOwner && ownerName) {
      namesSet.add(ownerName);
    }
    const allNames = Array.from(namesSet);

    return allNames.map((nom, i) => {
      const sellerSales = sales.filter((v) => v.vendeur === nom);
      // Net des avoirs posés sur SES tickets : la règle du chiffre
      // d'affaires (`chiffreAffairesNet`), vendeur par vendeur.
      const totalSalesMontant = chiffreAffairesNet(
        sellerSales,
        avoirsDesVentes(facturation.avoirs, sellerSales),
      );
      const sellerExpenses = expenses.filter((e) => e.vendeur === nom);
      const totalDepenses = sellerExpenses.reduce((acc, e) => acc + e.montant, 0);
      const totalEncaisse = sellerSales.reduce((acc, v) => acc + v.montantPaye, 0);
      // Ce qu'il a déjà rendu. Sans ce terme, le solde ne pouvait que
      // monter : aucune opération ne le faisait redescendre.
      const totalRemis = storeData.remises
        .filter((r) => r.vendeur === nom)
        .reduce((acc, r) => acc + r.montant, 0);
      // Une avance prise sur la caisse qu'il détient : il garde de
      // l'argent qu'il avait encaissé, donc il en détient d'autant
      // moins pour la boutique. C'est le SEUL pont entre le salaire et
      // le solde en poche, et il est explicite — une avance payée
      // depuis le coffre ne passe pas par ici.
      const totalAvancesSurCaisse = avancesPrisesSurLaCaisse(storeData.paiementsSalaire, nom);
      const member = storeMembers.find((m) => (m.full_name || m.email) === nom);
      const id =
        member?.id ?? (nom === ownerName && workspace.isOwner ? user?.id : undefined) ?? `V${i}`;
      return {
        id,
        nom,
        nature:
          nom === nomDuResponsable
            ? ("responsable" as const)
            : member
              ? ("membre" as const)
              : ("sans_compte" as const),
        role: member?.role ?? null,
        statut: "Actif" as const,
        totalVentesMontant: totalSalesMontant,
        totalVentesNombre: sellerSales.length,
        totalDepenses,
        totalRemis,
        totalAvancesSurCaisse,
        soldeNetEnPoche: totalEncaisse - totalDepenses - totalRemis - totalAvancesSurCaisse,
      };
    });
  }, [
    sales,
    facturation.avoirs,
    expenses,
    storeData.remises,
    storeData.paiementsSalaire,
    storeMembers,
    proprietaireBoutique,
    profile,
    user,
    workspace.isOwner,
  ]);

  // "Mon activité" — utilisé uniquement pour la vue restreinte d'un
  // collaborateur sans permission dashboard/capital complète (MyActivityView).
  const myStoreMember = storeMembers.find((m) => m.user_id === user?.id);
  const myName = workspace.isOwner
    ? (profile?.full_name || user?.email || "").trim()
    : myStoreMember?.full_name || myStoreMember?.email || "";
  const mySellerData = computedSellers.find((s) => s.nom === myName) ?? null;

  /**
   * Le produit que le tableau de bord veut réapprovisionner.
   *
   * Posé au clic sur une ligne de stock bas, consommé par l'écran Achats
   * qui ouvre alors son formulaire déjà rempli, puis remis à nul — sans
   * quoi le formulaire se rouvrirait à chaque retour sur l'onglet.
   */
  const [reapprovisionner, setReapprovisionner] = useState<{
    designation: string;
    prixAchat: number;
    fournisseur: string;
  } | null>(null);

  /** Enregistrer un achat : le propriétaire, ou qui en a reçu le droit. */
  const peutEnregistrerUnAchat =
    workspace.isOwner ||
    hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "achats", "create");

  /** Enregistrer une dépense : même règle, pour le bouton de l'Accueil. */
  const peutEnregistrerUneDepense =
    workspace.isOwner ||
    hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "depenses", "create");

  /** Enregistrer une vente : meme regle, pour le bouton « + Vendre ». */
  const peutEnregistrerUneVente =
    workspace.isOwner ||
    hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "ventes", "create");

  /** Cocher une tache : le proprietaire, ou qui a le droit de la modifier. */
  const peutTerminerUneTache =
    workspace.isOwner ||
    hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "taches", "edit");

  /**
   * Les demandes d'avance qui attendent une décision.
   *
   * Calculées une fois pour deux lecteurs : la cloche et le bloc « En
   * suspens » du tableau de bord posent la même question.
   */
  const avancesEnAttente = useMemo(
    () =>
      demandesEnAttente(storeData.paiementsSalaire).map((d) => ({
        id: d.id,
        employe: d.employe,
        montant: Number(d.montant),
      })),
    [storeData.paiementsSalaire],
  );

  // ── Les salaires : deux écrans derrière un seul onglet ──
  //
  // La PORTÉE décide, et c'est exactement la règle appliquée en base par
  // `peut_voir_tous_les_salaires`. Qui voit toute l'équipe reçoit
  // l'écran du responsable ; les autres reçoivent le leur. Ce n'est pas
  // une précaution — les règles de lecture ne leur remettraient de toute
  // façon que leurs propres lignes — mais l'écran du responsable leur
  // afficherait une « masse salariale » d'une seule personne, ce qui
  // n'aurait aucun sens.
  const voitTousLesSalaires =
    workspace.isOwner ||
    getModuleScope(workspace.memberPermissionsDetailed ?? {}, "salaires") === "all";
  // Fixer un salaire, approuver, verser. La base refuserait de toute
  // façon : un bouton absent est une politesse, pas une sécurité.
  const peutGererLesSalaires =
    workspace.isOwner ||
    hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "salaires", "pay");

  const hasCapitalAccess =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("capital");
  const hasDashboardPermission =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("dashboard");
  // Le Dashboard complet contient des chiffres financiers globaux
  // (trésorerie, achats, dépenses...) : il faut donc EXPLICITEMENT les
  // permissions "Dashboard" ET "Capital" toutes les deux, sinon vue
  // restreinte à l'activité personnelle. Avant ce correctif, "Dashboard"
  // seul suffisait à tout révéler même sans "Capital" — faille corrigée
  // le 21/08/2026.
  const hasDashboardAccess = hasDashboardPermission && hasCapitalAccess;

  // Le module se télécharge pendant la lecture des écritures de la boutique.
  useEffect(() => {
    if (!workspace.activeStore || estLivreur || !hasDashboardAccess || activeTab !== "dashboard")
      return;
    const module = dashboardV2
      ? import("./features/dashboard-v2/DashboardV2Page")
      : import("./components/DashboardView");
    void module.catch(() => {});
  }, [workspace.activeStore?.id, estLivreur, hasDashboardAccess, activeTab, dashboardV2]);

  const hasVentesAccess =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("ventes");
  // Si la permission "Ventes" n'est pas accordée, l'onglet reste visible
  // mais ne montre QUE les ventes réalisées par ce collaborateur lui-même
  // (jamais le tableau complet de l'entreprise) — même principe que
  // Dashboard/Capital, généralisable aux autres pages au besoin.
  const mySales = useMemo(
    () => (myName ? sales.filter((s) => s.vendeur === myName) : []),
    [sales, myName],
  );
  const visibleSales = hasVentesAccess ? sales : mySales;

  /**
   * Les commandes livrées, en lignes de vente pour les CALCULS : chiffre
   * d'affaires, marge, courbe, meilleurs produits. Datées de la livraison.
   * Règle unique : `lignesDesCommandesLivrees` (lib/commandes.ts).
   *
   * Seulement pour qui voit toutes les ventes : un collaborateur limité à
   * ses propres ventes voit son chiffre, pas celui des commandes.
   */
  const lignesCommandesLivrees = useMemo(
    () =>
      hasVentesAccess
        ? lignesDesCommandesLivrees(storeData.orders, storeData.livraisonsCommandes)
        : [],
    [hasVentesAccess, storeData.orders, storeData.livraisonsCommandes],
  );
  /** Ventes + commandes livrées : la base de tout chiffre d'affaires affiché. */
  const ventesPourChiffres = useMemo(
    () => [...visibleSales, ...lignesCommandesLivrees],
    [visibleSales, lignesCommandesLivrees],
  );
  /**
   * Les avoirs sur les ventes visibles : ils retranchent du chiffre
   * d'affaires, à leur date, partout où il s'affiche. Un vendeur limité à
   * ses ventes ne voit que les avoirs de ses tickets.
   */
  const avoirsVisibles = useMemo(
    () => avoirsDesVentes(facturation.avoirs, visibleSales),
    [facturation.avoirs, visibleSales],
  );

  // ── Clients : portée own/team/all ──
  const hasClientsModule =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("clients");
  const clientsScope = workspace.isOwner
    ? "all"
    : getModuleScope(workspace.memberPermissionsDetailed ?? {}, "clients");
  const visibleClients = useMemo(() => {
    if (!hasClientsModule) return [];
    if (clientsScope === "all") return storeData.clients;
    // "own"/"team" traités identiquement pour l'instant : filtré sur le
    // créateur du client (created_by). Une vraie notion d'équipe
    // nécessiterait un regroupement de vendeurs, hors périmètre ici.
    return storeData.clients.filter((c: any) => c.created_by === user?.id);
  }, [storeData.clients, hasClientsModule, clientsScope, user?.id]);

  // ── Commandes : portée own/team/all ──
  const hasCommandesModule =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("commandes");
  const commandesScope = workspace.isOwner
    ? "all"
    : getModuleScope(workspace.memberPermissionsDetailed ?? {}, "commandes");
  const visibleOrders = useMemo(() => {
    if (!hasCommandesModule) return [];
    if (commandesScope === "all") return storeData.orders;
    return storeData.orders.filter((o: any) => o.owner_id === user?.id);
  }, [storeData.orders, hasCommandesModule, commandesScope, user?.id]);

  // ── Produits : champs sensibles + actions (pas de portée, catalogue partagé) ──
  const produitsVisibleFields = workspace.isOwner
    ? null
    : ["nom", "prix_vente", "prix_achat", "stock_disponible", "valeur_stock", "fournisseur"].filter(
        (f) => isFieldVisible(workspace.memberPermissionsDetailed ?? {}, "produits", f),
      );
  // ── Import de données : ce que la personne a le droit de créer, et ce
  // qui existe déjà (anti-doublons, mises à jour). Les mêmes règles que
  // les boutons « Nouveau … » de chaque écran. ──
  const ciblesImport = useMemo(() => {
    const permis = (module: string) =>
      workspace.isOwner ||
      hasModuleAction(workspace.memberPermissionsDetailed ?? {}, module, "create");
    return (["produits", "clients", "fournisseurs", "achats"] as const).filter((m) => permis(m));
  }, [workspace.isOwner, workspace.memberPermissionsDetailed]);

  const existantsImport = useMemo(
    () => ({
      produits: products.map((p) => ({
        id: p.id,
        designation: p.designation,
        variante: p.variantSuffix ?? "",
        prix_achat: p.prixAchat,
        prix_vente: p.prixVenteDefaut,
        fournisseur: p.fournisseur ?? "",
        seuil_alerte: p.seuilAlerte,
        stock_actuel: p.stockActuel,
      })),
      // Tous statuts : l'index unique de la base porte sur le nom seul.
      fournisseurs: storeData.suppliers.map((x) => ({ id: x.id, nom: x.nom })),
      clients: storeData.clients.map((c) => ({
        id: c.id,
        nom: c.nom,
        prenom: c.prenom,
        email: c.email,
        telephone: c.telephone,
      })),
      achats: purchases.map((a) => ({
        date: a.date,
        designation: a.designation,
        quantite: a.quantite,
        prix_achat: a.prixAchatUnit,
      })),
    }),
    [products, storeData.suppliers, storeData.clients, purchases],
  );

  const boutonImport = (page: "produits" | "clients" | "fournisseurs" | "achats") => (
    <ImportAssistant
      storeId={workspace.activeStore?.id ?? null}
      userId={user?.id ?? null}
      ciblesAutorisees={[...ciblesImport]}
      cibleDeLaPage={page}
      existants={existantsImport}
      onTermine={() => void storeData.refresh()}
      onOuvrirModule={(onglet) => setActiveTab(onglet as ActiveTab)}
    />
  );

  const produitsActions = workspace.isOwner
    ? null
    : ["view", "create", "edit", "delete", "adjust_stock", "inventory"].filter((a) =>
        hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "produits", a),
      );

  // ── Fournisseurs : le module est neuf, seules les actions
  // comptent — il n a pas de portée par utilisateur, un fournisseur
  // appartient à la boutique entière. ──
  const fournisseursActions = workspace.isOwner
    ? null
    : ["view", "create", "edit", "delete"].filter((a) =>
        hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "fournisseurs", a),
      );

  // ── Prestataires : même logique que les fournisseurs, un
  // prestataire appartient à la boutique entière. ──
  const prestatairesActions = workspace.isOwner
    ? null
    : ["view", "create", "edit", "delete"].filter((a) =>
        hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "prestataires", a),
      );

  // ── Devis : un document qui n engage rien, donc pas de champ
  // sensible à masquer — seulement le droit d en établir. ──
  const devisActions = workspace.isOwner
    ? null
    : ["view", "create", "edit", "delete"].filter((a) =>
        hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "devis", a),
      );

  // ── Facturation : portee own/all, et les actions.
  //
  // La page ne donne acces a aucune donnee que Ventes, Devis et Achats
  // ne laissaient deja passer : elle les range en pieces. Sa portee lui
  // est propre malgre tout, pour qu un vendeur puisse suivre ses
  // propres factures sans voir celles de l equipe. ──
  const hasFacturationModule = voitLaFacturation;
  const facturationScope = workspace.isOwner
    ? "all"
    : getModuleScope(workspace.memberPermissionsDetailed ?? {}, "facturation");
  const facturationVoitTout = workspace.isOwner || facturationScope === "all";
  const facturationActions = workspace.isOwner
    ? null
    : ["view", "create", "send", "payment", "credit_note", "export"].filter((a) =>
        hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "facturation", a),
      );
  const facturationSales = useMemo(
    () => (hasFacturationModule ? ventesDeLaPortee(sales, facturationVoitTout, myName) : []),
    [sales, hasFacturationModule, facturationVoitTout, myName],
  );
  const facturationQuotes = useMemo(
    () =>
      hasFacturationModule
        ? offresDeLaPortee(storeData.quotes, facturationVoitTout, user?.id ?? null)
        : [],
    [storeData.quotes, hasFacturationModule, facturationVoitTout, user?.id],
  );

  /* Les pieces, assemblees UNE fois : le badge du menu et la page
     comptent alors exactement les memes documents. */
  const documentsFacturation = useMemo(
    () =>
      hasFacturationModule
        ? construireDocuments({
            sales: facturationSales,
            payments,
            quotes: facturationQuotes,
            quoteItems: storeData.quoteItems,
            facturesAchat: storeData.supplierInvoices,
            avoirs: facturation.avoirs,
            envois: facturation.envois,
            recus: facturation.recus,
            reglages: reglagesDocuments,
            aujourdhui: facturation.aujourdhui,
          })
        : [],
    [
      hasFacturationModule,
      facturationSales,
      payments,
      facturationQuotes,
      storeData.quoteItems,
      storeData.supplierInvoices,
      facturation.avoirs,
      facturation.envois,
      facturation.recus,
      facturation.aujourdhui,
      reglagesDocuments,
    ],
  );

  const badgesNav = useMemo(
    () => ({ facturation: compterLesRetards(documentsFacturation) }),
    [documentsFacturation],
  );

  // ── Livraisons : pas de champ sensible pour le personnel de la
  // boutique — c est le livreur qui est tenu a l ecart, et c est la
  // base qui l en tient, pas cet ecran. ──
  const livraisonsActions = workspace.isOwner
    ? null
    : ["view", "create", "edit", "delete"].filter((a) =>
        hasModuleAction(workspace.memberPermissionsDetailed ?? {}, "livraisons", a),
      );

  // ── Ventes : champs sensibles (la portée own/all est déjà gérée plus
  // haut via `visibleSales`) ──
  const ventesVisibleFields = workspace.isOwner
    ? null
    : ["montant", "paiement", "solde", "benefice", "marge"].filter((f) =>
        isFieldVisible(workspace.memberPermissionsDetailed ?? {}, "ventes", f),
      );

  // ── Achats : champs sensibles (prix négociés, identité des
  // fournisseurs). Pas de portée : le stock est commun à la boutique. ──
  const achatsVisibleFields = workspace.isOwner
    ? null
    : ["prix_fournisseurs", "fournisseur", "paiements_fournisseurs"].filter((f) =>
        isFieldVisible(workspace.memberPermissionsDetailed ?? {}, "achats", f),
      );

  // ── Dépenses : portée own/all, même principe que Ventes ──
  const hasDepensesModule =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("depenses");
  const depensesScope = workspace.isOwner
    ? "all"
    : getModuleScope(workspace.memberPermissionsDetailed ?? {}, "depenses");
  const visibleExpenses = useMemo(() => {
    if (!hasDepensesModule) return [];
    if (depensesScope === "all") return expenses;
    return myName ? expenses.filter((e) => e.vendeur === myName) : [];
  }, [expenses, hasDepensesModule, depensesScope, myName]);

  // ── Paiements à recevoir : portée own/all, dérivée des ventes/commandes
  // déjà scopées (un paiement est "à soi" s'il concerne SA vente ou SA
  // commande) ──
  const hasPaiementsModule =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("paiements");
  const paiementsScope = workspace.isOwner
    ? "all"
    : getModuleScope(workspace.memberPermissionsDetailed ?? {}, "paiements");
  /** Les paiements des ventes que cette personne voit : la caisse du bar s'en sert. */
  const paiementsDesVentesVisibles = useMemo(() => {
    const ids = new Set(visibleSales.map((s) => s.id));
    return payments.filter((p) => p.saleId !== null && ids.has(p.saleId));
  }, [payments, visibleSales]);

  const visiblePayments = useMemo(() => {
    if (!hasPaiementsModule) return [];
    if (paiementsScope === "all") return payments;
    const mySaleIds = new Set(visibleSales.map((s) => s.id));
    const myOrderIds = new Set(visibleOrders.map((o: any) => o.id));
    return payments.filter(
      (p) => (p.saleId && mySaleIds.has(p.saleId)) || (p.orderId && myOrderIds.has(p.orderId)),
    );
  }, [payments, hasPaiementsModule, paiementsScope, visibleSales, visibleOrders]);

  // ── Historique : portée own/all, filtre chaque flux sous-jacent ──
  const hasHistoriqueModule =
    workspace.isOwner ||
    workspace.memberPermissions === null ||
    workspace.memberPermissions.includes("historique");
  const historiqueScope = workspace.isOwner
    ? "all"
    : getModuleScope(workspace.memberPermissionsDetailed ?? {}, "historique");
  const historiquePurchases = useMemo(() => {
    if (!hasHistoriqueModule) return [];
    if (historiqueScope === "all") return purchases;
    // Le type Purchase (transformé) ne porte pas owner_id — on croise avec
    // les données brutes de storeData, qui elles l'ont, pour obtenir les
    // identifiants des achats appartenant à cet utilisateur.
    const myPurchaseIds = new Set(
      storeData.purchases.filter((p) => p.owner_id === user?.id).map((p) => p.id),
    );
    return purchases.filter((p) => myPurchaseIds.has(p.id));
  }, [purchases, storeData.purchases, hasHistoriqueModule, historiqueScope, user?.id]);
  const historiqueApports = useMemo(() => {
    if (!hasHistoriqueModule) return [];
    // Les apports en capital restent une donnée propriétaire uniquement,
    // même en portée "own" (un collaborateur n'apporte pas de capital).
    return historiqueScope === "all" ? apports : [];
  }, [apports, hasHistoriqueModule, historiqueScope]);

  // Voir src/lib/tresorerie.ts : la règle et ses raisons.
  const computedCapital = useMemo(
    () =>
      calculerTresorerie({
        capitalInitial: workspace.activeStore?.capital_initial || 0,
        seuilAlerte: workspace.activeStore?.seuil_alerte_tresorerie || 0,
        apports,
        ventes: sales,
        commandes: storeData.orders,
        achats: purchases,
        depenses: expenses,
        salaires: storeData.paiementsSalaire,
      }),
    [
      apports,
      sales,
      purchases,
      expenses,
      workspace.activeStore,
      storeData.orders,
      storeData.paiementsSalaire,
    ],
  );

  // Ce que possède la boutique, pour le Bilan (voir src/lib/patrimoine.ts).
  // Réservé à qui voit le Capital : l'argent en caisse en fait partie. Les
  // listes sont celles de la trésorerie, pour que la caisse s'y recoupe.
  const patrimoine = useMemo(
    () =>
      hasCapitalAccess
        ? calculerPatrimoine({
            caisse: computedCapital.tresorerieGlobaleActuelle,
            produits: products,
            ventes: sales,
            commandes: storeData.orders,
            achats: purchases,
          })
        : null,
    [hasCapitalAccess, computedCapital, products, sales, storeData.orders, purchases],
  );

  // Ce que dit la cloche. Construit ici, ou vivent les donnees : la barre
  // du haut n a plus qu a presenter. Voir src/lib/activite.ts pour le
  // detail : les notifications se deduisent des ecritures reelles, seul
  // leur etat (vu / lu) est garde en base (lib/notificationsLues.ts), et
  // leur destination est decidee par lib/routageNotifications.ts.
  const heureNotifications = useHorlogeRappels(
    memos.rappels,
    user?.id,
    workspace.activeStore?.id,
    !memos.chargement && !memos.erreur,
  );
  const notifications = useMemo(
    () =>
      construireNotifications(
        {
          products,
          sales,
          purchases,
          expenses,
          apports,
          reglements: storeData.payments,
          quotes: storeData.quotes,
          deliveries: storeData.deliveries,
          orders: storeData.orders,
          clients: storeData.clients,
          tresorerie: computedCapital.tresorerieGlobaleActuelle,
          seuilAlerteTresorerie: computedCapital.seuilAlerteTresorerie,
          permissions: workspace.memberPermissions,
          permissionsDetaillees: workspace.memberPermissionsDetailed,
          membres: storeMembers,
          moiId: user?.id ?? null,
          journal: journalActivite,
          taches: organisation.taches,
          evenements: calendrier.evenements,
          rappels: memos.rappels,
          alertesStock: notificationPrefs.stockAlerts,
          prealertes,
          // Boutique de marque : aucune échéance d'essai ni d'abonnement à annoncer.
          // Pendant la gratuité, aucune non plus ; juste après, celle du délai
          // laissé pour s'abonner (voir lib/periodeDeLancement.ts).
          boutique:
            workspace.activeStore && !workspace.activeStore.marque_id
              ? {
                  statut: workspace.activeStore.activation_status,
                  finEssai: echeanceEffective(
                    workspace.activeStore.trial_ends_at
                      ? new Date(workspace.activeStore.trial_ends_at)
                      : null,
                    workspace.gratuite,
                  ),
                  finAbonnement: echeanceEffective(
                    workspace.activeStore.abonnement_jusqu_au
                      ? new Date(workspace.activeStore.abonnement_jusqu_au)
                      : null,
                    workspace.gratuite,
                  ),
                  jeSuisProprietaire: workspace.isOwner,
                }
              : null,
          // Les règles de lecture ont déjà fait le tri : un employé ne
          // reçoit que ses propres lignes, et n'aura donc jamais sous les
          // yeux la demande d'un collègue.
          avancesEnAttente,
          // Reglable par l entreprise depuis les Parametres : la cloche
          // doit prevenir a l heure que le commercant a choisie.
          delaisRappel: delaisDeRappel(personnalisation.rappels),
          formatMontant: formatCurrency,
        },
        heureNotifications,
      ),
    [
      products,
      sales,
      purchases,
      expenses,
      apports,
      storeData.payments,
      storeData.quotes,
      storeData.deliveries,
      storeData.orders,
      storeData.clients,
      computedCapital.tresorerieGlobaleActuelle,
      computedCapital.seuilAlerteTresorerie,
      workspace.memberPermissions,
      workspace.memberPermissionsDetailed,
      storeMembers,
      user?.id,
      journalActivite,
      organisation.taches,
      calendrier.evenements,
      heureNotifications,
      memos.rappels,
      notificationPrefs.stockAlerts,
      prealertes,
      workspace.activeStore,
      workspace.isOwner,
      workspace.gratuite,
      avancesEnAttente,
      personnalisation.rappels,
    ],
  );

  const [activityToast, setActivityToast] = useState<{
    id: string;
    vendeur: string;
    type: any;
    message: string;
    timestamp: string;
  } | null>(null);

  const triggerActivityAlert = (vendeur: string, type: any, message: string) => {
    // Réglage « Activité des vendeurs » (Paramètres → Notifications).
    if (!notificationPrefs.activityAlerts) return;

    const toast = {
      id: String(Date.now()),
      vendeur,
      type,
      message,
      timestamp: new Date().toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    };
    setActivityToast(toast);
    setTimeout(
      () => setActivityToast((current) => (current?.id === toast.id ? null : current)),
      6000,
    );
  };

  // ─── CRUD handlers ───
  const handleAddProduct = async (newP: any) => {
    const res = await storeData.addProduct({
      designation: newP.designation,
      variant_suffix: "",
      display_name: newP.designation,
      prix_achat_a_completer: newP.prixAchatACompleter,
      prix_achat: newP.prixAchat,
      prix_vente_defaut: newP.prixVenteDefaut,
      fournisseur: newP.fournisseur,
      stock_initial: newP.stockInitial,
      stock_actuel: newP.stockActuel,
      seuil_alerte: newP.seuilAlerte,
    });
    if (res.error) {
      signalerErreur("Erreur lors de l'ajout du produit : " + res.error);
      return res;
    }
    triggerActivityAlert("Magasinier", "produit", `Nouveau produit créé : ${newP.designation}`);
    return res;
  };

  const handleAddPurchase = async (newPurchase: any) => {
    // RÈGLE 4/11 (Phase 1) : le choix "quel produit" (existant ou nouveau) reste
    // une décision métier côté client (correspondance floue sur désignation +
    // prix + fournisseur), mais l'écriture elle-même (création/mise à jour du
    // produit + insertion de l'achat + mouvement de stock) est désormais une
    // seule opération atomique côté base (RPC add_purchase). Si l'achat échoue,
    // aucune modification de stock ni de produit n'est appliquée.
    //
    // L'écran des achats désigne désormais le produit lui-même
    // (`productId`) : recharger à un autre prix ne crée plus de doublon.
    // La correspondance par nom, prix et fournisseur ne sert plus qu'aux
    // appels qui n'en donnent pas. Un produit créé à l'instant n'est pas
    // encore dans `products` : voir `cibleDeLAchat`.
    const { productId, produit: matchingProd } = cibleDeLAchat(newPurchase, products);

    const newDisplayName = newPurchase.designation;
    const prodDisplayName = matchingProd ? matchingProd.designation : newDisplayName;
    const totalAchat = newPurchase.conditionnement
      ? newPurchase.conditionnement.nombre * newPurchase.conditionnement.prix
      : newPurchase.quantite * newPurchase.prixAchatUnit;

    const res = await storeData.addPurchase({
      date: newPurchase.date,
      product_id: productId,
      new_product: productId
        ? null
        : {
            designation: newPurchase.designation,
            variant_suffix: "",
            display_name: newDisplayName,
            prix_vente_defaut: Math.round(newPurchase.prixAchatUnit * 1.3),
            seuil_alerte: 5,
          },
      quantite: newPurchase.quantite,
      prix_achat_unit: newPurchase.prixAchatUnit,
      fournisseur: newPurchase.fournisseur,
      supplier_id: newPurchase.supplier_id ?? null,
      montant_paye: newPurchase.montantPaye ?? null,
      date_echeance: newPurchase.dateEcheance ?? null,
      conditionnement: newPurchase.conditionnement ?? null,
    });

    if (res.error) {
      signalerErreur("Erreur lors de l'ajout de l'achat : " + res.error);
    } else {
      triggerActivityAlert(
        "Acheteur",
        "achat",
        `Nouvel achat : ${prodDisplayName} (Total: ${formatCurrency(totalAchat)})`,
      );
    }
    return res;
  };

  const handleUpdateOrder = async (
    orderId: string,
    data: { statut_commande?: OrderStatus; [key: string]: any },
  ) => {
    // PHASE 1 : toute la logique de stock (revalidation, transformation de la
    // réservation en sortie réelle à la livraison, restitution en cas
    // d'annulation après livraison, idempotence anti-double-clic) est
    // désormais gérée atomiquement côté base par la fonction set_order_status
    // (verrouillage FOR UPDATE + no-op si le statut est déjà celui demandé).
    // React ne fait plus aucun calcul de stock ici.
    if (!data.statut_commande) return { error: "Statut manquant" };
    const res = await storeData.updateOrder(orderId, { statut_commande: data.statut_commande });
    if (res.error) {
      signalerErreur("Erreur lors de la mise à jour de la commande : " + res.error);
    }
    return res;
  };

  /**
   * Un panier : plusieurs produits vendus d'un coup. La base écrit une
   * ligne par produit, reliées par un ticket, dans une seule
   * transaction — si une ligne échoue, aucune n'est écrite.
   */
  const handleAddSaleTicket = async (panier: {
    tentative?: string;
    date: string;
    vendeur: string;
    clientCredit?: string | null;
    clientId?: string | null;
    montantPaye: number;
    /** Especes, sauf mention contraire : c est la caisse du comptoir. */
    methode?: string | null;
    lignes: {
      /** Vide pour une prestation : ni stock ni catalogue en jeu. */
      productId: string;
      quantite: number;
      prixVenteUnit: number;
      /** Le libelle d une prestation. Ignore quand la ligne a un produit. */
      designation?: string;
      /** Vendue au carton : `quantite` est alors deja en unites de base. */
      conditionnementId?: string;
      nombre?: number;
      prixConditionnement?: number;
    }[];
  }) => {
    const res = await storeData.addSaleTicket({
      tentative: panier.tentative,
      date: panier.date,
      vendeur: panier.vendeur,
      client_credit: panier.clientCredit || null,
      client_id: panier.clientId || null,
      montant_paye_total: panier.montantPaye,
      methode: panier.methode ?? "especes",
      lignes: panier.lignes.map((l) => ({
        product_id: l.productId,
        quantite: l.quantite,
        prix_vente_unit: l.prixVenteUnit,
        designation: l.designation,
        // Au carton : la base relit le facteur et prend le total exact.
        ...(l.conditionnementId
          ? {
              conditionnement_id: l.conditionnementId,
              nombre: l.nombre,
              prix_conditionnement: l.prixConditionnement,
            }
          : {}),
      })),
    });

    if (res.error || res.ventes.length === 0) {
      storeData.refresh();
      return res;
    }

    const articles = res.ventes.reduce((n, v) => n + v.quantite, 0);
    triggerActivityAlert(
      panier.vendeur,
      "vente",
      `Vente de ${res.ventes.length} produit(s), ${articles} article(s)`,
    );
    return res;
  };

  /**
   * Reprendre un devis dans le panier.
   *
   * Une ligne libre — une prestation qui n'est pas au catalogue — n'a
   * pas de produit à décrémenter : elle ne peut pas devenir une ligne
   * de vente. On reprend donc les lignes du catalogue et on dit
   * lesquelles restent à saisir, plutôt que de les faire disparaître
   * en silence.
   */
  const handleTransformerEnVente = (
    devis: { id: string; client_nom: string; client_id: string | null; numero: string | null },
    lignes: {
      product_id: string | null;
      designation: string;
      quantite: number;
      prix_unitaire: number;
    }[],
  ) => {
    const reprises = lignes.filter(
      (l) => l.product_id && products.some((p) => p.id === l.product_id),
    );
    const laissees = lignes.filter((l) => !reprises.includes(l));

    if (reprises.length === 0) {
      signalerAvertissement(
        `Le devis ${devis.numero ?? ""} ne contient aucun produit du catalogue : ` +
          `il n'y a rien à décrémenter du stock. Enregistrez la vente à la main.`,
      );
      return;
    }

    if (laissees.length > 0) {
      signalerAvertissement(
        `${laissees.length} ligne(s) du devis ne sont pas au catalogue et ne peuvent ` +
          `pas entrer dans le panier : ${laissees.map((l) => l.designation).join(", ")}.`,
      );
    }

    setPanierDepuisDevis({
      lignes: reprises.map((l) => ({
        productId: l.product_id as string,
        quantite: l.quantite,
        prixVenteUnit: l.prix_unitaire,
      })),
      clientNom: devis.client_nom,
      clientId: devis.client_id,
      origine: devis.id,
    });
    setActiveTab("ventes");
  };

  /**
   * La vente est enregistrée : le devis dont elle vient devient
   * accepté, et garde le ticket qui en est sorti.
   */
  const handleVenteEnregistree = async (ticketId: string | null, origine: string | null) => {
    if (!origine) return;
    const res = await storeData.setQuoteStatus(origine, "accepte", ticketId);
    if (res.error) {
      signalerErreur(
        "La vente est enregistrée, mais le devis n'a pas pu être marqué accepté : " + res.error,
      );
    }
  };

  const handleEditSale = async (updatedSale: Sale, original: Sale): Promise<{ error: string | null }> => {
    const avant = sales.find((v) => v.id === updatedSale.id);
    if (!avant || avant.prixVenteUnit !== original.prixVenteUnit || avant.quantite !== original.quantite ||
        avant.clientId !== original.clientId || avant.clientCredit !== original.clientCredit) {
      return { error: "Cette vente a changé. Fermez la fenêtre et rouvrez la vente." };
    }
    if (avant.prixVenteUnit !== updatedSale.prixVenteUnit) {
      return storeData.modifierVente({
        p_sale_id: updatedSale.id,
        p_new_quantite: updatedSale.quantite,
        p_prix: updatedSale.prixVenteUnit,
        p_ancien_prix: avant.prixVenteUnit,
        p_ancienne_quantite: avant.quantite,
        p_client_credit: updatedSale.clientCredit || null,
        p_client_id: updatedSale.clientId || null,
      });
    }
    const res = await storeData.updateSale(updatedSale.id, {
      quantite: updatedSale.quantite,
      total_vente: updatedSale.totalVente,
      client_credit: updatedSale.clientCredit || null,
      client_id: updatedSale.clientId || null,
    });
    return { error: res.error };
  };

  const handleDeleteSale = async (saleId: string) => {
    // PHASE 1 : la restitution du stock est appliquée atomiquement côté base
    // par la RPC delete_sale (verrouillage FOR UPDATE sur le produit).
    const res = await storeData.deleteSale(saleId);
    if (res.error) {
      signalerErreur("Erreur lors de la suppression de la vente : " + res.error);
    }
  };

  const handleAddExpense = async (newExp: any) => {
    const res = await storeData.addExpense({
      date: newExp.date,
      vendeur: newExp.vendeur,
      // Le poste, le prestataire et le justificatif étaient envoyés par
      // le formulaire et perdus ici, sans erreur et sans trace.
      membre_id: newExp.membre_id ?? null,
      personne_id: newExp.personne_id ?? null,
      category_id: newExp.category_id ?? null,
      provider_id: newExp.provider_id ?? null,
      justificatif: newExp.justificatif ?? null,
      type: newExp.type,
      montant: newExp.montant,
      note: newExp.note,
      impact_tresorerie_globale: -newExp.montant,
    });
    // L'erreur est rendue au formulaire, qui reste ouvert avec sa saisie.
    if (res.error) return { error: res.error };
    triggerActivityAlert(newExp.vendeur, "depense", `Dépense : ${formatCurrency(newExp.montant)}`);
    return { error: null };
  };

  const handleEditExpense = async (updatedExpense: Expense) => {
    // Tout ce que la modale peut changer est ecrit. Elle n'enregistrait
    // que le montant et la note : la date, le poste et « Effectue par »
    // etaient saisis puis perdus, sans message.
    await storeData.updateExpense(updatedExpense.id, {
      date: updatedExpense.date,
      vendeur: updatedExpense.vendeur,
      type: updatedExpense.type,
      montant: updatedExpense.montant,
      note: updatedExpense.note,
      category_id: updatedExpense.categoryId ?? null,
      provider_id: updatedExpense.providerId ?? null,
      membre_id: updatedExpense.membreId ?? null,
      personne_id: updatedExpense.personneId ?? null,
      // La tresorerie suit le montant : sans cette ligne, corriger une
      // depense de 50 000 a 5 000 laissait la caisse amputee de 50 000.
      impact_tresorerie_globale: -updatedExpense.montant,
    });
  };

  const handleDeleteExpense = async (expenseId: string) => {
    await storeData.deleteExpense(expenseId);
    // Supprimer un remboursement remet sa note de frais « validée ».
    if (notesDeFrais.notes.some((n) => n.depense_id === expenseId)) notesDeFrais.recharger();
  };

  /** L'erreur est rendue au formulaire, qui reste ouvert avec sa saisie. */
  const handleAddApport = async (newApport: any): Promise<{ error: string | null }> => {
    try {
      const res = await storeData.addApport({
        date: newApport.date,
        montant: newApport.montant,
        source: newApport.source,
        note: newApport.note || null,
      });
      if (res.error) console.error("Erreur ajout apport:", res.error);
      return { error: res.error ?? null };
    } catch (e: any) {
      console.error("Exception ajout apport:", e);
      return { error: "Erreur inattendue : " + (e?.message ?? e) };
    }
  };

  const handleDeleteApport = async (id: string) => {
    await storeData.deleteApport(id);
  };

  const handleUpdateCapitalInitial = async (amount: number) => {
    if (!workspace.activeStore) {
      signalerErreur("Impossible de mettre à jour le capital initial : aucune boutique active.");
      return;
    }
    try {
      const res = await workspace.updateStore(workspace.activeStore.id, {
        capital_initial: amount,
      } as any);
      if (res.error) {
        console.error("Erreur mise à jour capital_initial:", res.error);
        signalerErreur("Erreur lors de la mise à jour du capital initial : " + res.error);
      }
    } catch (e: any) {
      console.error("Exception mise à jour capital_initial:", e);
      signalerErreur(
        "Erreur inattendue lors de la mise à jour du capital initial : " + (e?.message ?? e),
      );
    }
  };

  const handleUpdateSeuil = async (seuil: number) => {
    if (!workspace.activeStore) {
      signalerErreur("Impossible de mettre à jour le seuil d'alerte : aucune boutique active.");
      return;
    }
    try {
      const res = await workspace.updateStore(workspace.activeStore.id, {
        seuil_alerte_tresorerie: seuil,
      } as any);
      if (res.error) {
        console.error("Erreur mise à jour seuil_alerte_tresorerie:", res.error);
        signalerErreur("Erreur lors de la mise à jour du seuil d'alerte : " + res.error);
      }
    } catch (e: any) {
      console.error("Exception mise à jour seuil_alerte_tresorerie:", e);
      signalerErreur(
        "Erreur inattendue lors de la mise à jour du seuil d'alerte : " + (e?.message ?? e),
      );
    }
  };

  const handleDownloadExcel = () => {
    // La bibliothèque des tableurs (400 ko) n'est chargée qu'au clic.
    void import("./utils/exportExcel")
      .then(({ downloadExcelWorkbook }) =>
        downloadExcelWorkbook(
          computedCapital,
          products,
          purchases,
          sales,
          computedSellers,
          expenses,
          marque.nom,
        ),
      )
      .catch((error) => signalerErreur(error.message));
  };

  // ─── Suppression réelle d'un collaborateur (store_members) ───
  /*
   * « Supprimer » un vendeur, c'est retirer un MEMBRE de l'équipe : il perd
   * l'accès à la boutique, ses ventes restent. Les autres noms de la liste
   * (le propriétaire, ou un nom qui ne vit que dans l'historique des
   * ventes) n'ont rien à retirer : le clic ne faisait rien, sans le dire.
   */
  const handleDeleteSeller = async (sellerId: string) => {
    const membre = storeMembers.find((m) => m.id === sellerId);
    if (!membre) {
      signalerAvertissement(
        sellerId === user?.id
          ? "Le propriétaire ne peut pas être retiré de sa propre boutique."
          : "Ce nom vient de l'historique des ventes et n'est pas un membre de l'équipe : il n'y a rien à retirer. Ses ventes restent enregistrées.",
      );
      return;
    }
    const res = await removeStoreMember(sellerId);
    if (res.error) signalerErreur("Erreur lors du retrait du membre : " + res.error);
  };

  if (workspace.loading) {
    return <AppLoader etape="Ouverture de votre boutique…" />;
  }

  // Nouveau compte sans boutique (ancien blocage par paiement supprimé) :
  // propose de créer sa boutique ou de rejoindre via invitation, plutôt
  // que d'afficher un tableau de bord vide et confus.
  if (!workspace.activeStore) {
    return <CreateStoreOnboarding />;
  }

  /*
   * Le livreur a un autre écran, pas l'application avec des onglets en
   * moins. Le retour se fait ici, AVANT l'en-tête et la barre latérale :
   * il n'y a donc rien à masquer, puisque rien n'est monté.
   */
  if (estLivreur) {
    return (
      <LimiteChargement>
        <Suspense fallback={<AppLoader etape="Vos courses…" />}>
          <EspaceLivreur
            storeId={workspace.activeStore.id}
            storeName={workspace.activeStore.name}
            userId={user?.id ?? ""}
            nom={profile?.full_name || user?.email || "Livreur"}
            onSignOut={signOut}
          />
        </Suspense>
      </LimiteChargement>
    );
  }

  /*
   * BOUTIQUE VERROUILLÉE : essai expiré, mois échu, ou verrou explicite.
   *
   * Ce n'est que l'expérience utilisateur — la vraie barrière est posée
   * côté Supabase par les RLS (`can_modify_in_store`,
   * `store_allows_write`) : même en contournant cet écran, aucune
   * écriture n'est possible tant que la boutique n'est pas activée en
   * base.
   *
   * LE BLOCAGE NE REMPLACE PLUS L'APPLICATION, SEULEMENT LA VUE. Il
   * retournait ici même, avant l'en-tête et la barre latérale : une
   * boutique expirée fermait alors l'accès aux AUTRES boutiques du
   * compte, qui étaient en règle, et aux réglages du compte. On ne
   * pouvait plus qu'entrer un code.
   *
   * Le calcul lui-même a déménagé dans src/lib/verrouillage.ts : la
   * liste des boutiques que propose l'écran de blocage doit appliquer
   * exactement la même règle, et deux copies finissent par diverger.
   */
  const boutiqueActive = workspace.activeStore;
  const boutiqueVerrouillee = boutiqueEstVerrouillee(boutiqueActive, workspace.gratuite);

  /*
   * L'onglet RÉELLEMENT affiché.
   *
   * Verrouillé, il vaut « verrouille » et aucune vue de données ne
   * s'affiche : les conditions plus bas tombent d'elles-mêmes. Les
   * Paramètres font exception et restent joignables — c'est là que
   * vivent le profil, le changement d'e-mail et le support, qui n'ont
   * rien à voir avec les données de la boutique expirée.
   */
  const vue = vueAffichee(activeTab, boutiqueVerrouillee);
  // Drapeau leve, les quatre ecrans du groupe « Organisation » n en font
  // plus qu un, a onglets. Baisse, rien ne change.
  const ongletOrganisation = organisationV2 ? ongletDeLaVue(vue) : null;

  /* Les autres boutiques du compte, avec leur état, pour que l'écran
     de blocage ne soit jamais une impasse. */
  const autresBoutiques = workspace.accessibleStores
    .filter((b) => b.id !== boutiqueActive.id)
    .map((b) => ({
      id: b.id,
      nom: b.name,
      verrouillee: boutiqueEstVerrouillee(b, workspace.gratuite),
    }));

  const reessayer = () => void storeData.refresh();
  if (!storeData.donneesPrincipalesPretes) {
    // Même chargement qu'avant pour les données financières ; ne jamais
    // rendre des totaux incomplets ou ceux de la précédente boutique.
    return storeData.error ? (
      <AttendreLesDonnees reessayer={reessayer} />
    ) : (
      <AppLoader etape="Chargement de vos données…" />
    );
  }

  // Les trois lectures de détail ne bloquent pas l'accueil. On attend
  // avant de monter un éditeur qui a besoin de la liste complète.
  const lectureDeLaVue =
    vue === "prestataires"
      ? storeData.lecturesSecondaires.providerServices
      : vue === "factures_achat" || vue === "facturation"
        ? storeData.lecturesSecondaires.supplierInvoiceItems
        : vue === "salaires"
          ? storeData.lecturesSecondaires.salaires
          : null;

  return (
    /* Le vocabulaire de la boutique enveloppe toute l'application : la
       navigation le lit pour nommer ses onglets, et l'en-tête de page —
       six niveaux plus bas — pour nommer son titre. Le faire descendre
       en propriétés aurait obligé chaque composant traversé à
       transporter une donnée qui ne le concerne pas. */
    <contextePersonnalisation.Provider value={personnalisationAffichee}>
      <FournisseurDevises value={valeurDevises}>
        <ContexteReglagesDocuments.Provider value={reglagesModifiables}>
          {/* Le décalage à gauche libère la place de la sidebar fixe (voir
          src/components/Sidebar.tsx : 268 px ouverte, 4.5rem repliée). Il
          est posé ici plutôt que sur .app-container, dont il écraserait
          la gouttière interne, et il s'applique du coup à la barre du
          haut comme au contenu. */}
          <div
            className={`min-h-screen flex flex-col font-sans bg-background text-foreground selection:bg-emerald-500 selection:text-slate-950 transition-[padding] duration-200 ${
              vue === "settings" ? "app-settings-open" : sidebarCollapsed ? "lg:pl-18" : "lg:pl-[268px]"
            }`}
          >
            <Header
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              onViserLigne={viserLigne}
              settings={storeSettings}
              tresorerie={computedCapital.tresorerieGlobaleActuelle}
              seuilAlerte={computedCapital.seuilAlerteTresorerie}
              onOuvrirIdentiteBoutique={ouvrirIdentiteBoutique}
              onOuvrirMonCompte={ouvrirMonCompte}
              surPhoto={
                vue === "dashboard" && hasDashboardAccess && dashboardV2 && !accueilDeNature
              }
              notifications={notifications}
              onActionNotification={actionNotification}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={toggleSidebar}
              sansBarreLaterale={vue === "settings"}
              badgesNav={badgesNav}
            />

            <main
              className={`app-container flex-1 py-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:py-6 lg:pb-6${
                vue === "dashboard" && hasDashboardAccess && dashboardV2 && !accueilDeNature
                  ? " app-container--pleine"
                  : ""
              }`}
            >
              {/* La rangee des ecrans du meme univers. Rendue ici, en un
              seul endroit, plutot que dans chacune des quinze vues :
              elle s applique du meme coup aux ecrans de repli affiches
              quand une permission manque. Elle ne parait que la ou elle
              a quelque chose a relier. */}
              {vue !== VUE_VERROUILLEE && !ongletOrganisation && (
                <SousNavigation
                  actif={activeTab}
                  items={universDe(
                    activeTab,
                    workspace.memberPermissions,
                    personnalisationAffichee,
                  )}
                  onChoisir={setActiveTab}
                  enBas={visibleBottomTabs(
                    workspace.memberPermissions,
                    personnalisationAffichee,
                  ).map((t) => t.id)}
                />
              )}

              {/* La cle remet la limite a neuf a chaque changement d onglet.
              Sans elle, un ecran qui a echoue laisse son message en place
              meme apres avoir choisi un autre onglet, et l utilisateur
              croit toute l application en panne. */}
              {/* La cle sur ce conteneur le remonte a chaque changement
              d onglet : c est ce remontage qui rejoue l animation
              d entree de la vue. Quatre pixels, deux dixiemes de
              seconde — la reponse au doigt qui vient de choisir, pas un
              effet d apparition. */}
              <div key={ongletOrganisation ? "organisation-v2" : vue} className="app-vue">
                <LimiteChargement>
                  <Suspense fallback={<EcranQuiArrive />}>
                    {lectureDeLaVue?.statut === "chargement" ? (
                      <EcranQuiArrive />
                    ) : lectureDeLaVue?.statut === "erreur" ? (
                      <AttendreLesDonnees reessayer={reessayer} />
                    ) : (
                      <>
                        {vue === VUE_VERROUILLEE && (
                          <StoreLockedScreen
                            storeName={boutiqueActive.name}
                            storeId={boutiqueActive.id}
                            onActivated={workspace.refreshStores}
                            autresBoutiques={autresBoutiques}
                            onChangerDeBoutique={workspace.switchStore}
                            onOuvrirLeCompte={() => setActiveTab("settings")}
                          />
                        )}

                        {vue === "dashboard" && estPharmacie && workspace.activeStore && (
                          <OfficineView
                            storeId={workspace.activeStore.id}
                            storeName={workspace.activeStore.name.trim()}
                            products={products}
                            sales={visibleSales}
                            pharma={pharma}
                            aujourdhui={dateDuJour()}
                            onAller={(tab, cible) => {
                              setCibleOfficine(cible);
                              setActiveTab(tab);
                            }}
                          />
                        )}
                        {vue === "dashboard" && estBar && workspace.activeStore && (
                          <CeSoirView
                            storeId={workspace.activeStore.id}
                            storeName={workspace.activeStore.name.trim()}
                            products={products}
                            sales={visibleSales}
                            onAller={setActiveTab}
                          />
                        )}
                        {vue === "dashboard" &&
                          !accueilDeNature &&
                          (hasDashboardAccess ? (
                            dashboardV2 ? (
                              // Les collections `visible*` sont celles que recoivent
                              // deja les pages Ventes, Depenses et Clients : elles ne
                              // contiennent que ce que cette personne a le droit de
                              // lire, selon la portee de chaque module. Le tableau de
                              // bord v2 s en sert plutot que des listes completes,
                              // pour qu un collaborateur en portee « mes donnees » y
                              // lise ses chiffres a lui. La tresorerie et les soldes
                              // vendeurs restent globaux : ce sont des soldes de
                              // boutique, et leurs cartes ont leurs propres droits.
                              <DashboardV2Page
                                onDetailTresorerie={voirReleve}
                                storeId={workspace.activeStore?.id ?? null}
                                capital={computedCapital}
                                products={products}
                                sales={visibleSales}
                                commandesLivrees={lignesCommandesLivrees}
                                facturesRemisesEnStock={storeData.facturesRemisesEnStock}
                                lignesAvoir={facturation.lignesAvoir}
                                avoirs={avoirsVisibles}
                                purchases={purchases}
                                expenses={visibleExpenses}
                                payments={visiblePayments}
                                sellers={computedSellers}
                                orders={visibleOrders}
                                clients={visibleClients}
                                quotes={storeData.quotes}
                                deliveries={storeData.deliveries}
                                taches={organisation.taches}
                                productImages={storeData.productImages}
                                evenements={calendrier.evenements}
                                rappels={memos.rappels}
                                nomBoutique={workspace.activeStore?.name || marque.nom}
                                supplierPayments={storeData.supplierPayments}
                                suppliers={storeData.suppliers}
                                providers={storeData.providers}
                                sombre={theme === "dark"}
                                onTerminerTache={
                                  peutTerminerUneTache
                                    ? (id) => organisation.changerStatut(id, "termine")
                                    : undefined
                                }
                                onRafraichir={storeData.refresh}
                                onTelechargerLaListe={() => setBonDeCommandeOuvert(true)}
                                reglagesAlertes={alertesStock.reglages}
                                onNavigateTab={(onglet) => setActiveTab(onglet as ActiveTab)}
                                peutVendre={peutEnregistrerUneVente}
                                peutAcheter={peutEnregistrerUnAchat}
                                peutDepenser={peutEnregistrerUneDepense}
                                membres={storeMembers}
                              />
                            ) : (
                              <DashboardView
                                capital={computedCapital}
                                products={products}
                                sales={sales}
                                commandesLivrees={lignesCommandesLivrees}
                                purchases={purchases}
                                expenses={expenses}
                                sellers={computedSellers}
                                orders={storeData.orders}
                                clients={storeData.clients}
                                quotes={storeData.quotes}
                                deliveries={storeData.deliveries}
                                productImages={storeData.productImages}
                                categories={storeData.categories}
                                taches={organisation.taches}
                                // Les règles de lecture ont déjà fait le tri : un
                                // collaborateur ne reçoit que ses propres lignes,
                                // et ne verra donc jamais la demande d'un collègue
                                // apparaître dans « En suspens ».
                                avancesEnAttente={avancesEnAttente}
                                locale={locale}
                                onNavigateTab={setActiveTab}
                                // Absent quand la personne n'a pas le droit
                                // d'enregistrer un achat : la ligne de stock
                                // redevient alors une simple information.
                                onReapprovisionner={
                                  peutEnregistrerUnAchat
                                    ? (p) => {
                                        setReapprovisionner({
                                          designation: p.designation,
                                          prixAchat: p.prixAchat,
                                          fournisseur: p.fournisseur,
                                        });
                                        setActiveTab("achats");
                                      }
                                    : undefined
                                }
                                showPrixAchat={
                                  produitsVisibleFields === null ||
                                  produitsVisibleFields.includes("prix_achat")
                                }
                              />
                            )
                          ) : (
                            <MyActivityView
                              variant="dashboard"
                              storeName={workspace.activeStore?.name || "cette boutique"}
                              mySellerData={mySellerData}
                            />
                          ))}
                        {vue === "capital" &&
                          (hasCapitalAccess ? (
                            <CapitalView
                              onDetailTresorerie={voirReleve}
                              capital={computedCapital}
                              apports={apports}
                              locale={locale}
                              onUpdateCapitalInitial={handleUpdateCapitalInitial}
                              onUpdateSeuil={handleUpdateSeuil}
                              onAddApport={handleAddApport}
                              onDeleteApport={handleDeleteApport}
                              onDownloadExcel={handleDownloadExcel}
                            />
                          ) : (
                            <MyActivityView
                              variant="capital"
                              storeName={workspace.activeStore?.name || "cette boutique"}
                              mySellerData={mySellerData}
                            />
                          ))}
                        {vue === "produits" && estPharmacie && (
                          <MedicamentsView
                            products={products}
                            categories={storeData.categories}
                            pharma={pharma}
                            aujourdhui={dateDuJour()}
                            peutModifier={workspace.isOwner}
                            onStockModifie={() => storeData.refresh()}
                            onCreer={async (v) => {
                              const r = await storeData.addProduct({
                                designation: v.nom,
                                variant_suffix: "",
                                display_name: nomAffiche(v.nom, v.dosage),
                                prix_achat: v.prixAchat,
                                prix_vente_defaut: v.prixVente,
                                stock_initial: 0,
                                seuil_alerte: v.seuil,
                              });
                              if (!r.error && r.id && (v.categorieId || v.codeBarres.trim())) {
                                await storeData.updateProductDetails(r.id, {
                                  category_id: v.categorieId,
                                  code_barres: v.codeBarres.trim() || null,
                                });
                              }
                              return r;
                            }}
                            onModifier={async (p, v) => {
                              const r = await storeData.updateProduct(p.id, {
                                designation: v.nom,
                                prixAchat: v.prixAchat,
                                prixVenteDefaut: v.prixVente,
                                fournisseur: p.fournisseur,
                                seuilAlerte: v.seuil,
                              });
                              if (r.error) return r;
                              return storeData.updateProductDetails(p.id, {
                                category_id: v.categorieId,
                                code_barres: v.codeBarres.trim() || null,
                              });
                            }}
                          />
                        )}
                        {vue === "produits" && estBar && (
                          <CarteView
                            products={products}
                            categories={storeData.categories}
                            productImages={storeData.productImages}
                            peutModifier={workspace.isOwner}
                            onCreerProduit={async (v) => {
                              const r = await storeData.addProduct({
                                designation: v.nom,
                                variant_suffix: "",
                                display_name: v.nom,
                                prix_achat: v.prixAchat,
                                prix_vente_defaut: v.prixVente,
                                stock_initial: v.stock,
                                seuil_alerte: v.seuil,
                              });
                              if (!r.error && r.id && v.categorieId) {
                                await storeData.updateProductDetails(r.id, {
                                  category_id: v.categorieId,
                                });
                              }
                              return { error: r.error };
                            }}
                            onModifierProduit={async (p, v) => {
                              const r = await storeData.updateProduct(p.id, {
                                designation: v.nom,
                                prixAchat: v.prixAchat,
                                prixVenteDefaut: v.prixVente,
                                fournisseur: p.fournisseur,
                                seuilAlerte: v.seuil,
                              });
                              if (r.error) return r;
                              if ((p.categoryId ?? null) !== v.categorieId) {
                                return storeData.updateProductDetails(p.id, {
                                  category_id: v.categorieId,
                                });
                              }
                              return r;
                            }}
                            onRecevoir={async (p, quantite, prixAchat) => {
                              const r = await storeData.addPurchase({
                                date: dateDuJour(),
                                product_id: p.id,
                                quantite,
                                prix_achat_unit: prixAchat,
                                fournisseur: p.fournisseur ?? "",
                              });
                              return { error: r.error ?? null };
                            }}
                            onCorriger={(p, delta, motif) =>
                              storeData.ajusterStock(p.id, delta, motif)
                            }
                            onAdapterRubriques={async () => {
                              if (!workspace.activeStore || !user) return { error: "Non autorisé" };
                              const r = await adapterRubriquesAuBar(
                                workspace.activeStore.id,
                                user.id,
                              );
                              storeData.refresh();
                              return r;
                            }}
                          />
                        )}
                        {vue === "produits" && !accueilDeNature && (
                          <ProduitsView
                            importer={boutonImport("produits")}
                            reglagesAlertes={alertesStock.reglages}
                            // Le stock se corrige par un mouvement d'ajustement,
                            // jamais par une écriture directe sur la colonne :
                            // le chiffre et son journal doivent bouger ensemble.
                            onAjusterStock={
                              workspace.isOwner ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "produits",
                                "adjust_stock",
                              )
                                ? storeData.ajusterStock
                                : undefined
                            }
                            products={products}
                            locale={locale}
                            onAddProduct={handleAddProduct}
                            onEditProduct={storeData.updateProduct}
                            onDeleteProducts={storeData.deleteProducts}
                            categories={storeData.categories}
                            fournisseurs={storeData.suppliers}
                            onAddFournisseur={
                              peutCompleterLesListes ? creerFournisseurRapide : undefined
                            }
                            onUpdateFournisseur={completerFournisseur}
                            onCreerCategorie={
                              peutCompleterLesListes ? creerCategorieProduit : undefined
                            }
                            prixAuto={prixAuto}
                            productImages={storeData.productImages}
                            storeId={workspace.activeStore?.id ?? null}
                            onEditProductDetails={storeData.updateProductDetails}
                            onAddProductImage={storeData.addProductImage}
                            onDeleteProductImage={storeData.deleteProductImage}
                            visibleFields={produitsVisibleFields}
                            allowedActions={produitsActions}
                            produitsARecommander={produitsARecommander}
                            settings={storeSettings}
                          />
                        )}
                        {vue === "inventaire" && workspace.activeStore && (
                          <InventaireView
                            storeId={workspace.activeStore.id}
                            products={products}
                            categories={storeData.categories}
                            peutValider={workspace.isOwner}
                            onValide={() => storeData.refresh()}
                            {...(estPharmacie
                              ? {
                                  titre: "Inventaire",
                                  habit: "officine" as const,
                                  sousTitre:
                                    "Comptez les boîtes en rayon : le logiciel montre les écarts avec le stock.",
                                }
                              : {})}
                          />
                        )}
                        {vue === "peremptions" && estPharmacie && (
                          <PeremptionsView
                            cibleInitiale={cibleOfficine}
                            products={products}
                            sales={visibleSales}
                            pharma={pharma}
                            aujourdhui={dateDuJour()}
                            peutRetirer={workspace.isOwner}
                            onStockModifie={() => storeData.refresh()}
                          />
                        )}
                        {vue === "ordonnancier" && estPharmacie && workspace.activeStore && (
                          <OrdonnancierView
                            storeId={workspace.activeStore.id}
                            storeName={workspace.activeStore.name.trim()}
                            sales={visibleSales}
                            clients={storeData.clients}
                            aujourdhui={dateDuJour()}
                          />
                        )}
                        {vue === "organismes" && estPharmacie && workspace.activeStore && (
                          <OrganismesView
                            storeName={workspace.activeStore.name.trim()}
                            clients={storeData.clients}
                            sales={visibleSales}
                            pharma={pharma}
                            estProprietaire={workspace.isOwner}
                            onAddClient={storeData.addClient}
                            onAddPaymentToSale={storeData.addPaymentToSale}
                          />
                        )}
                        {vue === "consigne" && workspace.activeStore && (
                          <ConsigneView
                            storeId={workspace.activeStore.id}
                            estProprietaire={workspace.isOwner}
                          />
                        )}
                        {vue === "achats" && estPharmacie && (
                          <ReceptionsView
                            ouvrirCommande={cibleOfficine?.commande}
                            storeName={workspace.activeStore?.name.trim()}
                            products={products}
                            purchases={purchases}
                            fournisseurs={storeData.suppliers}
                            pharma={pharma}
                            aujourdhui={dateDuJour()}
                            peutRecevoir={peutEnregistrerUnAchat}
                            onRecue={() => storeData.refresh()}
                          />
                        )}
                        {vue === "achats" && estBar && (
                          <EntreesView
                            products={products}
                            categories={storeData.categories}
                            purchases={purchases}
                            fournisseurs={storeData.suppliers}
                            peutRecevoir={peutEnregistrerUnAchat}
                            onRecevoir={async (r) => {
                              // Une ligne par article ; ce qui est payé couvre les
                              // premières lignes, le reste devient une dette.
                              let reste = r.paye;
                              for (const [i, l] of r.lignes.entries()) {
                                const total = l.quantite * l.prixAchat;
                                const part = Math.min(reste, total);
                                reste -= part;
                                const res = await storeData.addPurchase({
                                  date: r.date,
                                  product_id: l.produit.id,
                                  quantite: l.quantite,
                                  prix_achat_unit: l.prixAchat,
                                  fournisseur: r.fournisseur,
                                  supplier_id: r.fournisseurId,
                                  montant_paye: part,
                                });
                                if (res.error) {
                                  return {
                                    error:
                                      i === 0
                                        ? res.error
                                        : `${res.error} (${i} article(s) déjà ajouté(s) au stock).`,
                                  };
                                }
                              }
                              return { error: null };
                            }}
                          />
                        )}
                        {vue === "achats" && !accueilDeNature && (
                          <AchatsView
                            importer={peutEnregistrerUnAchat ? boutonImport("achats") : undefined}
                            onAddFournisseur={
                              peutCompleterLesListes ? creerFournisseurRapide : undefined
                            }
                            onUpdateFournisseur={completerFournisseur}
                            onCreerCategorie={
                              peutCompleterLesListes ? creerCategorieProduit : undefined
                            }
                            prixAuto={prixAuto}
                            onReporterPrixAchat={storeData.updateProduct}
                            purchases={purchases}
                            products={products}
                            locale={locale}
                            settings={storeSettings}
                            categories={storeData.categories}
                            fournisseurs={storeData.suppliers}
                            storeId={workspace.activeStore?.id ?? null}
                            onEditProductDetails={storeData.updateProductDetails}
                            // Un achat dont la désignation ne correspond à rien
                            // crée un produit : la photo choisie dans sa fiche
                            // lui revient, comme le reste de sa description.
                            onAddProductImage={storeData.addProductImage}
                            productImages={storeData.productImages}
                            onAddPurchase={handleAddPurchase}
                            onCreerProduit={handleAddProduct}
                            // Supprimer un achat saisi par erreur. La base
                            // remet le stock comme avant et efface le règlement
                            // attaché ; la trésorerie remonte d'elle-même,
                            // puisqu'elle est la somme des achats qui restent.
                            onDeletePurchase={
                              workspace.isOwner ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "achats",
                                "delete",
                              )
                                ? storeData.deletePurchase
                                : undefined
                            }
                            // Corriger un achat : le stock bouge du delta de
                            // quantité, le total est recalculé et le règlement
                            // comptant est repris, le tout en une transaction.
                            onUpdatePurchase={
                              workspace.isOwner ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "achats",
                                "edit",
                              )
                                ? storeData.updatePurchase
                                : undefined
                            }
                            reapprovisionner={reapprovisionner}
                            onReapprovisionnementOuvert={() => setReapprovisionner(null)}
                            visibleFields={achatsVisibleFields}
                            onOuvrirFacturesRecues={() => setActiveTab("factures_achat")}
                          />
                        )}
                        {/* Le classeur des factures reçues. Il n'est pas dans
                    la navigation : on y entre depuis les achats, là où
                    l'on pense au fournisseur, et l'on en revient par
                    la flèche de son en-tête. */}
                        {vue === "factures_achat" && (
                          <FacturesAchatView
                            factures={storeData.supplierInvoices}
                            lignes={storeData.supplierInvoiceItems}
                            fournisseurs={storeData.suppliers}
                            products={products}
                            settings={storeSettings}
                            reglagesDocuments={reglagesDocuments}
                            storeId={workspace.activeStore?.id ?? null}
                            onAdd={storeData.addSupplierInvoice}
                            onUpdate={storeData.updateSupplierInvoice}
                            onDelete={
                              workspace.isOwner ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "achats",
                                "delete",
                              )
                                ? storeData.deleteSupplierInvoice
                                : undefined
                            }
                            onRetour={() => setActiveTab("achats")}
                            peutCreer={
                              workspace.isOwner ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "achats",
                                "create",
                              )
                            }
                            peutModifier={
                              workspace.isOwner ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "achats",
                                "edit",
                              )
                            }
                          />
                        )}
                        {ongletOrganisation && (
                          <OrganisationV2Page
                            onglet={ongletOrganisation}
                            onglets={ongletsVisibles(
                              visibleNavItems(
                                workspace.memberPermissions,
                                personnalisationAffichee,
                              ).map((item) => item.id),
                            )}
                            onChangerOnglet={(o) => setActiveTab(VUE_DE_L_ONGLET[o] as ActiveTab)}
                            storeId={workspace.activeStore?.id ?? null}
                            moiId={user?.id ?? null}
                            membres={storeMembers}
                            permissions={workspace.memberPermissionsDetailed}
                            taches={organisation}
                            evenements={calendrier}
                            rappels={memos}
                            purchases={purchases}
                            quotes={storeData.quotes}
                            deliveries={storeData.deliveries}
                            delaisRappel={delaisDeRappel(personnalisation.rappels)}
                            onNaviguer={(v, recherche) =>
                              recherche
                                ? viserLigne(v as ActiveTab, recherche)
                                : setActiveTab(v as ActiveTab)
                            }
                          />
                        )}
                        {!ongletOrganisation && vue === "taches" && (
                          <TachesView
                            taches={organisation.taches}
                            membres={storeMembers}
                            moiId={user?.id ?? null}
                            voitTouteLEquipe={
                              workspace.memberPermissions === null ||
                              getModuleScope(
                                workspace.memberPermissionsDetailed ?? {},
                                "taches",
                              ) === "all"
                            }
                            peutAttribuer={
                              workspace.memberPermissions === null ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "taches",
                                "assign",
                              )
                            }
                            peutSupprimer={
                              workspace.memberPermissions === null ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "taches",
                                "delete",
                              )
                            }
                            onCreer={organisation.creer}
                            onChangerStatut={organisation.changerStatut}
                            onSupprimer={organisation.supprimer}
                          />
                        )}
                        {!ongletOrganisation && vue === "vue_equipe" && (
                          <VueEquipeView
                            taches={organisation.taches}
                            evenements={calendrier.evenements}
                            echeances={echeancesMetier(
                              purchases,
                              storeData.quotes,
                              storeData.deliveries,
                              formatCurrency,
                              (j) => urgenceDe(j) === "retard",
                            )}
                            membres={storeMembers}
                            moiId={user?.id ?? null}
                            onNavigateTab={(t) => setActiveTab(t as ActiveTab)}
                          />
                        )}
                        {!ongletOrganisation && vue === "rappels" && (
                          <RappelsView
                            rappels={memos.rappels}
                            membres={storeMembers}
                            moiId={user?.id ?? null}
                            onCreer={memos.creer}
                            onBasculer={memos.basculer}
                            onSupprimer={memos.supprimer}
                          />
                        )}
                        {!ongletOrganisation && vue === "agenda" && (
                          <AgendaView
                            evenements={calendrier.evenements}
                            membres={storeMembers}
                            moiId={user?.id ?? null}
                            onCreer={calendrier.creer}
                            onSupprimer={calendrier.supprimer}
                            purchases={purchases}
                            quotes={storeData.quotes}
                            deliveries={storeData.deliveries}
                            onNavigateTab={(t) => setActiveTab(t as ActiveTab)}
                          />
                        )}
                        {vue === "devis" && (
                          <DevisView
                            documentsV2={documentsV2}
                            reglagesDocuments={reglagesDocuments}
                            quotes={storeData.quotes}
                            quoteItems={storeData.quoteItems}
                            clients={storeData.clients}
                            products={products}
                            onAddQuote={storeData.addQuote}
                            onUpdateQuote={storeData.updateQuote}
                            onSetStatus={storeData.setQuoteStatus}
                            onDeleteQuote={storeData.deleteQuote}
                            settings={storeSettings}
                            onTransformerEnVente={handleTransformerEnVente}
                            peutCreer={!devisActions || devisActions.includes("create")}
                            peutModifier={!devisActions || devisActions.includes("edit")}
                            peutSupprimer={!devisActions || devisActions.includes("delete")}
                          />
                        )}
                        {vue === "facturation" && (
                          <FacturationPage
                            documents={documentsFacturation}
                            payments={payments}
                            clients={storeData.clients}
                            fournisseurs={storeData.suppliers}
                            produits={products}
                            lignesFactureAchat={storeData.supplierInvoiceItems}
                            vendeurs={vendeursDeLEquipe}
                            peutChoisirVendeur={workspace.isOwner}
                            settings={storeSettings}
                            locale={locale}
                            reglagesDocuments={reglagesDocuments}
                            facturation={facturation}
                            moiNom={myName}
                            voitTout={facturationVoitTout}
                            droits={{
                              creer: !facturationActions || facturationActions.includes("create"),
                              envoyer: !facturationActions || facturationActions.includes("send"),
                              encaisser:
                                !facturationActions || facturationActions.includes("payment"),
                              avoir:
                                !facturationActions || facturationActions.includes("credit_note"),
                            }}
                            onAddSaleTicket={(data) =>
                              handleAddSaleTicket({
                                date: data.date,
                                vendeur: data.vendeur,
                                clientCredit: data.client_credit,
                                clientId: data.client_id,
                                montantPaye: data.montant_paye_total,
                                methode: data.methode,
                                lignes: data.lignes.map((l) => ({
                                  productId: l.product_id,
                                  quantite: l.quantite,
                                  prixVenteUnit: l.prix_vente_unit,
                                  designation: l.designation,
                                })),
                              })
                            }
                            tauxCommission={lireParametre(
                              parametresBoutique.valeurs,
                              "commission_taux",
                            )}
                            onFixerCommission={storeData.fixerCommission}
                            onAddPaymentToSale={(id, data) => storeData.addPaymentToSale(id, data)}
                            onRefundSale={storeData.refundSale}
                            onAjusterStock={storeData.ajusterStock}
                            onAllerVers={(ecran) => setActiveTab(ecran)}
                            onDevisConverti={(devisId, ticketId) =>
                              storeData.setQuoteStatus(devisId, "accepte", ticketId)
                            }
                          />
                        )}
                        {vue === "livraisons" && (
                          <LivraisonsView
                            deliveries={storeData.deliveries}
                            membres={storeMembers}
                            personnesExternes={storeData.personnesExternes.filter((p) => p.actif)}
                            // Le type genere attend `Json`, qui exige une signature
                            // d index ; une interface nommee n en a pas, meme quand sa
                            // forme est un JSON parfaitement valide. La conversion est
                            // donc explicite ici plutot que subie dans l ecran.
                            onAddDelivery={(d) =>
                              storeData.addDelivery({ ...d, contenu: d.contenu as unknown as Json })
                            }
                            onUpdateDelivery={(id, d) =>
                              storeData.updateDelivery(id, {
                                ...d,
                                contenu: d.contenu ? (d.contenu as unknown as Json) : undefined,
                              })
                            }
                            onDeleteDelivery={storeData.deleteDelivery}
                            onRemettreArgent={storeData.remettreArgentLivraisons}
                            peutCreer={!livraisonsActions || livraisonsActions.includes("create")}
                            peutModifier={!livraisonsActions || livraisonsActions.includes("edit")}
                            peutSupprimer={
                              !livraisonsActions || livraisonsActions.includes("delete")
                            }
                          />
                        )}
                        {vue === "salle" && workspace.activeStore && (
                          <SalleView
                            storeId={workspace.activeStore.id}
                            products={products}
                            categories={storeData.categories}
                            productImages={storeData.productImages}
                            clients={storeData.clients}
                            serveurs={[
                              ...vendeursDeLEquipe.map((p) => p.nom),
                              ...storeData.personnesExternes
                                .filter((p) => p.actif)
                                .map((p) => p.nom),
                            ]}
                            vendeur={myName}
                            estProprietaire={workspace.isOwner}
                            onVentes={() => storeData.refresh()}
                          />
                        )}
                        {vue === "ventes" && estPharmacie && workspace.activeStore && (
                          <ComptoirView
                            storeId={workspace.activeStore.id}
                            storeName={workspace.activeStore.name.trim()}
                            products={products}
                            sales={visibleSales}
                            clients={storeData.clients}
                            pharma={pharma}
                            aujourdhui={dateDuJour()}
                            vendeur={myName}
                            onVendre={handleAddSaleTicket}
                            onAssocierCode={
                              workspace.isOwner
                                ? (id, code) =>
                                    storeData.updateProductDetails(id, { code_barres: code })
                                : undefined
                            }
                          />
                        )}
                        {vue === "caisse" && estPharmacie && workspace.activeStore && (
                          <CaisseOfficineView
                            storeId={workspace.activeStore.id}
                            storeName={workspace.activeStore.name.trim()}
                            sales={visibleSales}
                            payments={paiementsDesVentesVisibles}
                            organismes={pharma.organismes}
                            aujourdhui={dateDuJour()}
                          />
                        )}
                        {vue === "ventes" && estBar && workspace.activeStore && (
                          <CaisseView
                            storeId={workspace.activeStore.id}
                            sales={visibleSales}
                            payments={paiementsDesVentesVisibles}
                          />
                        )}
                        {vue === "ventes" && !accueilDeNature && (
                          <VentesView
                            portraitVentes={choisirPortraitVentes(
                              boutiqueActive,
                              user?.id,
                              typeof window !== "undefined" ? window.location.hostname : "",
                            )}
                            categories={storeData.categories}
                            personnes={vendeursDeLEquipe}
                            moiNom={myName}
                            // Seul le responsable du compte choisit le vendeur ;
                            // un invité vend à son nom.
                            vendeurImpose={workspace.isOwner ? null : myName}
                            documentsV2={documentsV2}
                            reglagesDocuments={reglagesDocuments}
                            productImages={storeData.productImages}
                            sales={visibleSales}
                            commandesLivrees={lignesCommandesLivrees}
                            facturesRemisesEnStock={storeData.facturesRemisesEnStock}
                            avoirs={avoirsVisibles}
                            products={products}
                            clients={storeData.clients}
                            sellers={computedSellers}
                            locale={locale}
                            settings={storeSettings}
                            onAddSaleTicket={handleAddSaleTicket}
                            panierInitial={panierDepuisDevis}
                            onPanierRepris={() => setPanierDepuisDevis(null)}
                            onVenteEnregistree={handleVenteEnregistree}
                            onEditSale={hasVentesAccess ? handleEditSale : undefined}
                            tauxCommission={lireParametre(
                              parametresBoutique.valeurs,
                              "commission_taux",
                            )}
                            onFixerCommission={
                              hasVentesAccess ? storeData.fixerCommission : undefined
                            }
                            onDeleteSale={hasVentesAccess ? handleDeleteSale : undefined}
                            restrictedToOwnSales={!hasVentesAccess}
                            visibleFields={ventesVisibleFields}
                            onEncaisser={lienVersOnglet("paiements")}
                            onVoirFactures={lienVersOnglet("facturation")}
                            onSuivreCommandes={lienVersOnglet("commandes")}
                          />
                        )}
                        {vue === "vendeurs" && estBar && workspace.activeStore && (
                          <EquipeBarView
                            storeId={workspace.activeStore.id}
                            sales={visibleSales}
                            membres={vendeursDeLEquipe.map((p) => ({
                              nom: p.nom,
                              mention: p.mention ?? null,
                            }))}
                            serveursSansCompte={storeData.personnesExternes
                              .filter((p) => p.actif)
                              .map((p) => ({ id: p.id, nom: p.nom, telephone: p.telephone }))}
                            estProprietaire={workspace.isOwner}
                            onAjouterServeur={
                              peutCompleterLesListes
                                ? async (d) => {
                                    const r = await creerPersonneExterne({ ...d, role: "Serveur" });
                                    return { error: r.error };
                                  }
                                : undefined
                            }
                            onRetirerServeur={
                              peutCompleterLesListes
                                ? (id) => storeData.updatePersonneExterne(id, { actif: false })
                                : undefined
                            }
                            onInviter={() => {
                              setSectionParametres("equipe");
                              setActiveTab("settings");
                            }}
                          />
                        )}
                        {vue === "vendeurs" && !estBar && (
                          <VendeursView
                            sellers={computedSellers}
                            sales={sales}
                            expenses={expenses}
                            purchases={purchases}
                            locale={locale}
                            settings={storeSettings}
                            products={products}
                            onAddSeller={(nom) => {
                              // Les vendeurs sont ajoutés via invitations dans Paramètres > Équipe
                              // Rediriger vers paramètres si le nom est vide ou si on veut inviter
                              setActiveTab("settings");
                            }}
                            onDeleteSeller={handleDeleteSeller}
                            onVoirVentes={() => setActiveTab("ventes")}
                            remises={storeData.remises}
                            // Encaisser une remise n'est proposé qu'à qui peut le
                            // faire. La base refuserait de toute façon, mais un
                            // bouton qui échoue est pire qu'un bouton absent.
                            onAddRemise={
                              workspace.isOwner ||
                              hasModuleAction(
                                workspace.memberPermissionsDetailed ?? {},
                                "vendeurs",
                                "view",
                              )
                                ? storeData.addRemise
                                : undefined
                            }
                            onDeleteSale={handleDeleteSale}
                            onEditExpense={handleEditExpense}
                            onDeleteExpense={handleDeleteExpense}
                          />
                        )}
                        {/* ── Deux écrans derrière un seul onglet ──
                    La PORTÉE décide, et elle est la même qu'en base :
                    qui voit toute l'équipe reçoit l'écran du
                    responsable, les autres le leur. Ce n'est pas une
                    précaution — les règles de lecture ne leur
                    remettraient de toute façon que leurs propres
                    lignes, et l'écran du responsable leur montrerait
                    une masse salariale d'une seule personne, ce qui
                    n'aurait aucun sens. */}
                        {vue === "salaires" && !voitTousLesSalaires && (
                          <MaPaieView
                            salaires={storeData.salaires}
                            paiements={storeData.paiementsSalaire}
                            locale={locale}
                            onDemander={({ employe, montant, motif, periode }) =>
                              storeData.addPaiementSalaire({
                                employe,
                                type: "avance",
                                montant,
                                periode,
                                statut: "en_attente",
                                user_id: user?.id ?? null,
                                motif,
                              })
                            }
                            onAnnuler={(id) =>
                              storeData.updatePaiementSalaire(id, { statut: "annulee" })
                            }
                          />
                        )}
                        {vue === "salaires" && voitTousLesSalaires && (
                          <SalairesView
                            salaires={storeData.salaires}
                            paiements={storeData.paiementsSalaire}
                            // Les noms déjà connus, pour la saisie assistée.
                            // Une LISTE FERMÉE exclurait par construction tout
                            // nouvel employé — un livreur embauché lundi
                            // n'apparaît dans aucune vente. C'est donc une
                            // suggestion, jamais une contrainte.
                            nomsConnus={Array.from(
                              new Set([
                                ...computedSellers.map((v) => v.nom),
                                ...storeData.salaires.map((s) => s.employe),
                              ]),
                            ).sort((a, b) => a.localeCompare(b, "fr"))}
                            membres={storeMembers}
                            locale={locale}
                            peutGerer={peutGererLesSalaires}
                            onAddSalaire={storeData.addSalaire}
                            onDeleteSalaire={storeData.deleteSalaire}
                            onAddPaiement={storeData.addPaiementSalaire}
                            onUpdatePaiement={storeData.updatePaiementSalaire}
                            onDeletePaiement={storeData.deletePaiementSalaire}
                          />
                        )}
                        {vue === "notes_frais" && (
                          <NotesDeFraisView
                            catalogue={devisesBoutique.catalogue}
                            devises={devisesBoutique.devises}
                            principale={devisesBoutique.principale}
                            notes={notesDeFrais.notes}
                            peutGerer={notesDeFrais.peutGerer}
                            moiId={user?.id ?? null}
                            monNom={myName}
                            locale={locale}
                            postes={storeData.categories
                              .filter((c) => (c.usage ?? "produit") === "depense")
                              .map((c) => ({ id: c.id, nom: c.nom }))}
                            personnes={personnesDeLaBoutique}
                            onCreerPersonne={
                              peutCompleterLesListes ? creerPersonneExterne : undefined
                            }
                            onCreerPoste={peutCompleterLesListes ? creerPosteDeDepense : undefined}
                            onCreer={notesDeFrais.creer}
                            onModifier={notesDeFrais.modifier}
                            onSupprimer={notesDeFrais.supprimer}
                            onDecider={notesDeFrais.decider}
                            onRembourser={async (id, date) => {
                              const r = await notesDeFrais.rembourser(id, date);
                              // Le remboursement a créé une dépense : la trésorerie change.
                              if (!r.error) storeData.refresh();
                              return r;
                            }}
                          />
                        )}
                        {vue === "depenses" && (
                          <DepensesView
                            expenses={visibleExpenses}
                            sellers={computedSellers}
                            locale={locale}
                            settings={storeSettings}
                            postes={storeData.categories
                              .filter((c) => (c.usage ?? "produit") === "depense")
                              .map((c) => ({ id: c.id, nom: c.nom, parent_id: c.parent_id }))}
                            prestataires={storeData.providers.map((p) => ({
                              id: p.id,
                              nom: p.nom,
                            }))}
                            storeId={workspace.activeStore?.id ?? null}
                            personnes={personnesDeLaBoutique}
                            onCreerPersonne={
                              peutCompleterLesListes ? creerPersonneExterne : undefined
                            }
                            onCreerPoste={peutCompleterLesListes ? creerPosteDeDepense : undefined}
                            libelleEffectuePar={libelleEffectuePar(personnalisation)}
                            onAddExpense={handleAddExpense}
                            onEditExpense={depensesScope === "all" ? handleEditExpense : undefined}
                            onDeleteExpense={
                              depensesScope === "all" ? handleDeleteExpense : undefined
                            }
                          />
                        )}
                        {vue === "rapports" &&
                          (() => {
                            const comptable = (
                              <RapportsView
                                sales={ventesPourChiffres}
                                avoirs={avoirsVisibles}
                                facturesRemisesEnStock={storeData.facturesRemisesEnStock}
                                purchases={purchases}
                                expenses={visibleExpenses}
                                products={products}
                                postes={storeData.categories
                                  .filter((c) => (c.usage ?? "produit") === "depense")
                                  .map((c) => ({ id: c.id, nom: c.nom }))}
                                locale={locale}
                                patrimoine={patrimoine}
                                onOuvrirCapital={() => setActiveTab("capital")}
                              />
                            );
                            if (estPharmacie && workspace.activeStore)
                              return (
                                <BilanOfficineView
                                  storeId={workspace.activeStore.id}
                                  sales={ventesPourChiffres}
                                  expenses={visibleExpenses}
                                  products={products}
                                  categories={storeData.categories}
                                  organismes={pharma.organismes}
                                  aujourdhui={dateDuJour()}
                                  vueComptable={comptable}
                                />
                              );
                            return estBar && workspace.activeStore ? (
                              <BilanBarView
                                storeId={workspace.activeStore.id}
                                sales={ventesPourChiffres}
                                expenses={visibleExpenses}
                                products={products}
                                categories={storeData.categories}
                                vueComptable={comptable}
                              />
                            ) : (
                              comptable
                            );
                          })()}
                        {vue === "statistiques" && (
                          <StatistiquesView
                            categories={storeData.categories}
                            sales={ventesPourChiffres}
                            avoirs={avoirsVisibles}
                            lignesAvoir={facturation.lignesAvoir}
                            facturesRemisesEnStock={storeData.facturesRemisesEnStock}
                            products={products}
                            sellers={
                              workspace.isOwner ||
                              getModuleScope(
                                workspace.memberPermissionsDetailed ?? {},
                                "statistiques",
                              ) === "all"
                                ? computedSellers
                                : computedSellers.filter((s) => s.nom === myName)
                            }
                            expenses={visibleExpenses}
                            locale={locale}
                          />
                        )}
                        {vue === "assistant_ia" && (
                          <EspaceIAView
                            storeId={workspace.activeStore?.id ?? null}
                            isOwner={workspace.isOwner}
                          />
                        )}
                        {vue === "historique" && estPharmacie && (
                          <JournalOfficineView
                            sales={visibleSales}
                            payments={paiementsDesVentesVisibles}
                            purchases={historiquePurchases}
                            expenses={visibleExpenses}
                            apports={historiqueApports}
                            aujourdhui={dateDuJour()}
                          />
                        )}
                        {vue === "historique" && !estPharmacie && (
                          <HistoriqueView
                            purchases={historiquePurchases}
                            sales={visibleSales}
                            expenses={visibleExpenses}
                            apports={historiqueApports}
                            orders={visibleOrders}
                            notesDeFrais={notesDeFrais.notes}
                            locale={locale}
                            products={products}
                            // Une écriture s'ouvre dans son écran, sur sa fiche.
                            onOuvrir={(onglet, id) =>
                              viserLigne(onglet as ActiveTab, "", undefined, id)
                            }
                          />
                        )}
                        {vue === "commandes" && (
                          <CommandesView
                            documentsV2={documentsV2}
                            reglagesDocuments={reglagesDocuments}
                            settings={storeSettings}
                            orders={visibleOrders}
                            clients={storeData.clients}
                            products={storeData.products}
                            isOwner={workspace.isOwner}
                            onAddOrder={storeData.addOrder}
                            onUpdateOrder={handleUpdateOrder}
                            onAddPayment={storeData.addPaymentToOrder}
                            onRefundOrder={storeData.refundOrder}
                            onDeleteOrder={storeData.deleteOrder}
                          />
                        )}
                        {vue === "paiements" && (
                          <PaiementsARecevoirView
                            sales={visibleSales}
                            orders={visibleOrders}
                            payments={visiblePayments}
                            products={products}
                            onAddPaymentToSale={storeData.addPaymentToSale}
                            onAddPaymentToOrder={storeData.addPaymentToOrder}
                          />
                        )}
                        {vue === "clients" && estBar && (
                          <HabituesView
                            clients={visibleClients}
                            sales={visibleSales}
                            onAddClient={storeData.addClient}
                            onUpdateClient={storeData.updateClient}
                            onDeleteClient={storeData.deleteClient}
                            onAddPaymentToSale={storeData.addPaymentToSale}
                          />
                        )}
                        {vue === "clients" && estPharmacie && (
                          <PatientsView
                            storeId={workspace.activeStore?.id ?? ""}
                            clients={visibleClients}
                            sales={visibleSales}
                            pharma={pharma}
                            aujourdhui={dateDuJour()}
                            onAddClient={storeData.addClient}
                            onUpdateClient={storeData.updateClient}
                            onAddPaymentToSale={storeData.addPaymentToSale}
                          />
                        )}
                        {vue === "clients" && !estBar && !estPharmacie && (
                          <ClientsView
                            importer={boutonImport("clients")}
                            clients={visibleClients}
                            orders={storeData.orders}
                            sales={visibleSales}
                            avoirs={avoirsVisibles}
                            payments={visiblePayments}
                            onAddClient={storeData.addClient}
                            onUpdateClient={storeData.updateClient}
                            onDeleteClient={storeData.deleteClient}
                            onNavigateToOrders={
                              // Le raccourci disparaît avec le module : mieux vaut
                              // pas de bouton qu'un bouton qui ne mène nulle part.
                              moduleMasque(personnalisationAffichee, "commandes")
                                ? undefined
                                : () => setActiveTab("commandes")
                            }
                            champsPersonnalises={storeData.customFields}
                          />
                        )}
                        {vue === "fournisseurs" && (
                          <FournisseursView
                            importer={boutonImport("fournisseurs")}
                            suppliers={storeData.suppliers}
                            purchases={purchases}
                            products={products}
                            onAddSupplier={storeData.addSupplier}
                            onUpdateSupplier={storeData.updateSupplier}
                            onDeleteSupplier={storeData.deleteSupplier}
                            onAddSupplierPayment={storeData.addSupplierPayment}
                            champsPersonnalises={storeData.customFields}
                            typesFournisseur={storeData.categories}
                            onCreerTypeFournisseur={
                              peutCompleterLesListes ? creerTypeFournisseur : undefined
                            }
                            peutCreer={
                              !fournisseursActions || fournisseursActions.includes("create")
                            }
                            peutModifier={
                              !fournisseursActions || fournisseursActions.includes("edit")
                            }
                            peutSupprimer={
                              !fournisseursActions || fournisseursActions.includes("delete")
                            }
                          />
                        )}
                        {vue === "prestataires" && (
                          <PrestatairesView
                            providers={storeData.providers}
                            providerServices={storeData.providerServices}
                            depenses={expenses}
                            onAddProvider={storeData.addProvider}
                            onUpdateProvider={storeData.updateProvider}
                            onDeleteProvider={storeData.deleteProvider}
                            onAddService={storeData.addProviderService}
                            onDeleteService={storeData.deleteProviderService}
                            champsPersonnalises={storeData.customFields}
                            peutCreer={
                              !prestatairesActions || prestatairesActions.includes("create")
                            }
                            peutModifier={
                              !prestatairesActions || prestatairesActions.includes("edit")
                            }
                            peutSupprimer={
                              !prestatairesActions || prestatairesActions.includes("delete")
                            }
                          />
                        )}
                        {vue === "settings" && (
                          <ParametresView
                            key={workspace.activeStore?.id}
                            sales={sales}
                            products={products}
                            sectionInitiale={sectionParametres}
                            onQuitter={quitterParametres}
                            settings={storeSettings}
                            personnalisation={personnalisation}
                            onSavePersonnalisation={handleSavePersonnalisation}
                            alertesStock={{
                              reglages: alertesStock.reglages,
                              chargement: alertesStock.chargement,
                              enregistrer: alertesStock.enregistrer,
                              produits: produitsPourExemplePrealerte,
                            }}
                            categories={storeData.categories}
                            compteParValeur={compteParValeurDeListe}
                            personnesExternes={storeData.personnesExternes}
                            onAddPersonneExterne={storeData.addPersonneExterne}
                            onUpdatePersonneExterne={storeData.updatePersonneExterne}
                            onAddCategorie={storeData.addCategorie}
                            onUpdateCategorie={storeData.updateCategorie}
                            onDeleteCategorie={storeData.deleteCategorie}
                            champsPersonnalises={storeData.customFields}
                            onAddChampPersonnalise={storeData.addCustomField}
                            onUpdateChampPersonnalise={storeData.updateCustomField}
                            onDeleteChampPersonnalise={storeData.deleteCustomField}
                            onUpdateSettings={handleUpdateSettings}
                            sellers={computedSellers}
                            onDeleteSeller={handleDeleteSeller}
                            locale={locale}
                            setLocale={setLocale}
                            capital={computedCapital}
                            onDownloadExcel={handleDownloadExcel}
                            theme={theme}
                            setTheme={setTheme}
                            isPlatformAdmin={profile?.is_platform_admin ?? false}
                            currentUserId={user?.id ?? undefined}
                            parametres={parametresBoutique.valeurs}
                            devises={devisesBoutique}
                            onSaveParametre={parametresBoutique.enregistrer}
                          />
                        )}
                      </>
                    )}
                  </Suspense>
                </LimiteChargement>
              </div>
            </main>

            {activityToast && (
              <div className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 sm:max-w-md bg-card/95 border-2 border-success-border rounded-2xl p-4 shadow-2xl flex items-start gap-3 backdrop-blur-md">
                <div className="p-2.5 rounded-xl bg-success-soft t-success shrink-0 mt-0.5">
                  <Zap className="w-5 h-5 animate-pulse" />
                </div>
                <div className="flex-1 text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold t-success uppercase tracking-wider text-[10px] flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-success animate-ping"></span>
                      Alerte Activité
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {activityToast.timestamp}
                    </span>
                  </div>
                  <p className="text-foreground font-medium leading-relaxed">
                    <span className="font-bold t-warning bg-warning-soft px-1.5 py-0.5 rounded mr-1">
                      {activityToast.vendeur}
                    </span>{" "}
                    {activityToast.message}
                  </p>
                </div>
                <button
                  onClick={() => setActivityToast(null)}
                  className="p-1 text-muted-foreground hover:text-foreground bg-muted rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Le bon de commande se compose depuis n'importe où : la
            cloche l'ouvre, la carte Stock aussi. Il vit donc à la
            racine plutôt que dans l'un des deux écrans, et l'autre
            aurait dû aller le chercher. */}
            {voirReleve && releveBoutique === idBoutique && hasCapitalAccess &&
              (vue === "dashboard" || vue === "capital") && (
                <LimiteChargement>
                  <Suspense fallback={null}>
                    <ReleveTresorerie
                      key={idBoutique}
                      fermer={() => ouvrirReleve(null)}
                      capital={computedCapital}
                      pieces={{
                        ventes: sales,
                        commandes: storeData.orders,
                        achats: purchases,
                        depenses: expenses,
                        apports,
                        salaires: storeData.paiementsSalaire,
                        paiements: payments,
                        fournisseurs: storeData.supplierPayments,
                      }}
                    />
                  </Suspense>
                </LimiteChargement>
              )}
            {(bonDeCommandeOuvert || bonDeCommandeMonte) && (
              <LimiteChargement>
                <Suspense fallback={null}>
                  <BonDeCommande
                    ouvert={bonDeCommandeOuvert}
                    onFermer={() => setBonDeCommandeOuvert(false)}
                    produits={produitsARecommander}
                    reglages={alertesStock.reglages}
                    settings={storeSettings}
                  />
                </Suspense>
              </LimiteChargement>
            )}
          </div>
        </ContexteReglagesDocuments.Provider>
      </FournisseurDevises>
    </contextePersonnalisation.Provider>
  );
}

// ─── WorkspaceLoader : inside authContext, creates workspaceContext ───
function WorkspaceLoader({ children }: { children: React.ReactNode }) {
  const workspaceState = useWorkspaceState();
  return <workspaceContext.Provider value={workspaceState}>{children}</workspaceContext.Provider>;
}

/** Documents et exports à la marque de la boutique ouverte. */
function MarqueDeLaBoutiqueActive({ children }: { children: React.ReactNode }) {
  const { activeStore } = useWorkspace();
  return (
    <MarqueDeLaBoutique storeId={activeStore?.id ?? null} marqueId={activeStore?.marque_id}>
      {children}
    </MarqueDeLaBoutique>
  );
}

/** Monté seulement une fois la session reconnue dans BalsamaApp. */
export default function EspaceBoutique({
  cibleRecherche,
}: {
  cibleRecherche: React.ComponentProps<typeof contexteCibleRecherche.Provider>["value"];
}) {
  return (
    <WorkspaceLoader>
      {/* La ligne qu'une notification vient de désigner, mise à
          disposition des écrans. Posé ici, et non dans
          `AppInner`, pour n'envelopper qu'une ligne : le rendu
          d'`AppInner` tient dans un seul arbre de deux mille
          lignes, qu'une balise de plus décalerait en entier. */}
      <contexteCibleRecherche.Provider value={cibleRecherche}>
        <FournisseurAvatarsPersonnes>
          <MarqueDeLaBoutiqueActive>
            <AppInner />
          </MarqueDeLaBoutiqueActive>
        </FournisseurAvatarsPersonnes>
      </contexteCibleRecherche.Provider>
    </WorkspaceLoader>
  );
}
