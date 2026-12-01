import React, { useState } from "react";
import { CapitalSummary, CapitalApport, LocaleSetting } from "../types";
import {
  Wallet,
  Check,
  PlusCircle,
  Trash2,
  Plus,
  ShieldCheck,
  Building2,
  FileSpreadsheet,
  PiggyBank,
  Landmark,
  ShoppingBag,
  Package,
  Receipt,
  RotateCcw,
  Users,
} from "lucide-react";
import { Cascade } from "./shared/Cascade";
import { formatCurrency, formatDateLocale } from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import { StatCol } from "./shared/StatBar";
import { DataList, type DataListItem, libelleDuJour, Picto } from "./shared/DataList";
import { useOuvertureFiche } from "../lib/cibleRecherche";
import { Modal } from "./shared/Modal";
import { dateDuJour } from "../lib/dates";
import { symboleDeSaisie } from "../lib/affichageDevise";
import { useConfirmation } from "../hooks/useConfirmation";

/** L'icône de chaque poste de la trésorerie, dans la cascade. */
const ICONE_POSTE: Record<string, React.ReactNode> = {
  initial: <Landmark />,
  apports: <PiggyBank />,
  ventes: <ShoppingBag />,
  achats: <Package />,
  depenses: <Receipt />,
  remboursements: <RotateCcw />,
  salaires: <Users />,
};

interface CapitalViewProps {
  capital: CapitalSummary;
  apports: CapitalApport[];
  locale: LocaleSetting;
  onUpdateCapitalInitial: (amount: number) => void;
  onUpdateSeuil: (seuil: number) => void;
  onAddApport: (
    apport: Omit<CapitalApport, "id">,
  ) => void | Promise<{ error: string | null } | void>;
  onDeleteApport: (id: string) => void;
  onDownloadExcel?: () => void;
}

