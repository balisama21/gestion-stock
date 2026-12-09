import { focusInputIfAppropriate } from "../lib/inputFocus";
import React, { useState, useMemo, useRef } from "react";
import { Expense, Seller, LocaleSetting, StoreSettings } from "../types";
import { aUneEquipe, estResponsable } from "../lib/vendeurs";
import { useMarque } from "../hooks/useMarque";
import {
  ArrowRightLeft,
  Check,
  Save,
  Plus,
  Edit3,
  Trash2,
  Image as ImageIcon,
  Printer,
  Search,
  Download,
  Banknote as BilletPicto,
  Package as ColisPicto,
  Receipt as RecuPicto,
} from "lucide-react";
import { formatCurrency, formatDateLocale } from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import { SelecteurListe } from "./shared/SelecteurListe";
import { SelecteurPersonne } from "./shared/SelecteurPersonne";
import { cleDeListe } from "../lib/listes";
import type { Personne } from "../lib/personnes";
import { DataList, type DataListItem, libelleDuJour, Picto } from "./shared/DataList";
import { DateJour, Deux, Texte } from "./shared/Cellules";
import { adresseDocument, envoyerFichier, reduireImage } from "../lib/stockageFichiers";
import { Modal } from "./shared/Modal";
import { exporterPdf, exporterImage, imprimerDocument, nomDeFichier } from "../lib/documentExport";
import { reprendreApresDeploiement, messageDErreurExport } from "../lib/chunkRecovery";
import { PAPER_FORMATS, getPaperFormat, type PaperFormatId } from "../lib/paperFormats";
import { dateDuJour } from "../lib/dates";
import {
  FILTRE_CREATION,
  useFiltreInitial,
  useOuvertureFiche,
  useRechercheInitiale,
} from "../lib/cibleRecherche";
import { symboleDeSaisie } from "../lib/affichageDevise";
import { useConfirmation } from "../hooks/useConfirmation";
import photoTotal from "./depenses-total.webp";
import photoRetraits from "./depenses-retraits.webp";
import photoStock from "./depenses-stock.webp";
import photoFrais from "./depenses-frais.webp";
import "./depenses-lecture.css";

interface DepensesViewProps {
  expenses: Expense[];
  sellers: Seller[];
  locale: LocaleSetting;
  settings?: StoreSettings;
  /**
   * Les postes de dépenses de la boutique.
   *
   * Les trois types écrits en dur restent — ils disent la NATURE de la
   * sortie, et le bilan s'appuie dessus. Le poste, lui, dit à quoi
   * l'argent a servi : loyer, électricité, carburant. Les deux ne
   * répondent pas à la même question, et le second est nommé par la
   * boutique.
   */
  postes: { id: string; nom: string; parent_id: string | null }[];
  /** Ajouter un poste sans quitter la dépense. Absente, le sélecteur ne le propose pas. */
  onCreerPoste?: (nom: string) => Promise<{ id: string | null; error: string | null }>;
  /**
   * Qui peut avoir effectué la dépense : l'équipe, les fiches externes,
   * et les noms déjà saisis avant que les fiches n'existent.
   */
  personnes: Personne[];
  /** Créer une fiche « personne externe » depuis le formulaire. */
  onCreerPersonne?: (data: {
    nom: string;
    telephone: string;
    role: string | null;
  }) => Promise<{ personne: { id: string; nom: string } | null; error: string | null }>;
  /** Le nom que la boutique donne au champ. « Effectué par » par défaut. */
  libelleEffectuePar?: string;
  /** Les prestataires, pour dire à qui la dépense a été payée. */
  prestataires: { id: string; nom: string }[];
  /** La boutique active : les justificatifs sont rangés sous elle. */
  storeId: string | null;
  onAddExpense: (expense: {
    date: string;
    vendeur: string;
    /** Le compte de la personne, quand c'en est un. */
    membre_id?: string | null;
    /** Sa fiche externe, quand c'en est une. */
    personne_id?: string | null;
    type: "Achat de stock" | "Retrait d'argent" | "Autre dépense";
    montant: number;
    note: string;
    category_id?: string | null;
    provider_id?: string | null;
    justificatif?: string | null;
  }) => void | Promise<{ error: string | null } | void>;
  onEditExpense?: (updatedExpense: Expense) => void;
  onDeleteExpense?: (expenseId: string) => void;
}

