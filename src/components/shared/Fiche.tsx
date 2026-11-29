import React, { useEffect, useRef } from "react";
import { amenerALEcran } from "../../lib/amenerALEcran";

/**
 * LA FICHE D'UN ÉLÉMENT, D'UN SEUL TENANT
 *
 * La fiche d'un client, d'un fournisseur ou d'un prestataire était
 * éclatée en quatre ou cinq cartes empilées — identité et chiffres, puis
 * « Produits fournis », puis « Achats », puis « Note » — si bien qu'on ne
 * savait plus où finissait la fiche et où recommençait la page. Elle est
 * maintenant UNE surface, découpée en sections par un simple filet :
 *
 *   identité        nom, statut, modifier / supprimer / fermer
 *   statistiques    les chiffres clés
 *   associés        produits fournis, commandes…
 *   historique      achats, paiements…
 *   autres infos    champs personnalisés, note
 *
 * Et elle se montre seule : à chaque ouverture (chaque nouvelle `cle`),
 * l'écran défile jusqu'à son début, sous l'en-tête, au-dessus de la barre
 * du bas. Sur téléphone, où la fiche vient sous la liste, on la voyait
 * apparaître… hors de l'écran.
 */
export const Fiche: React.FC<{
  /** L'identifiant HTML, pour qu'une notification puisse y conduire. */
  id: string;
  /** L'élément affiché : chaque nouvelle valeur ramène la fiche à l'écran. */
  cle: string;
  /** Le nom lu par les lecteurs d'écran. */
  libelle?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ id, cle, libelle, className = "", children }) => {
  const ref = useRef<HTMLElement>(null);

  // Après le rendu qui l'affiche : la fiche existe et a sa taille.
  useEffect(() => {
    amenerALEcran(ref.current);
  }, [cle]);

  return (
    <article ref={ref} id={id} aria-label={libelle} className={`app-fiche ${className}`}>
      {children}
    </article>
  );
};

/**
 * Une section de la fiche : un titre discret (icône, libellé, nombre) et
 * son contenu. Le filet qui la sépare de la précédente est posé par la
 * fiche ; une section vide (`null`) ne laisse donc pas de trait orphelin.
 */
export const FicheSection: React.FC<{
  titre?: React.ReactNode;
  icone?: React.ReactNode;
  /** Une phrase sous le titre : « Dernier achat le… ». */
  sousTitre?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ titre, icone, sousTitre, className = "", children }) => (
  <section className={`app-fiche-section ${className}`}>
    {titre && (
      <h4 className="app-fiche-titre">
        {icone}
        {titre}
      </h4>
    )}
    {sousTitre && <p className="app-fiche-sous-titre">{sousTitre}</p>}
    {children}
  </section>
);
