import React, { useMemo, useState } from "react";
import { AlertTriangle, FileText, Plus, ReceiptText, RotateCw, Search, ChevronDown } from "lucide-react";
import type { LocaleSetting, Payment, StoreSettings } from "../types";
import { formatDateLocale } from "../utils/formulas";
import { montant as formaterMontant } from "../features/documents/lib/format";
import { PageHeader } from "./shared/PageHeader";
import { DataList, type DataListItem, libelleDuJour, PictoDocument } from "./shared/DataList";
import { DateJour, Deux, Texte } from "./shared/Cellules";
import { SquelettePage } from "./shared/SquelettePage";
import {
  construirePeriode,
  debutDeMois,
  type ClePeriode,
  type Intervalle,
} from "../features/dashboard-v2/hooks/useDashboardPeriod";
import type { Facturation } from "../hooks/useFacturation";
import type { DocumentCommercial, TypeDocument } from "./facturation/documents";
import { CLASSE_STATUT, LIBELLE_STATUT, joursDeRetard } from "./facturation/statuts";
import { calculerIndicateurs } from "./facturation/indicateurs";
import {
  compterFiltres,
  filtrerDocuments,
  trierDocuments,
  FILTRES_VIDES,
  TRIS,
  type CleTri,
  type FiltresFacturation,
} from "./facturation/filtrer";
import type { CleOnglet, Onglet } from "./facturation/OngletsType";
import { PucesFiltres, type Puce } from "./facturation/PucesFiltres";
import photoEncaisser from "./facturation-a-encaisser.webp";
import photoRetard from "./facturation-retard.webp";
import photoEncaisse from "./facturation-encaisse.webp";
import photoDevis from "./facturation-devis.webp";
import "./facturation-lecture.css";

/**
 * LA PAGE FACTURATION
 *
 * Elle ne possède aucune table à elle. Ventes, devis, avoirs et
 * factures reçues sont écrits ailleurs ; ici, ils sont relus et rangés
 * en PIÈCES — une opération, une ligne. C'est ce qui garantit qu'aucune
 * opération n'est comptée deux fois, et que ses chiffres sont ceux du
 * tableau de bord : ce sont les mêmes lignes, lues au même endroit.
 *
 * Voir `facturation/documents.ts` pour le modèle, `statuts.ts` pour le
 * calcul des statuts, `indicateurs.ts` pour les quatre chiffres du
 * haut.
 */

const LIBELLE_TYPE: Record<TypeDocument, string> = {
  facture: "Factures",
  commission: "Avec commission",
  recu: "Reçus",
  proforma: "Proformas",
  devis: "Devis",
  avoir: "Avoirs",
  facture_achat: "Factures d'achat",
};

const ORDRE_ONGLETS: TypeDocument[] = [
  "facture",
  "commission",
  "proforma",
  "devis",
  "avoir",
  "facture_achat",
  "recu",
];

/** Le mot au singulier, pour la ligne grise sous le numéro. */
/** Ce que porte la petite feuille de chaque pièce, et son ton. */
const PICTO_TYPE: Record<
  TypeDocument,
  { court: string; ton: "vert" | "orange" | "rouge" | "bleu" | "violet" }
> = {
  facture: { court: "FAC", ton: "vert" },
  commission: { court: "COM", ton: "vert" },
  recu: { court: "Reçu", ton: "violet" },
  proforma: { court: "PRO", ton: "bleu" },
  devis: { court: "DEV", ton: "bleu" },
  avoir: { court: "Avoir", ton: "rouge" },
  facture_achat: { court: "ACH", ton: "orange" },
};

const NOM_TYPE: Record<TypeDocument, string> = {
  facture: "Facture",
  commission: "Facture avec commission",
  recu: "Reçu",
  proforma: "Proforma",
  devis: "Devis",
  avoir: "Avoir",
  facture_achat: "Facture d'achat",
};

