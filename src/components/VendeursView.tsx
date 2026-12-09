import { canAutoFocusInput, focusInputIfAppropriate } from "../lib/inputFocus";
import React, { useState, useMemo, useRef, useId } from "react";
import { Seller, Sale, Expense, Purchase, LocaleSetting, StoreSettings, Product } from "../types";
import { useMarque } from "../hooks/useMarque";
import { supabase } from "../lib/supabase";
import { useWorkspace } from "../hooks/useWorkspace";
import { useAuth } from "../hooks/useAuth";
import {
  Users,
  Plus,
  DollarSign,
  ArrowRightLeft,
  Trash2,
  Edit3,
  Search,
  ChevronRight,
  Image as ImageIcon,
  Printer,
  Download,
  Wallet,
  Save,
  UserPlus,
  X,
} from "lucide-react";
import { formatCurrency, formatDateLocale, getSaleLabel, quantiteEnMots } from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import { StatCol } from "./shared/StatBar";
import { DataList, libelleDuJour } from "./shared/DataList";
import { Modal } from "./shared/Modal";
import { exporterPdf, exporterImage, imprimerDocument, nomDeFichier } from "../lib/documentExport";
import { reprendreApresDeploiement, messageDErreurExport } from "../lib/chunkRecovery";
import { PAPER_FORMATS, getPaperFormat, type PaperFormatId } from "../lib/paperFormats";
import { dateDuJour } from "../lib/dates";
import { collaborateurs, estResponsable, libelleNature, natureDe } from "../lib/vendeurs";
import { symboleDeSaisie } from "../lib/affichageDevise";
import { AvatarModifiable } from "./shared/ChoixAvatar";
import { useConfirmation } from "../hooks/useConfirmation";
import { cleDeListe } from "../lib/listes";
import "./vendeurs-ui.css";

/** Un repère de page, décoratif et sans fichier réseau. */
function IllustrationEquipe() {
  return (
    <svg
      viewBox="0 0 144 90"
      width="144"
      height="90"
      className="vendeurs-ui-dessin"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="86" cy="45" r="41" fill="currentColor" opacity=".06" />
      <g fill="var(--card)" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <rect x="64" y="12" width="57" height="57" rx="10" transform="rotate(9 92.5 40.5)" />
        <rect x="25" y="25" width="63" height="47" rx="9" transform="rotate(-7 56.5 48.5)" />
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="52" cy="43" r="6" />
        <path d="M41 59a11 11 0 0 1 22 0m9-19h5m-5 6h5M95 29h12m-12 6h9M95 43h10" />
      </g>
      <circle cx="110" cy="65" r="13" fill="currentColor" />
      <path
        d="m104.5 65 3.5 3.5 7-7.5"
        fill="none"
        stroke="var(--primary-foreground)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21 14v8m-4-4h8m101 31h8m-4-4v8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity=".5"
      />
    </svg>
  );
}

function RepereEquipe({
  libelle,
  montant,
  detail,
  icone,
  principal = false,
}: {
  libelle: string;
  montant: number;
  detail: string;
  icone: React.ReactNode;
  principal?: boolean;
}) {
  return (
    <div
      className={
        principal ? "vendeurs-ui-repere vendeurs-ui-repere-principal" : "vendeurs-ui-repere"
      }
    >
      <span className="vendeurs-ui-icone" aria-hidden="true">
        {icone}
      </span>
      <div>
        <h4>{libelle}</h4>
        <p className="vendeurs-ui-montant">{formatCurrency(montant)}</p>
        <p className="vendeurs-ui-aide">{detail}</p>
      </div>
      {principal && <IllustrationEquipe />}
    </div>
  );
}

function LigneVendeur({ vendeur: v, ouvrir }: { vendeur: Seller; ouvrir: (v: Seller) => void }) {
  const ficheId = useId();
  const nature = natureDe(v);
  const responsable = nature === "responsable";
  const inactif = !responsable && v.statut === "Inactif";
  const nbVentes = `${v.totalVentesNombre} vente${v.totalVentesNombre > 1 ? "s" : ""}`;
  const activite = responsable
    ? `${nbVentes} · encaissé directement en caisse`
    : [
        nbVentes,
        `${formatCurrency(v.totalVentesMontant)} vendus`,
        v.totalDepenses > 0 ? `${formatCurrency(v.totalDepenses)} de dépenses` : null,
        v.totalAvancesSurCaisse > 0
          ? `${formatCurrency(v.totalAvancesSurCaisse)} d'avance gardée`
          : null,
      ]
        .filter(Boolean)
        .join(" · ");
  return (
    <li className="vendeurs-ui-ligne" data-responsable={responsable || undefined}>
      <AvatarModifiable nom={v.nom} taille={36} />

      <button
        type="button"
        onClick={() => ouvrir(v)}
        className="vendeurs-ui-fiche"
        aria-label={`Ouvrir la fiche de ${v.nom}`}
        aria-describedby={`${ficheId}-role ${inactif ? `${ficheId}-statut ` : ""}${ficheId}-activite ${ficheId}-solde`}
      >
        <span className="vendeurs-ui-identite">
          <span className="vendeurs-ui-nom">
            <span>{v.nom}</span>
            <span
              id={`${ficheId}-role`}
              className={`app-badge ${nature === "membre" ? "app-badge-info" : "app-badge-neutral"}`}
            >
              {libelleNature(v)}
            </span>
            {inactif && (
              <span id={`${ficheId}-statut`} className="app-badge app-badge-neutral">
                Inactif
              </span>
            )}
          </span>
          <span id={`${ficheId}-activite`} className="vendeurs-ui-aide">
            {activite}
          </span>
        </span>

        <span id={`${ficheId}-solde`} className="vendeurs-ui-solde">
          <span>
            <span className="vendeurs-ui-montant">
              {formatCurrency(responsable ? v.totalVentesMontant : v.soldeNetEnPoche)}
            </span>
            <span className="vendeurs-ui-aide">
              {responsable ? "vendus" : v.soldeNetEnPoche < 0 ? "à lui rendre" : "en poche"}
            </span>
          </span>
          <ChevronRight className="vendeurs-ui-chevron" aria-hidden="true" />
        </span>
      </button>
    </li>
  );
}

