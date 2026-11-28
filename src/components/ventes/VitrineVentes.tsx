import React from "react";
import { CheckCircle2, Clock, TrendingUp } from "lucide-react";
import { formatCurrency } from "../../utils/formulas";
import vendeur from "../../assets/ventes/vendeur.webp";
import imageNouvelleVente from "../../assets/ventes/nouvelle-vente.webp";
import imageEncaisser from "../../assets/ventes/encaisser.webp";
import imageFactures from "../../assets/ventes/factures.webp";
import imageSuiviCommandes from "../../assets/ventes/suivi-commandes.webp";
import "./VitrineVentes.css";

/**
 * EN-TÊTE ILLUSTRÉ DE LA PAGE VENTES.
 *
 * Le vendeur au centre, quatre cercles autour de lui, puis trois cartes
 * de chiffres. Chaque image est un fichier à part : les cercles sont de
 * vrais boutons qui portent leur dessin, et les chiffres sont du texte
 * calculé à partir des ventes de la boutique.
 *
 * Toutes les cotes viennent de la maquette, large de 940 px : elles sont
 * exprimées en pourcentage de la largeur, l'ensemble garde donc ses
 * proportions du téléphone à l'ordinateur.
 */

interface VitrineVentesProps {
  onNouvelleVente: () => void;
  /** Absents quand la personne n'a pas accès à l'écran visé : le cercle pâlit. */
  onEncaisser?: () => void;
  onVoirFactures?: () => void;
  onSuivreCommandes?: () => void;

  /** Chiffre d'affaires, net des avoirs ; absent si la personne ne doit pas le voir. */
  chiffreAffaires?: number;
  /** Marge cumulée ; absente si la personne ne doit pas la voir. */
  marge?: number;
  encaisse?: number;
  resteAEncaisser?: number;
}

type CleCercle = "nouvelle" | "encaisser" | "factures" | "commandes";

const INDISPONIBLE = "Vous n'avez pas accès à cet écran";

/** La vague du bas d'une carte : deux nappes de la même couleur, légèrement transparentes. */
const Vague: React.FC = () => (
  <svg className="vv-vague" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true">
    <path className="vv-vague-fond" d="M0 6 C40 22 90 50 200 60 L0 60 Z" />
    <path d="M0 26 C45 38 90 54 150 60 L0 60 Z" />
  </svg>
);

export const VitrineVentes: React.FC<VitrineVentesProps> = ({
  onNouvelleVente,
  onEncaisser,
  onVoirFactures,
  onSuivreCommandes,
  chiffreAffaires,
  marge,
  encaisse,
  resteAEncaisser,
}) => {
  const cercles: {
    cle: CleCercle;
    libelle: string;
    image: string;
    titre: string;
    onClick?: () => void;
  }[] = [
    {
      cle: "nouvelle",
      libelle: "Nouvelle vente",
      image: imageNouvelleVente,
      titre: "Enregistrer une nouvelle vente",
      onClick: onNouvelleVente,
    },
    {
      cle: "encaisser",
      libelle: "Encaisser",
      image: imageEncaisser,
      titre: "Encaisser un paiement (Paiements à recevoir)",
      onClick: onEncaisser,
    },
    {
      cle: "factures",
      libelle: "Factures",
      image: imageFactures,
      titre: "Voir les factures (Facturation)",
      onClick: onVoirFactures,
    },
    {
      cle: "commandes",
      libelle: "Suivi commandes",
      image: imageSuiviCommandes,
      titre: "Suivre les commandes",
      onClick: onSuivreCommandes,
    },
  ];

  /* La première carte montre le chiffre d'affaires, et la marge dessous.
     Si le chiffre d'affaires est caché mais la marge permise, la marge
     prend la carte : aucun chiffre visible auparavant ne disparaît. */
  const carteCA = chiffreAffaires !== undefined;
  const carteMarge = !carteCA && marge !== undefined;
  const reste = resteAEncaisser ?? 0;

  const nbCartes =
    (carteCA || carteMarge ? 1 : 0) +
    (encaisse !== undefined ? 1 : 0) +
    (resteAEncaisser !== undefined ? 1 : 0);

  return (
    <section className="vitrine-ventes" aria-label="Raccourcis et chiffres des ventes">
      <div className="vv-cadre">
        <div className="vv-scene">
          {/* Le vendeur et son décor forment un bloc : le disque vert pâle
            derrière lui et les petits traits qui jaillissent de la
            tablette sont dessinés dans le repère de la photo, ils le
            suivent donc quelle que soit sa taille. */}
          <div className="vv-personnage" aria-hidden="true">
            <svg className="vv-decor" viewBox="0 0 455 694">
              <circle className="vv-disque" cx="227.5" cy="335" r="292" />
              <circle className="vv-anneau" cx="227.5" cy="335" r="232" />
              <g className="vv-eclats">
                <line x1="29.5" y1="281" x2="53.5" y2="288" />
                <line x1="46.5" y1="252" x2="63.5" y2="270" />
                <line x1="78.5" y1="239" x2="83.5" y2="262" />
              </g>
            </svg>
            <img
              src={vendeur}
              alt=""
              width={640}
              height={976}
              draggable={false}
              className="vv-vendeur"
            />
          </div>

          {cercles.map((c) => (
            <button
              key={c.cle}
              type="button"
              className={`vv-cercle vv-cercle--${c.cle}`}
              aria-label={c.libelle}
              title={c.onClick ? c.titre : INDISPONIBLE}
              disabled={!c.onClick}
              onClick={c.onClick}
            >
              <img src={c.image} alt="" width={360} height={360} draggable={false} />
            </button>
          ))}
        </div>

        {nbCartes > 0 && (
          <div className="vv-cartes" style={{ "--vv-colonnes": nbCartes } as React.CSSProperties}>
            {carteCA && (
              <div className="vv-carte vv-carte--ca">
                <Vague />
                <p className="vv-titre">
                  <TrendingUp className="vv-icone" aria-hidden="true" />
                  Chiffre d'affaires
                </p>
                <p className="vv-valeur">{formatCurrency(chiffreAffaires ?? 0)}</p>
                {marge !== undefined && (
                  <p className="vv-detail">
                    Marge : <span className="vv-insecable">+{formatCurrency(marge)}</span>
                  </p>
                )}
              </div>
            )}

            {carteMarge && (
              <div className="vv-carte vv-carte--ca">
                <Vague />
                <p className="vv-titre">
                  <TrendingUp className="vv-icone" aria-hidden="true" />
                  Marge
                </p>
                <p className="vv-valeur">+{formatCurrency(marge ?? 0)}</p>
                <p className="vv-detail">bénéfice brut cumulé</p>
              </div>
            )}

            {encaisse !== undefined && (
              <div className="vv-carte vv-carte--encaisse">
                <p className="vv-titre">
                  <CheckCircle2 className="vv-icone" aria-hidden="true" />
                  Encaissé
                </p>
                <p className="vv-valeur">{formatCurrency(encaisse)}</p>
              </div>
            )}

            {resteAEncaisser !== undefined && (
              <div className={`vv-carte vv-carte--reste${reste > 0 ? " est-du" : ""}`}>
                <Vague />
                <p className="vv-titre">
                  <Clock className="vv-icone" aria-hidden="true" />
                  Reste à encaisser
                </p>
                <p className="vv-valeur">{formatCurrency(reste)}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