export interface FacturationViewProps {
  /**
   * Les pièces, déjà assemblées par l'écran parent.
   *
   * Elles sont construites une seule fois, en haut de l'application :
   * le badge des retards du menu et cette liste comptent alors
   * exactement les mêmes documents, sans que deux assemblages puissent
   * diverger.
   */
  documents: DocumentCommercial[];
  payments: Payment[];
  settings: StoreSettings;
  locale: LocaleSetting;
  facturation: Facturation;
  /** Le nom de la personne connectée, pour la portée « mes documents ». */
  moiNom: string;
  /** Faux quand la portée du module vaut « mes données ». */
  voitTout: boolean;
  peutCreer: boolean;
  /** Le panneau d'actions d'une pièce, fourni par l'écran parent. */
  actionsDuDocument?: (doc: DocumentCommercial) => React.ReactNode;
  /**
   * Le menu « + Nouveau document ».
   *
   * Dans l'en-tête, à toutes les tailles, comme sur les autres écrans.
   * Il a été un temps ancré en bas sur mobile — le cahier le
   * demandait — et il y recouvrait la fin de la liste. Même calé, un
   * bandeau fixe prend une bande d'écran à une page dont tout l'objet
   * est de faire défiler des lignes.
   */
  menuNouveau?: React.ReactNode;
  /** Les boutons d'export de la liste affichée. */
  exports?: (documents: DocumentCommercial[]) => React.ReactNode;
  onCreerPremiere?: () => void;
}

