import { canAutoFocusInput } from "../lib/inputFocus";
import React, { useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Banknote,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  ReceiptText,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { PageHeader } from "./shared/PageHeader";
import { Modal } from "./shared/Modal";
import { formatCurrency, formatDateLocale } from "../utils/formulas";
import type { LocaleSetting } from "../types";
import type { StoreMemberWithProfile } from "../hooks/useStoreMembers";
import {
  CLASSE_STATUT,
  decalerMois,
  demandesEnAttente,
  depassement,
  libelleMois,
  libelleStatut,
  libelleType,
  moisCourant,
  nomVoisin,
  situations,
  totauxDuMois,
  type PaiementSalaire,
  type Salaire,
  type SituationSalaire,
  type StatutPaiement,
  type TypePaiement,
} from "../lib/salaires";
import { AvatarModifiable } from "./shared/ChoixAvatar";
import { useConfirmation } from "../hooks/useConfirmation";
import "./salaires-lecture.css";

/** Le même repère visuel pour la synthèse et la fiche individuelle. */
function IllustrationPaie() {
  return (
    <svg
      className="salaire-vignette"
      viewBox="0 0 100 76"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="48" cy="38" r="32" className="salaire-vignette-halo" />
      <path className="salaire-vignette-secondaire" d="M19 27h34l-8 40H11z" />
      <path className="salaire-vignette-papier" d="M38 11h35v54l-6-4-6 4-6-4-6 4-6-4-5 4z" />
      <path d="M45 22h19m-19 8h19m-19 8h11m-11 9h8" />
      <circle className="salaire-vignette-pastille" cx="75" cy="55" r="13" />
      <path className="salaire-vignette-coche" d="m70.5 55 3.4 3.7 5.4-6.5" />
    </svg>
  );
}

interface SalairesViewProps {
  salaires: Salaire[];
  paiements: PaiementSalaire[];
  /** Les noms déjà connus de la boutique, pour les suggestions de saisie. */
  nomsConnus: string[];
  membres: StoreMemberWithProfile[];
  locale: LocaleSetting;
  /** Faux pour un employé : il lit sa situation, il ne décide de rien. */
  peutGerer: boolean;
  onAddSalaire: (data: {
    employe: string;
    poste?: string | null;
    montant: number;
    debut_le: string;
    user_id?: string | null;
  }) => Promise<{ error: string | null }>;
  onDeleteSalaire: (id: string) => Promise<{ error: string | null }>;
  onAddPaiement: (data: {
    employe: string;
    type: TypePaiement;
    montant: number;
    periode: string;
    statut: StatutPaiement;
    user_id?: string | null;
    motif?: string | null;
    depuis_la_caisse_du_vendeur?: boolean;
  }) => Promise<{ error: string | null }>;
  onUpdatePaiement: (
    id: string,
    data: {
      statut?: StatutPaiement;
      motif_refus?: string | null;
      depuis_la_caisse_du_vendeur?: boolean;
    },
  ) => Promise<{ error: string | null }>;
  onDeletePaiement: (id: string) => Promise<{ error: string | null }>;
}

/**
 * Les salaires, côté responsable.
 *
 * ── Pourquoi un sélecteur de mois et aucune clôture ──
 *
 * Le module est entièrement tourné vers un mois : la masse salariale,
 * les avances et le reste à payer n'ont de sens que rapportés à une
 * période. Mais il n'y a AUCUNE opération de fin de mois à lancer.
 * Octobre commence parce qu'on demande à voir octobre, et il est vide
 * parce qu'aucune ligne n'y est encore imputée. Une clôture est une
 * procédure qu'on oublie ; un sélecteur de mois ne s'oublie pas.
 *
 * ── Ce que cet écran ne fait pas ──
 *
 * Il ne filtre rien. Les règles de lecture sont en base : ce qu'un
 * employé n'a pas le droit de voir ne lui parvient jamais. Les boutons
 * absents quand `peutGerer` est faux sont une politesse, pas une
 * sécurité — la base refuserait de toute façon.
 */
export const SalairesView: React.FC<SalairesViewProps> = ({
  salaires,
  paiements,
  nomsConnus,
  membres,
  locale,
  peutGerer,
  onAddSalaire,
  onDeleteSalaire,
  onAddPaiement,
  onUpdatePaiement,
  onDeletePaiement,
}) => {
  const [periode, setPeriode] = useState(moisCourant());
  const [ficheOuverte, setFicheOuverte] = useState<string | null>(null);
  const [modaleFiche, setModaleFiche] = useState(false);
  const [versementPour, setVersementPour] = useState<SituationSalaire | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const moisPrecedent = useRef<HTMLButtonElement>(null);

  const liste = useMemo(
    () => situations(salaires, paiements, periode),
    [salaires, paiements, periode],
  );
  const totaux = useMemo(() => totauxDuMois(liste), [liste]);
  const situationOuverte = liste.find((s) => s.employe === ficheOuverte) ?? null;

  // Les demandes qui attendent, tous mois confondus : une demande pour
  // le mois prochain ne doit pas disparaître parce qu'on regarde ce
  // mois-ci.
  const enAttente = useMemo(() => demandesEnAttente(paiements), [paiements]);

  const agir = async (promesse: Promise<{ error: string | null }>) => {
    const { error } = await promesse;
    setErreur(error);
    return !error;
  };

  const decider = (id: string, statut: StatutPaiement) => agir(onUpdatePaiement(id, { statut }));

  return (
    <div className="lecture-salaires space-y-5 pb-6">
      <PageHeader
        icon={<Wallet className="h-5 w-5 t-success" />}
        module="salaires"
        title="Salaires"
        subtitle="Suivez les versements et ce qu’il reste à payer à votre équipe."
        actions={
          peutGerer ? (
            <button type="button" onClick={() => setModaleFiche(true)} className="app-btn-primary">
              <Plus aria-hidden="true" className="h-4 w-4" />
              Nouvelle fiche
            </button>
          ) : undefined
        }
      />

      {erreur && (
        <p className="salaire-erreur t-danger" role="alert">
          {erreur}
        </p>
      )}

      <section className="salaire-periode" aria-label="Période de paie">
        <div className="salaire-periode-titre">
          <CalendarDays aria-hidden="true" />
          <span>Période de paie</span>
        </div>
        <div className="salaire-mois" role="group" aria-label="Navigation par mois">
          <button
            ref={moisPrecedent}
            type="button"
            onClick={() => setPeriode(decalerMois(periode, -1))}
            className="app-btn-icon salaire-fleche-mois"
            aria-label="Mois précédent"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <time dateTime={periode.slice(0, 7)} aria-live="polite">
            {libelleMois(periode)}
          </time>
          <button
            type="button"
            onClick={() => setPeriode(decalerMois(periode, 1))}
            className="app-btn-icon salaire-fleche-mois"
            aria-label="Mois suivant"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {periode !== moisCourant() && (
          <button
            type="button"
            className="salaire-mois-courant"
            onClick={() => {
              setPeriode(moisCourant());
              moisPrecedent.current?.focus();
            }}
          >
            Revenir au mois en cours
          </button>
        )}
      </section>

      <section className="salaire-recap" aria-label="Résumé de la paie du mois">
        <div className="salaire-recap-principal">
          <div className="min-w-0">
            <p className="salaire-indice">Reste à payer</p>
            <p className="salaire-grand-montant">{formatCurrency(totaux.resteAPayer)}</p>
            <p className="salaire-note">
              {liste.length} employé{liste.length > 1 ? "s" : ""}
            </p>
          </div>
          <IllustrationPaie />
        </div>
        <dl className="salaire-recap-details">
          <div>
            <dt>Masse salariale</dt>
            <dd>
              <strong>{formatCurrency(totaux.masseSalariale)}</strong>
              <span className="salaire-note">Engagement du mois</span>
            </dd>
          </div>
          <div>
            <dt>Déjà versé</dt>
            <dd>
              <strong>{formatCurrency(totaux.verse)}</strong>
              <span className="salaire-note">Avances et soldes remis</span>
            </dd>
          </div>
        </dl>
      </section>

      {/* Les demandes restent visibles quelle que soit la période consultée. */}
      {enAttente.length > 0 && (
        <section className="salaire-section" aria-label="Demandes en attente">
          <header className="salaire-section-entete">
            <h3>
              Demandes en attente{" "}
              <span className="app-badge app-badge-warning">{enAttente.length}</span>
            </h3>
            <p>Tous les mois</p>
          </header>
          <ul className="salaire-liste" role="list">
            {enAttente.map((d) => (
              <li key={d.id} className="salaire-demande">
                <span className="salaire-identite">
                  <strong>{d.employe}</strong>
                  <span className="salaire-note">
                    {[
                      libelleMois(d.periode),
                      d.motif || null,
                      formatDateLocale(d.demande_le.slice(0, 10), locale),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>

                <span className="salaire-colonne-montant">
                  <strong>{formatCurrency(Number(d.montant))}</strong>
                  <span className="salaire-note">{d.numero}</span>
                </span>

                {peutGerer && (
                  <div className="salaire-demande-actions">
                    <button
                      type="button"
                      onClick={() => decider(d.id, "approuvee")}
                      className="app-btn-secondary"
                      aria-label={`Approuver la demande de ${d.employe}`}
                    >
                      <Check className="h-4 w-4 t-success" aria-hidden="true" />
                      Approuver
                    </button>
                    <button
                      type="button"
                      onClick={() => decider(d.id, "refusee")}
                      className="app-btn-ghost"
                      aria-label={`Refuser la demande de ${d.employe}`}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      Refuser
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="salaire-section" aria-label="Fiches de salaire">
        <header className="salaire-section-entete">
          <h3>Fiches de salaire</h3>
          {liste.length > 0 && <p>Ouvrez une fiche pour voir le détail des versements.</p>}
        </header>
        {liste.length === 0 ? (
          <div className="salaire-vide">
            <ReceiptText aria-hidden="true" />
            <p>
              <strong>Aucune fiche pour {libelleMois(periode)}.</strong>
            </p>
            {peutGerer && (
              <p>Un nom suffit pour créer une fiche, même si la personne n’a pas de compte.</p>
            )}
          </div>
        ) : (
          <ul className="salaire-liste" role="list">
            {liste.map((s) => (
              <li key={s.employe} className="salaire-fiche">
                <AvatarModifiable nom={s.employe} taille={34} />

                <button
                  type="button"
                  onClick={() => setFicheOuverte(s.employe)}
                  className="salaire-ouvrir-fiche"
                  aria-haspopup="dialog"
                >
                  <span className="salaire-identite">
                    <strong>{s.employe}</strong>
                    <span className="salaire-note">
                      {[
                        s.poste,
                        s.salaire > 0 ? `Salaire ${formatCurrency(s.salaire)}` : "Sans fiche",
                        s.avances > 0 ? `Avancé ${formatCurrency(s.avances)}` : null,
                        s.soldes > 0 ? `Soldé ${formatCurrency(s.soldes)}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {(s.enAttente.length > 0 || s.parti) && (
                      <span className="salaire-badges">
                        {s.enAttente.length > 0 && (
                          <span className="app-badge app-badge-warning">
                            {s.enAttente.length} demande{s.enAttente.length > 1 ? "s" : ""}
                          </span>
                        )}
                        {s.parti && <span className="app-badge app-badge-neutral">Parti</span>}
                      </span>
                    )}
                  </span>
                  <span className="salaire-colonne-montant">
                    <strong className={s.resteAPayer < 0 ? "t-danger" : undefined}>
                      {formatCurrency(s.resteAPayer)}
                    </strong>
                    <span className="salaire-note">Reste à payer</span>
                  </span>
                  <ChevronRight className="salaire-fiche-chevron" aria-hidden="true" />
                </button>

                {peutGerer && s.salaire > 0 && (
                  <button
                    type="button"
                    onClick={() => setVersementPour(s)}
                    className="app-btn-secondary salaire-verser-direct hidden shrink-0 sm:inline-flex"
                    title={`Verser de l'argent à ${s.employe}`}
                  >
                    <Banknote className="h-4 w-4" aria-hidden="true" />
                    Verser
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {situationOuverte && (
        <FicheEmploye
          situation={situationOuverte}
          salaires={salaires}
          periode={periode}
          locale={locale}
          peutGerer={peutGerer}
          onClose={() => setFicheOuverte(null)}
          onVerser={() => {
            setVersementPour(situationOuverte);
            setFicheOuverte(null);
          }}
          onDecider={decider}
          onDeletePaiement={(id) => agir(onDeletePaiement(id))}
          onDeleteSalaire={(id) => agir(onDeleteSalaire(id))}
        />
      )}

      {modaleFiche && (
        <NouvelleFiche
          nomsConnus={nomsConnus}
          membres={membres}
          onClose={() => setModaleFiche(false)}
          onValider={async (data) => {
            if (await agir(onAddSalaire(data))) setModaleFiche(false);
          }}
        />
      )}

      {versementPour && (
        <Versement
          situation={versementPour}
          periode={periode}
          onClose={() => setVersementPour(null)}
          onValider={async (data) => {
            if (await agir(onAddPaiement({ ...data, statut: "versee" }))) setVersementPour(null);
          }}
        />
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────
// LA FICHE D'UN EMPLOYÉ
// ─────────────────────────────────────────────────────────────────────

const FicheEmploye: React.FC<{
  situation: SituationSalaire;
  salaires: Salaire[];
  periode: string;
  locale: LocaleSetting;
  peutGerer: boolean;
  onClose: () => void;
  onVerser: () => void;
  onDecider: (id: string, statut: StatutPaiement) => Promise<boolean>;
  onDeletePaiement: (id: string) => Promise<boolean>;
  onDeleteSalaire: (id: string) => Promise<boolean>;
}> = ({
  situation: s,
  salaires,
  periode,
  locale,
  peutGerer,
  onClose,
  onVerser,
  onDecider,
  onDeletePaiement,
  onDeleteSalaire,
}) => {
  const { confirmer, modaleConfirmation } = useConfirmation();
  const [optionsOuvertes, setOptionsOuvertes] = useState(false);
  const optionsId = useId();
  // L'historique complet des salaires de cette personne : c'est lui qui
  // permet de relire un mois ancien avec le montant de l'époque.
  const historique = salaires
    .filter((x) => x.employe.trim().toLowerCase() === s.employe.trim().toLowerCase())
    .sort((a, b) => b.debut_le.localeCompare(a.debut_le));

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={<Wallet className="h-4 w-4" />}
      title={s.employe}
      description={[s.poste, libelleMois(periode)].filter(Boolean).join(" · ")}
      footer={
        peutGerer && s.salaire > 0 ? (
          <button onClick={onVerser} className="app-btn-primary">
            <Banknote className="h-4 w-4" />
            Verser
          </button>
        ) : undefined
      }
    >
      <div className="salaire-fiche-corps space-y-5">
        <section className="salaire-recap" aria-label="Résumé de cette fiche de salaire">
          <div className="salaire-recap-principal">
            <div className="min-w-0">
              <p className="salaire-indice">Reste à payer</p>
              <p className="salaire-grand-montant">{formatCurrency(s.resteAPayer)}</p>
              {s.resteAPayer < 0 && <p className="salaire-note">Avancé au-delà du salaire</p>}
            </div>
            <IllustrationPaie />
          </div>
          <dl className="salaire-recap-details">
            <div>
              <dt>Salaire du mois</dt>
              <dd>
                <strong>{formatCurrency(s.salaire)}</strong>
              </dd>
            </div>
            <div>
              <dt>Déjà versé</dt>
              <dd>
                <strong>{formatCurrency(s.verse)}</strong>
              </dd>
            </div>
          </dl>
        </section>

        {/* Une dette qui se reporte ne doit pas se deviner. */}
        {s.resteAPayer < 0 && (
          <p className="app-card px-4 py-3 text-sm leading-relaxed text-muted-foreground">
            Vous lui avez avancé {formatCurrency(-s.resteAPayer)} de plus que son salaire de ce
            mois. Pour que la dette ne se perde pas, imputez ce surplus au mois suivant en
            enregistrant le versement sur cette période-là.
          </p>
        )}

        {s.approuveNonVerse > 0 && (
          <p className="app-card px-4 py-3 text-sm leading-relaxed text-muted-foreground">
            {formatCurrency(s.approuveNonVerse)} sont approuvés mais pas encore remis. La caisse ne
            bouge qu&apos;au moment du versement.
          </p>
        )}

        <section className="salaire-section" aria-label="Mouvements du mois">
          <header className="salaire-section-entete">
            <h3>Mouvements du mois</h3>
            <p>
              {s.lignes.length} mouvement{s.lignes.length === 1 ? "" : "s"}
            </p>
          </header>
          {s.lignes.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Aucun mouvement sur {libelleMois(periode)}.
            </p>
          ) : (
            <ul className="salaire-liste" role="list">
              {s.lignes.map((l) => (
                <li key={l.id} className="salaire-demande salaire-fiche-mouvement">
                  <span className="salaire-identite">
                    <strong>
                      {libelleType(l.type)} {l.numero}
                    </strong>
                    <span className="salaire-note">
                      {[
                        l.verse_le ? formatDateLocale(l.verse_le, locale) : null,
                        l.motif || null,
                        l.motif_refus ? `Refus : ${l.motif_refus}` : null,
                        l.depuis_la_caisse_du_vendeur ? "Pris sur sa caisse" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="salaire-colonne-montant">
                    <strong>{formatCurrency(Number(l.montant))}</strong>
                    <span
                      className={`app-badge ${CLASSE_STATUT[l.statut as StatutPaiement] ?? "app-badge-neutral"}`}
                    >
                      {libelleStatut(l.statut)}
                    </span>
                  </span>
                  {peutGerer && l.statut === "en_attente" && (
                    <div className="salaire-demande-actions">
                      <button
                        type="button"
                        onClick={() => onDecider(l.id, "approuvee")}
                        className="app-btn-secondary"
                        aria-label={`Approuver la demande ${l.numero}`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        Approuver
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecider(l.id, "refusee")}
                        className="app-btn-ghost"
                        aria-label={`Refuser la demande ${l.numero}`}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        Refuser
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="salaire-section" aria-label="Historique du salaire">
          <header className="salaire-section-entete">
            <h3>Historique du salaire</h3>
          </header>
          {historique.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">Aucune période enregistrée.</p>
          ) : (
            <ul className="salaire-liste" role="list">
              {historique.map((h) => (
                <li key={h.id} className="salaire-demande">
                  <span className="salaire-identite">
                    <strong>{formatCurrency(Number(h.montant))} par mois</strong>
                    <span className="salaire-note">
                      {[
                        `Depuis le ${formatDateLocale(h.debut_le, locale)}`,
                        h.fin_le ? `jusqu'au ${formatDateLocale(h.fin_le, locale)}` : "en cours",
                        h.poste || null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {peutGerer && (s.lignes.length > 0 || historique.length > 0) && (
          <div className="salaire-fiche-options">
            <button
              type="button"
              className="app-btn-ghost"
              aria-expanded={optionsOuvertes}
              aria-controls={optionsId}
              onClick={() => setOptionsOuvertes((ouvertes) => !ouvertes)}
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
              Options de gestion
            </button>
            <div id={optionsId} hidden={!optionsOuvertes}>
              {optionsOuvertes && (
                <ul className="salaire-liste" role="list">
                  {s.lignes.map((l) => (
                    <li key={l.id} className="salaire-option-ligne">
                      <span>
                        {libelleType(l.type)} {l.numero} · {formatCurrency(Number(l.montant))}
                      </span>
                      <button
                        type="button"
                        className="app-btn-ghost t-danger"
                        aria-label={`Supprimer ${l.numero}`}
                        onClick={async () => {
                          if (
                            await confirmer(`Supprimer définitivement ${l.numero} ?`, {
                              danger: true,
                              libelle: "Supprimer",
                            })
                          )
                            onDeletePaiement(l.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Supprimer
                      </button>
                    </li>
                  ))}
                  {historique.map((h) => (
                    <li key={h.id} className="salaire-option-ligne">
                      <span>
                        Salaire depuis le {formatDateLocale(h.debut_le, locale)} ·{" "}
                        {formatCurrency(Number(h.montant))}
                      </span>
                      <button
                        type="button"
                        className="app-btn-ghost t-danger"
                        aria-label={`Supprimer la période ouverte le ${formatDateLocale(h.debut_le, locale)}`}
                        onClick={async () => {
                          if (
                            await confirmer(
                              "Supprimer cette période de salaire ? L'historique des mois concernés changera.",
                              { danger: true, libelle: "Supprimer" },
                            )
                          )
                            onDeleteSalaire(h.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Supprimer
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
      {modaleConfirmation}
    </Modal>
  );
};

// ─────────────────────────────────────────────────────────────────────
// NOUVELLE FICHE DE SALAIRE
// ─────────────────────────────────────────────────────────────────────

const NouvelleFiche: React.FC<{
  nomsConnus: string[];
  membres: StoreMemberWithProfile[];
  onClose: () => void;
  onValider: (data: {
    employe: string;
    poste?: string | null;
    montant: number;
    debut_le: string;
    user_id?: string | null;
  }) => void;
}> = ({ nomsConnus, membres, onClose, onValider }) => {
  const [employe, setEmploye] = useState("");
  const [poste, setPoste] = useState("");
  const [montant, setMontant] = useState("");
  const [debutLe, setDebutLe] = useState(moisCourant());
  const [compte, setCompte] = useState("");

  const voisin = nomVoisin(employe, nomsConnus);
  const valide = employe.trim() !== "" && Number(montant) > 0;

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      icon={<Plus className="h-4 w-4" />}
      title="Nouvelle fiche de salaire"
      description="Tapez simplement le nom. La personne n'a besoin d'aucune activité préalable."
      footer={
        <>
          <button onClick={onClose} className="app-btn-secondary">
            Annuler
          </button>
          <button
            onClick={() =>
              onValider({
                employe: employe.trim(),
                poste: poste.trim() || null,
                montant: Number(montant),
                debut_le: debutLe,
                user_id: compte || null,
              })
            }
            disabled={!valide}
            className="app-btn-primary"
          >
            Enregistrer
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="sal-nom" className="mb-1.5 block text-sm font-medium text-foreground">
            Nom de l&apos;employé
          </label>
          <input
            id="sal-nom"
            list="sal-noms-connus"
            value={employe}
            onChange={(e) => setEmploye(e.target.value)}
            placeholder="Naivo"
            className="app-field"
            autoFocus={canAutoFocusInput()}
          />
          <datalist id="sal-noms-connus">
            {nomsConnus.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          {/* On avertit, on ne bloque pas : deux frères peuvent
              travailler ensemble. Mais « Naivo » créé à côté d'un
              « Naivo R. » donne deux employés là où il n'y en a qu'un,
              et personne ne s'en aperçoit avant la paie. */}
          {voisin && (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs t-warning">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                « {voisin} » existe déjà. S&apos;il s&apos;agit de la même personne, reprenez
                exactement son nom.
              </span>
            </p>
          )}
        </div>

        <div>
          <label htmlFor="sal-poste" className="mb-1.5 block text-sm font-medium text-foreground">
            Poste
          </label>
          <input
            id="sal-poste"
            value={poste}
            onChange={(e) => setPoste(e.target.value)}
            placeholder="Livreur, vendeur, gestionnaire de stock…"
            className="app-field"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="sal-montant"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Salaire mensuel
            </label>
            <input
              id="sal-montant"
              type="number"
              inputMode="numeric"
              min={1}
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              placeholder="180000"
              className="app-field"
            />
          </div>

          <div>
            <label htmlFor="sal-debut" className="mb-1.5 block text-sm font-medium text-foreground">
              À partir du
            </label>
            <input
              id="sal-debut"
              type="date"
              value={debutLe}
              onChange={(e) => setDebutLe(e.target.value)}
              className="app-field"
            />
          </div>
        </div>

        {/* Le rattachement n'est proposé que s'il y a des comptes : une
            liste vide n'apprend rien et occupe la place. */}
        {membres.length > 0 && (
          <div>
            <label
              htmlFor="sal-compte"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Compte de la personne
            </label>
            <select
              id="sal-compte"
              value={compte}
              onChange={(e) => setCompte(e.target.value)}
              className="app-field"
            >
              <option value="">Aucun compte</option>
              {membres.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.full_name || m.email}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Facultatif. Rattaché à un compte, l&apos;employé pourra consulter sa situation et
              demander une avance lui-même.
            </p>
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Si cette personne a déjà un salaire en cours, il sera automatiquement clos la veille de
          cette date. Les mois passés gardent le montant de l&apos;époque.
        </p>
      </div>
    </Modal>
  );
};

// ─────────────────────────────────────────────────────────────────────
// VERSER
// ─────────────────────────────────────────────────────────────────────

const Versement: React.FC<{
  situation: SituationSalaire;
  periode: string;
  onClose: () => void;
  onValider: (data: {
    employe: string;
    type: TypePaiement;
    montant: number;
    periode: string;
    user_id?: string | null;
    depuis_la_caisse_du_vendeur?: boolean;
  }) => void;
}> = ({ situation: s, periode, onClose, onValider }) => {
  // Le solde de fin de mois est le geste le plus fréquent, et son
  // montant est connu : on le propose pré-rempli plutôt que de le faire
  // retaper.
  const reste = Math.max(0, s.resteAPayer);
  const [type, setType] = useState<TypePaiement>(reste > 0 ? "solde" : "avance");
  const [montant, setMontant] = useState(reste > 0 ? String(reste) : "");
  const [surSaCaisse, setSurSaCaisse] = useState(false);
  const [moisImpute, setMoisImpute] = useState(periode);

  const valeur = Number(montant);
  const trop = depassement(valeur, s.resteAPayer);
  const valide = valeur > 0;

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      icon={<Banknote className="h-4 w-4" />}
      title={`Verser à ${s.employe}`}
      description={`Salaire ${formatCurrency(s.salaire)} · déjà versé ${formatCurrency(s.verse)}`}
      footer={
        <>
          <button onClick={onClose} className="app-btn-secondary">
            Annuler
          </button>
          <button
            onClick={() =>
              onValider({
                employe: s.employe,
                type,
                montant: valeur,
                periode: moisImpute,
                user_id: s.userId,
                depuis_la_caisse_du_vendeur: surSaCaisse,
              })
            }
            disabled={!valide}
            className="app-btn-primary"
          >
            Enregistrer le versement
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ver-type" className="mb-1.5 block text-sm font-medium text-foreground">
              Nature
            </label>
            <select
              id="ver-type"
              value={type}
              onChange={(e) => setType(e.target.value as TypePaiement)}
              className="app-field"
            >
              <option value="avance">Avance sur salaire</option>
              <option value="solde">Solde de fin de mois</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="ver-montant"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Montant
            </label>
            <input
              id="ver-montant"
              type="number"
              inputMode="numeric"
              min={1}
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              className="app-field"
              autoFocus={canAutoFocusInput()}
            />
          </div>
        </div>

        <div>
          <label htmlFor="ver-mois" className="mb-1.5 block text-sm font-medium text-foreground">
            Imputé sur
          </label>
          <select
            id="ver-mois"
            value={moisImpute}
            onChange={(e) => setMoisImpute(e.target.value)}
            className="app-field"
          >
            {[decalerMois(periode, -1), periode, decalerMois(periode, 1)].map((m) => (
              <option key={m} value={m}>
                {libelleMois(m)}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Une avance prise fin septembre pour le salaire d&apos;octobre s&apos;impute sur octobre.
          </p>
        </div>

        {/* ── Le seul pont vers le solde en poche ──
            Coché, l'employé garde de l'argent qu'il détenait déjà : la
            trésorerie baisse ET ce qu'il détient pour la boutique baisse.
            Décoché, il est payé depuis le coffre et sa poche ne bouge
            pas. Sans cette case, il faudrait choisir un cas par défaut et
            l'autre serait faux. */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3">
          <input
            type="checkbox"
            checked={surSaCaisse}
            onChange={(e) => setSurSaCaisse(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
          />
          <span className="min-w-0 text-sm">
            <span className="block font-medium text-foreground">
              Pris sur la caisse qu&apos;il détient
            </span>
            <span className="block text-xs leading-relaxed text-muted-foreground">
              Cochez si la personne garde de l&apos;argent qu&apos;elle avait encaissé. Son solde en
              poche baissera d&apos;autant. Laissez décoché si vous la payez depuis votre caisse.
            </span>
          </span>
        </label>

        {trop > 0 && (
          <p className="flex items-start gap-1.5 text-xs t-warning">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Ce versement dépasse de {formatCurrency(trop)} ce qui reste dû sur{" "}
              {libelleMois(moisImpute)}. Ce n&apos;est pas bloquant : vous pouvez aussi imputer le
              surplus au mois suivant pour que la dette se suive.
            </span>
          </p>
        )}
      </div>
    </Modal>
  );
};