export const DepensesView: React.FC<DepensesViewProps> = ({
  expenses,
  sellers,
  locale,
  settings,
  personnes,
  onCreerPersonne,
  onCreerPoste,
  libelleEffectuePar = "Effectué par",
  postes,
  prestataires,
  storeId,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
}) => {
  const { confirmer, modaleConfirmation } = useConfirmation();
  const marque = useMarque();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  // « Nouvelle dépense » depuis l'Accueil : la fenêtre s'ouvre en arrivant.
  useFiltreInitial("depenses", (f) => {
    if (f === FILTRE_CREATION) setIsModalOpen(true);
  });

  const rechercheRef = useRef<HTMLInputElement>(null);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  // Une notification peut viser une ligne précise : la recherche
  // s'ouvre alors remplie dessus. Voir `src/lib/cibleRecherche.ts`.
  useRechercheInitiale("depenses", setSearchTerm);
  const [sellerFilter, setSellerFilter] = useState("Tous");
  const [typeFilter, setTypeFilter] = useState("Tous");

  // Print & Report Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [selectedReportSeller, setSelectedReportSeller] = useState("all");
  const [reportPeriod, setReportPeriod] = useState<"today" | "month" | "all">("today");
  /**
   * Format de papier du journal. Il détermine la disposition — ticket en
   * pleine largeur ou bilan tabulaire —, la largeur exacte de l'aperçu et
   * le format proposé par la boîte d'impression, donc celui du PDF.
   */
  const [paperId, setPaperId] = useState<PaperFormatId>("t80");
  const paper = getPaperFormat(paperId);
  const isTicket = paper.layout === "ticket";

  // Form State
  const [date, setDate] = useState(dateDuJour());
  const [vendeur, setVendeur] = useState(sellers[0]?.nom || "");
  /**
   * Le NOM reste ce qui s'affiche et ce sur quoi les soldes en poche se
   * calculent ; les identifiants ne font que relier la ligne à une fiche.
   */
  const [membreId, setMembreId] = useState<string | null>(null);
  const [personneId, setPersonneId] = useState<string | null>(null);

  /**
   * Ce que chacune détient encore en caisse : une avance se prend sur ce
   * qu'on détient, et « 0 Ar en poche » évite un retrait impossible.
   */
  /** Une équipe dépense avec le responsable : le nom de qui a payé dit alors quelque chose. */
  const avecEquipe = aUneEquipe(sellers);

  const personnesAvecSolde = useMemo(
    () =>
      personnes.map((p) => {
        const s = sellers.find((v) => cleDeListe(v.nom) === cleDeListe(p.nom));
        // Le responsable n'a pas de poche à part : sa caisse est la boutique.
        return s && !estResponsable(s)
          ? { ...p, mention: `${formatCurrency(s.soldeNetEnPoche)} en poche` }
          : p;
      }),
    [personnes, sellers],
  );
  const [type, setType] = useState<"Achat de stock" | "Retrait d'argent" | "Autre dépense">(
    "Retrait d'argent",
  );
  // Vide au départ : 5 000 Ar proposés d'office finissaient enregistrés tels
  // quels quand on ne relisait pas. Le navigateur exige au moins 1.
  const [montant, setMontant] = useState(0);
  const [note, setNote] = useState("");
  const [poste, setPoste] = useState("");
  const [prestataire, setPrestataire] = useState("");
  const [justificatif, setJustificatif] = useState("");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);

  /**
   * La photo du reçu.
   *
   * Elle est réduite avant d'être envoyée : un commerçant photographie
   * sa facture d'électricité avec son téléphone, et cinq mégaoctets par
   * dépense rempliraient son forfait pour rien. Le seau « documents »
   * est privé — l'image ne s'ouvre que par une adresse signée, valable
   * une heure.
   */
  const envoyerJustificatif = async (fichier: File | undefined) => {
    if (!fichier || !storeId) return;
    setEnvoiEnCours(true);
    setErreurEnvoi(null);
    const reduit = await reduireImage(fichier);
    const { chemin, error } = await envoyerFichier("documents", storeId, "justificatifs", reduit);
    setEnvoiEnCours(false);
    if (error) setErreurEnvoi(error);
    else setJustificatif(chemin ?? "");
  };

  /** Le justificatif s'ouvre dans un onglet, le temps de le lire. */
  const ouvrirJustificatif = async (chemin: string) => {
    const { url } = await adresseDocument(chemin);
    if (url) window.open(url, "_blank", "noopener");
  };

  const todayStr = useMemo(() => dateDuJour(), []);
  const currentMonthStr = useMemo(() => todayStr.slice(0, 7), [todayStr]);

  /*
   * La fiche ne se ferme qu'une fois la dépense écrite. Elle se fermait
   * avant la réponse : un refus de la base ou une coupure réseau faisait
   * disparaître la saisie, et un double clic l'envoyait deux fois.
   */
  const [ajoutEnCours, setAjoutEnCours] = useState(false);
  const [erreurAjout, setErreurAjout] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ajoutEnCours) return;
    if (!vendeur || montant <= 0) {
      setErreurAjout(
        !vendeur ? "Choisissez qui a fait la dépense." : "Le montant doit être supérieur à zéro.",
      );
      return;
    }

    setAjoutEnCours(true);
    setErreurAjout(null);
    let resultat: { error: string | null } | void;
    try {
      resultat = await onAddExpense({
        date,
        vendeur,
        membre_id: membreId,
        personne_id: personneId,
        type,
        montant: Number(montant),
        note: note.trim(),
        category_id: poste || null,
        provider_id: prestataire || null,
        justificatif: justificatif || null,
      });
    } catch {
      resultat = { error: "Connexion impossible. Vérifiez le réseau, puis réessayez." };
    }
    setAjoutEnCours(false);
    if (resultat && resultat.error) {
      setErreurAjout(resultat.error);
      return;
    }

    setNote("");
    setMontant(0);
    setPoste("");
    setPrestataire("");
    setJustificatif("");
    setIsModalOpen(false);
  };

  // Filtered Expenses for Table
  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const matchSearch =
        e.vendeur.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.numero.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.note.toLowerCase().includes(searchTerm.toLowerCase());
      const matchSeller = sellerFilter === "Tous" || e.vendeur === sellerFilter;
      const matchType = typeFilter === "Tous" || e.type === typeFilter;
      return matchSearch && matchSeller && matchType;
    });
  }, [expenses, searchTerm, sellerFilter, typeFilter]);

  // Breakdown KPIs
  const totalDepenses = expenses.reduce((acc, e) => acc + e.montant, 0);
  const totalRetraits = expenses
    .filter((e) => e.type === "Retrait d'argent")
    .reduce((acc, e) => acc + e.montant, 0);
  const totalAchatsStock = expenses
    .filter((e) => e.type === "Achat de stock")
    .reduce((acc, e) => acc + e.montant, 0);
  const totalAutres = expenses
    .filter((e) => e.type === "Autre dépense")
    .reduce((acc, e) => acc + e.montant, 0);

  const reperes = [
    { cle: "total", titre: "Total des dépenses", valeur: totalDepenses, photo: photoTotal },
    { cle: "retraits", titre: "Retraits de caisse", valeur: totalRetraits, photo: photoRetraits },
    { cle: "stock", titre: "Achats de stock", valeur: totalAchatsStock, photo: photoStock },
    { cle: "frais", titre: "Autres frais", valeur: totalAutres, photo: photoFrais },
  ];
  const filtresActifs = searchTerm !== "" || sellerFilter !== "Tous" || typeFilter !== "Tous";

  // Filtered Data for Report Generator
  // Libellé de la période couverte, écrit une fois pour les deux
  // documents plutôt que répété dans chacun.
  const periodeLabel =
    reportPeriod === "today"
      ? `Journée du ${todayStr}`
      : reportPeriod === "month"
        ? `Mois de ${currentMonthStr}`
        : "Historique complet";

  const reportExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const matchSeller =
        selectedReportSeller === "all" ||
        e.vendeur.toLowerCase() === selectedReportSeller.toLowerCase();
      const matchPeriod =
        reportPeriod === "today"
          ? e.date === todayStr
          : reportPeriod === "month"
            ? e.date.startsWith(currentMonthStr)
            : true;
      return matchSeller && matchPeriod;
    });
  }, [expenses, selectedReportSeller, reportPeriod, todayStr, currentMonthStr]);

  const reportTotalAmount = useMemo(
    () => reportExpenses.reduce((acc, e) => acc + e.montant, 0),
    [reportExpenses],
  );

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
      const nom = nomDeFichier("Journal_depenses", reportPeriod);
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

  /** Une ligne de la liste ; sert aussi à ouvrir la fiche visée par une notification. */
  const versItemDepense = (e: Expense): DataListItem => ({
    id: e.id,
    groupe: libelleDuJour(e.date),
    // Le point de la frise : l'icône du type de dépense.
    leading:
      e.type === "Achat de stock" ? (
        <Picto ton="bleu">
          <ColisPicto />
        </Picto>
      ) : e.type === "Retrait d'argent" ? (
        <Picto ton="orange">
          <BilletPicto />
        </Picto>
      ) : (
        <Picto ton="rouge">
          <RecuPicto />
        </Picto>
      ),
    primary: e.note?.trim() || e.type,
    // La date est le titre du groupe : pas sur chaque ligne.
    meta: [e.note?.trim() ? e.type : null, avecEquipe ? e.vendeur : null],
    amount: `- ${formatCurrency(e.montant)}`,
    badge: (
      <span
        className={`app-badge ${
          e.type === "Achat de stock"
            ? "app-badge-info"
            : e.type === "Retrait d'argent"
              ? "app-badge-warning"
              : "app-badge-neutral"
        }`}
      >
        {e.type}
      </span>
    ),
    sousTitre: e.numero,
    cellules: {
      date: <DateJour iso={e.date} locale={locale} />,
      type: (
        <span
          className={`app-badge ${
            e.type === "Achat de stock"
              ? "app-badge-info"
              : e.type === "Retrait d'argent"
                ? "app-badge-warning"
                : "app-badge-neutral"
          }`}
        >
          {e.type}
        </span>
      ),
      payePar: <Texte valeur={e.vendeur || null} />,
      justificatif: e.justificatif ? <span className="app-cellule-bas">joint</span> : null,
      montant: <Deux haut={`− ${formatCurrency(e.montant)}`} tonHaut="danger" />,
    },
    detailTitle: e.note?.trim() || e.type,
    detailSubtitle: `Dépense ${e.numero}`,
    details: [
      { label: "Date", value: formatDateLocale(e.date, locale) },
      { label: "Référence", value: e.numero },
      { group: "Informations", label: "Vendeur", value: e.vendeur },
      { group: "Informations", label: "Type", value: e.type },
      { group: "Justificatif", label: "Note", value: e.note || "-", hideIfEmpty: true },
      ...(e.justificatif
        ? [
            {
              group: "Justificatif",
              label: "Reçu",
              value: (
                <button
                  type="button"
                  onClick={() => ouvrirJustificatif(e.justificatif as string)}
                  className="font-medium t-success hover:underline"
                >
                  Ouvrir la photo
                </button>
              ),
            },
          ]
        : []),
      { group: "Trésorerie", prominent: true, label: "Montant", value: formatCurrency(e.montant) },
      {
        group: "Trésorerie",
        label: "Effet sur la trésorerie",
        value: <span className="t-danger">{formatCurrency(e.impactTresorerieGlobale)}</span>,
      },
    ],
    actions: (
      <>
        {onEditExpense && (
          <button onClick={() => setEditingExpense(e)} className="app-btn-secondary">
            <Edit3 className="w-4 h-4" />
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
            className="app-btn-danger"
          >
            <Trash2 className="w-4 h-4" />
            Supprimer
          </button>
        )}
      </>
    ),
  });

  const ficheAOuvrir = useOuvertureFiche("depenses", (id) => {
    const trouve = expenses.find((x) => x.id === id);
    return trouve ? versItemDepense(trouve) : null;
  });

  return (
    <div className="lecture-depenses space-y-6 pb-10">
      <PageHeader
        icon={<ArrowRightLeft className="w-5 h-5 t-danger" />}
        module="depenses"
        title="Dépenses"
        subtitle={
          avecEquipe
            ? "Sorties d'argent et retraits de caisse de vos vendeurs."
            : "Les sorties d'argent de votre boutique."
        }
        actions={
          <>
            <button
              onClick={() => setIsReportModalOpen(true)}
              className="app-btn-secondary w-full sm:w-auto"
            >
              <Printer className="w-4 h-4" />
              Imprimer
            </button>
            <button
              onClick={() => setIsModalOpen(true)}
              className="app-btn-primary w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              Nouvelle dépense
            </button>
          </>
        }
      />

      <section aria-labelledby="depenses-reperes">
        <div className="lecture-depenses-entete">
          <h3 id="depenses-reperes">Vue d’ensemble</h3>
          <p>Toutes les dépenses</p>
        </div>
        <div className="lecture-depenses-reperes">
          {reperes.map(({cle,titre,valeur,photo}) => (
            <article className="lecture-depenses-repere" data-ton={cle} key={cle}>
              <div>
                <h4>{titre}</h4>
                <p>{formatCurrency(valeur)}</p>
              </div>
              <img src={photo} alt="" width="480" height="340" decoding="async" />
            </article>
          ))}
        </div>
      </section>

      <section className="lecture-depenses-filtres" aria-label="Filtres des dépenses">
        <div className="lecture-depenses-recherche">
          <label htmlFor="depenses-recherche">Rechercher</label>
          <div className="lecture-depenses-champ">
            <Search aria-hidden="true" />
            <input
              id="depenses-recherche"
              ref={rechercheRef}
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Motif, référence ou nom…"
            />
          </div>
        </div>
        <div className="lecture-depenses-select">
          <label htmlFor="depenses-filtre-type">Type de dépense</label>
          <select id="depenses-filtre-type" value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="Tous">Tous les types</option>
            <option value="Retrait d'argent">Retrait d’argent</option>
            <option value="Achat de stock">Achat de stock</option>
            <option value="Autre dépense">Autre dépense</option>
          </select>
        </div>
        {avecEquipe && (
          <div className="lecture-depenses-select">
            <label htmlFor="depenses-filtre-vendeur">{libelleEffectuePar}</label>
            <select id="depenses-filtre-vendeur" value={sellerFilter}
              onChange={(e) => setSellerFilter(e.target.value)}>
              <option value="Tous">Toute l’équipe</option>
              {sellers.map((s) => <option key={s.id} value={s.nom}>{s.nom}</option>)}
            </select>
          </div>
        )}
        {filtresActifs && (
          <button type="button" className="lecture-depenses-reset" onClick={() => {
            setSearchTerm("");
            setSellerFilter("Tous");
            setTypeFilter("Tous");
            focusInputIfAppropriate(rechercheRef.current);
          }}>Réinitialiser les filtres</button>
        )}
      </section>

      <section className="lecture-depenses-journal" aria-labelledby="depenses-journal">
        <header className="lecture-depenses-entete">
          <h3 id="depenses-journal">Journal des dépenses</h3>
          <p role="status">{filteredExpenses.length} {filteredExpenses.length === 1 ? "dépense affichée" : "dépenses affichées"}</p>
        </header>
        <DataList
          className="lecture-depenses-liste"
          emptyLabel="Aucune dépense ne correspond à ces filtres."
          /* Une frise : chaque dépense est un point sur la ligne du temps. */
          allure="chronologie"
          ouvrir={ficheAOuvrir}
          titrePrincipal="Dépense"
          colonnes={[
            { cle: "date", titre: "Date", largeur: "8.5rem" },
            { cle: "type", titre: "Type" },
            ...(avecEquipe ? [{ cle: "payePar", titre: "Payée par" }] : []),
            { cle: "justificatif", titre: "Reçu", align: "centre" as const, large: true },
            { cle: "montant", titre: "Montant", align: "droite" as const },
          ]}
          items={filteredExpenses.map(versItemDepense)}
        />
      </section>

      {/* ── Journal & relevé des dépenses ──
          Le document imprimable est conservé tel quel. */}
      {isReportModalOpen && (
        <Modal
          open
          onClose={() => setIsReportModalOpen(false)}
          size="3xl"
          icon={<Printer className="h-4 w-4" />}
          title="Journal des dépenses"
          description={selectedReportSeller === "all" ? "Tous les vendeurs" : selectedReportSeller}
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
          {/* Portée du document — masquée à l'impression. */}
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
                <option value="all">Tous les vendeurs</option>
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
                value={reportPeriod}
                onChange={(e) => setReportPeriod(e.target.value as any)}
                className="app-field-sm"
              >
                <option value="today">Aujourd'hui ({todayStr})</option>
                <option value="month">Ce mois-ci ({currentMonthStr})</option>
                <option value="all">Tout l'historique</option>
              </select>
            </div>
          </div>

          {/* ── Documents imprimables ──
                Même grammaire que la facture de vente : identité à
                gauche, référence du document à droite, encart de portée
                sur fond très léger, tableau à filets fins. */}
          {exportErreur && (
            <p className="no-print rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-sm t-danger">
              {exportErreur}
            </p>
          )}

          <div className="receipt-viewport flex items-start justify-start overflow-x-auto rounded-xl border border-border bg-background p-4">
            {isTicket ? (
              /* ── Ticket ── */
              <div
                ref={documentRef}
                className={`printable-receipt mx-auto min-w-0 w-full rounded-lg border border-slate-200 bg-white p-4 font-mono leading-relaxed text-slate-900 shadow-sm ${paperId === "t58" ? "text-[10px]" : "text-[11px]"}`}
                style={{ maxWidth: paper.previewWidth }}
              >
                <div className="space-y-0.5 text-center">
                  {settings?.logoUrl && (
                    <img
                      src={settings.logoUrl}
                      alt=""
                      className="mx-auto mb-2 h-12 w-12 rounded object-contain"
                    />
                  )}
                  <h2 className="text-[13px] font-bold uppercase tracking-wide text-slate-900">
                    {settings?.storeName || marque.nom}
                  </h2>
                  <p className="text-[10px] text-slate-500">
                    Tél. {settings?.phone || "+261 34 12 345 67"}
                  </p>
                </div>

                <div className="my-3 border-t border-dashed border-slate-300" />

                <p className="text-center text-[11px] font-bold uppercase tracking-wide text-slate-900">
                  Journal des dépenses
                </p>

                <div className="my-3 border-t border-dashed border-slate-300" />

                <dl className="space-y-0.5 text-[10px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Période</dt>
                    <dd className="min-w-0 text-right text-slate-900">{periodeLabel}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Vendeur</dt>
                    <dd className="min-w-0 text-right text-slate-900">
                      {selectedReportSeller === "all" ? "Tous" : selectedReportSeller}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Édité le</dt>
                    <dd className="text-slate-900">{new Date().toLocaleDateString("fr-FR")}</dd>
                  </div>
                </dl>

                <div className="my-3 border-t border-dashed border-slate-300" />

                {reportExpenses.length === 0 ? (
                  <p className="py-2 text-center text-[10px] italic text-slate-500">
                    Aucune dépense pour cette sélection.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {reportExpenses.map((e) => (
                      <div key={e.id}>
                        <p className="font-semibold text-slate-900">{e.type}</p>
                        <div className="flex justify-between gap-3 text-[10px] text-slate-600">
                          <span className="min-w-0">{e.vendeur}</span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(e.montant)}
                          </span>
                        </div>
                        <p className="text-[9px] text-slate-400">
                          {[formatDateLocale(e.date, locale), e.note].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="my-3 border-t border-dashed border-slate-300" />

                <div className="space-y-1 text-[10px]">
                  <div className="flex justify-between gap-3 border-b border-slate-900 pb-1 text-[13px] font-bold text-slate-900">
                    <span>TOTAL</span>
                    <span>{formatCurrency(reportTotalAmount)}</span>
                  </div>
                  <div className="flex justify-between gap-3 pt-1 text-slate-600">
                    <span>Lignes</span>
                    <span className="text-slate-900">{reportExpenses.length}</span>
                  </div>
                </div>
              </div>
            ) : (
              /* ── Journal A4 ── */
              <div
                ref={documentRef}
                className={`printable-receipt mx-auto min-w-0 w-full rounded-lg border border-slate-200 bg-white font-sans text-xs text-slate-900 shadow-sm ${paperId === "a5" ? "p-6" : "p-8"}`}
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
                      {settings?.address && (
                        <p className="text-[11px] text-slate-500">{settings.address}</p>
                      )}
                      {settings?.phone && (
                        <p className="text-[11px] text-slate-500">Tél. {settings.phone}</p>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1 sm:text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                      Journal des dépenses
                    </p>
                    <p className="text-lg font-bold tracking-tight text-slate-900">
                      {periodeLabel}
                    </p>
                    <dl className="space-y-0.5 pt-1 text-[11px] text-slate-500">
                      <div className="flex gap-2 sm:justify-end">
                        <dt>Édité le</dt>
                        <dd className="font-medium text-slate-700">
                          {new Date().toLocaleDateString("fr-FR")}
                        </dd>
                      </div>
                      <div className="flex gap-2 sm:justify-end">
                        <dt>Vendeur</dt>
                        <dd className="font-medium text-slate-700">
                          {selectedReportSeller === "all"
                            ? "Tous les vendeurs"
                            : selectedReportSeller}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </header>

                <section className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Lignes
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {reportExpenses.length}
                    </p>
                  </div>
                  <div className="min-w-0 sm:text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Total de la période
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {formatCurrency(reportTotalAmount)}
                    </p>
                  </div>
                </section>

                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-300 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Date</th>
                      <th className="py-2 px-2 font-semibold">Vendeur</th>
                      <th className="py-2 px-2 font-semibold">Type &amp; motif</th>
                      <th className="py-2 pl-2 text-right font-semibold">Montant</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center italic text-slate-500">
                          Aucune dépense enregistrée sur cette période.
                        </td>
                      </tr>
                    ) : (
                      reportExpenses.map((e, i) => (
                        <tr
                          key={e.id}
                          className={`border-b border-slate-100 ${i % 2 === 1 ? "bg-slate-50/70" : ""}`}
                        >
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                            {formatDateLocale(e.date, locale)}
                          </td>
                          <td className="px-2 py-2.5 text-slate-700">{e.vendeur}</td>
                          <td className="px-2 py-2.5">
                            <span className="font-medium text-slate-900">{e.type}</span>
                            {e.note && (
                              <span className="mt-0.5 block text-[10px] text-slate-400">
                                {e.note}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono font-medium tabular-nums text-slate-900">
                            {formatCurrency(e.montant)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {reportExpenses.length > 0 && (
                  <div className="flex justify-end">
                    <dl className="w-full max-w-[16rem] space-y-1.5 text-[11px]">
                      <div className="flex justify-between gap-4 text-slate-500">
                        <dt>Lignes</dt>
                        <dd className="font-mono tabular-nums text-slate-700">
                          {reportExpenses.length}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 border-t-2 border-slate-900 pt-2">
                        <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                          Total des dépenses
                        </dt>
                        <dd className="font-mono text-base font-bold tabular-nums text-slate-900">
                          {formatCurrency(reportTotalAmount)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* ── Nouvelle dépense ── */}
      <Modal
        open={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setErreurAjout(null);
        }}
        dismissible={!ajoutEnCours}
        size="md"
        icon={<ArrowRightLeft className="h-4 w-4" />}
        title="Nouvelle dépense"
        description="Une sortie de caisse imputée à un vendeur : retrait, achat urgent, frais de terrain."
        footer={
          <>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="app-btn-secondary"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="expense-add-form"
              disabled={ajoutEnCours}
              className="app-btn-primary"
            >
              <Check className="h-4 w-4" />
              {ajoutEnCours ? "Enregistrement…" : "Valider la dépense"}
            </button>
          </>
        }
      >
        <form id="expense-add-form" onSubmit={handleSubmit} className="space-y-4">
          {erreurAjout && (
            <p role="alert" className="rounded-xl border border-danger-border p-3 text-sm t-danger">
              {erreurAjout}
            </p>
          )}
          <div>
            <label htmlFor="depense-ajout-date" className="mb-1.5 block text-sm font-medium text-foreground">Date</label>
            <input id="depense-ajout-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="app-field font-mono"
            />
          </div>

          <SelecteurPersonne
            label={libelleEffectuePar}
            personnes={personnesAvecSolde}
            valeur={vendeur}
            requis
            onChange={(choix) => {
              setVendeur(choix.nom);
              setMembreId(choix.membreId);
              setPersonneId(choix.personneId);
            }}
            onCreer={onCreerPersonne}
          />

          <div>
            <label htmlFor="depense-ajout-type" className="mb-1.5 block text-sm font-medium text-foreground">Type</label>
            <select id="depense-ajout-type"
              value={type}
              onChange={(e: any) => setType(e.target.value)}
              className="app-field"
            >
              <option value="Retrait d'argent">Retrait d'argent (avance, commission)</option>
              <option value="Achat de stock">Achat de stock ou matériel d'urgence</option>
              <option value="Autre dépense">Autre dépense (transport, repas...)</option>
            </select>
          </div>

          {/* Le poste dit à quoi l'argent a servi, le type dit la nature
              de la sortie. Le premier appartient à la boutique, le
              second au bilan. */}
          <SelecteurListe
            id="dep-poste"
            label="Poste de dépense"
            options={postes.map((p) => ({ id: p.id, nom: p.nom }))}
            valeur={poste || null}
            onChange={(id) => setPoste(id ?? "")}
            onCreer={onCreerPoste}
            libelleVide="Non classée"
            placeholder="Loyer, transport, électricité…"
            aide={
              postes.length === 0
                ? "Aucun poste encore. Tapez-en un pour le créer, ou passez par Paramètres → Listes."
                : undefined
            }
          />

          {storeId && (
            <div>
              <label
                htmlFor="dep-recu"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Photo du reçu (optionnel)
              </label>
              <input
                id="dep-recu"
                type="file"
                accept="image/*"
                capture="environment"
                className="app-field"
                onChange={(e) => envoyerJustificatif(e.target.files?.[0])}
              />
              {envoiEnCours && (
                <p className="mt-1 text-xs text-muted-foreground">Envoi en cours…</p>
              )}
              {justificatif && !envoiEnCours && (
                <p className="mt-1 text-xs t-success">Reçu joint.</p>
              )}
              {erreurEnvoi && (
                <p role="alert" className="mt-1 text-xs t-danger">
                  {erreurEnvoi}
                </p>
              )}
            </div>
          )}

          {prestataires.length > 0 && (
            <div>
              <label
                htmlFor="dep-presta"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Payée à (optionnel)
              </label>
              <select
                id="dep-presta"
                value={prestataire}
                onChange={(e) => setPrestataire(e.target.value)}
                className="app-field"
              >
                <option value="">Personne en particulier</option>
                {prestataires.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="depense-ajout-montant" className="mb-1.5 block text-sm font-medium text-foreground">
              Montant ({symboleDeSaisie()})
            </label>
            <input id="depense-ajout-montant"
              type="number"
              required
              min="1"
              placeholder="0"
              value={montant || ""}
              onChange={(e) => setMontant(Number(e.target.value))}
              className="app-field font-mono"
            />
          </div>

          <div>
            <label htmlFor="depense-ajout-motif" className="mb-1.5 block text-sm font-medium text-foreground">Motif</label>
            <textarea id="depense-ajout-motif"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ex : transport livraison, avance commission"
              className="app-field"
            />
          </div>
        </form>
      </Modal>

      {/* ── Modification d'une dépense ── */}
      {editingExpense && (
        <Modal
          open
          onClose={() => setEditingExpense(null)}
          size="md"
          icon={<Edit3 className="h-4 w-4" />}
          title={`Dépense ${editingExpense.numero}`}
          description={editingExpense.vendeur}
          footer={
            <>
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                className="app-btn-secondary"
              >
                Annuler
              </button>
              <button type="submit" form="expense-edit-form" className="app-btn-primary">
                <Save className="h-4 w-4" />
                Enregistrer
              </button>
            </>
          }
        >
          <form
            id="expense-edit-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!onEditExpense) return;
              onEditExpense({
                ...editingExpense,
                impactTresorerieGlobale: -editingExpense.montant,
              });
              setEditingExpense(null);
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Date</label>
              <input
                type="date"
                required
                value={editingExpense.date}
                onChange={(ev) => setEditingExpense({ ...editingExpense, date: ev.target.value })}
                className="app-field font-mono"
              />
            </div>

            <SelecteurPersonne
              label={libelleEffectuePar}
              personnes={personnes}
              valeur={editingExpense.vendeur}
              onChange={(choix) =>
                setEditingExpense({
                  ...editingExpense,
                  vendeur: choix.nom,
                  membreId: choix.membreId,
                  personneId: choix.personneId,
                })
              }
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Type</label>
              <select
                value={editingExpense.type}
                onChange={(ev: any) =>
                  setEditingExpense({ ...editingExpense, type: ev.target.value })
                }
                className="app-field"
              >
                <option value="Retrait d'argent">Retrait d'argent (avance, commission)</option>
                <option value="Achat de stock">Achat de stock ou matériel d'urgence</option>
                <option value="Autre dépense">Autre dépense (transport, repas...)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Montant ({symboleDeSaisie()})
              </label>
              <input
                type="number"
                required
                min="1"
                value={editingExpense.montant}
                onChange={(ev) =>
                  setEditingExpense({ ...editingExpense, montant: Number(ev.target.value) })
                }
                className="app-field font-mono"
              />
            </div>

            {/* On classe souvent apres coup, une fois le recu retrouve. */}
            <SelecteurListe
              id="dep-edit-poste"
              label="Poste de dépense"
              options={postes.map((x) => ({ id: x.id, nom: x.nom }))}
              valeur={editingExpense.categoryId ?? null}
              onChange={(id) => setEditingExpense({ ...editingExpense, categoryId: id })}
              onCreer={onCreerPoste}
              libelleVide="Non classée"
              placeholder="Loyer, transport, électricité…"
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Motif</label>
              <textarea
                rows={2}
                value={editingExpense.note}
                onChange={(ev) => setEditingExpense({ ...editingExpense, note: ev.target.value })}
                className="app-field"
              />
            </div>
          </form>
        </Modal>
      )}
      {modaleConfirmation}
    </div>
  );
};
