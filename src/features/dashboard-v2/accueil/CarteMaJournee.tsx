import React from "react";
import { ArrowLeftRight, ChevronRight, HandCoins, ShoppingBag, Sun } from "lucide-react";
import { formatCurrency } from "../../../utils/formulas";

/**
 * MA JOURNÉE
 *
 * Ce qui est vendu et ce qui est encaissé aujourd'hui, côte à côte : ce
 * sont deux gestes proches, on les lit d'un seul coup d'œil. La barre
 * dit la part déjà encaissée. Dessous, les deux gestes du moment, puis
 * le chemin vers la circulation de l'argent sur la période de son choix
 * (la page Historique).
 *
 * Un bouton n'apparaît que s'il a une action : sans droit d'encaisser,
 * pas de bouton « Encaisser ».
 */

export interface CarteMaJourneeProps {
  vendu: number;
  nbVentes: number;
  encaisse: number;
  /** Ce qui reste dû sur les ventes du jour. */
  resteDu: number;
  /** Les ventes de la veille, pour situer la journée. */
  venduHier: number;
  /** Faux quand la personne ne doit pas voir les montants des ventes. */
  montantsVisibles: boolean;
  onNouvelleVente?: () => void;
  onEncaisser?: () => void;
  /** Ouvre l'Historique : entrées et sorties d'argent, période au choix. */
  onFluxArgent?: () => void;
}

const masque = "••••";

export const CarteMaJournee: React.FC<CarteMaJourneeProps> = ({
  vendu,
  nbVentes,
  encaisse,
  resteDu,
  venduHier,
  montantsVisibles,
  onNouvelleVente,
  onEncaisser,
  onFluxArgent,
}) => {
  const somme = (n: number) => (montantsVisibles ? formatCurrency(n) : masque);
  // La part encaissée de ce qui est vendu ; tout encaissé sans vente du
  // jour (un vieux crédit réglé) remplit la barre.
  const part =
    vendu > 0 ? Math.min(100, Math.round((encaisse / vendu) * 100)) : encaisse > 0 ? 100 : 0;
  const avecGestes = onNouvelleVente || onEncaisser;

  return (
    <section className="acc-carte acc-journee" aria-labelledby="acc-journee-titre">
      <header className="acc-tete">
        <span className="acc-pastille" aria-hidden="true">
          <Sun />
        </span>
        <h2 id="acc-journee-titre" className="acc-titre">
          Ma journée
        </h2>
        {montantsVisibles && <span className="acc-note">hier : {formatCurrency(venduHier)}</span>}
      </header>

      <div className="acc-journee-chiffres">
        <div>
          <p className="acc-libelle">Vendu aujourd&apos;hui</p>
          <p className="acc-grand acc-vert">{somme(vendu)}</p>
          <p className="acc-libelle">
            {nbVentes} vente{nbVentes > 1 ? "s" : ""}
          </p>
        </div>
        <div>
          <p className="acc-libelle">Encaissé aujourd&apos;hui</p>
          <p className="acc-grand">{somme(encaisse)}</p>
          <p className="acc-libelle">reste dû : {somme(resteDu)}</p>
        </div>
      </div>

      {montantsVisibles && (
        <div
          className="acc-barre"
          role="img"
          aria-label={`${part} % de ce qui est vendu aujourd'hui est encaissé`}
        >
          <span style={{ width: `${part}%` }} />
        </div>
      )}

      {avecGestes && (
        <div className={`acc-gestes${onNouvelleVente && onEncaisser ? "" : " seul"}`}>
          {onNouvelleVente && (
            <button type="button" className="acc-geste" onClick={onNouvelleVente}>
              <ShoppingBag aria-hidden="true" />
              Nouvelle vente
            </button>
          )}
          {onEncaisser && (
            <button type="button" className="acc-geste" onClick={onEncaisser}>
              <HandCoins aria-hidden="true" />
              Encaisser
            </button>
          )}
        </div>
      )}

      {onFluxArgent && (
        <button type="button" className="acc-lien-ligne" onClick={onFluxArgent}>
          <ArrowLeftRight className="acc-lien-icone" aria-hidden="true" />
          <span>
            <span className="acc-lien-titre">Entrées et sorties d&apos;argent</span>
            <span className="acc-libelle">jour, semaine, mois ou dates au choix</span>
          </span>
          <span className="acc-ouvrir">
            Ouvrir
            <ChevronRight aria-hidden="true" />
          </span>
        </button>
      )}
    </section>
  );
};
