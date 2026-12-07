import React, { useMemo, useState } from "react";
import { Purchase, Sale, Expense, CapitalApport, LocaleSetting, Product } from "../types";
import {
  History,
  ShoppingCart,
  DollarSign,
  ArrowRightLeft,
  PlusCircle,
  Receipt,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import {
  formatCurrency,
  formatDateLocale,
  getPurchaseLabel,
  getSaleLabel,
} from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import { libelleDuJour, Picto } from "./shared/DataList";

import type { Database } from "../lib/database.types";
import photoEntrees from "./historique-entrees.webp";
import photoSorties from "./historique-sorties.webp";
import photoSolde from "./historique-solde.webp";
import "./historique-lecture.css";

type MovementType = "ACHAT" | "VENTE" | "DÉPENSE" | "APPORT" | "NOTE";

const labelFor = (type: MovementType) =>
  ({ ACHAT: "Achat", VENTE: "Vente", DÉPENSE: "Dépense", APPORT: "Apport", NOTE: "Note de frais" })[
    type
  ];

type Order = Database["public"]["Tables"]["orders"]["Row"] & {
  client?: Database["public"]["Tables"]["clients"]["Row"] | null;
  items?: Database["public"]["Tables"]["order_items"]["Row"][];
};
type NoteDeFrais = Database["public"]["Tables"]["notes_de_frais"]["Row"];

interface HistoriqueViewProps {
  purchases: Purchase[];
  sales: Sale[];
  expenses: Expense[];
  apports?: CapitalApport[];
  orders?: Order[];
  notesDeFrais?: NoteDeFrais[];
  locale: LocaleSetting;
  products: Product[];
  /**
   * Ouvre l'écran d'où vient une écriture, sur sa fiche : la vente dans
   * les Ventes, l'achat dans les Achats… Absent, les lignes ne sont que
   * des lignes de lecture.
   */
  onOuvrir?: (onglet: string, id: string) => void;
}

interface Ecriture {
  id: string;
  ref: string | null;
  date: string;
  type: MovementType;
  description: string;
  actor: string | null;
  montant: number;
  /** Faux pour une note pas encore remboursée : elle n'a rien sorti de la caisse. */
  decaisse: boolean;
  icon: React.ReactNode;
  /** L'écran qui sait montrer cette écriture, et la fiche à y ouvrir. */
  onglet: string;
}

type Raccourci = "mois" | "mois_dernier" | "annee" | "tout";

const iso = (d: Date) => d.toISOString().slice(0, 10);

function bornes(r: Raccourci): { du: string; au: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (r === "mois")
    return { du: iso(new Date(Date.UTC(y, m, 1))), au: iso(new Date(Date.UTC(y, m + 1, 0))) };
  if (r === "mois_dernier")
    return { du: iso(new Date(Date.UTC(y, m - 1, 1))), au: iso(new Date(Date.UTC(y, m, 0))) };
  if (r === "annee") return { du: `${y}-01-01`, au: `${y}-12-31` };
  return { du: "", au: "" };
}

const RACCOURCIS: { cle: Raccourci; libelle: string }[] = [
  { cle: "mois", libelle: "Ce mois" },
  { cle: "mois_dernier", libelle: "Mois dernier" },
  { cle: "annee", libelle: "Cette année" },
  { cle: "tout", libelle: "Toutes les dates" },
];

const TYPES: MovementType[] = ["VENTE", "ACHAT", "DÉPENSE", "NOTE", "APPORT"];

const icone = "w-4 h-4 text-muted-foreground";

/** L'icône et le ton de chaque type d'écriture : la puce du filtre et la ligne. */
const ICONE_TYPE: Record<MovementType, React.ReactNode> = {
  VENTE: <DollarSign />,
  ACHAT: <ShoppingCart />,
  DÉPENSE: <ArrowRightLeft />,
  NOTE: <Receipt />,
  APPORT: <PlusCircle />,
};
const TON_TYPE: Record<MovementType, "vert" | "bleu" | "rouge" | "violet" | "orange"> = {
  VENTE: "vert",
  ACHAT: "bleu",
  DÉPENSE: "rouge",
  NOTE: "violet",
  APPORT: "orange",
};
/** Le journal de compte : ventes, achats, dépenses, notes de frais et apports, par jour. */
export const HistoriqueView: React.FC<HistoriqueViewProps> = ({
  purchases,
  sales,
  expenses,
  apports = [],
  orders = [],
  notesDeFrais = [],
  locale,
  products,
  onOuvrir,
}) => {
  const periodeSelect = React.useRef<HTMLSelectElement>(null);
  const typeDetails = React.useRef<HTMLDetailsElement>(null);
  const [raccourci, setRaccourci] = useState<Raccourci | "personnalisee">("tout");
  const [periode, setPeriode] = useState(() => bornes("tout"));
  const [types, setTypes] = useState<Set<MovementType>>(() => new Set());

  const timeline = useMemo<Ecriture[]>(() => {
    const depensesDeNotes = new Set(notesDeFrais.map((n) => n.depense_id).filter(Boolean));
    return [
      ...purchases.map((p) => ({
        id: p.id,
        ref: p.numero,
        date: p.date,
        type: "ACHAT" as const,
        description: `Achat stock : ${getPurchaseLabel(p, products)} (${p.quantite} pcs)`,
        actor: p.fournisseur?.trim() || "Fournisseur non précisé",
        montant: -p.totalAchat,
        decaisse: true,
        icon: <ShoppingCart className={icone} />,
        onglet: "achats",
      })),
      ...sales.map((s) => ({
        id: s.id,
        ref: s.numero,
        date: s.date,
        type: "VENTE" as const,
        description: `Vente : ${getSaleLabel(s, products)} (${s.quantite} pcs à ${formatCurrency(s.prixVenteUnit)})`,
        actor: s.vendeur,
        montant: s.montantPaye,
        decaisse: true,
        icon: <DollarSign className={icone} />,
        onglet: "ventes",
      })),
      // Commandes livrées ET payées : équivalentes à une vente terminée.
      ...orders
        .filter((o) => o.statut_commande === "livre" && o.statut_paiement === "paye")
        .map((o) => {
          const items = o.items ?? [];
          const articles =
            items
              .map((it) =>
                getSaleLabel(
                  { designation: it.designation, prixAchatUnitRef: it.prix_achat_unit },
                  products,
                ),
              )
              .join(", ") || "Articles";
          return {
            id: o.id,
            ref: o.numero,
            date: o.date_livraison || o.created_at.slice(0, 10),
            type: "VENTE" as const,
            description: `Commande livrée : ${articles} (${items.length} article(s))`,
            actor: o.client?.nom || "Client comptoir",
            montant: o.montant_paye,
            decaisse: true,
            icon: <DollarSign className={icone} />,
            onglet: "commandes",
          };
        }),
      ...expenses.map((e) => {
        const note = depensesDeNotes.has(e.id);
        return {
          id: e.id,
          ref: e.numero,
          date: e.date,
          type: note ? ("NOTE" as const) : ("DÉPENSE" as const),
          description: note
            ? `Remboursement : ${e.note || e.type}`
            : `Dépense : ${e.type} (${e.note || "Pas de motif"})`,
          actor: e.vendeur,
          montant: -e.montant,
          decaisse: true,
          icon: note ? <Receipt className={icone} /> : <ArrowRightLeft className={icone} />,
          onglet: "depenses",
        };
      }),
      // Les notes remboursées sont déjà là par leur dépense ; les autres
      // sont montrées pour mémoire, hors solde.
      ...notesDeFrais
        .filter((n) => n.statut === "a_valider" || n.statut === "validee")
        .map((n) => ({
          id: n.id,
          ref: n.numero,
          date: n.date,
          type: "NOTE" as const,
          description: `Note de frais ${n.statut === "validee" ? "validée" : "à valider"} : ${n.motif}`,
          actor: n.beneficiaire,
          montant: -Number(n.montant_converti),
          decaisse: false,
          icon: <Receipt className={icone} />,
          onglet: "notes_frais",
        })),
      ...apports.map((a) => ({
        id: a.id,
        ref: `APP-${a.id.slice(0, 6)}`,
        date: a.date,
        type: "APPORT" as const,
        description: `Apport Capital : ${a.note || a.source}`,
        actor: a.source,
        montant: a.montant,
        decaisse: true,
        icon: <PlusCircle className={icone} />,
        onglet: "capital",
      })),
    ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [purchases, sales, expenses, apports, orders, notesDeFrais, products]);

  const filtree = timeline.filter(
    (e) =>
      (types.size === 0 || types.has(e.type)) &&
      (!periode.du || e.date >= periode.du) &&
      (!periode.au || e.date <= periode.au),
  );

  const decaissees = filtree.filter((e) => e.decaisse);
  const entrees = decaissees.filter((e) => e.montant > 0).reduce((t, e) => t + e.montant, 0);
  const sorties = decaissees.filter((e) => e.montant < 0).reduce((t, e) => t - e.montant, 0);
  const enAttente = filtree.filter((e) => !e.decaisse).reduce((t, e) => t - e.montant, 0);

  const groupedByDay = Array.from(
    filtree.reduce((acc, item) => {
      const list = acc.get(item.date);
      if (list) list.push(item);
      else acc.set(item.date, [item]);
      return acc;
    }, new Map<string, Ecriture[]>()),
  );

  const basculerType = (t: MovementType) =>
    setTypes((s) => {
      const n = new Set(s);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });

  const filtreActif = raccourci !== "tout" || types.size > 0;
  const choixTypes =
    types.size === 0 ? "Tous les types" :
      types.size === 1 ? labelFor([...types][0]) : `${types.size} types sélectionnés`;

  const signe = (n: number) => `${n >= 0 ? "+" : ""}${formatCurrency(n)}`;

  return (
    <div className="lecture-historique space-y-5 pb-10">
      <PageHeader
        icon={<History className="w-5 h-5 t-success" />}
        module="historique"
        title="Historique"
        subtitle="Le journal de compte : chaque entrée et sortie d'argent, jour par jour."
      />

      <section className="lecture-histo-filtres" aria-label="Filtres des mouvements">
        <div className="lecture-histo-choix">
          <div className="lecture-histo-filtre-periode">
            <label htmlFor="historique-periode">Période</label>
            <select
              id="historique-periode"
              ref={periodeSelect}
              value={raccourci}
              onChange={(e) => {
                const choix = e.target.value as Raccourci | "personnalisee";
                setRaccourci(choix);
                if (choix !== "personnalisee") setPeriode(bornes(choix));
              }}
            >
              {RACCOURCIS.map((r) => <option key={r.cle} value={r.cle}>{r.libelle}</option>)}
              <option value="personnalisee">Dates personnalisées</option>
            </select>
          </div>
          <div className="lecture-histo-filtre-types">
            <span id="historique-types-label">Type de mouvement</span>
            <details ref={typeDetails}>
              <summary aria-labelledby="historique-types-label historique-types-valeur">
                <span id="historique-types-valeur">{choixTypes}</span>
                <ChevronDown aria-hidden="true" />
              </summary>
              <div className="lecture-histo-options" role="group" aria-label="Types de mouvement">
                {TYPES.map((t) => (
                  <label key={t}>
                    <input type="checkbox" checked={types.has(t)} onChange={() => basculerType(t)} />
                    {labelFor(t)}
                  </label>
                ))}
              </div>
            </details>
          </div>
          {filtreActif && (
            <button
              type="button"
              className="lecture-histo-reinitialiser"
              onClick={() => {
                setRaccourci("tout");
                setPeriode(bornes("tout"));
                setTypes(new Set());
                if (typeDetails.current) typeDetails.current.open = false;
                periodeSelect.current?.focus();
              }}
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
        {raccourci === "personnalisee" && (
          <div className="lecture-histo-dates" role="group" aria-label="Dates précises">
            <label htmlFor="historique-du">Du</label>
            <input id="historique-du" type="date" value={periode.du}
              onChange={(e) => setPeriode((p) => ({ ...p, du: e.target.value }))} />
            <label htmlFor="historique-au">Au</label>
            <input id="historique-au" type="date" value={periode.au}
              onChange={(e) => setPeriode((p) => ({ ...p, au: e.target.value }))} />
          </div>
        )}
      </section>

      <section className="lecture-histo-resume" aria-labelledby="historique-resume">
        <h3 id="historique-resume" className="lecture-histo-titre">Résumé de la sélection</h3>
        <div className="lecture-histo-reperes">
          {[
            {cle:"entrees", titre:"Entrées", montant:formatCurrency(entrees), repere:"Argent entré", photo:photoEntrees},
            {cle:"sorties", titre:"Sorties", montant:formatCurrency(sorties), repere:"Argent sorti", photo:photoSorties},
            {cle:"solde", titre:"Solde", montant:signe(entrees - sorties), repere:"Entrées − sorties", photo:photoSolde},
          ].map(({cle,titre,montant,repere,photo}) => (
            <article key={cle} className="lecture-histo-repere" data-ton={cle}>
              <div>
                <h4>{titre}</h4>
                <p className="lecture-histo-valeur">{montant}</p>
                <p className="lecture-histo-repere-note">{repere}</p>
              </div>
              <img src={photo} alt="" width="480" height="340" decoding="async" />
            </article>
          ))}
        </div>
        {enAttente > 0 && (
          <div className="lecture-histo-attente">
            <Receipt aria-hidden="true" />
            <div><strong>Notes à rembourser</strong><span>Non comprises dans le solde</span></div>
            <b>{formatCurrency(enAttente)}</b>
          </div>
        )}
      </section>

      <section className="lecture-histo-journal" aria-labelledby="historique-journal">
        <h3 id="historique-journal" className="lecture-histo-titre">Journal des mouvements</h3>
        {filtree.length === 0 ? (
          <p className="lecture-histo-vide">
            {timeline.length === 0
              ? "Aucun mouvement enregistré pour le moment."
              : "Aucun mouvement sur cette période avec ces filtres."}
          </p>
        ) : (
          <div className="app-releve">
            {groupedByDay.map(([jour, evenements]) => {
              const net = evenements.filter((e) => e.decaisse).reduce((acc, e) => acc + e.montant, 0);
              return (
                <section key={jour} className="app-releve-jour" aria-label={libelleDuJour(jour)}>
                  <header className="app-releve-titre">
                    <h4 className="lecture-histo-jour-date">
                      {libelleDuJour(jour)}
                      <small>{formatDateLocale(jour, locale)}</small>
                    </h4>
                    <span
                      className={`app-releve-net ${net > 0 ? "est-entree" : net < 0 ? "est-sortie" : ""}`}
                    >
                      <span className="lecture-histo-solde-label">Solde du jour</span>
                      {signe(net)}
                    </span>
                  </header>

                  {evenements.map((item) => {
                    const contenu = (
                      <>
                        <Picto ton={TON_TYPE[item.type]}>{ICONE_TYPE[item.type]}</Picto>
                        <span className="app-releve-texte">
                          <span className="app-releve-libelle">{item.description}</span>
                          <span className="app-releve-meta">
                            {[
                              labelFor(item.type),
                              item.actor,
                              item.ref,
                              item.decaisse ? null : "hors solde",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <span
                          className={`app-releve-montant ${
                            !item.decaisse
                              ? "est-attente"
                              : item.montant >= 0
                                ? "est-entree"
                                : "est-sortie"
                          }`}
                        >
                          {signe(item.montant)}
                        </span>
                        {onOuvrir && (
                          <ChevronRight className="app-releve-chevron" aria-hidden="true" />
                        )}
                      </>
                    );
                    const cle = `${item.type}-${item.id}`;
                    return onOuvrir ? (
                      <button
                        key={cle}
                        type="button"
                        className={`app-releve-ligne ton-${TON_TYPE[item.type]}`}
                        onClick={() => onOuvrir(item.onglet, item.id)}
                        aria-label={`${item.description}, ${signe(item.montant)}${item.decaisse ? "" : ", hors solde"} : ouvrir`}
                      >
                        {contenu}
                      </button>
                    ) : (
                      <div key={cle} className={`app-releve-ligne ton-${TON_TYPE[item.type]}`}>
                        {contenu}
                      </div>
                    );
                  })}
                </section>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
