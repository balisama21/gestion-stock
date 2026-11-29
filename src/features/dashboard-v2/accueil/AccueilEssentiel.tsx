import React from "react";
import "./accueil.css";

/**
 * LE MILIEU DE L'ACCUEIL
 *
 * Entre le bandeau « Bonjour » et l'inspiration du moment, quatre blocs
 * seulement, chacun avec un seul rôle :
 *
 *   Ma journée        ce qui est vendu et encaissé aujourd'hui ;
 *   À faire           ce qui demande un geste (absent s'il n'y a rien) ;
 *   Activité          tout ce qui se passe dans la boutique ;
 *   Aller plus loin   un chiffre par page dédiée (bilan, stock…).
 *
 * Téléphone : l'un sous l'autre. Ordinateur : la journée et les alertes
 * côte à côte, puis l'activité à gauche et les raccourcis à droite.
 */

interface AccueilEssentielProps {
  journee: React.ReactNode;
  aFaire?: React.ReactNode;
  activite: React.ReactNode;
  raccourcis?: React.ReactNode;
}

export const AccueilEssentiel: React.FC<AccueilEssentielProps> = ({
  journee,
  aFaire,
  activite,
  raccourcis,
}) => (
  <div className="acc-page">
    <div className={`acc-haut${aFaire ? "" : " seul"}`}>
      {journee}
      {aFaire}
    </div>
    <div className={`acc-bas${raccourcis ? "" : " seul"}`}>
      {activite}
      {raccourcis}
    </div>
  </div>
);
