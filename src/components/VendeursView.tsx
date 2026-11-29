import React, { useState, useMemo, useRef } from "react";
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
  const [activeSellerModal, setActiveSellerModal] = useState<Seller | null>(null);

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
    <div className="space-y-6">
      <PageHeader
        icon={<Users className="h-5 w-5 text-muted-foreground" />}
        module="vendeurs"
        title="Vendeurs"
        subtitle={
          seul
            ? "Suivez ici l'activité de vos vendeurs dès qu'ils rejoignent la boutique."
            : "Ce que chaque vendeur a vendu, ce qu'il a dépensé, et ce qui lui reste en poche."
        }
        actions={
          seul ? undefined : (
            <>
              <button
                onClick={() => {
                  setSelectedReportSeller("all");
                  setIsReportModalOpen(true);
                }}
                className="app-btn-secondary"
                title="Imprimer ou télécharger le bilan d'activité vendeur"
              >
                <Printer className="h-4 w-4" />
                Relevé &amp; bilan
              </button>

              <button onClick={() => setIsAddModalOpen(true)} className="app-btn-primary">
                <UserPlus className="h-4 w-4" />
                Inviter un vendeur
              </button>
            </>
          )
        }
      />

      {seul ? (
        /* ── Seul dans sa boutique ──
           Pas de vendeur à suivre : le responsable encaisse lui-même,
           son argent est déjà dans la caisse. Aucun solde, aucun
           classement — ils ne diraient rien de vrai. On dit ce que la
           page fera, et comment y arriver. */
        <section className="app-card px-5 py-8 text-center sm:px-8 sm:py-10">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <UserPlus className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold text-foreground">
            Vous vendez seul pour l&apos;instant
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Vos ventes sont à votre nom et l&apos;argent encaissé va directement dans votre
            trésorerie : il n&apos;y a pas de solde « en poche » à suivre.
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Invitez un vendeur : vous verrez ici ce qu&apos;il vend, ce qu&apos;il dépense et
            l&apos;argent qu&apos;il doit vous remettre.
          </p>
          <div className="mt-5 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
            <button onClick={() => setIsAddModalOpen(true)} className="app-btn-primary">
              <UserPlus className="h-4 w-4" />
              Inviter un vendeur
            </button>
            {onVoirVentes && (
              <button onClick={onVoirVentes} className="app-btn-secondary">
                <DollarSign className="h-4 w-4" />
                {responsable && responsable.totalVentesNombre > 0
                  ? `Voir mes ventes (${responsable.totalVentesNombre})`
                  : "Voir mes ventes"}
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* Ce que l'équipe détient et n'a pas rendu : le chiffre qui
              décide s'il faut aller récupérer de l'argent. Posé seul,
              avant tout le reste. */}
          <div className="app-grand-chiffre app-feuille">
            <div className="min-w-0">
              <div className="mb-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Argent détenu par l&apos;équipe
              </div>
              <div className="font-mono text-xl font-semibold tabular-nums text-foreground">
                {formatCurrency(totalPocheEquipe)}
              </div>
            </div>
            <div className="shrink-0 text-right text-xs text-muted-foreground">
              {equipe.length} collaborateur{equipe.length > 1 ? "s" : ""}
            </div>
          </div>

          {/* Les deux composantes de ce solde, en second rang. */}
          <div className="app-statbar grid-cols-1 sm:grid-cols-2">
            <StatCol
              label="Ventes de l'équipe"
              value={formatCurrency(totalVentesEquipe)}
              hint={`${nombreVentesEquipe} vente${nombreVentesEquipe > 1 ? "s" : ""}`}
              icon={<DollarSign className="h-3.5 w-3.5" />}
            />
            <StatCol
              label="Dépenses & retraits"
              value={formatCurrency(totalDepensesEquipe)}
              hint="Payés par l'équipe sur sa caisse"
              icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
            />
          </div>

          {/* Une ligne par collaborateur : le nom et son rôle, son
              activité résumée, ce qu'il détient à droite. Le clic ouvre
              sa fiche. Le responsable vient à part, en dernier : il vend
              aussi, mais n'a rien à rendre. */}
          <div className="app-card overflow-hidden">
            <div className="app-list">
              {equipe.map((v) => (
                <div key={v.id} className="app-list-row gap-3">
                  <AvatarModifiable nom={v.nom} taille={36} />

                  <button
                    type="button"
                    onClick={() => setActiveSellerModal(v)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="app-list-primary truncate">{v.nom}</span>
                        <span
                          className={`app-badge shrink-0 px-2 py-0.5 text-[10.5px] ${
                            natureDe(v) === "sans_compte" ? "app-badge-neutral" : "app-badge-info"
                          }`}
                        >
                          {libelleNature(v)}
                        </span>
                      </span>
                      <span className="app-list-secondary block">
                        {[
                          `${v.totalVentesNombre} vente${v.totalVentesNombre > 1 ? "s" : ""}`,
                          `${formatCurrency(v.totalVentesMontant)} vendus`,
                          v.totalDepenses > 0
                            ? `${formatCurrency(v.totalDepenses)} de dépenses`
                            : null,
                          v.totalAvancesSurCaisse > 0
                            ? `${formatCurrency(v.totalAvancesSurCaisse)} d'avance gardée`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-2 sm:gap-3">
                      <span className="text-right">
                        <span className="block font-mono text-base font-medium tabular-nums text-foreground">
                          {formatCurrency(v.soldeNetEnPoche)}
                        </span>
                        <span className="app-list-secondary block">
                          {v.soldeNetEnPoche < 0 ? "à lui rendre" : "en poche"}
                        </span>
                      </span>
                      {v.statut === "Inactif" && (
                        <span className="app-badge app-badge-neutral">Inactif</span>
                      )}
                      <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground/50 sm:block" />
                    </span>
                  </button>

                  {/* Seul un membre se retire de l'équipe : un nom sans
                      compte n'a pas d'accès à retirer. */}
                  {natureDe(v) === "membre" ? (
                    <button
                      type="button"
                      onClick={async () => {
                        if (
                          // Ce geste retire un MEMBRE de l'équipe : il perd l'accès
                          // à la boutique. Rien de ce qu'il a enregistré ne
                          // disparaît — la question doit le dire.
                          await confirmer(
                            `Retirer « ${v.nom} » de l'équipe ?
Il ne pourra plus ouvrir la boutique. Ses ventes, dépenses et remises restent enregistrées.`,
                            { titre: "Retirer de l'équipe", danger: true, libelle: "Retirer" },
                          )
                        ) {
                          onDeleteSeller(v.id);
                        }
                      }}
                      className="app-btn-icon h-9 w-9 shrink-0"
                      title="Retirer de l'équipe"
                      aria-label={`Retirer ${v.nom} de l'équipe`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : (
                    <span className="h-9 w-9 shrink-0" aria-hidden="true" />
                  )}
                </div>
              ))}

              {responsable && (
                <div className="app-list-row gap-3 bg-muted/30">
                  <AvatarModifiable nom={responsable.nom} taille={36} />
                  <button
                    type="button"
                    onClick={() => setActiveSellerModal(responsable)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="app-list-primary truncate">{responsable.nom}</span>
                        <span className="app-badge app-badge-neutral shrink-0 px-2 py-0.5 text-[10.5px]">
                          Responsable
                        </span>
                      </span>
                      <span className="app-list-secondary block">
                        {`${responsable.totalVentesNombre} vente${
                          responsable.totalVentesNombre > 1 ? "s" : ""
                        } · encaissé directement en caisse`}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 sm:gap-3">
                      <span className="text-right">
                        <span className="block font-mono text-base font-medium tabular-nums text-foreground">
                          {formatCurrency(responsable.totalVentesMontant)}
                        </span>
                        <span className="app-list-secondary block">vendus</span>
                      </span>
                      <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground/50 sm:block" />
                    </span>
                  </button>
                  <span className="h-9 w-9 shrink-0" aria-hidden="true" />
                </div>
              )}
            </div>
          </div>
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
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Adresse e-mail
            </label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="vendeur@exemple.com"
              className="app-field"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Rôle</label>
            <select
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
          onClose={() => setActiveSellerModal(null)}
          size="3xl"
          icon={<Users className="h-4 w-4" />}
          title={activeSellerModal.nom}
          description={
            estResponsable(activeSellerModal)
              ? "Vos ventes et dépenses. Encaissées directement en caisse : rien à rendre."
              : "Journal des ventes et des dépenses de ce vendeur."
          }
          bodyClassName="space-y-5"
          headerAside={
            <div className="flex items-center gap-2">
              {/* Proposé seulement à qui peut encaisser : inutile de
                  montrer un geste que la base refusera. */}
              {onAddRemise && !estResponsable(activeSellerModal) && (
                <button
                  onClick={() => ouvrirRemise(activeSellerModal)}
                  className="app-btn-secondary h-9 px-3 text-xs"
                  style={{ minHeight: "36px" }}
                  title="Enregistrer l'argent que ce vendeur vous a rendu"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Remise
                </button>
              )}
              <button
                onClick={() => {
                  setSelectedReportSeller(activeSellerModal.nom);
                  setIsReportModalOpen(true);
                }}
                className="app-btn-secondary h-9 px-3 text-xs"
                style={{ minHeight: "36px" }}
                title="Générer le relevé d'activité de ce vendeur"
              >
                <Printer className="h-3.5 w-3.5" />
                Relevé
              </button>
            </div>
          }
        >
          {/* Indicateurs du vendeur, dans le même bandeau que les listes.
              La colonne des avances n'apparaît que si la personne en a
              pris sur sa caisse : une colonne à zéro n'apprend rien et
              prend la place des autres. */}
          <div
            className={`app-statbar grid-cols-2 ${
              estResponsable(activeSellerModal)
                ? "sm:grid-cols-3"
                : activeSellerModal.totalAvancesSurCaisse > 0
                  ? "sm:grid-cols-6"
                  : "sm:grid-cols-5"
            }`}
          >
            <StatCol
              label="Ventes"
              value={formatCurrency(activeSellerModal.totalVentesMontant)}
              hint={`${activeSellerSales.length} opération${activeSellerSales.length > 1 ? "s" : ""}`}
            />
            <StatCol
              label="Marge générée"
              value={formatCurrency(totalMarginGenerated)}
              hint="Bénéfice magasin"
            />
            <StatCol
              label="Dépenses"
              value={formatCurrency(activeSellerModal.totalDepenses)}
              hint={`${activeSellerExpenses.length} retrait${activeSellerExpenses.length > 1 ? "s" : ""}`}
            />
            {/* Le responsable encaisse dans sa propre caisse : ni
                remise, ni avance, ni solde à rendre ne le concernent. */}
            {!estResponsable(activeSellerModal) && (
              <>
                <StatCol
                  label="Rendu à la caisse"
                  value={formatCurrency(activeSellerModal.totalRemis)}
                  hint={`${remises.filter((r) => r.vendeur === activeSellerModal.nom).length} remise${
                    remises.filter((r) => r.vendeur === activeSellerModal.nom).length > 1 ? "s" : ""
                  }`}
                />
                {activeSellerModal.totalAvancesSurCaisse > 0 && (
                  <StatCol
                    label="Avance gardée"
                    value={formatCurrency(activeSellerModal.totalAvancesSurCaisse)}
                    hint="Sur salaire, prise ici"
                  />
                )}
                <StatCol
                  label="Solde en poche"
                  value={formatCurrency(activeSellerModal.soldeNetEnPoche)}
                  hint={
                    activeSellerModal.soldeNetEnPoche < 0
                      ? "la boutique lui doit"
                      : "reste à rendre"
                  }
                />
              </>
            )}
          </div>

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

              <div className="relative sm:w-56">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher..."
                  className="app-field-sm pl-9"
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

                <div className="app-card overflow-hidden">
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

                <div className="app-card overflow-hidden">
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
                autoFocus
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
