import { focusInputIfAppropriate } from "../lib/inputFocus";
import React, { useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Loader2,
  Plus,
  Receipt,
  Search,
  Trash2,
  Undo2,
  Wallet,
  X,
} from "lucide-react";
import { PageHeader } from "./shared/PageHeader";
import { Modal } from "./shared/Modal";
import { SelecteurPersonne } from "./shared/SelecteurPersonne";
import { SelecteurListe } from "./shared/SelecteurListe";
import type { Personne } from "../lib/personnes";
import type { LocaleSetting } from "../types";
import { formatCurrency, formatDateLocale } from "../utils/formulas";
import {
  ficheDevise,
  formaterMontant,
  formaterTaux,
  type Devise,
  type DeviseBoutique,
} from "../lib/devises";
import type { NoteDeFrais, SaisieNoteDeFrais } from "../hooks/useNotesDeFrais";
import { useConfirmation } from "../hooks/useConfirmation";
import { cleDeListe } from "../lib/listes";
import "./notes-de-frais-ui.css";

type Statut = NoteDeFrais["statut"];
type Filtre = "toutes" | Statut;
type Resultat = Promise<{ error: string | null }>;

const STATUTS: Record<Statut, { libelle: string; badge: string }> = {
  a_valider: { libelle: "À valider", badge: "app-badge-warning" },
  validee: { libelle: "Validée", badge: "app-badge-info" },
  remboursee: { libelle: "Remboursée", badge: "app-badge-success" },
  refusee: { libelle: "Refusée", badge: "app-badge-danger" },
};

const FILTRES: readonly Filtre[] = ["toutes", "a_valider", "validee", "remboursee", "refusee"];

