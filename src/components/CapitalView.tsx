import React, { useState } from "react";
import { CapitalSummary, CapitalApport, LocaleSetting } from "../types";
import {
  Wallet,
  Check,
  PlusCircle,
  Trash2,
  Plus,
  FileSpreadsheet,
  PiggyBank,
  Landmark,
  ShoppingBag,
  Package,
  Receipt,
  RotateCcw,
  Users,
} from "lucide-react";
import { formatCurrency, formatDateLocale } from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import { DataList, type DataListItem, libelleDuJour } from "./shared/DataList";
import { useOuvertureFiche } from "../lib/cibleRecherche";
import { Modal } from "./shared/Modal";
import { dateDuJour } from "../lib/dates";
import { symboleDeSaisie } from "../lib/affichageDevise";
import { useConfirmation } from "../hooks/useConfirmation";
import photoTresorerie from "./capital-tresorerie.webp";
import photoFonds from "./capital-fonds.webp";
import photoSeuil from "./capital-seuil.webp";
import photoRegistre from "./capital-registre.webp";
import "./capital-lecture.css";

/** L’icône de chaque poste de la trésorerie. */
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
  onDetailTresorerie?: () => void;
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
  onDetailTresorerie,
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
   * Les sept postes qui composent la trésorerie disponible, dans l'ordre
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

  // Même total que l’ancienne cascade : somme des postes, dans leur ordre.
  const soldeComposition = composition.reduce(
    (solde, poste) => solde + (poste.sign === "+" ? poste.value : -poste.value),
    0,
  );
  const familles = [
    { titre: "Fonds et encaissements", signe: "+", ton: "entrees" },
    { titre: "Sorties d’argent", signe: "−", ton: "sorties" },
  ] as const;

  const couverture =
    capital.seuilAlerteTresorerie > 0
      ? `${Math.round((capital.tresorerieGlobaleActuelle / capital.seuilAlerteTresorerie) * 100)} %`
      : "100 %";

  /** Une ligne de la liste ; sert aussi à ouvrir la fiche visée par une notification. */
  const versItemApport = (app: CapitalApport): DataListItem => ({
    id: app.id,
    groupe: libelleDuJour(app.date),
    amountHint:
      capital.apportsTotal > 0
        ? `${Math.round((app.montant / capital.apportsTotal) * 100)} % des apports`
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
    <div className="lecture-capital space-y-6 pb-12">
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

      <section className="lecture-capital-reperes" aria-label="Repères de trésorerie">
        <article
          className="lecture-capital-repere"
          data-ton={isNegative ? "danger" : isLow ? "alerte" : "solde"}
          data-principal="true"
        >
          <div className="lecture-capital-repere-texte">
            <h3>Trésorerie disponible</h3>
            {onDetailTresorerie ? (
              <button type="button" onClick={onDetailTresorerie} className="block text-left hover:underline">
                <span className="lecture-capital-valeur block">{formatCurrency(capital.tresorerieGlobaleActuelle)}</span>
                <span className="mb-2 block text-sm font-medium text-primary">Voir le détail du solde →</span>
              </button>
            ) : (
              <p className="lecture-capital-valeur">{formatCurrency(capital.tresorerieGlobaleActuelle)}</p>
            )}
            <span className={`app-badge ${
              isNegative ? "app-badge-danger" : isLow ? "app-badge-warning" : "app-badge-success"
            }`}>
              {isNegative ? "Négative" : isLow ? "Sous le seuil" : "Saine"}
            </span>
            <p className="lecture-capital-repere-note">
              {isNegative
                ? "La trésorerie est en dessous de zéro."
                : isLow
                  ? `Seuil d’alerte : ${formatCurrency(capital.seuilAlerteTresorerie)}.`
                  : "Au-dessus de votre seuil d’alerte."}
            </p>
          </div>
          <img src={photoTresorerie} alt="" width="480" height="360" decoding="async" />
        </article>
        <article className="lecture-capital-repere" data-ton="fonds">
          <div className="lecture-capital-repere-texte">
            <h3>Fonds propres</h3>
            <p className="lecture-capital-valeur">{formatCurrency(capital.capitalInitial + capital.apportsTotal)}</p>
            <p className="lecture-capital-repere-note">Capital initial + apports</p>
          </div>
          <img src={photoFonds} alt="" width="480" height="360" decoding="async" />
        </article>
        <article className="lecture-capital-repere" data-ton={isLow ? "alerte" : "seuil"}>
          <div className="lecture-capital-repere-texte">
            <h3>Couverture du seuil</h3>
            <p className="lecture-capital-valeur">{couverture}</p>
            <p className="lecture-capital-repere-note">Seuil fixé à {formatCurrency(capital.seuilAlerteTresorerie)}</p>
          </div>
          <img src={photoSeuil} alt="" width="480" height="360" decoding="async" />
        </article>
      </section>

      <section className="lecture-capital-composition" aria-labelledby="capital-composition">
        <header>
          <h3 id="capital-composition" className="lecture-capital-titre">D’où vient votre trésorerie</h3>
          <p>Les fonds et encaissements d’un côté, les sorties d’argent de l’autre.</p>
        </header>
        <div className="lecture-capital-familles">
          {familles.map((famille) => (
            <section key={famille.ton} className="lecture-capital-famille" data-ton={famille.ton} aria-labelledby={`capital-${famille.ton}`}>
              <h4 id={`capital-${famille.ton}`}>{famille.titre}</h4>
              <ul role="list">
                {composition.filter((ligne) => ligne.sign === famille.signe).map((ligne) => {
                  const montantSigne = ligne.sign === "+" ? ligne.value : -ligne.value;
                  const retire = montantSigne < 0 || Object.is(montantSigne, -0);
                  return (
                    <li key={ligne.key} className="lecture-capital-ligne">
                      <span className="lecture-capital-picto" aria-hidden="true">{ICONE_POSTE[ligne.key]}</span>
                      <div>
                        <span>{ligne.label}</span>
                        {ligne.hint && <small>{ligne.hint}</small>}
                      </div>
                      <strong>{retire ? "−" : "+"} {formatCurrency(Math.abs(montantSigne))}</strong>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <p className="lecture-capital-total">
          <span>Solde des mouvements ci-dessus</span>
          <strong>{soldeComposition < 0 ? "− " : ""}{formatCurrency(Math.abs(soldeComposition))}</strong>
        </p>
      </section>

      {/* Réglages.
          Le fond initial et le seuil d'alerte étaient dispersés, l'un au
          fond d'une carte d'indicateur, l'autre dans le bandeau. Ce sont
          deux paramètres et non deux chiffres : ils sont réunis. */}
      <section className="lecture-capital-reglages" aria-labelledby="capital-reglages">
        <h3 id="capital-reglages" className="lecture-capital-titre mb-3">Réglages de trésorerie</h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="capital-initial" className="mb-1.5 block text-sm font-medium text-foreground">
              Capital initial ({symboleDeSaisie()})
            </label>
            <input
              type="number"
              id="capital-initial"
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
            <label htmlFor="capital-seuil" className="mb-1.5 block text-sm font-medium text-foreground">
              Seuil d'alerte ({symboleDeSaisie()})
            </label>
            <input
              type="number"
              id="capital-seuil"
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
      </section>

      <section className="lecture-capital-registre" aria-labelledby="capital-registre">
        <header className="lecture-capital-registre-entete">
          <img src={photoRegistre} alt="" width="480" height="320" decoding="async" loading="lazy" />
          <div>
            <h3 id="capital-registre" className="lecture-capital-titre">Apports en capital</h3>
            <p>Retrouvez qui a ajouté des fonds, quand et pour quel motif.</p>
          </div>
          <button
            onClick={() => setIsApportModalOpen(true)}
            className="app-btn-secondary"
          >
            <Plus className="h-4 w-4" />
            Nouvel apport
          </button>
        </header>

        <DataList
          emptyLabel="Aucun apport enregistré pour le moment."
          className="lecture-capital-registre-liste"
          allure="jalon"
          ouvrir={ficheAOuvrir}
          items={apports.map(versItemApport)}
        />
      </section>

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
            <label htmlFor="capital-apport-montant" className="mb-1.5 block text-sm font-medium text-foreground">
              Montant de l'apport ({symboleDeSaisie()})
            </label>
            <input
              type="number"
              required
              min="1"
              placeholder="Ex : 100000"
              id="capital-apport-montant"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              className="app-field font-mono"
            />
          </div>

          <div>
            <label htmlFor="capital-apport-source" className="mb-1.5 block text-sm font-medium text-foreground">Source</label>
            <input
              type="text"
              required
              placeholder="Ex : injection associé, prêt, réserve"
              id="capital-apport-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="app-field"
            />
          </div>

          <div>
            <label htmlFor="capital-apport-date" className="mb-1.5 block text-sm font-medium text-foreground">Date</label>
            <input
              type="date"
              required
              id="capital-apport-date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="app-field font-mono"
            />
          </div>

          <div>
            <label htmlFor="capital-apport-note" className="mb-1.5 block text-sm font-medium text-foreground">
              Note (optionnel)
            </label>
            <textarea
              rows={2}
              placeholder="Motif, détails supplémentaires..."
              id="capital-apport-note"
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
