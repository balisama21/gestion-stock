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

/** Un bloc absent (`null`, `undefined`) est simplement omis. */
interface AccueilEssentielProps {
  journee?: React.ReactNode;
  aFaire?: React.ReactNode;
  activite?: React.ReactNode;
  raccourcis?: React.ReactNode;
}

export const AccueilEssentiel: React.FC<AccueilEssentielProps> = ({
  journee,
  aFaire,
  activite,
  raccourcis,
}) => {
  // Une rangée sans aucun bloc ne s'affiche pas ; la page entière non
  // plus, si rien n'a quelque chose à dire.
  const haut = [journee, aFaire].filter(Boolean);
  const bas = [activite, raccourcis].filter(Boolean);
  if (haut.length === 0 && bas.length === 0) return null;
  return (
    <div className="acc-page">
      {haut.length > 0 && (
        <div className={`acc-haut${haut.length === 1 ? " seul" : ""}`}>
          {journee}
          {aFaire}
        </div>
      )}
      {bas.length > 0 && (
        <div className={`acc-bas${bas.length === 1 ? " seul" : ""}`}>
          {activite}
          {raccourcis}
        </div>
      )}
    </div>
  );
};