const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Petit visuel local, distinct de l'icône de navigation. */
const IllustrationJustificatifs = () => (
  <svg
    className="ndf-illustration"
    width="120"
    height="76"
    viewBox="0 0 120 76"
    aria-hidden="true"
    focusable="false"
  >
    <ellipse cx="65" cy="65" rx="43" ry="5" fill="var(--ndf-illustration-ombre)" />
    <rect
      x="19"
      y="19"
      width="44"
      height="42"
      rx="7"
      transform="rotate(-12 41 40)"
      fill="var(--ndf-illustration-papier)"
      stroke="var(--ndf-illustration-trait)"
      strokeWidth="1.5"
    />
    <path
      d="M43 12h37a4 4 0 0 1 4 4v44l-7-4-6 4-6-4-6 4-6-4-7 4V16a4 4 0 0 0-4-4Z"
      fill="var(--card)"
      stroke="var(--success)"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M54 23h18M54 31h13M54 39h9"
      stroke="var(--ndf-illustration-trait)"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <circle cx="86" cy="51" r="13" fill="var(--success)" />
    <path
      d="m80 51 4 4 7-8"
      fill="none"
      stroke="var(--card)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M99 21v8m-4-4h8"
      fill="none"
      stroke="var(--success)"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

interface Props {
  notes: NoteDeFrais[];
  peutGerer: boolean;
  moiId: string | null;
  monNom: string;
  locale: LocaleSetting;
  catalogue: Devise[];
  devises: DeviseBoutique[];
  principale: string;
  postes: { id: string; nom: string }[];
  personnes: Personne[];
  onCreerPersonne?: React.ComponentProps<typeof SelecteurPersonne>["onCreer"];
  onCreerPoste?: (nom: string) => Promise<{ id: string | null; error: string | null }>;
  onCreer: (s: SaisieNoteDeFrais) => Resultat;
  onModifier: (id: string, s: Partial<SaisieNoteDeFrais>) => Resultat;
  onSupprimer: (id: string) => Resultat;
  onDecider: (id: string, d: "validee" | "refusee" | "a_valider", motif?: string) => Resultat;
  onRembourser: (id: string, date: string) => Resultat;
}

export const NotesDeFraisView: React.FC<Props> = (p) => {
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [recherche, setRecherche] = useState("");
  const rechercheRef = useRef<HTMLInputElement>(null);
  const [edition, setEdition] = useState<NoteDeFrais | "nouvelle" | null>(null);
  const [detail, setDetail] = useState<NoteDeFrais | null>(null);

  // Enregistrés en devise de tenue, affichés dans la devise choisie par la boutique.
  const fmt = (n: number) => formatCurrency(n);
  const nomPoste = (id: string | null) => p.postes.find((x) => x.id === id)?.nom;

  const somme = (s: Statut) =>
    p.notes.filter((n) => n.statut === s).reduce((t, n) => t + Number(n.montant_converti), 0);
  const nb = (s: Statut) => p.notes.filter((n) => n.statut === s).length;
  const mois = aujourdhui().slice(0, 7);
  const rembourseMois = p.notes
    .filter((n) => n.statut === "remboursee" && (n.rembourse_le ?? "").startsWith(mois))
    .reduce((t, n) => t + Number(n.montant_converti), 0);

  const terme = cleDeListe(recherche);
  const filtresActifs = filtre !== "toutes" || recherche !== "";
  const visibles = p.notes.filter(
    (n) =>
      (filtre === "toutes" || n.statut === filtre) &&
      (!terme ||
        [n.motif, n.numero, n.beneficiaire, nomPoste(n.category_id)].some(
          (champ) => champ && cleDeListe(champ).includes(terme),
        )),
  );
  const detailFrais = detail ? (p.notes.find((n) => n.id === detail.id) ?? null) : null;
  const reperes = [
    {
      id: "attente",
      libelle: "À valider",
      montant: fmt(somme("a_valider")),
      indication: `${nb("a_valider")} en attente`,
    },
    {
      id: "validation",
      libelle: "À rembourser",
      montant: fmt(somme("validee")),
      indication: `${nb("validee")} validée${nb("validee") > 1 ? "s" : ""}`,
    },
    {
      id: "remboursement",
      libelle: "Remboursé ce mois",
      montant: fmt(rembourseMois),
      indication: "Sorti de la caisse",
    },
  ];

  return (
    <div className="lecture-ndf space-y-5 pb-10">
      <PageHeader
        icon={<Receipt className="w-5 h-5 t-success" />}
        module="notes_frais"
        title="Notes de frais"
        subtitle={
          p.peutGerer
            ? "Les dépenses avancées par l'équipe, à valider puis rembourser."
            : "Déclarez ce que vous avez payé de votre poche pour la boutique."
        }
        actions={
          <button type="button" onClick={() => setEdition("nouvelle")} className="app-btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nouvelle note
          </button>
        }
      />

      <section className="ndf-suivi" aria-labelledby="ndf-suivi-titre">
        <header className="ndf-suivi-entete">
          <div>
            <h3 id="ndf-suivi-titre">Suivi des remboursements</h3>
            <p>{p.peutGerer ? "Toutes les notes accessibles" : "Vos notes"}, sans filtre.</p>
          </div>
          <IllustrationJustificatifs />
        </header>
        <dl className="ndf-reperes">
          {reperes.map(({ id, libelle, montant, indication }) => (
            <div key={id} className="ndf-repere">
              <dt>{libelle}</dt>
              <dd className="ndf-repere-valeur">{montant}</dd>
              <dd className="ndf-repere-note">{indication}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="ndf-filtres" aria-label="Filtres des notes de frais">
        <div className="ndf-recherche">
          <label htmlFor="ndf-recherche">Rechercher</label>
          <div className="ndf-recherche-champ">
            <Search aria-hidden="true" />
            <input
              ref={rechercheRef}
              id="ndf-recherche"
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Motif, référence, nom ou poste…"
            />
          </div>
        </div>
        <div className="ndf-select">
          <label htmlFor="ndf-filtre-statut">Statut</label>
          <select
            id="ndf-filtre-statut"
            value={filtre}
            onChange={(e) => setFiltre(e.target.value as Filtre)}
          >
            {FILTRES.map((f) => (
              <option key={f} value={f}>
                {f === "toutes" ? "Toutes les notes" : STATUTS[f].libelle}
                {" ("}
                {f === "toutes" ? p.notes.length : nb(f)}
                {")"}
              </option>
            ))}
          </select>
        </div>
        {filtresActifs && (
          <button
            type="button"
            className="ndf-reinitialiser"
            onClick={() => {
              setRecherche("");
              setFiltre("toutes");
              focusInputIfAppropriate(rechercheRef.current);
            }}
          >
            Réinitialiser les filtres
          </button>
        )}
      </section>

      <section aria-labelledby="ndf-journal-titre">
        <header className="ndf-journal-entete">
          <h3 id="ndf-journal-titre">Journal des notes</h3>
          <p role="status">
            {visibles.length} {visibles.length === 1 ? "note affichée" : "notes affichées"}
          </p>
        </header>
        {visibles.length === 0 ? (
          <div className="ndf-vide">
            <Receipt aria-hidden="true" />
            <p>
              {p.notes.length === 0
                ? "Aucune note de frais pour le moment."
                : "Aucune note ne correspond à ces filtres."}
            </p>
            {p.notes.length === 0 && (
              <p>Utilisez « Nouvelle note » pour déclarer une dépense avancée.</p>
            )}
          </div>
        ) : (
          <ul role="list" className="ndf-journal">
            {visibles.map((n) => {
              const etrangere = n.devise !== p.principale;
              const fiche = ficheDevise(p.catalogue, n.devise);
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => setDetail(n)} className="ndf-ligne">
                    <span className="ndf-ligne-icone">
                      <Receipt aria-hidden="true" />
                    </span>
                    <span className="ndf-ligne-texte">
                      <span className="ndf-ligne-titre">{n.motif}</span>
                      <span className="ndf-ligne-meta">
                        {[
                          n.numero,
                          n.beneficiaire,
                          formatDateLocale(n.date, p.locale),
                          nomPoste(n.category_id),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="ndf-ligne-montant">
                      {fmt(Number(n.montant_converti))}
                      {etrangere && (
                        <span className="ndf-ligne-meta">
                          {formaterMontant(Number(n.montant), fiche)}
                        </span>
                      )}
                    </span>
                    <span className={`ndf-ligne-statut app-badge ${STATUTS[n.statut].badge}`}>
                      {STATUTS[n.statut].libelle}
                    </span>
                    <ChevronRight className="ndf-ligne-chevron" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {edition && (
        <FormulaireNote
          note={edition === "nouvelle" ? null : edition}
          {...p}
          fmt={fmt}
          onFermer={() => setEdition(null)}
        />
      )}

      {detailFrais && (
        <DetailNote
          note={detailFrais}
          {...p}
          fmt={fmt}
          nomPoste={nomPoste(detailFrais.category_id)}
          onFermer={() => setDetail(null)}
          onEditer={() => {
            setEdition(detailFrais);
            setDetail(null);
          }}
        />
      )}
    </div>
  );
};

const FormulaireNote: React.FC<
  Props & { note: NoteDeFrais | null; fmt: (n: number) => string; onFermer: () => void }
> = ({ note, onFermer, fmt, ...p }) => {
  const [date, setDate] = useState(note?.date ?? aujourdhui());
  const [beneficiaire, setBeneficiaire] = useState(note?.beneficiaire ?? p.monNom);
  const [membreId, setMembreId] = useState<string | null>(note?.membre_id ?? null);
  const [personneId, setPersonneId] = useState<string | null>(note?.personne_id ?? null);
  const [motif, setMotif] = useState(note?.motif ?? "");
  const [poste, setPoste] = useState<string | null>(note?.category_id ?? null);
  const [montant, setMontant] = useState(note ? String(note.montant) : "");
  const [devise, setDevise] = useState(note?.devise ?? p.principale);
  const [justificatif, setJustificatif] = useState(note?.justificatif ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const choix = useMemo(() => {
    const codes = [
      p.principale,
      ...p.devises.filter((d) => d.actif && !d.principale).map((d) => d.code),
    ];
    return Array.from(new Set(codes));
  }, [p.devises, p.principale]);

  const montantNum = Number(montant.replace(",", "."));
  const taux =
    devise === p.principale ? 1 : Number(p.devises.find((d) => d.code === devise)?.taux ?? 0);

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!beneficiaire.trim() || !motif.trim() || !(montantNum > 0)) {
      setErreur("Bénéficiaire, motif et un montant supérieur à zéro sont obligatoires.");
      return;
    }
    setEnCours(true);
    const saisie: SaisieNoteDeFrais = {
      date,
      beneficiaire: beneficiaire.trim(),
      membre_id: membreId,
      personne_id: personneId,
      motif: motif.trim(),
      category_id: poste,
      montant: montantNum,
      devise,
      justificatif: justificatif.trim() || null,
    };
    const r = note ? await p.onModifier(note.id, saisie) : await p.onCreer(saisie);
    setEnCours(false);
    if (r.error) setErreur(r.error);
    else onFermer();
  };

  return (
    <Modal
      open
      onClose={onFermer}
      title={note ? `Modifier ${note.numero ?? "la note"}` : "Nouvelle note de frais"}
      description="Une dépense payée de votre poche pour la boutique. Elle sera remboursée après validation."
      icon={<Receipt className="h-5 w-5" />}
      size="lg"
      footer={
        <>
          <button type="button" onClick={onFermer} className="app-btn-secondary">
            Annuler
          </button>
          <button
            type="submit"
            form="form-note-frais"
            disabled={enCours}
            className="app-btn-primary"
          >
            {enCours && <Loader2 className="h-4 w-4 animate-spin" />}
            {note ? "Enregistrer" : "Envoyer pour validation"}
          </button>
        </>
      }
    >
      <form id="form-note-frais" onSubmit={enregistrer} className="ndf-form">
        {erreur && (
          <p
            role="alert"
            className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-sm t-danger"
          >
            {erreur}
          </p>
        )}
        <fieldset className="ndf-form-groupe">
          <legend>Dépense avancée</legend>
          <div className="ndf-form-champs">
            <div>
              <label
                htmlFor="ndf-motif"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Motif *
              </label>
              <input
                id="ndf-motif"
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                placeholder="Taxi pour livraison, fournitures de bureau…"
                className="app-field"
                required
              />
            </div>
            <div className="ndf-form-montant">
              <div>
                <label
                  htmlFor="ndf-montant"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Montant payé *
                </label>
                <input
                  id="ndf-montant"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={montant}
                  onChange={(e) => setMontant(e.target.value)}
                  className="app-field font-mono"
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="ndf-devise"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Devise
                </label>
                <select
                  id="ndf-devise"
                  value={devise}
                  onChange={(e) => setDevise(e.target.value)}
                  className="app-field"
                >
                  {choix.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {devise !== p.principale && montantNum > 0 && taux > 0 && (
              <p className="ndf-form-conversion">
                ≈ {fmt(montantNum * taux)} au taux du jour (1 {devise} = {formaterTaux(taux)}). Le
                taux est figé à l'enregistrement.
              </p>
            )}
            <div className="ndf-form-personne-date">
              <div>
                <label
                  htmlFor="ndf-date"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Date de la dépense
                </label>
                <input
                  id="ndf-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="app-field"
                />
              </div>
              <SelecteurPersonne
                id="ndf-personne"
                label="Payé par (à rembourser à)"
                personnes={p.personnes}
                valeur={beneficiaire}
                requis
                onChange={(c) => {
                  setBeneficiaire(c.nom);
                  setMembreId(c.membreId);
                  setPersonneId(c.personneId);
                }}
                onCreer={p.onCreerPersonne}
              />
            </div>
          </div>
        </fieldset>
        <fieldset className="ndf-form-groupe">
          <legend>Classement et justificatif</legend>
          <div className="ndf-form-champs">
            <SelecteurListe
              id="ndf-poste"
              label="Poste de dépense"
              options={p.postes}
              valeur={poste}
              onChange={setPoste}
              onCreer={p.onCreerPoste}
              libelleVide="Non classée"
              placeholder="Transport, repas, fournitures…"
            />
            <div>
              <label
                htmlFor="ndf-justif"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >
                Justificatif
              </label>
              <input
                id="ndf-justif"
                value={justificatif}
                onChange={(e) => setJustificatif(e.target.value)}
                placeholder="N° de ticket, facture ou lien"
                className="app-field"
              />
            </div>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
};

const DetailNote: React.FC<
  Props & {
    note: NoteDeFrais;
    fmt: (n: number) => string;
    nomPoste?: string;
    onFermer: () => void;
    onEditer: () => void;
  }
> = ({ note, fmt, nomPoste, onFermer, onEditer, ...p }) => {
  const { confirmer, modaleConfirmation } = useConfirmation();
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const [dateRemb, setDateRemb] = useState(aujourdhui());
  const mienne = note.created_by === p.moiId;
  const etrangere = note.devise !== p.principale;

  const agir = async (f: () => Resultat, fermer = false) => {
    setEnCours(true);
    setErreur(null);
    const r = await f();
    setEnCours(false);
    if (r.error) setErreur(r.error);
    else if (fermer) onFermer();
  };

  const lignes: [string, React.ReactNode][] = [
    ["Payé par", note.beneficiaire],
    ["Date", formatDateLocale(note.date, p.locale)],
    ["Poste", nomPoste],
    ["Justificatif", note.justificatif],
    ["Motif du refus", note.statut === "refusee" ? note.motif_refus : null],
    ["Remboursée le", note.rembourse_le ? formatDateLocale(note.rembourse_le, p.locale) : null],
  ];

  const peutSupprimer =
    (mienne && note.statut === "a_valider") ||
    (p.peutGerer && note.statut !== "remboursee") ||
    (mienne && note.statut === "refusee");

  return (
    <Modal
      open
      onClose={onFermer}
      title={note.motif}
      description={note.numero ?? "Note de frais"}
      icon={<Receipt className="h-5 w-5" />}
      size="md"
      detail
      footer={
        peutSupprimer ? (
          <>
            {note.statut === "a_valider" && (
              <button type="button" onClick={onEditer} className="app-btn-secondary">
                Modifier
              </button>
            )}
            <button
              type="button"
              disabled={enCours}
              onClick={async () => {
                if (
                  await confirmer(`Supprimer la note ${note.numero ?? ""} ?`, {
                    danger: true,
                    libelle: "Supprimer",
                  })
                )
                  agir(() => p.onSupprimer(note.id), true);
              }}
              className="app-btn-danger"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Supprimer
            </button>
          </>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <div className="ndf-detail-montant">
          <div>
            <p>Montant de la note</p>
            <strong>{fmt(Number(note.montant_converti))}</strong>
            {etrangere && (
              <p className="ndf-form-conversion">
                {formaterMontant(Number(note.montant), ficheDevise(p.catalogue, note.devise))} ×{" "}
                {formaterTaux(Number(note.taux))}
              </p>
            )}
          </div>
          <span className={`app-badge ${STATUTS[note.statut].badge}`}>
            {STATUTS[note.statut].libelle}
          </span>
        </div>
        <dl className="divide-y divide-border border-y border-border">
          {lignes
            .filter(([, v]) => v !== null && v !== undefined && v !== "")
            .map(([k, v]) => (
              <div key={k} className="ndf-detail-ligne px-3 py-2 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium text-foreground">{v}</dd>
              </div>
            ))}
        </dl>

        {erreur && (
          <p
            role="alert"
            className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-sm t-danger"
          >
            {erreur}
          </p>
        )}

        {p.peutGerer && note.statut === "a_valider" && refus === null && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={enCours}
              onClick={() => agir(() => p.onDecider(note.id, "validee"))}
              className="app-btn-primary"
            >
              <Check className="h-4 w-4" />
              Valider
            </button>
            <button
              type="button"
              disabled={enCours}
              onClick={() => setRefus("")}
              className="app-btn-secondary"
            >
              <X className="h-4 w-4" />
              Refuser
            </button>
          </div>
        )}

        {refus !== null && (
          <div className="space-y-2">
            <label htmlFor="ndf-refus" className="block text-sm font-medium text-foreground">
              Pourquoi refuser ? (facultatif, visible par le déclarant)
            </label>
            <input
              id="ndf-refus"
              value={refus}
              onChange={(e) => setRefus(e.target.value)}
              className="app-field"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setRefus(null)} className="app-btn-ghost">
                Annuler
              </button>
              <button
                type="button"
                disabled={enCours}
                onClick={() =>
                  agir(() => p.onDecider(note.id, "refusee", refus)).then(() => setRefus(null))
                }
                className="app-btn-danger"
              >
                Confirmer le refus
              </button>
            </div>
          </div>
        )}

        {p.peutGerer && note.statut === "validee" && (
          <div className="space-y-2 rounded-xl border border-border p-3">
            <p className="text-sm text-foreground">
              Rembourser {fmt(Number(note.montant_converti))} à {note.beneficiaire}. Une dépense est
              créée et sort de la caisse.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={dateRemb}
                onChange={(e) => setDateRemb(e.target.value)}
                aria-label="Date du remboursement"
                className="app-field-sm w-40"
              />
              <button
                type="button"
                disabled={enCours}
                onClick={() => agir(() => p.onRembourser(note.id, dateRemb))}
                className="app-btn-primary"
              >
                {enCours ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wallet className="h-4 w-4" />
                )}
                Rembourser
              </button>
              <button
                type="button"
                disabled={enCours}
                onClick={() => agir(() => p.onDecider(note.id, "a_valider"))}
                className="app-btn-ghost"
              >
                <Undo2 className="h-4 w-4" />
                Remettre à valider
              </button>
            </div>
          </div>
        )}

        {p.peutGerer && note.statut === "refusee" && (
          <button
            type="button"
            disabled={enCours}
            onClick={() => agir(() => p.onDecider(note.id, "a_valider"))}
            className="app-btn-ghost"
          >
            <Undo2 className="h-4 w-4" />
            Remettre à valider
          </button>
        )}

        {note.statut === "remboursee" && (
          <p className="text-xs text-muted-foreground">
            Le remboursement figure dans les Dépenses. Supprimer cette dépense remet la note «
            Validée ».
          </p>
        )}
      </div>
      {modaleConfirmation}
    </Modal>
  );
};
