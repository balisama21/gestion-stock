import React, { useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  HandCoins,
  Package,
  PencilLine,
  Receipt,
  ShoppingCart,
  Trash2,
  Truck,
  UserRound,
  Wallet,
} from "lucide-react";
import { formatCurrency } from "../../../utils/formulas";
import { dateDuJour } from "../../../lib/dates";
import { regrouperActivites, resumePaquet, type PaquetActivite } from "./journalAccueil";

/**
 * L'ACTIVITÉ DE LA BOUTIQUE
 *
 * Tout ce qui se passe, même le plus petit geste : une vente, un achat,
 * un règlement, un produit ajouté, modifié ou supprimé, un client créé…
 * avec qui l'a fait et à quelle heure. Chaque ligne porte une couleur et
 * une étiquette selon son état :
 *
 *   vert   l'argent entre (vente, règlement, apport) ;
 *   gris   l'argent sort (achat, dépense) ;
 *   bleu   le stock ou une fiche bouge (produit, client, livraison) ;
 *   orange une modification ;
 *   rouge  une suppression.
 *
 * Les lignes sont groupées par jour. Les filtres par famille n'apparaissent
 * que s'ils ont des lignes à montrer. Les suppressions ont leur propre filtre.
 *
 * Les gestes identiques qui se suivent — six produits supprimés coup sur
 * coup par la même personne — ne font qu'une ligne : « 6 produits
 * supprimés », avec une petite flèche qui déplie le détail. Sans cela,
 * une série de suppressions chassait toutes les autres activités de
 * l'Accueil.
 */

export type FamilleActivite =
  "vente" | "reglement" | "achat" | "depense" | "stock" | "client" | "livraison" | "autre";

export type ActionActivite = "creation" | "modification" | "suppression";

export interface ActiviteAffichee {
  id: string | number;
  /** Le jour local, « 2026-11-29 ». */
  jour: string;
  /** « 10:13 » */
  heure: string;
  /** « Vente · Huile × 3 » */
  texte: string;
  montant: number | null;
  famille: FamilleActivite;
  action: ActionActivite;
  /** Qui l'a fait : « Vous », un prénom, ou rien quand on ne le sait pas. */
  acteur: string | null;
}

interface FilActiviteProps {
  activites: ActiviteAffichee[];
  /** Faux : les montants sont tus (permissions). */
  montantsVisibles: boolean;
  /** Combien de lignes au plus sur l'Accueil. */
  limite?: number;
  onToutVoir?: () => void;
}

type Filtre = "tout" | "ventes" | "achats" | "stock" | "equipe" | "suppressions";

const estSuppression = (a: ActiviteAffichee) => a.action === "suppression";

const FILTRES: { cle: Filtre; nom: string; garde: (a: ActiviteAffichee) => boolean }[] = [
  { cle: "tout", nom: "Tout", garde: () => true },
  {
    cle: "ventes",
    nom: "Ventes",
    garde: (a) => a.famille === "vente" || a.famille === "reglement",
  },
  { cle: "achats", nom: "Achats", garde: (a) => a.famille === "achat" || a.famille === "depense" },
  {
    cle: "stock",
    nom: "Stock",
    garde: (a) => a.famille === "stock" || a.famille === "livraison",
  },
  { cle: "equipe", nom: "Équipe", garde: (a) => !!a.acteur && a.acteur !== "Vous" },
  { cle: "suppressions", nom: "Suppressions", garde: estSuppression },
];

const ICONE: Record<FamilleActivite, React.ReactNode> = {
  vente: <ShoppingCart />,
  reglement: <HandCoins />,
  achat: <Truck />,
  depense: <Wallet />,
  stock: <Package />,
  client: <UserRound />,
  livraison: <Truck />,
  autre: <Activity />,
};

type Ton = "vert" | "gris" | "bleu" | "orange" | "rouge";

