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

/**
 * LE BILAN D'ARGENT D'UNE FICHE
 *
 * Il remplaçait quatre tuiles grises de même poids — « 0 · 1 », « 36 000
 * Ar », « 20 000 Ar », « 16 000 Ar » — qu'il fallait lire une à une pour
 * comprendre où l'on en était. Ici, une seule lecture :
 *
 *   Total acheté                         0 commande · 1 vente
 *   36 000 Ar
 *   [██████████████░░░░░░░░░]
 *   ● Déjà payé 20 000 Ar     ● Reste dû 16 000 Ar
 *
 * Le total d'abord, en grand ; la jauge dit d'un coup d'œil la part
 * réglée ; les compteurs à zéro ne s'affichent pas. Tout est à zéro :
 * le bilan ne s'affiche pas du tout (voir `bilanVide`).
 */
export const FicheBilan: React.FC<{
  /** « Total acheté », « Acheté chez lui ». */
  libelle: string;
  total: string;
  /** Ce qui est déjà réglé et ce qui reste, en nombres pour la jauge. */
  regle: number;
  reste: number;
  libelleRegle: string;
  libelleReste: string;
  format: (n: number) => string;
  /** « 2 achats », « 1 vente à crédit » — les vides sont retirés. */
  compteurs?: (string | null | false)[];
  /** Une précision sous la jauge : « Dont 5 000 Ar remboursés. » */
  precision?: React.ReactNode;
  /** Un lien vers la page qui détaille : « Voir dans Commandes ». */
  action?: React.ReactNode;
}> = ({
  libelle,
  total,
  regle,
  reste,
  libelleRegle,
  libelleReste,
  format,
  compteurs = [],
  precision,
  action,
}) => {
  const visibles = compteurs.filter(Boolean) as string[];
  const somme = regle + Math.max(0, reste);
  const part = somme > 0 ? Math.min(1, Math.max(0, regle / somme)) : 0;
  return (
    <div className="app-bilan">
      <div className="app-bilan-tete">
        <div className="min-w-0">
          <p className="app-bilan-libelle">{libelle}</p>
          <p className="app-bilan-total">{total}</p>
        </div>
        {visibles.length > 0 && (
          <ul className="app-bilan-compteurs">
            {visibles.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
      </div>

      {somme > 0 && (
        <>
          <div
            className="app-bilan-jauge"
            role="img"
            aria-label={`${format(regle)} ${libelleRegle.toLowerCase()} sur ${format(somme)}`}
          >
            <span style={{ width: `${Math.round(part * 100)}%` }} />
          </div>
          <dl className="app-bilan-legende">
            <div>
              <dt>
                <i className="app-bilan-point est-regle" aria-hidden="true" />
                {libelleRegle}
              </dt>
              <dd className="t-success">{format(regle)}</dd>
            </div>
            <div>
              <dt>
                <i className={`app-bilan-point ${reste > 0 ? "est-du" : ""}`} aria-hidden="true" />
                {libelleReste}
              </dt>
              <dd className={reste > 0 ? "t-danger" : "text-muted-foreground"}>
                {reste > 0 ? format(reste) : "Tout est réglé"}
              </dd>
            </div>
          </dl>
        </>
      )}

      {precision && <p className="app-bilan-precision">{precision}</p>}
      {action}
    </div>
  );
};

/**
 * Une fiche sans rien à montrer : une phrase, et pas une pile de
 * sections « (0) » qui disent chacune qu'elles sont vides. C'est la règle
 * de la page d'accueil : un bloc sans données ne s'affiche pas.
 */
export const FicheVide: React.FC<{ children?: React.ReactNode }> = ({
  children = "Aucune donnée disponible pour l'instant.",
}) => (
  <FicheSection>
    <p className="app-fiche-vide">{children}</p>
  </FicheSection>
);