interface VendeursViewProps {
  sellers: Seller[];
  sales: Sale[];
  expenses: Expense[];
  purchases?: Purchase[];
  locale: LocaleSetting;
  settings?: StoreSettings;
  products: Product[];
  onAddSeller: (nom: string) => void;
  onDeleteSeller: (id: string) => void;
  onDeleteSale?: (saleId: string) => void;
  onEditExpense?: (updatedExpense: Expense) => void;
  onDeleteExpense?: (expenseId: string) => void;
  /** Ouvrir la liste des ventes : l'action utile quand on vend seul. */
  onVoirVentes?: () => void;
  /**
   * L'argent déjà rendu à la caisse, et de quoi en enregistrer.
   *
   * `onAddRemise` n'est fourni qu'à qui peut encaisser — le propriétaire
   * ou un responsable. Absent, le bouton ne s'affiche pas : inutile de
   * proposer un geste que la base refusera.
   */
  remises?: { id: string; vendeur: string; montant: number; date: string; note: string | null }[];
  onAddRemise?: (data: {
    vendeur: string;
    montant: number;
    date: string;
    note?: string | null;
  }) => Promise<{ error: string | null }>;
}

export const VendeursView: React.FC<VendeursViewProps> = ({
  sellers,
  sales,
  expenses,
  purchases = [],
  locale,
  settings,
  products,
  onAddSeller,
  onDeleteSeller,
  remises = [],
  onAddRemise,
  onDeleteSale,
  onEditExpense,
  onDeleteExpense,
  onVoirVentes,
}) => {
  const { confirmer, modaleConfirmation } = useConfirmation();
  const marque = useMarque();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newNom, setNewNom] = useState("");
  const [ficheVendeurId, setFicheVendeurId] = useState<string | null>(null);
  const activeSellerModal = sellers.find((v) => v.id === ficheVendeurId) ?? null;

  /** Le vendeur dont on enregistre la remise, et la saisie en cours. */
  const [remiseVendeur, setRemiseVendeur] = useState<Seller | null>(null);
  const [remiseMontant, setRemiseMontant] = useState(0);
  const [remiseDate, setRemiseDate] = useState(dateDuJour());
  const [remiseNote, setRemiseNote] = useState("");
  const [remiseEnCours, setRemiseEnCours] = useState(false);
  const [remiseErreur, setRemiseErreur] = useState<string | null>(null);

  /**
   * Le montant est pré-rempli avec le solde : le cas courant est « il
   * remet tout ». Le corriger est une frappe, le saisir de zéro à chaque
   * fois serait une corvée quotidienne.
   */
  const ouvrirRemise = (v: Seller) => {
    setRemiseVendeur(v);
    setRemiseMontant(Math.max(0, v.soldeNetEnPoche));
    setRemiseDate(dateDuJour());
    setRemiseNote("");
    setRemiseErreur(null);
  };

  const enregistrerRemise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remiseVendeur || !onAddRemise || remiseEnCours || remiseMontant <= 0) return;
    setRemiseEnCours(true);
    setRemiseErreur(null);
    const res = await onAddRemise({
      vendeur: remiseVendeur.nom,
      montant: Number(remiseMontant),
      date: remiseDate,
      note: remiseNote.trim() || null,
    });
    setRemiseEnCours(false);
    if (res.error) {
      setRemiseErreur(res.error);
      return;
    }
    setRemiseVendeur(null);
  };
  const [activeTab, setActiveTab] = useState<"all" | "ventes" | "depenses">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [rechercheEquipe, setRechercheEquipe] = useState("");
  const rechercheEquipeRef = useRef<HTMLInputElement>(null);

  // Seller Activity Report / Receipt Modal state
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [selectedReportSeller, setSelectedReportSeller] = useState<string>("all"); // 'all' or seller name
  const [selectedPeriod, setSelectedPeriod] = useState<"today" | "month" | "all">("today");
  /**
   * Format de papier du journal. Il détermine la disposition — ticket en
   * pleine largeur ou bilan tabulaire —, la largeur exacte de l'aperçu et
   * le format proposé par la boîte d'impression, donc celui du PDF.
   */
  const [paperId, setPaperId] = useState<PaperFormatId>("t80");
  const paper = getPaperFormat(paperId);
  const isTicket = paper.layout === "ticket";

  const workspace = useWorkspace();
  const { user, profile } = useAuth();

  // ── Invitation State ──
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("seller");
  const [inviting, setInviting] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<{
    type: "success" | "error";
    msg: string;
  } | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !workspace.activeStore) return;
    setInviting(true);
    setInviteStatus(null);
    try {
      const { data, error } = await supabase.functions.invoke("send-invitation", {
        body: {
          invited_email: inviteEmail.trim(),
          store_id: workspace.activeStore.id,
          role: inviteRole,
          invited_by_name: profile?.full_name || "Propriétaire",
          store_name: workspace.activeStore.name,
          app_url: window.location.origin,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setInviteStatus({ type: "success", msg: `Invitation envoyée à ${inviteEmail} !` });
      setInviteEmail("");
      // Close modal after 2 seconds on success
      setTimeout(() => {
        setIsAddModalOpen(false);
        setInviteStatus(null);
      }, 2500);
    } catch (err: any) {
      setInviteStatus({ type: "error", msg: err.message || "Erreur lors de l'envoi" });
    } finally {
      setInviting(false);
    }
  };

  /*
   * L'équipe, sans le responsable. Ce qu'il encaisse est déjà dans sa
   * caisse : l'ajouter au « solde en poche » gonflait un chiffre censé
   * dire combien l'équipe détient et n'a pas encore rendu.
   */
  const equipe = useMemo(() => collaborateurs(sellers), [sellers]);
  const responsable = sellers.find(estResponsable) ?? null;
  const seul = equipe.length === 0;
  const totalVentesEquipe = equipe.reduce((acc, v) => acc + v.totalVentesMontant, 0);
  const totalDepensesEquipe = equipe.reduce((acc, v) => acc + v.totalDepenses, 0);
  const totalPocheEquipe = equipe.reduce((acc, v) => acc + v.soldeNetEnPoche, 0);

  // Le filtre ne porte que sur l'annuaire, jamais sur les chiffres ni le relevé.
  const nomRecherche = cleDeListe(rechercheEquipe);
  const personnesAffichees = useMemo(
    () =>
      (responsable ? [...equipe, responsable] : equipe).filter((v) =>
        cleDeListe(v.nom).includes(nomRecherche),
      ),
    [equipe, responsable, nomRecherche],
  );

  const retirerDeLEquipe = async (v: Seller) => {
    if (
      await confirmer(
        `Retirer « ${v.nom} » de l'équipe ?
Il ne pourra plus ouvrir la boutique. Ses ventes, dépenses et remises restent enregistrées.`,
        { titre: "Retirer de l'équipe", danger: true, libelle: "Retirer" },
      )
    ) {
      onDeleteSeller(v.id);
      setFicheVendeurId(null);
    }
  };

  // Today & Month strings
  const todayStr = useMemo(() => dateDuJour(), []);
  const currentMonthStr = useMemo(() => todayStr.slice(0, 7), [todayStr]);

  // Report filtered data
  // Libellé de la période couverte, écrit une fois pour les deux
  // documents plutôt que répété dans chacun.
  const periodeLabel =
    selectedPeriod === "today"
      ? `Journée du ${todayStr}`
      : selectedPeriod === "month"
        ? `Mois de ${currentMonthStr}`
        : "Historique complet";

  const reportSales = useMemo(() => {
    return sales.filter((s) => {
      const matchSeller =
        selectedReportSeller === "all" ||
        s.vendeur.toLowerCase() === selectedReportSeller.toLowerCase();
      const matchPeriod =
        selectedPeriod === "today"
          ? s.date === todayStr
          : selectedPeriod === "month"
            ? s.date.startsWith(currentMonthStr)
            : true;
      return matchSeller && matchPeriod;
    });
  }, [sales, selectedReportSeller, selectedPeriod, todayStr, currentMonthStr]);

  const reportExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const matchSeller =
        selectedReportSeller === "all" ||
        e.vendeur.toLowerCase() === selectedReportSeller.toLowerCase();
      const matchPeriod =
        selectedPeriod === "today"
          ? e.date === todayStr
          : selectedPeriod === "month"
            ? e.date.startsWith(currentMonthStr)
            : true;
      return matchSeller && matchPeriod;
    });
  }, [expenses, selectedReportSeller, selectedPeriod, todayStr, currentMonthStr]);

  // Report statistics summary
  const reportStats = useMemo(() => {
    const totalCA = reportSales.reduce((acc, s) => acc + s.totalVente, 0);
    const totalEncaisse = reportSales.reduce((acc, s) => acc + s.montantPaye, 0);
    const totalSoldeDu = reportSales.reduce((acc, s) => acc + s.soldeDu, 0);
    const totalMarge = reportSales.reduce((acc, s) => acc + s.margeTotale, 0);
    const totalDepenses = reportExpenses.reduce((acc, e) => acc + e.montant, 0);
    const soldeNetCaisse = totalEncaisse - totalDepenses;

    // Specific CA du jour and CA du mois for the chosen seller
    const sellerSalesAll = sales.filter(
      (s) =>
        selectedReportSeller === "all" ||
        s.vendeur.toLowerCase() === selectedReportSeller.toLowerCase(),
    );
    const caJour = sellerSalesAll
      .filter((s) => s.date === todayStr)
      .reduce((acc, s) => acc + s.totalVente, 0);
    const caMois = sellerSalesAll
      .filter((s) => s.date.startsWith(currentMonthStr))
      .reduce((acc, s) => acc + s.totalVente, 0);

    return {
      totalCA,
      totalEncaisse,
      totalSoldeDu,
      totalMarge,
      totalDepenses,
      soldeNetCaisse,
      caJour,
      caMois,
      countSales: reportSales.length,
      countExpenses: reportExpenses.length,
    };
  }, [reportSales, reportExpenses, sales, selectedReportSeller, todayStr, currentMonthStr]);

  // Active Seller Activity
  const activeSellerSales = useMemo(() => {
    if (!activeSellerModal) return [];
    return sales.filter((s) => s.vendeur.toLowerCase() === activeSellerModal.nom.toLowerCase());
  }, [activeSellerModal, sales]);

  const activeSellerExpenses = useMemo(() => {
    if (!activeSellerModal) return [];
    return expenses.filter((e) => e.vendeur.toLowerCase() === activeSellerModal.nom.toLowerCase());
  }, [activeSellerModal, expenses]);
  const nombreRemisesFiche = useMemo(
    () =>
      activeSellerModal ? remises.filter((r) => r.vendeur === activeSellerModal.nom).length : 0,
    [activeSellerModal, remises],
  );
  // Ni vente ni dépense : la fiche le dit en une phrase, sans listes vides.
  const aDesOperations = activeSellerSales.length > 0 || activeSellerExpenses.length > 0;

  const totalMarginGenerated = useMemo(() => {
    return activeSellerSales.reduce((acc, s) => acc + s.margeTotale, 0);
  }, [activeSellerSales]);

  const nombreVentesEquipe = useMemo(
    () => equipe.reduce((acc, v) => acc + v.totalVentesNombre, 0),
    [equipe],
  );

  // Recherche à l'intérieur de la fiche vendeur. Elle porte sur le
  // numéro affiché (V001, DEP004…) et non sur l'identifiant technique,
  // que personne ne saurait taper.
  const filteredSellerSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeSellerSales;
    return activeSellerSales.filter(
      (s) => s.designation.toLowerCase().includes(q) || s.numero.toLowerCase().includes(q),
    );
  }, [activeSellerSales, searchQuery]);

  const filteredSellerExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeSellerExpenses;
    return activeSellerExpenses.filter(
      (e) =>
        e.note.toLowerCase().includes(q) ||
        e.type.toLowerCase().includes(q) ||
        e.numero.toLowerCase().includes(q),
    );
  }, [activeSellerExpenses, searchQuery]);

  /**
   * Le document exporté est une capture de l'élément ci-dessous, pas une
   * seconde mise en page : ce que l'utilisateur voit est exactement ce
   * qu'il télécharge.
   */
  const documentRef = useRef<HTMLDivElement>(null);
  const [exportEnCours, setExportEnCours] = useState<null | "pdf" | "image">(null);
  const [exportErreur, setExportErreur] = useState<string | null>(null);

  const exporter = async (type: "pdf" | "image") => {
    const noeud = documentRef.current;
    if (!noeud || exportEnCours) return;
    setExportEnCours(type);
    setExportErreur(null);
    try {
      const nom = nomDeFichier("Bilan_vendeur", selectedReportSeller, selectedPeriod);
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

  return (
    <div className="vendeurs-ui space-y-5 pb-10">
      <PageHeader
        icon={<Users className="h-5 w-5 t-success" />}
        module="vendeurs"
        title="Vendeurs"
        subtitle={
          seul
            ? "Suivez l’activité de votre équipe quand elle rejoint la boutique."
            : "Suivez les ventes, les dépenses et l’argent que l’équipe détient encore."
        }
        actions={
          seul ? undefined : (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedReportSeller("all");
                  setIsReportModalOpen(true);
                }}
                className="app-btn-secondary"
                title="Imprimer ou télécharger le bilan d'activité vendeur"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Relevé &amp; bilan
              </button>

              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="app-btn-primary"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Inviter un vendeur
              </button>
            </>
          )
        }
      />

      {seul ? (
        <section className="vendeurs-ui-seul" aria-labelledby="vendeurs-ui-seul-titre">
          <div className="vendeurs-ui-seul-texte">
            <h3 id="vendeurs-ui-seul-titre">Vous vendez seul pour l&apos;instant</h3>
            <p>
              L’argent que vous encaissez va directement dans votre trésorerie : vous n’avez pas de
              solde « en poche » à suivre.
            </p>
            <p>
              Une fois un vendeur invité, vous retrouverez ici ses ventes, ses dépenses et l’argent
              qu’il doit vous remettre.
            </p>
            <div className="vendeurs-ui-seul-actions">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="app-btn-primary"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Inviter un vendeur
              </button>
              {onVoirVentes && (
                <button type="button" onClick={onVoirVentes} className="app-btn-secondary">
                  <DollarSign className="h-4 w-4" aria-hidden="true" />
                  {responsable && responsable.totalVentesNombre > 0
                    ? `Voir mes ventes (${responsable.totalVentesNombre})`
                    : "Voir mes ventes"}
                </button>
              )}
            </div>
          </div>
          <IllustrationEquipe />
        </section>
      ) : (
        <>
          <section aria-labelledby="vendeurs-ui-apercu-titre">
            <header className="vendeurs-ui-entete">
              <h3 id="vendeurs-ui-apercu-titre">Vue d’ensemble</h3>
              <p>Toute l’équipe, hors responsable</p>
            </header>
            <div className="vendeurs-ui-reperes">
              <RepereEquipe
                principal
                libelle="Argent détenu par l'équipe"
                montant={totalPocheEquipe}
                detail={`${equipe.length} collaborateur${equipe.length > 1 ? "s" : ""}`}
                icone={<Wallet />}
              />
              <RepereEquipe
                libelle="Ventes de l'équipe"
                montant={totalVentesEquipe}
                detail={`${nombreVentesEquipe} vente${nombreVentesEquipe > 1 ? "s" : ""}`}
                icone={<DollarSign />}
              />
              <RepereEquipe
                libelle="Dépenses & retraits"
                montant={totalDepensesEquipe}
                detail="Payés par l'équipe sur sa caisse"
                icone={<ArrowRightLeft />}
              />
            </div>
          </section>

          <section className="vendeurs-ui-annuaire" aria-labelledby="vendeurs-ui-annuaire-titre">
            <header className="vendeurs-ui-entete">
              <h3 id="vendeurs-ui-annuaire-titre">Personnes et activité</h3>
              <p role="status">
                {personnesAffichees.length}{" "}
                {personnesAffichees.length === 1 ? "personne affichée" : "personnes affichées"}
              </p>
            </header>
            <div className="vendeurs-ui-filtres" role="search" aria-label="Annuaire des vendeurs">
              <div>
                <label htmlFor="vendeurs-ui-recherche">Rechercher une personne</label>
                <div className="vendeurs-ui-champ">
                  <Search aria-hidden="true" />
                  <input
                    id="vendeurs-ui-recherche"
                    value={rechercheEquipe}
                    ref={rechercheEquipeRef}
                    onChange={(e) => setRechercheEquipe(e.target.value)}
                    type="search"
                    placeholder="Nom du vendeur ou du responsable…"
                  />
                </div>
              </div>
              {rechercheEquipe !== "" && (
                <button
                  type="button"
                  className="vendeurs-ui-effacer"
                  onClick={() => {
                    setRechercheEquipe("");
                    focusInputIfAppropriate(rechercheEquipeRef.current);
                  }}
                >
                  <X aria-hidden="true" />
                  Effacer la recherche
                </button>
              )}
            </div>
            {personnesAffichees.length === 0 ? (
              <p className="vendeurs-ui-aucun">Aucun nom ne correspond à la recherche.</p>
            ) : (
              <ul className="vendeurs-ui-liste" role="list">
                {personnesAffichees.map((v) => (
                  <LigneVendeur
                    key={v.id}
                    vendeur={v}
                    ouvrir={(personne) => {
                      setActiveTab("all");
                      setSearchQuery("");
                      setFicheVendeurId(personne.id);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {/* ── Invitation d'un vendeur ── */}
      <Modal
        open={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setInviteStatus(null);
        }}
        size="md"
        icon={<Plus className="h-4 w-4" />}
        title="Inviter un vendeur"
        description="Une invitation sécurisée sera envoyée par e-mail. Le vendeur créera lui-même son compte."
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label
              htmlFor="vendeurs-invitation-email"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Adresse e-mail
            </label>
            <input
              id="vendeurs-invitation-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="vendeur@exemple.com"
              className="app-field"
            />
          </div>

          <div>
            <label
              htmlFor="vendeurs-invitation-role"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Rôle
            </label>
            <select
              id="vendeurs-invitation-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="app-field"
            >
              <option value="seller">Vendeur — peut enregistrer des ventes</option>
              <option value="collaborator">Collaborateur — accès étendu</option>
            </select>
          </div>

          {inviteStatus && (
            <div
              className={`rounded-xl border px-3 py-2.5 text-sm ${
                inviteStatus.type === "success"
                  ? "border-success-border bg-success-soft t-success"
                  : "border-danger-border bg-danger-soft t-danger"
              }`}
            >
              {inviteStatus.msg}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                setIsAddModalOpen(false);
                setInviteStatus(null);
              }}
              className="app-btn-secondary"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={inviting || !inviteEmail.trim()}
              className="app-btn-primary"
            >
              {inviting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />
                  Envoi...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Envoyer l'invitation
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Fiche vendeur ──
          Les deux tableaux à sept et cinq colonnes ont laissé place à
          deux listes : la vente ou la dépense se lit d'un coup d'œil, et
          le reste des champs s'ouvre au clic dans un panneau de détails. */}
      {activeSellerModal && (
        <Modal
          open
          onClose={() => setFicheVendeurId(null)}
          size="3xl"
          icon={<Users className="h-4 w-4" />}
          title={activeSellerModal.nom}
          description={
            estResponsable(activeSellerModal)
              ? "Vos ventes et dépenses. Encaissées directement en caisse : rien à rendre."
              : "Journal des ventes et des dépenses de ce vendeur."
          }
          detail
          bodyClassName="vendeurs-fiche-corps space-y-5"
          footer={
            <>
              {natureDe(activeSellerModal) === "membre" && (
                <button
                  type="button"
                  onClick={() => retirerDeLEquipe(activeSellerModal)}
                  className="app-btn-danger"
                  aria-label={`Retirer ${activeSellerModal.nom} de l'équipe`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Retirer de l&apos;équipe
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedReportSeller(activeSellerModal.nom);
                  setIsReportModalOpen(true);
                }}
                className="app-btn-secondary"
                title="Générer le relevé d'activité de ce vendeur"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Relevé
              </button>
              {onAddRemise && !estResponsable(activeSellerModal) && (
                <button
                  type="button"
                  onClick={() => ouvrirRemise(activeSellerModal)}
                  className="app-btn-primary"
                  title="Enregistrer l'argent que ce vendeur vous a rendu"
                >
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                  Remise
                </button>
              )}
            </>
          }
        >
          <section className="vendeurs-fiche-recap" aria-label="Résumé de l’activité">
            <RepereEquipe
              libelle={estResponsable(activeSellerModal) ? "Ventes" : "Solde en poche"}
              montant={
                estResponsable(activeSellerModal)
                  ? activeSellerModal.totalVentesMontant
                  : activeSellerModal.soldeNetEnPoche
              }
              detail={
                estResponsable(activeSellerModal)
                  ? `${activeSellerSales.length} opération${activeSellerSales.length > 1 ? "s" : ""}`
                  : activeSellerModal.soldeNetEnPoche < 0
                    ? "La boutique lui doit"
                    : "Reste à rendre à la caisse"
              }
              icone={<Wallet />}
              principal
            />
            <dl className="vendeurs-fiche-chiffres">
              {!estResponsable(activeSellerModal) && (
                <div>
                  <dt>Ventes</dt>
                  <dd>{formatCurrency(activeSellerModal.totalVentesMontant)}</dd>
                  <dd className="vendeurs-ui-aide">
                    {activeSellerSales.length} opération{activeSellerSales.length > 1 ? "s" : ""}
                  </dd>
                </div>
              )}
              <div>
                <dt>Marge générée</dt>
                <dd>{formatCurrency(totalMarginGenerated)}</dd>
                <dd className="vendeurs-ui-aide">Bénéfice magasin</dd>
              </div>
              <div>
                <dt>Dépenses</dt>
                <dd>{formatCurrency(activeSellerModal.totalDepenses)}</dd>
                <dd className="vendeurs-ui-aide">
                  {activeSellerExpenses.length} retrait{activeSellerExpenses.length > 1 ? "s" : ""}
                </dd>
              </div>
              {!estResponsable(activeSellerModal) && (
                <>
                  <div>
                    <dt>Rendu à la caisse</dt>
                    <dd>{formatCurrency(activeSellerModal.totalRemis)}</dd>
                    <dd className="vendeurs-ui-aide">
                      {nombreRemisesFiche} remise{nombreRemisesFiche > 1 ? "s" : ""}
                    </dd>
                  </div>
                  {activeSellerModal.totalAvancesSurCaisse > 0 && (
                    <div>
                      <dt>Avance gardée</dt>
                      <dd>{formatCurrency(activeSellerModal.totalAvancesSurCaisse)}</dd>
                      <dd className="vendeurs-ui-aide">Sur salaire, prise ici</dd>
                    </div>
                  )}
                </>
              )}
            </dl>
          </section>

          {/* Aucune vente ni dépense : une phrase, ni filtres ni listes
              vides. Même règle que l'accueil : un bloc sans données ne
              s'affiche pas. */}
          {!aDesOperations && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aucune donnée disponible pour l&apos;instant.
            </p>
          )}

          {/* Filtres */}
          {aDesOperations && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="app-seg" role="group" aria-label="Afficher">
                {(
                  [
                    {
                      key: "all",
                      label: "Tout",
                      count: activeSellerSales.length + activeSellerExpenses.length,
                    },
                    { key: "ventes", label: "Ventes", count: activeSellerSales.length },
                    { key: "depenses", label: "Dépenses", count: activeSellerExpenses.length },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveTab(t.key)}
                    aria-pressed={activeTab === t.key}
                    className="app-seg-item"
                  >
                    {t.label}
                    <span className="app-seg-count">{t.count}</span>
                  </button>
                ))}
              </div>

              <div className="vendeurs-ui-champ sm:w-56">
                <Search aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  aria-label="Rechercher dans les opérations du vendeur"
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Produit, référence…"
                  autoComplete="off"
                />
              </div>
            </div>
          )}

          {/* Ventes — masquées dans « Tout » quand il n'y en a aucune */}
          {aDesOperations &&
            (activeTab === "ventes" || (activeTab === "all" && activeSellerSales.length > 0)) && (
              <section className="space-y-2">
                <h4 className="app-section-title">
                  <DollarSign className="h-4 w-4" />
                  Ventes
                </h4>

                <div className="vendeurs-fiche-journal">
                  <DataList
                    allure="operation"
                    sens="entree"
                    emptyLabel="Aucune vente enregistrée pour ce vendeur."
                    items={filteredSellerSales.map((s) => ({
                      id: s.id,
                      groupe: libelleDuJour(s.date),
                      primary: getSaleLabel(s, products),
                      meta: [
                        quantiteEnMots(
                          s.quantite,
                          products.find((x) => x.id === s.productId)?.unite,
                        ),
                        formatCurrency(s.prixVenteUnit),
                      ],
                      amount: formatCurrency(s.totalVente),
                      amountHint: (
                        <span className="t-success">+{formatCurrency(s.margeTotale)}</span>
                      ),
                      detailTitle: getSaleLabel(s, products),
                      detailSubtitle: `Vente n° ${s.numero}`,
                      details: [
                        { label: "Date", value: formatDateLocale(s.date, locale) },
                        { label: "Quantité", value: `${s.quantite}` },
                        { label: "Prix unitaire", value: formatCurrency(s.prixVenteUnit) },
                        { label: "Total", value: formatCurrency(s.totalVente) },
                        {
                          label: "Marge",
                          value: (
                            <span className="t-success">+{formatCurrency(s.margeTotale)}</span>
                          ),
                        },
                        { label: "Client", value: s.clientCredit || "", hideIfEmpty: true },
                        {
                          label: "Reste dû",
                          value: s.soldeDu > 0 ? formatCurrency(s.soldeDu) : "",
                          hideIfEmpty: true,
                        },
                      ],
                      actions: (
                        <>
                          {/* Pas de « Modifier » ici : le bouton renvoyait la vente
                            telle quelle à l'enregistrement, sans rien ouvrir.
                            Une vente se corrige depuis l'écran Ventes. */}
                          {onDeleteSale && (
                            <button
                              onClick={async () => {
                                if (
                                  await confirmer(
                                    `Supprimer la vente ${s.numero} (${getSaleLabel(s, products)}) ?`,
                                    { danger: true, libelle: "Supprimer" },
                                  )
                                ) {
                                  onDeleteSale(s.id);
                                }
                              }}
                              className="app-btn-danger sm:flex-none"
                            >
                              <Trash2 className="h-4 w-4" />
                              Supprimer
                            </button>
                          )}
                        </>
                      ),
                    }))}
                  />
                </div>
              </section>
            )}

          {/* Dépenses & retraits — masquées dans « Tout » quand il n'y en a aucune */}
          {aDesOperations &&
            (activeTab === "depenses" ||
              (activeTab === "all" && activeSellerExpenses.length > 0)) && (
              <section className="space-y-2">
                <h4 className="app-section-title">
                  <ArrowRightLeft className="h-4 w-4" />
                  Dépenses &amp; retraits
                </h4>

                <div className="vendeurs-fiche-journal">
                  <DataList
                    allure="operation"
                    sens="sortie"
                    emptyLabel="Aucune dépense enregistrée pour ce vendeur."
                    items={filteredSellerExpenses.map((e) => ({
                      id: e.id,
                      groupe: libelleDuJour(e.date),
                      primary: e.type,
                      meta: [e.note || null],
                      amount: `- ${formatCurrency(e.montant)}`,
                      detailTitle: e.type,
                      detailSubtitle: `Dépense n° ${e.numero}`,
                      details: [
                        { label: "Date", value: formatDateLocale(e.date, locale) },
                        { label: "Type", value: e.type },
                        { label: "Montant", value: formatCurrency(e.montant) },
                        { label: "Note", value: e.note || "", hideIfEmpty: true },
                      ],
                      actions: (
                        <>
                          {onEditExpense && (
                            <button
                              onClick={() => onEditExpense(e)}
                              className="app-btn-secondary sm:flex-none"
                            >
                              <Edit3 className="h-4 w-4" />
                              Modifier
                            </button>
                          )}
                          {onDeleteExpense && (
                            <button
                              onClick={async () => {
                                if (
                                  await confirmer(`Supprimer la dépense ${e.numero} ?`, {
                                    danger: true,
                                    libelle: "Supprimer",
                                  })
                                ) {
                                  onDeleteExpense(e.id);
                                }
                              }}
                              className="app-btn-danger sm:flex-none"
                            >
                              <Trash2 className="h-4 w-4" />
                              Supprimer
                            </button>
                          )}
                        </>
                      ),
                    }))}
                  />
                </div>
              </section>
            )}
        </Modal>
      )}

      {/* ── Relevé & bilan d'activité ──
          Le document imprimable est conservé tel quel : ses tableaux
          sont ceux du papier, pas de l'écran. */}
      {isReportModalOpen && (
        <Modal
          open
          onClose={() => setIsReportModalOpen(false)}
          size="3xl"
          icon={<Printer className="h-4 w-4" />}
          title="Relevé & bilan d'activité"
          description={
            selectedReportSeller === "all" ? "Tous les vendeurs cumulés" : selectedReportSeller
          }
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
                {exportEnCours === "pdf" ? "Création…" : "PDF"}
              </button>
            </>
          }
        >
          {/* Portée du document — masqué à l'impression. */}
          <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Vendeur
              </label>
              <select
                value={selectedReportSeller}
                onChange={(e) => setSelectedReportSeller(e.target.value)}
                className="app-field-sm"
              >
                <option value="all">Tous les vendeurs (cumulé)</option>
                {sellers.map((s) => (
                  <option key={s.id} value={s.nom}>
                    {s.nom}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Période
              </label>
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value as any)}
                className="app-field-sm"
              >
                <option value="today">Aujourd'hui ({todayStr})</option>
                <option value="month">Ce mois-ci ({currentMonthStr})</option>
                <option value="all">Historique complet</option>
              </select>
            </div>
          </div>

          {exportErreur && (
            <p className="no-print rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-sm t-danger">
              {exportErreur}
            </p>
          )}

          <div className="receipt-viewport flex items-start justify-start overflow-x-auto rounded-xl border border-border bg-background p-4">
            {isTicket ? (
              /* Ticket Thermal Receipt Format */
              <div
                ref={documentRef}
                className={`printable-receipt mx-auto min-w-0 w-full rounded-lg border border-slate-200 bg-white p-4 space-y-3 font-mono text-[11px] leading-relaxed text-slate-900 shadow-sm`}
                style={{ maxWidth: paper.previewWidth }}
              >
                {/* Store Header */}
                <div className="text-center space-y-1">
                  {settings?.logoUrl && (
                    <img
                      src={settings.logoUrl}
                      alt="Logo"
                      className="mx-auto mb-2 h-12 w-12 rounded object-contain"
                    />
                  )}
                  <h2 className="font-bold text-sm tracking-wide text-slate-950 uppercase">
                    {settings?.storeName || marque.nom}
                  </h2>
                  <p className="text-[10px] text-slate-600">
                    {settings?.subtitle || marque.slogan}
                  </p>
                  <p className="text-[10px] text-slate-600">
                    {settings?.address || "Lot IVG 124, Antananarivo 101"}
                  </p>
                  <p className="text-[10px] text-slate-600">
                    Tél: {settings?.phone || "+261 34 12 345 67"}
                  </p>
                </div>

                <div className="border-b border-dashed border-slate-400 my-2"></div>

                {/* Header Title & Metadata */}
                <div className="text-center space-y-1">
                  <h3 className="font-bold text-xs uppercase border-y border-slate-300 py-1 text-slate-900">
                    RELEVÉ D'ACTIVITÉ VENDEUR
                  </h3>
                  <p className="text-[10px] font-semibold text-slate-800">
                    VENDEUR :{" "}
                    <span className="font-bold uppercase text-slate-950">
                      {selectedReportSeller === "all" ? "TOUS LES VENDEURS" : selectedReportSeller}
                    </span>
                  </p>
                  <p className="text-[9px] text-slate-600">
                    Période:{" "}
                    {selectedPeriod === "today"
                      ? "Aujourd'hui (" + todayStr + ")"
                      : selectedPeriod === "month"
                        ? "Mois de " + currentMonthStr
                        : "Historique complet"}
                  </p>
                  {/* Le jour et le mois ont quitté les libellés des
                        totaux, trop longs pour 58 mm ; ils sont rappelés
                        ici, où la place ne manque pas. */}
                  <p className="text-[9px] text-slate-600">
                    Jour : {todayStr} — Mois : {currentMonthStr}
                  </p>
                </div>

                <div className="border-b border-dashed border-slate-400 my-2"></div>

                {/* KPI Highlights for Seller */}
                <div className="space-y-1.5 text-[10px]">
                  <div className="flex justify-between border-t border-slate-900 pt-1 font-bold text-slate-900">
                    <span>CA DU JOUR</span>
                    <span>{formatCurrency(reportStats.caJour)}</span>
                  </div>

                  <div className="flex justify-between border-t border-slate-900 pt-1 font-bold text-slate-900">
                    <span>CA DU MOIS</span>
                    <span>{formatCurrency(reportStats.caMois)}</span>
                  </div>

                  <div className="border-b border-slate-300 my-1"></div>

                  <div className="flex justify-between">
                    <span className="text-slate-600">Ventes</span>
                    <span className="font-bold">
                      {formatCurrency(reportStats.totalCA)} ({reportStats.countSales} vtes)
                    </span>
                  </div>

                  <div className="flex justify-between text-slate-600">
                    <span>Encaissé</span>
                    <span className="font-bold">{formatCurrency(reportStats.totalEncaisse)}</span>
                  </div>

                  {reportStats.totalSoldeDu > 0 && (
                    <div className="flex justify-between text-slate-700 font-semibold">
                      <span>Crédits</span>
                      <span>{formatCurrency(reportStats.totalSoldeDu)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-700 font-semibold">
                    <span>Dépenses</span>
                    <span>- {formatCurrency(reportStats.totalDepenses)}</span>
                  </div>

                  <div className="flex justify-between text-slate-900 font-bold border-t border-slate-400 pt-1 text-xs">
                    <span>NET EN POCHE</span>
                    <span>{formatCurrency(reportStats.soldeNetCaisse)}</span>
                  </div>
                </div>

                <div className="border-b border-dashed border-slate-400 my-2"></div>

                {/* Itemized Transactions List */}
                <div className="space-y-2">
                  <p className="font-bold text-[10px] uppercase text-slate-700">
                    Détail des opérations ({reportSales.length} ventes) :
                  </p>

                  {reportSales.length === 0 ? (
                    <p className="text-[10px] text-slate-500 italic text-center">
                      Aucune vente pour cette période.
                    </p>
                  ) : (
                    <table className="w-full text-[9px] text-left">
                      <thead>
                        <tr className="border-b border-slate-300 font-bold uppercase">
                          <th className="py-1">Art.</th>
                          <th className="py-1 text-center">Qté</th>
                          <th className="py-1 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {reportSales.map((s) => (
                          <tr key={s.id}>
                            <td className="py-1 font-medium pr-1">
                              {getSaleLabel(s, products)}
                              {selectedReportSeller === "all" && (
                                <span className="block text-[8px] text-slate-500">
                                  By: {s.vendeur}
                                </span>
                              )}
                            </td>
                            <td className="py-1 text-center font-bold">{s.quantite}</td>
                            <td className="py-1 text-right font-bold">
                              {formatCurrency(s.totalVente)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="border-b border-dashed border-slate-400 my-2"></div>

                {/* Footer */}
                <div className="text-center text-[9px] text-slate-600 italic">
                  Émis le {new Date().toLocaleString()} - {marque.nom}
                </div>
              </div>
            ) : (
              /* Fiche Bilan A4 Format */
              <div
                ref={documentRef}
                className={`printable-receipt mx-auto min-w-0 w-full rounded-lg border border-slate-200 bg-white p-8 space-y-6 font-sans text-xs text-slate-900 shadow-sm`}
                style={{ maxWidth: paper.previewWidth }}
              >
                <header className="flex flex-wrap items-start justify-between gap-6 pb-6">
                  <div className="min-w-0 space-y-2">
                    {settings?.logoUrl && (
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
                      <p className="text-[11px] text-slate-500">
                        {settings?.address || "Lot IVG 124, Antananarivo 101"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Tél. {settings?.phone || "+261 34 12 345 67"}
                        {settings?.email ? ` · ${settings.email}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1 sm:text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                      Bilan d'activité
                    </p>
                    <p className="text-lg font-bold tracking-tight text-slate-900">
                      {selectedReportSeller === "all" ? "Tous les vendeurs" : selectedReportSeller}
                    </p>
                    <dl className="space-y-0.5 pt-1 text-[11px] text-slate-500">
                      <div className="flex gap-2 sm:justify-end">
                        <dt>Période</dt>
                        <dd className="font-medium text-slate-700">{periodeLabel}</dd>
                      </div>
                      <div className="flex gap-2 sm:justify-end">
                        <dt>Édité le</dt>
                        <dd className="font-medium text-slate-700">
                          {new Date().toLocaleDateString("fr-FR")}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </header>

                {/* KPI Cards Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                    <span className="text-[9px] uppercase font-semibold text-slate-500 block">
                      CA du Jour ({todayStr})
                    </span>
                    <span className="text-sm font-bold text-slate-900 font-mono">
                      {formatCurrency(reportStats.caJour)}
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                    <span className="text-[9px] uppercase font-semibold text-slate-500 block">
                      CA du Mois ({currentMonthStr})
                    </span>
                    <span className="text-sm font-bold text-slate-900 font-mono">
                      {formatCurrency(reportStats.caMois)}
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                    <span className="text-[9px] uppercase font-semibold text-slate-500 block">
                      Dépenses / Retraits
                    </span>
                    <span className="text-sm font-bold text-slate-900 font-mono">
                      - {formatCurrency(reportStats.totalDepenses)}
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-300 p-3 rounded-xl">
                    <span className="text-[9px] uppercase font-semibold text-slate-500 block">
                      Solde Net en Poche
                    </span>
                    <span className="text-sm font-bold text-slate-900 font-mono">
                      {formatCurrency(reportStats.soldeNetCaisse)}
                    </span>
                  </div>
                </div>

                {/* Summary Table */}
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                    Journal des Ventes ({reportSales.length} opérations)
                  </h4>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-300 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="p-2">Date</th>
                        <th className="p-2">Article</th>
                        <th className="p-2 text-center">Qté</th>
                        <th className="p-2 text-right">P.U</th>
                        <th className="p-2 text-right">Total</th>
                        <th className="p-2 text-right">Encaissé</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {reportSales.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-3 text-center text-slate-500 italic">
                            Aucune vente trouvée pour cette sélection.
                          </td>
                        </tr>
                      ) : (
                        reportSales.map((s, i) => (
                          <tr
                            key={s.id}
                            className={`border-b border-slate-100 ${i % 2 === 1 ? "bg-slate-50/70" : ""}`}
                          >
                            <td className="p-2 font-mono text-slate-500">{s.date}</td>
                            <td className="p-2 font-bold text-slate-900">
                              {getSaleLabel(s, products)}
                              {selectedReportSeller === "all" && (
                                <span className="block text-[10px] text-slate-500 font-normal">
                                  Vendeur: {s.vendeur}
                                </span>
                              )}
                            </td>
                            <td className="p-2 text-center font-bold">{s.quantite}</td>
                            <td className="p-2 text-right">{formatCurrency(s.prixVenteUnit)}</td>
                            <td className="p-2 text-right font-bold text-slate-900">
                              {formatCurrency(s.totalVente)}
                            </td>
                            <td className="p-2 text-right font-medium text-slate-900">
                              {formatCurrency(s.montantPaye)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-2 gap-8 border-t border-slate-200 pt-8 text-center text-[10px] text-slate-600">
                  <div className="space-y-12">
                    <p className="font-bold uppercase tracking-wider">Signature du Vendeur</p>
                    <div className="border-b border-dashed border-slate-300 w-32 mx-auto"></div>
                  </div>
                  <div className="space-y-12">
                    <p className="font-bold uppercase tracking-wider">Cachet & Direction</p>
                    <div className="border-b border-dashed border-slate-300 w-32 mx-auto"></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* ── Enregistrer une remise ──
          L'argent passe de la poche du vendeur au tiroir. Rien n'entre
          ni ne sort de la boutique : la trésorerie ne bouge pas, seul le
          solde en poche baisse. C'est dit dans la modale, parce que
          « enregistrer de l'argent » laisse spontanément croire le
          contraire. */}
      {remiseVendeur && (
        <Modal
          open
          onClose={() => setRemiseVendeur(null)}
          size="sm"
          icon={<Wallet className="h-4 w-4" />}
          title={`Remise de ${remiseVendeur.nom}`}
          description="L'argent qu'il vous a rendu, et que vous avez en main."
          dismissible={!remiseEnCours}
          footer={
            <>
              <button
                type="button"
                onClick={() => setRemiseVendeur(null)}
                disabled={remiseEnCours}
                className="app-btn-secondary"
              >
                Annuler
              </button>
              <button
                type="submit"
                form="remise-form"
                disabled={remiseEnCours || remiseMontant <= 0}
                className="app-btn-primary"
              >
                <Save className="h-4 w-4" />
                {remiseEnCours ? "Enregistrement…" : "Enregistrer"}
              </button>
            </>
          }
        >
          <form id="remise-form" onSubmit={enregistrerRemise} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Montant remis ({symboleDeSaisie()})
              </label>
              <input
                type="number"
                required
                min={1}
                value={remiseMontant}
                onChange={(e) => setRemiseMontant(Number(e.target.value))}
                className="app-field font-mono"
                autoFocus={canAutoFocusInput()}
              />
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Saisissez ce que vous avez réellement compté. S&apos;il en manque, l&apos;écart
                restera visible dans son solde.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Date</label>
              <input
                type="date"
                required
                value={remiseDate}
                onChange={(e) => setRemiseDate(e.target.value)}
                className="app-field font-mono"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Note</label>
              <input
                type="text"
                value={remiseNote}
                onChange={(e) => setRemiseNote(e.target.value)}
                placeholder="ex : caisse du soir"
                className="app-field"
              />
            </div>

            {/* Le garde-fou contre le zéro de trop : on lit le résultat
                avant de valider, pas après. */}
            <div className="app-statbar grid-cols-2">
              <StatCol label="Solde actuel" value={formatCurrency(remiseVendeur.soldeNetEnPoche)} />
              <StatCol
                label="Après cette remise"
                value={formatCurrency(remiseVendeur.soldeNetEnPoche - Number(remiseMontant || 0))}
                hint={
                  remiseVendeur.soldeNetEnPoche - Number(remiseMontant || 0) < 0
                    ? "la boutique lui devra"
                    : "restera en poche"
                }
              />
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              La trésorerie ne change pas : cet argent y était déjà compté depuis
              l&apos;enregistrement des ventes. La remise dit seulement qu&apos;il est passé de sa
              poche à votre caisse.
            </p>

            {remiseErreur && (
              <p className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm font-medium t-danger">
                {remiseErreur}
              </p>
            )}
          </form>
        </Modal>
      )}
      {modaleConfirmation}
    </div>
  );
};