/** La couleur et l'étiquette d'une ligne, selon ce qu'elle raconte. */
function etat(a: ActiviteAffichee): { ton: Ton; etiquette: string } {
  if (a.action === "suppression") return { ton: "rouge", etiquette: "Supprimé" };
  if (a.action === "modification") return { ton: "orange", etiquette: "Modifié" };
  switch (a.famille) {
    case "vente":
      return { ton: "vert", etiquette: "Vente" };
    case "reglement":
      return { ton: "vert", etiquette: "Encaissé" };
    case "achat":
      return { ton: "gris", etiquette: "Achat" };
    case "depense":
      return { ton: "gris", etiquette: "Dépense" };
    case "stock":
      return { ton: "bleu", etiquette: "Nouveau produit" };
    case "client":
      return { ton: "bleu", etiquette: "Nouveau client" };
    case "livraison":
      return { ton: "bleu", etiquette: "Livraison" };
    default:
      return { ton: "bleu", etiquette: "Ajouté" };
  }
}

/** Le signe du montant : ce qui entre est +, ce qui sort est −. */
function signe(a: ActiviteAffichee): string {
  if (a.famille === "achat" || a.famille === "depense") return "−";
  if (a.famille === "vente" || a.famille === "reglement") return "+";
  return "";
}

const MOIS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

function nomDuJour(jour: string, aujourdhui: string, hier: string): string {
  if (jour === aujourdhui) return "Aujourd'hui";
  if (jour === hier) return "Hier";
  const [, m, j] = jour.split("-").map(Number);
  return `${j} ${MOIS[m - 1]}`;
}

/** Le rond de couleur d'une ligne : la corbeille, le crayon ou la famille. */
const IconeActivite: React.FC<{ a: ActiviteAffichee; ton: Ton }> = ({ a, ton }) => (
  <span className={`acc-evenement-icone ton-${ton}`} aria-hidden="true">
    {a.action === "suppression" ? (
      <Trash2 />
    ) : a.action === "modification" ? (
      <PencilLine />
    ) : (
      ICONE[a.famille]
    )}
  </span>
);

/** Un geste seul : sa ligne, telle quelle. */
const LigneActivite: React.FC<{ a: ActiviteAffichee; montantsVisibles: boolean }> = ({
  a,
  montantsVisibles,
}) => {
  const e = etat(a);
  return (
    <li className="acc-evenement">
      <IconeActivite a={a} ton={e.ton} />
      <span className="acc-evenement-texte">
        <span className="acc-evenement-titre">{a.texte}</span>
        <span className="acc-libelle">
          {a.acteur ? `${a.acteur} · ` : ""}
          {a.heure}
        </span>
      </span>
      <span className="acc-evenement-droite">
        {a.montant !== null && montantsVisibles && (
          <span className={`acc-evenement-montant ton-${e.ton}`}>
            {signe(a)}
            {formatCurrency(Math.abs(a.montant))}
          </span>
        )}
        <span className={`acc-etiquette ton-${e.ton}`}>{e.etiquette}</span>
      </span>
    </li>
  );
};

