import React, { useMemo, useState } from "react";
import {
  Activity,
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
 * Les lignes sont groupées par jour. Un filtre n'apparaît que s'il a des
 * lignes à montrer.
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

type Filtre = "tout" | "ventes" | "achats" | "stock" | "equipe";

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

export const FilActivite: React.FC<FilActiviteProps> = ({
  activites,
  montantsVisibles,
  limite = 8,
  onToutVoir,
}) => {
  const [filtre, setFiltre] = useState<Filtre>("tout");

  const aujourdhui = dateDuJour();
  const hier = dateDuJour(new Date(Date.now() - 86_400_000));

  // Un filtre sans ligne n'a pas de bouton.
  const filtres = FILTRES.filter((f) => f.cle === "tout" || activites.some(f.garde));
  const groupes = useMemo(() => {
    const garde = FILTRES.find((f) => f.cle === filtre)?.garde ?? (() => true);
    const lignes = activites.filter(garde).slice(0, limite);
    const parJour: { jour: string; lignes: ActiviteAffichee[] }[] = [];
    for (const l of lignes) {
      const dernier = parJour[parJour.length - 1];
      if (dernier && dernier.jour === l.jour) dernier.lignes.push(l);
      else parJour.push({ jour: l.jour, lignes: [l] });
    }
    return parJour;
  }, [activites, filtre, limite]);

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
              className={`acc-filtre${filtre === f.cle ? " est-choisi" : ""}`}
              aria-pressed={filtre === f.cle}
              onClick={() => setFiltre(f.cle)}
            >
              {f.nom}
            </button>
          ))}
        </div>
      )}

      {groupes.length === 0 ? (
        <p className="acc-vide">Aucune activité pour l&apos;instant.</p>
      ) : (
        groupes.map((g) => (
          <div key={g.jour} className="acc-jour">
            <p className="acc-jour-nom">{nomDuJour(g.jour, aujourdhui, hier)}</p>
            <ul className="acc-liste">
              {g.lignes.map((a) => {
                const e = etat(a);
                return (
                  <li key={a.id} className="acc-evenement">
                    <span className={`acc-evenement-icone ton-${e.ton}`} aria-hidden="true">
                      {a.action === "suppression" ? (
                        <Trash2 />
                      ) : a.action === "modification" ? (
                        <PencilLine />
                      ) : (
                        ICONE[a.famille]
                      )}
                    </span>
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