export const FacturationView: React.FC<FacturationViewProps> = ({
  documents: tous,
  payments,
  settings,
  locale,
  facturation,
  moiNom,
  voitTout,
  peutCreer,
  actionsDuDocument,
  menuNouveau,
  exports,
  onCreerPremiere,
}) => {
  const [cle, setCle] = useState<ClePeriode>("month");
  const [libre, setLibre] = useState<Intervalle>({
    debut: debutDeMois(facturation.aujourdhui),
    fin: facturation.aujourdhui,
  });
  const [personnaliser, setPersonnaliser] = useState(false);
  const [brouillon, setBrouillon] = useState(libre);
  const [erreurPeriode, setErreurPeriode] = useState(false);
  const [filtres, setFiltres] = useState<FiltresFacturation>(FILTRES_VIDES);
  const [tri, setTri] = useState<CleTri>("date");
  const [descendant, setDescendant] = useState(true);

  const periode = useMemo(
    () => construirePeriode(cle, libre, facturation.aujourdhui),
    [cle, libre, facturation.aujourdhui],
  );

  const apercus = useMemo(
    () =>
      (["today", "week", "month"] as const).map((c) => {
        const p = construirePeriode(c, libre, facturation.aujourdhui);
        return { cle: c, nom: p.nom, libelle: p.libelle };
      }),
    [libre, facturation.aujourdhui],
  );

  /*
   * Le dernier tour de vis de la portée : une personne qui ne voit que
   * ses propres pièces n'a rien à faire dans le classeur des factures
   * reçues, qui appartient à la boutique entière.
   */
  const documents = useMemo(
    () => (voitTout ? tous : tous.filter((d) => d.entite !== "facture_achat")),
    [tous, voitTout],
  );

  const indicateurs = useMemo(
    () => calculerIndicateurs({ documents, payments, intervalle: periode.intervalle }),
    [documents, payments, periode.intervalle],
  );

  /* La période s'applique à la liste comme aux indicateurs : le chiffre
     du haut et les lignes du bas parlent du même intervalle. */
  const avecPeriode = useMemo(
    () => ({ ...filtres, intervalle: periode.intervalle }),
    [filtres, periode.intervalle],
  );

  const dansLaPeriode = useMemo(
    () => filtrerDocuments(documents, { ...FILTRES_VIDES, intervalle: periode.intervalle }),
    [documents, periode.intervalle],
  );

  const onglets: Onglet[] = useMemo(() => {
    const comptes = new Map<TypeDocument, number>();
    for (const d of dansLaPeriode) comptes.set(d.type, (comptes.get(d.type) ?? 0) + 1);
    const presents = ORDRE_ONGLETS.filter(
      (t) => (comptes.get(t) ?? 0) > 0 || documents.some((d) => d.type === t),
    );
    return [
      { cle: "tous" as CleOnglet, label: "Tous", compte: dansLaPeriode.length },
      ...presents.map((t) => ({
        cle: t as CleOnglet,
        label: LIBELLE_TYPE[t],
        compte: comptes.get(t) ?? 0,
      })),
    ];
  }, [dansLaPeriode, documents]);

  const visibles = useMemo(
    () => trierDocuments(filtrerDocuments(documents, avecPeriode), tri, descendant),
    [documents, avecPeriode, tri, descendant],
  );

  const tiersConnus = useMemo(
    () => [...new Set(dansLaPeriode.map((d) => d.tiers))].sort((a, b) => a.localeCompare(b)),
    [dansLaPeriode],
  );
  const vendeursConnus = useMemo(
    () =>
      [...new Set(dansLaPeriode.map((d) => d.vendeur).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [dansLaPeriode],
  );
  const statutsConnus = useMemo(
    () => [...new Set(dansLaPeriode.map((d) => d.statut))],
    [dansLaPeriode],
  );

  const poser = (p: Partial<FiltresFacturation>) => setFiltres((f) => ({ ...f, ...p }));

  const puces: Puce[] = [];
  if (filtres.vue) {
    const mots = {
      a_encaisser: "À encaisser",
      en_retard: "En retard",
      offres: "Devis en attente",
    } as const;
    puces.push({
      cle: "vue",
      libelle: mots[filtres.vue],
      onRetirer: () => poser({ vue: "" }),
    });
  }
  if (filtres.statut) {
    puces.push({
      cle: "statut",
      libelle: LIBELLE_STATUT[filtres.statut],
      onRetirer: () => poser({ statut: "" }),
    });
  }
  if (filtres.tiers) {
    puces.push({ cle: "tiers", libelle: filtres.tiers, onRetirer: () => poser({ tiers: "" }) });
  }
  if (filtres.vendeur) {
    puces.push({
      cle: "vendeur",
      libelle: filtres.vendeur,
      onRetirer: () => poser({ vendeur: "" }),
    });
  }

  /* `formatCurrency` colle « Ar » en dur ; celui des documents suit la
     devise de la boutique. Les deux écrans doivent dire la même chose. */
  const argent = (n: number) => formaterMontant(n, settings.currencySymbol);

  const indicateursVisuels = [
    {
      id: "a_encaisser", label: "À encaisser", valeur: indicateurs.aEncaisser.montant,
      info: `${indicateurs.aEncaisser.nombre} facture${indicateurs.aEncaisser.nombre > 1 ? "s" : ""}`,
      photo: photoEncaisser, action: "Ne montrer que ce qui reste à encaisser",
    },
    {
      id: "en_retard", label: "En retard", valeur: indicateurs.enRetard.montant,
      info: `${indicateurs.enRetard.nombre} facture${indicateurs.enRetard.nombre > 1 ? "s" : ""}`,
      photo: photoRetard, action: "Ne montrer que les factures en retard",
    },
    { id: "encaisse", label: "Encaissé", valeur: indicateurs.encaisse.montant, info: periode.libelle, photo: photoEncaisse },
    {
      id: "offres", label: "Devis en attente", valeur: indicateurs.offres.montant,
      info: `${indicateurs.offres.nombre} sans réponse`, photo: photoDevis,
      action: "Ne montrer que les devis restés sans réponse",
    },
  ] as const;

  const lignes: DataListItem[] = visibles.map((d) => {
    const retard = d.statut === "retard" && d.echeance;
    const jours = retard ? joursDeRetard(d.echeance!, facturation.aujourdhui) : 0;

    const details = [
      { label: "Type", value: NOM_TYPE[d.type] },
      { label: "Numéro", value: d.numero || "—" },
      { label: d.entite === "facture_achat" ? "Fournisseur" : "Client", value: d.tiers },
      { label: "Date", value: formatDateLocale(d.date, locale) },
      {
        label: "Échéance",
        value: d.echeance ? formatDateLocale(d.echeance, locale) : "",
        hideIfEmpty: true,
      },
      { label: "Vendeur", value: d.vendeur, hideIfEmpty: true },
      { label: "Référence client", value: d.reference ?? "", hideIfEmpty: true },
      { label: "Montant", value: argent(d.montant) },
      { label: "Déjà payé", value: d.paye > 0 ? argent(d.paye) : "", hideIfEmpty: true },
      { label: "Reste à payer", value: d.reste > 0 ? argent(d.reste) : "", hideIfEmpty: true },
      { label: "Annulée par", value: d.avoirDe ?? "", hideIfEmpty: true },
      { label: "Motif", value: d.avoir?.motif ?? "", hideIfEmpty: true },
      { label: "Statut", value: LIBELLE_STATUT[d.statut] },
    ];

    return {
      id: d.cle,
      // Rangée par jour seulement quand la liste est triée par date :
      // triée par montant ou par client, les jours s'éparpilleraient.
      groupe: tri === "date" ? libelleDuJour(d.date) : undefined,
      leading: <PictoDocument type={PICTO_TYPE[d.type].court} ton={PICTO_TYPE[d.type].ton} />,
      primary: d.numero || NOM_TYPE[d.type],
      meta: [
        NOM_TYPE[d.type],
        d.tiers,
        tri === "date" ? null : formatDateLocale(d.date, locale),
        d.echeance && d.reste > 0 ? `échéance ${formatDateLocale(d.echeance, locale)}` : null,
        retard ? `${jours} jour${jours > 1 ? "s" : ""} de retard` : null,
      ],
      amount: argent(d.montant),
      amountHint: d.reste > 0 ? `reste ${argent(d.reste)}` : undefined,
      badge: <span className={CLASSE_STATUT[d.statut]}>{LIBELLE_STATUT[d.statut]}</span>,
      sousTitre: NOM_TYPE[d.type],
      cellules: {
        tiers: <Texte valeur={d.tiers || null} />,
        date: <DateJour iso={d.date} locale={locale} />,
        echeance: d.echeance ? (
          <Deux
            haut={formatDateLocale(d.echeance, locale)}
            bas={retard ? `${jours} jour${jours > 1 ? "s" : ""} de retard` : undefined}
            tonBas="danger"
          />
        ) : null,
        montant: <Deux haut={argent(d.montant)} />,
        reste:
          d.reste > 0 ? (
            <Deux haut={argent(d.reste)} tonHaut={retard ? "danger" : "alerte"} />
          ) : d.paye > 0 ? (
            <span className="app-cellule-bas t-success">soldé</span>
          ) : null,
        statut: <span className={CLASSE_STATUT[d.statut]}>{LIBELLE_STATUT[d.statut]}</span>,
      },
      detailTitle: d.numero || NOM_TYPE[d.type],
      detailSubtitle: `${NOM_TYPE[d.type]} · ${d.tiers}`,
      details,
      actions: actionsDuDocument?.(d),
    };
  });

  if (facturation.chargement && documents.length === 0) return <SquelettePage />;

  if (facturation.erreur && documents.length === 0) {
    return (
      <div className="app-card flex flex-col items-center gap-3 px-4 py-12 text-center">
        <AlertTriangle className="h-7 w-7 text-muted-foreground/60" />
        <p className="text-sm text-muted-foreground">
          Les documents n&apos;ont pas pu être chargés.
        </p>
        <button
          type="button"
          onClick={() => void facturation.recharger()}
          className="app-btn-secondary"
        >
          <RotateCw className="h-4 w-4" />
          Réessayer
        </button>
      </div>
    );
  }

  const listeVide = documents.length === 0;

  return (
    <div className="lecture-facturation pb-10">
      <PageHeader
        icon={<ReceiptText className="h-5 w-5" />}
        title="Facturation"
        module="facturation"
        subtitle="Tous les documents commerciaux de la boutique, au même endroit."
        actions={menuNouveau}
      />

      {listeVide ? (
        <div className="app-card mt-4 flex flex-col items-center gap-3 px-4 py-14 text-center">
          <FileText className="h-8 w-8 text-muted-foreground/50" />
          <p className="max-w-md text-sm text-muted-foreground">
            Les factures, devis, proformas et avoirs de la boutique se rangeront ici. Chaque pièce y
            garde son numéro, son statut et ce qu&apos;il reste à encaisser.
          </p>
          {peutCreer && onCreerPremiere && (
            <button type="button" onClick={onCreerPremiere} className="app-btn-primary">
              <Plus className="h-4 w-4" />
              Créer ma première facture
            </button>
          )}
        </div>
      ) : (
        <>
          <section className="lecture-facturation-filtres" aria-label="Filtres de facturation">
            <div className="lecture-facturation-commandes">
              <div className="lecture-facturation-recherche">
                <label htmlFor="facturation-recherche">Rechercher</label>
                <div className="lecture-facturation-champ">
                  <Search aria-hidden="true" />
                  <input id="facturation-recherche" type="search" placeholder="Numéro, client, montant, référence…"
                    value={filtres.recherche} onChange={(e) => poser({ recherche: e.target.value })} />
                </div>
              </div>
              <div className="lecture-facturation-select">
                <label htmlFor="facturation-periode">Période</label>
                <select id="facturation-periode" value={personnaliser ? "custom" : cle}
                  onChange={(e) => {
                    const choix = e.target.value as ClePeriode;
                    setErreurPeriode(false);
                    if (choix === "custom") {
                      setBrouillon(libre);
                      setPersonnaliser(true);
                    } else {
                      setPersonnaliser(false);
                      setCle(choix);
                    }
                  }}>
                  {apercus.map((a) => <option key={a.cle} value={a.cle}>{a.nom}</option>)}
                  <option value="custom">Dates personnalisées</option>
                </select>
              </div>
              <div className="lecture-facturation-select">
                <label htmlFor="facturation-type">Type de document</label>
                <select id="facturation-type" value={filtres.onglet}
                  onChange={(e) => poser({ onglet: e.target.value as CleOnglet })}>
                  {onglets.map((o) => <option key={o.cle} value={o.cle}>{o.cle === "tous" ? "Tous les documents" : o.label} ({o.compte})</option>)}
                </select>
              </div>
            </div>
            {(personnaliser || cle === "custom") && (
              <form className="lecture-facturation-dates" aria-label="Dates personnalisées" onSubmit={(e) => {
                e.preventDefault();
                if (!brouillon.debut || !brouillon.fin || brouillon.debut > brouillon.fin) {
                  setErreurPeriode(true);
                  return;
                }
                setLibre(brouillon);
                setCle("custom");
                setPersonnaliser(false);
                setErreurPeriode(false);
              }}>
                <div><label htmlFor="fact-du">Du</label><input id="fact-du" type="date" required
                  max={facturation.aujourdhui} value={brouillon.debut}
                  onChange={(e) => setBrouillon((p) => ({ ...p, debut: e.target.value }))} /></div>
                <div><label htmlFor="fact-au">Au</label><input id="fact-au" type="date" required
                  max={facturation.aujourdhui} value={brouillon.fin}
                  onChange={(e) => setBrouillon((p) => ({ ...p, fin: e.target.value }))} /></div>
                <button type="submit" className="app-btn-secondary">Appliquer les dates</button>
                {erreurPeriode && <p className="t-danger text-sm" role="alert">Le début ne peut pas être après la fin.</p>}
              </form>
            )}
            <details className="lecture-facturation-avances">
              <summary>Plus de filtres <ChevronDown aria-hidden="true" /></summary>
              <div className="lecture-facturation-commandes">
                <div className="lecture-facturation-select">
                  <label htmlFor="facturation-statut">Statut</label>
                  <select id="facturation-statut" value={filtres.statut}
                    onChange={(e) => poser({ statut: e.target.value as FiltresFacturation["statut"] })}>
                    <option value="">Tous les statuts</option>
                    {statutsConnus.map((s) => <option key={s} value={s}>{LIBELLE_STATUT[s]}</option>)}
                  </select>
                </div>
                <div className="lecture-facturation-select">
                  <label htmlFor="facturation-tiers">Client ou fournisseur</label>
                  <select id="facturation-tiers" value={filtres.tiers} onChange={(e) => poser({ tiers: e.target.value })}>
                    <option value="">Tous</option>
                    {tiersConnus.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                {vendeursConnus.length > 0 && (
                  <div className="lecture-facturation-select">
                    <label htmlFor="facturation-vendeur">Vendeur</label>
                    <select id="facturation-vendeur" value={filtres.vendeur} onChange={(e) => poser({ vendeur: e.target.value })}>
                      <option value="">Tous les vendeurs</option>
                      {vendeursConnus.map((v) => <option key={v} value={v}>{v === moiNom ? `${v} (moi)` : v}</option>)}
                    </select>
                  </div>
                )}
                <div className="lecture-facturation-select">
                  <label htmlFor="facturation-tri">Trier par</label>
                  <div className="lecture-facturation-tri">
                    <select id="facturation-tri" value={tri} onChange={(e) => setTri(e.target.value as CleTri)}>
                      {TRIS.map((t) => <option key={t.cle} value={t.cle}>{t.label}</option>)}
                    </select>
                    <button type="button" className="app-btn-secondary" onClick={() => setDescendant((d) => !d)}
                      aria-label={descendant ? "Trier par ordre croissant" : "Trier par ordre décroissant"}>
                      {descendant ? "↓" : "↑"}
                    </button>
                  </div>
                </div>
              </div>
            </details>
            {(puces.length > 0 || compterFiltres(filtres) > 0) && (
              <div className="lecture-facturation-puces">
                <PucesFiltres puces={puces} onToutEffacer={() => setFiltres({ ...FILTRES_VIDES, onglet: filtres.onglet })} />
                {puces.length === 0 && (
                  <button type="button" className="lecture-facturation-reset" onClick={() => poser({ recherche: "" })}>Effacer la recherche</button>
                )}
              </div>
            )}
          </section>

          <section className="lecture-facturation-resume" aria-labelledby="facturation-resume">
            <header className="lecture-facturation-entete">
              <h3 id="facturation-resume">Vue d’ensemble</h3><p>{periode.libelle}</p>
            </header>
            <div className="lecture-facturation-reperes">
              {indicateursVisuels.map((item) => {
                const contenu = (
                  <>
                    <span className="lecture-facturation-texte">
                      <span className="lecture-facturation-libelle">{item.label}</span>
                      <strong>{argent(item.valeur)}</strong>
                      <small>{item.info}</small>
                    </span>
                    <img src={item.photo} alt="" width="480" height="340" decoding="async" />
                  </>
                );
                return item.id === "encaisse"
                  ? <div className="lecture-facturation-repere" data-ton={item.id} key={item.id}>{contenu}</div>
                  : (
                    <button type="button" className="lecture-facturation-repere" data-ton={item.id} key={item.id}
                      aria-label={item.action} aria-description={`${argent(item.valeur)}, ${item.info}`} aria-pressed={filtres.vue === item.id}
                      onClick={() => poser({ vue: filtres.vue === item.id ? "" : item.id as FiltresFacturation["vue"] })}>
                      {contenu}
                    </button>
                  );
              })}
            </div>
          </section>

          <section className="lecture-facturation-journal" aria-labelledby="facturation-documents">
            <header className="lecture-facturation-entete">
              <div>
                <h3 id="facturation-documents">Documents</h3>
                <p role="status">{visibles.length} {visibles.length === 1 ? "document affiché" : "documents affichés"}</p>
              </div>
              {exports?.(visibles)}
            </header>
            <div className="lecture-facturation-registre">
              {visibles.length === 0 ? (
                <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
                  <p className="text-sm text-muted-foreground">Aucun document ne correspond.</p>
                  <button
                    type="button"
                    onClick={() => setFiltres(FILTRES_VIDES)}
                    className="app-btn-secondary"
                  >
                    Effacer les filtres
                  </button>
                </div>
              ) : (
                <DataList
                  items={lignes}
                  className="lecture-facturation-liste"
                  /* Une liasse de pièces, avec des pointillés de détachement. */
                  allure="document"
                  titrePrincipal="Document"
                  colonnes={[
                    { cle: "tiers", titre: "Client ou fournisseur" },
                    { cle: "date", titre: "Date", largeur: "8.5rem" },
                    { cle: "echeance", titre: "Échéance", largeur: "9rem", large: true },
                    { cle: "montant", titre: "Montant", align: "droite" },
                    { cle: "reste", titre: "Reste à payer", align: "droite" },
                    { cle: "statut", titre: "Statut", align: "centre", largeur: "8rem" },
                  ]}
                />
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