export const FilActivite: React.FC<FilActiviteProps> = ({
  activites,
  montantsVisibles,
  limite = 8,
  onToutVoir,
}) => {
  const [filtre, setFiltre] = useState<Filtre>("tout");
  /** Les paquets dépliés par la flèche. */
  const [ouverts, setOuverts] = useState<ReadonlySet<string>>(() => new Set());
  const basculer = (cle: string) =>
    setOuverts((avant) => {
      const apres = new Set(avant);
      if (apres.has(cle)) apres.delete(cle);
      else apres.add(cle);
      return apres;
    });

  const aujourdhui = dateDuJour();
  const hier = dateDuJour(new Date(Date.now() - 86_400_000));

  const courantes = useMemo(() => activites.filter((a) => !estSuppression(a)), [activites]);
  const filtres = FILTRES.filter(
    (f) => f.cle === "tout" || f.cle === "suppressions" || courantes.some(f.garde),
  );
  const filtreActif = filtres.find((f) => f.cle === filtre) ?? FILTRES[0];
  const groupes = useMemo(() => {
    // Pour les suppressions, conserver les limites des séries du journal :
    // deux séries séparées par une autre activité ne sont pas fusionnées.
    const paquets = (filtreActif.cle === "suppressions"
      ? regrouperActivites(activites).filter((p) => estSuppression(p.lignes[0]))
      : regrouperActivites(courantes.filter(filtreActif.garde))
    ).slice(0, limite);
    const parJour: { jour: string; paquets: PaquetActivite[] }[] = [];
    for (const p of paquets) {
      const jour = p.lignes[0].jour;
      const dernier = parJour[parJour.length - 1];
      if (dernier && dernier.jour === jour) dernier.paquets.push(p);
      else parJour.push({ jour, paquets: [p] });
    }
    return parJour;
  }, [activites, courantes, filtreActif, limite]);

  return (
    <section className="acc-carte acc-activite" aria-labelledby="acc-activite-titre">
      <header className="acc-tete">
        <span className="acc-pastille" aria-hidden="true">
          <Activity />
        </span>
        <h2 id="acc-activite-titre" className="acc-titre">
          Activité de la boutique
        </h2>
      </header>

      {filtres.length > 1 && (
        <div className="acc-filtres" role="group" aria-label="Filtrer l'activité">
          {filtres.map((f) => (
            <button
              key={f.cle}
              type="button"
              className={`acc-filtre${filtreActif.cle === f.cle ? " est-choisi" : ""}`}
              aria-pressed={filtreActif.cle === f.cle}
              onClick={() => setFiltre(f.cle)}
            >
              {f.nom}
            </button>
          ))}
        </div>
      )}

      {groupes.length === 0 ? (
        <p className="acc-vide" role="status">
          {filtreActif.cle === "suppressions"
            ? "Aucune suppression récente."
            : "Aucune activité à afficher ici."}
        </p>
      ) : (
        groupes.map((g) => (
          <div key={g.jour} className="acc-jour">
            <p className="acc-jour-nom">{nomDuJour(g.jour, aujourdhui, hier)}</p>
            <ul className="acc-liste">
              {g.paquets.map((p) => {
                if (p.lignes.length === 1) {
                  return (
                    <LigneActivite
                      key={p.cle}
                      a={p.lignes[0]}
                      montantsVisibles={montantsVisibles}
                    />
                  );
                }
                const a = p.lignes[0];
                const e = etat(a);
                const ouvert = ouverts.has(p.cle);
                const montants = p.lignes.map((l) => l.montant);
                const total = montants.every((m) => m !== null)
                  ? montants.reduce<number>((acc, m) => acc + Math.abs(m ?? 0), 0)
                  : null;
                const premiere = p.lignes[p.lignes.length - 1].heure;
                const heures = premiere === a.heure ? a.heure : `${premiere} – ${a.heure}`;
                const detail = `acc-paquet-${p.cle}`;
                return (
                  <li key={p.cle} className="acc-evenement acc-paquet">
                    <button
                      type="button"
                      className="acc-paquet-tete"
                      aria-expanded={ouvert}
                      aria-controls={detail}
                      onClick={() => basculer(p.cle)}
                    >
                      <IconeActivite a={a} ton={e.ton} />
                      <span className="acc-evenement-texte">
                        <span className="acc-evenement-titre">{resumePaquet(p.lignes)}</span>
                        <span className="acc-libelle">
                          {a.acteur ? `${a.acteur} · ` : ""}
                          {heures}
                        </span>
                      </span>
                      <span className="acc-evenement-droite">
                        {total !== null && montantsVisibles && (
                          <span className={`acc-evenement-montant ton-${e.ton}`}>
                            {signe(a)}
                            {formatCurrency(total)}
                          </span>
                        )}
                        <span className={`acc-etiquette ton-${e.ton}`}>{e.etiquette}</span>
                      </span>
                      <ChevronDown
                        className={`acc-paquet-fleche${ouvert ? " est-ouverte" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    {ouvert && (
                      <ul id={detail} className="acc-paquet-detail">
                        {p.lignes.map((l) => (
                          <li key={l.id}>
                            <span className="acc-paquet-texte">{l.texte}</span>
                            {l.montant !== null && montantsVisibles && (
                              <span className={`acc-paquet-montant ton-${e.ton}`}>
                                {signe(l)}
                                {formatCurrency(Math.abs(l.montant))}
                              </span>
                            )}
                            <span className="acc-paquet-heure">{l.heure}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}

      {onToutVoir && (
        <button type="button" className="acc-plus acc-plus--lien" onClick={onToutVoir}>
          Voir toute l&apos;activité
          <ChevronRight aria-hidden="true" />
        </button>
      )}
    </section>
  );
};