export const CapitalView: React.FC<CapitalViewProps> = ({
  capital,
  apports,
  locale,
  onUpdateCapitalInitial,
  onUpdateSeuil,
  onAddApport,
  onDeleteApport,
  onDownloadExcel,
}) => {
  const { confirmer, modaleConfirmation } = useConfirmation();
  const isNegative = capital.tresorerieGlobaleActuelle < 0;
  const isLow = capital.tresorerieGlobaleActuelle < capital.seuilAlerteTresorerie;

  const [isApportModalOpen, setIsApportModalOpen] = useState(false);
  const [montant, setMontant] = useState<string>("");
  const [source, setSource] = useState<string>("Injection Associé");
  const [note, setNote] = useState<string>("");
  const [date, setDate] = useState<string>(dateDuJour());

  // Champs éditables localement, synchronisés avec la valeur serveur,
  // et validés uniquement à la sortie du champ (onBlur) pour éviter
  // une écriture réseau à chaque frappe.
  const [seuilInput, setSeuilInput] = useState<string>(String(capital.seuilAlerteTresorerie));
  const [capitalInitialInput, setCapitalInitialInput] = useState<string>(
    String(capital.capitalInitial),
  );

  React.useEffect(() => {
    setSeuilInput(String(capital.seuilAlerteTresorerie));
  }, [capital.seuilAlerteTresorerie]);

  React.useEffect(() => {
    setCapitalInitialInput(String(capital.capitalInitial));
  }, [capital.capitalInitial]);

  const commitSeuil = () => {
    const num = Number(seuilInput);
    if (!isNaN(num) && num !== capital.seuilAlerteTresorerie) {
      onUpdateSeuil(num);
    } else {
      setSeuilInput(String(capital.seuilAlerteTresorerie));
    }
  };

  const commitCapitalInitial = () => {
    const num = Number(capitalInitialInput);
    if (!isNaN(num) && num !== capital.capitalInitial) {
      onUpdateCapitalInitial(num);
    } else {
      setCapitalInitialInput(String(capital.capitalInitial));
    }
  };

  /*
   * La fiche ne se ferme qu'une fois l'apport écrit : un refus ou une
   * coupure réseau gardent la saisie à l'écran, et un double clic ne
   * l'envoie pas deux fois.
   */
  const [ajoutEnCours, setAjoutEnCours] = useState(false);
  const [erreurAjout, setErreurAjout] = useState<string | null>(null);

  const handleSubmitApport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ajoutEnCours) return;
    const numMontant = parseFloat(montant);
    if (isNaN(numMontant) || numMontant <= 0) {
      setErreurAjout("Veuillez saisir un montant d’apport valide.");
      return;
    }

    setAjoutEnCours(true);
    setErreurAjout(null);
    let resultat: { error: string | null } | void;
    try {
      resultat = await onAddApport({
        date,
        montant: numMontant,
        source: source.trim() || "Injection Associé",
        note: note.trim(),
      });
    } catch {
      resultat = { error: "Connexion impossible. Vérifiez le réseau, puis réessayez." };
    }
    setAjoutEnCours(false);
    if (resultat && resultat.error) {
      setErreurAjout(resultat.error);
      return;
    }

    // Reset & close
    setMontant("");
    setNote("");
    setIsApportModalOpen(false);
  };

  /**
   * Les cinq postes qui composent la trésorerie disponible, dans l'ordre
   * du calcul. Aucune ligne n'est masquée quand elle vaut zéro : c'est un
   * état financier, et une ligne absente casserait l'addition que le
   * lecteur refait de tête jusqu'au total.
   */
  const composition: {
    key: string;
    label: string;
    hint?: string;
    sign: "+" | "−";
    value: number;
  }[] = [
    {
      key: "initial",
      label: "Capital initial",
      hint: "Fonds de départ de la boutique",
      sign: "+",
      value: capital.capitalInitial,
    },
    {
      key: "apports",
      label: "Apports en capital",
      hint:
        apports.length > 0 ? `${apports.length} apport${apports.length > 1 ? "s" : ""}` : undefined,
      sign: "+",
      value: capital.apportsTotal,
    },
    {
      key: "ventes",
      label: "Ventes encaissées",
      hint: "Hors crédits clients non réglés",
      sign: "+",
      value: capital.ventesTotalEncaisse,
    },
    {
      key: "achats",
      label: "Achats de stock réglés",
      hint: "Hors achats à crédit non réglés",
      sign: "−",
      value: capital.achatsTotal,
    },
    {
      key: "depenses",
      label: "Dépenses",
      hint: "Frais et retraits de caisse",
      sign: "−",
      value: capital.depensesVendeursTotal,
    },
    {
      key: "remboursements",
      label: "Remboursements clients",
      hint: "Argent ressorti de la caisse",
      sign: "−",
      value: capital.remboursementsTotal,
    },
    {
      key: "salaires",
      label: "Salaires versés",
      hint: "Avances et soldes remis",
      sign: "−",
      value: capital.salairesTotal,
    },
  ];

  const couverture =
    capital.seuilAlerteTresorerie > 0
      ? `${Math.round((capital.tresorerieGlobaleActuelle / capital.seuilAlerteTresorerie) * 100)} %`
      : "100 %";

  /** Une ligne de la liste ; sert aussi à ouvrir la fiche visée par une notification. */
  const versItemApport = (app: CapitalApport): DataListItem => ({
    id: app.id,
    groupe: libelleDuJour(app.date),
    leading: (
      <Picto ton="vert">
        <PiggyBank />
      </Picto>
    ),
    // La part de cet apport dans tout ce qui a été apporté.
    jauge:
      capital.apportsTotal > 0
        ? {
            part: app.montant / capital.apportsTotal,
            libelle: `${Math.round((app.montant / capital.apportsTotal) * 100)} % des apports`,
          }
        : undefined,
    primary: app.source,
    // La date est le titre du groupe : pas sur chaque ligne.
    meta: [app.note || null],
    amount: `+ ${formatCurrency(app.montant)}`,
    detailTitle: app.source,
    detailSubtitle: `Apport du ${formatDateLocale(app.date, locale)}`,
    details: [
      { label: "Date", value: formatDateLocale(app.date, locale) },
      { group: "Apport", label: "Source", value: app.source },
      { group: "Apport", prominent: true, label: "Montant", value: formatCurrency(app.montant) },
      { group: "Informations", label: "Note", value: app.note || "", hideIfEmpty: true },
    ],
    actions: (
      <button
        onClick={async () => {
          if (
            await confirmer(
              `Supprimer l'apport de ${formatCurrency(app.montant)} (${app.source}) ?`,
              { danger: true, libelle: "Supprimer" },
            )
          ) {
            onDeleteApport(app.id);
          }
        }}
        className="app-btn-danger sm:flex-none"
      >
        <Trash2 className="h-4 w-4" />
        Supprimer
      </button>
    ),
  });

  const ficheAOuvrir = useOuvertureFiche("capital", (id) => {
    const trouve = apports.find((x) => x.id === id);
    return trouve ? versItemApport(trouve) : null;
  });

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        icon={<Wallet className="h-5 w-5 text-muted-foreground" />}
        module="capital"
        title="Capital & trésorerie"
        subtitle="Ce qu'il vous reste en caisse, et le détail de ce qui l'a fait monter ou descendre."
        actions={
          <>
            {onDownloadExcel && (
              <button onClick={onDownloadExcel} className="app-btn-secondary w-full sm:w-auto">
                <FileSpreadsheet className="h-4 w-4" />
                Exporter
              </button>
            )}
            <button
              onClick={() => setIsApportModalOpen(true)}
              className="app-btn-primary w-full sm:w-auto"
            >
              <PlusCircle className="h-4 w-4" />
              Ajouter un apport
            </button>
          </>
        }
      />

      {/* Trésorerie disponible.
          Le bloc de fond coloré a disparu : c'est un filet à gauche et un
          badge de statut qui portent l'alerte, le reste de la carte reste
          blanc comme partout ailleurs. */}
      <div
        className={`app-grand-chiffre app-grand-chiffre--bloc app-feuille ${
          isNegative ? "app-grand-chiffre--danger" : isLow ? "app-grand-chiffre--warning" : ""
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Trésorerie disponible
            </div>
            <div
              className={`font-mono text-2xl font-semibold tabular-nums ${
                isNegative ? "t-danger" : "text-foreground"
              }`}
            >
              {formatCurrency(capital.tresorerieGlobaleActuelle)}
            </div>
          </div>

          <span
            className={`app-badge ${
              isNegative ? "app-badge-danger" : isLow ? "app-badge-warning" : "app-badge-success"
            }`}
          >
            {isNegative ? "Négative" : isLow ? "Sous le seuil" : "Saine"}
          </span>
        </div>

        <p className="mt-2 text-xs text-muted-foreground">
          {isNegative
            ? "Les dépenses et les achats dépassent les encaissements."
            : isLow
              ? `En dessous de votre seuil d'alerte, fixé à ${formatCurrency(capital.seuilAlerteTresorerie)}.`
              : "Au-dessus de votre seuil d'alerte."}
        </p>
      </div>

      {/* ── D'où vient la trésorerie ──
          Une cascade plutôt qu'un tableau : chaque poste fait avancer ou
          reculer le solde, et sa piste le montre — un pas vert vers la
          droite pour ce qui entre, un pas rouge vers la gauche pour ce
          qui sort, jusqu'à la trésorerie disponible, en plein. Les sept
          postes restent tous là, même à zéro : c'est un état financier,
          et l'addition doit pouvoir se refaire de tête. */}
      <section className="space-y-3" aria-labelledby="capital-composition">
        <div className="flex items-end justify-between gap-3 px-1">
          <div>
            <h3 id="capital-composition" className="text-base font-bold text-foreground">
              D&apos;où vient votre trésorerie
            </h3>
            <p className="text-xs text-muted-foreground">
              Chaque poste, et ce qu&apos;il fait au solde.
            </p>
          </div>
        </div>
        <Cascade
          format={formatCurrency}
          etapes={[
            ...composition.map((l) => ({
              cle: l.key,
              libelle: l.label,
              detail: l.hint,
              montant: l.sign === "+" ? l.value : -l.value,
              icone: ICONE_POSTE[l.key],
            })),
            {
              cle: "total",
              libelle: "Trésorerie disponible",
              detail: isNegative ? "Le solde est négatif" : "Ce qui est réellement en caisse",
              total: true,
              icone: <Wallet />,
            },
          ]}
        />
      </section>

      {/* Deux lectures de solidité, sorties de la carte « Couverture &
          santé » qui mélangeait indicateurs et rappel de formule. */}
      <div className="app-statbar grid-cols-1 sm:grid-cols-2">
        <StatCol
          label="Fonds propres"
          value={formatCurrency(capital.capitalInitial + capital.apportsTotal)}
          hint="Capital initial + apports"
          icon={<Building2 className="h-3.5 w-3.5" />}
        />
        <StatCol
          label="Couverture du seuil"
          value={couverture}
          hint={`Seuil fixé à ${formatCurrency(capital.seuilAlerteTresorerie)}`}
          alert={isLow}
          icon={<ShieldCheck className="h-3.5 w-3.5" />}
        />
      </div>

      {/* Réglages.
          Le fond initial et le seuil d'alerte étaient dispersés, l'un au
          fond d'une carte d'indicateur, l'autre dans le bandeau. Ce sont
          deux paramètres et non deux chiffres : ils sont réunis. */}
      <div className="app-card p-4 sm:p-5">
        <h3 className="app-section-title mb-3">Réglages</h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Capital initial ({symboleDeSaisie()})
            </label>
            <input
              type="number"
              value={capitalInitialInput}
              onChange={(e) => setCapitalInitialInput(e.target.value)}
              onBlur={commitCapitalInitial}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              className="app-field font-mono"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Le fond que vous aviez avant la première vente.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Seuil d'alerte ({symboleDeSaisie()})
            </label>
            <input
              type="number"
              value={seuilInput}
              onChange={(e) => setSeuilInput(e.target.value)}
              onBlur={commitSeuil}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              className="app-field font-mono"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              En dessous, la trésorerie est signalée comme basse.
            </p>
          </div>
        </div>
      </div>

      {/* Historique des apports — un registre : qui a remis de l'argent,
          quand, et pourquoi. Le motif complet s'ouvre au clic. */}
      <div className="app-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="app-section-title">
            <Building2 className="h-4 w-4" />
            Apports en capital
          </h3>
          <button
            onClick={() => setIsApportModalOpen(true)}
            className="app-btn-secondary w-full sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            Nouvel apport
          </button>
        </div>

        <DataList
          emptyLabel="Aucun apport enregistré pour le moment."
          /* Des jalons : chaque apport, et sa part dans le capital apporté. */
          allure="jalon"
          ouvrir={ficheAOuvrir}
          items={apports.map(versItemApport)}
        />
      </div>

      {/* ── Nouvel apport ── */}
      <Modal
        open={isApportModalOpen}
        onClose={() => {
          setIsApportModalOpen(false);
          setErreurAjout(null);
        }}
        dismissible={!ajoutEnCours}
        size="md"
        icon={<PlusCircle className="h-4 w-4" />}
        title="Enregistrer un apport"
        description="De l'argent injecté dans la boutique en dehors des ventes."
        footer={
          <>
            <button
              type="button"
              onClick={() => setIsApportModalOpen(false)}
              className="app-btn-secondary"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="apport-form"
              disabled={ajoutEnCours}
              className="app-btn-primary"
            >
              <Check className="h-4 w-4" />
              {ajoutEnCours ? "Enregistrement…" : "Valider l'apport"}
            </button>
          </>
        }
      >
        <form id="apport-form" onSubmit={handleSubmitApport} className="space-y-4">
          {erreurAjout && (
            <p role="alert" className="rounded-xl border border-danger-border p-3 text-sm t-danger">
              {erreurAjout}
            </p>
          )}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Montant de l'apport ({symboleDeSaisie()})
            </label>
            <input
              type="number"
              required
              min="1"
              placeholder="Ex : 100000"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              className="app-field font-mono"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Source</label>
            <input
              type="text"
              required
              placeholder="Ex : injection associé, prêt, réserve"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="app-field"
            />
          </div>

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

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Note (optionnel)
            </label>
            <textarea
              rows={2}
              placeholder="Motif, détails supplémentaires..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="app-field"
            />
          </div>
        </form>
      </Modal>
      {modaleConfirmation}
    </div>
  );
};
