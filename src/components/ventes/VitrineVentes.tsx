import React, { useId } from "react";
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
 * Le vendeur au centre, quatre cercles autour de lui, puis un résumé
 * des chiffres. Chaque image est un fichier à part : les cercles sont de
 * vrais boutons qui portent leur dessin, et les chiffres sont du texte
 * calculé à partir des ventes de la boutique.
 *
 * Toutes les cotes viennent de la maquette, large de 940 px : elles sont
 * exprimées en pourcentage de la largeur, l'ensemble garde donc ses
 * proportions du téléphone à l'ordinateur.
 */

interface VitrineVentesProps {
  onNouvelleVente: () => void;
  portraitSrc?: string;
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

export const VitrineVentes: React.FC<VitrineVentesProps> = ({
  onNouvelleVente,
  portraitSrc,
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

  const filtreVert = useId();
  const visuelTheme = { filter: `url("#${filtreVert}")` };
  const avecResultats = chiffreAffaires !== undefined || marge !== undefined;
  const avecPaiements = encaisse !== undefined || resteAEncaisser !== undefined;
  // Le CA net peut inclure des commandes et des avoirs. La barre compare
  // uniquement les deux montants de paiement visibles par cette personne.
  const repartition = encaisse !== undefined && resteAEncaisser !== undefined &&
    encaisse >= 0 && resteAEncaisser >= 0 && encaisse + resteAEncaisser > 0;

  return (
    <section className="vitrine-ventes" aria-label="Raccourcis et chiffres des ventes">
      {/* Un filtre d’affichage adapte uniquement les pixels verts à la
          couleur du thème. L’image, ses ombres et les zones de clic ne bougent pas. */}
      <svg width="0" height="0" className="vv-palette" aria-hidden="true" focusable="false">
        <defs>
          <filter id={filtreVert} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feColorMatrix in="SourceGraphic" type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1 1 0 0 0" result="vertRouge" />
            <feComponentTransfer in="vertRouge" result="masqueRouge">
              <feFuncA type="linear" slope="14" intercept="-.22" />
            </feComponentTransfer>
            <feColorMatrix in="SourceGraphic" type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 1 -1 0 0" result="vertBleu" />
            <feComponentTransfer in="vertBleu" result="masqueBleu">
              <feFuncA type="linear" slope="14" intercept="-.22" />
            </feComponentTransfer>
            <feComposite in="masqueRouge" in2="masqueBleu" operator="in" result="zoneVerte" />
            <feFlood className="vv-teinte-theme" result="teinte" />
            <feBlend in="teinte" in2="SourceGraphic" mode="hue" result="teinteNuancee" />
            <feComposite in="zoneVerte" in2="SourceAlpha" operator="in" result="zoneOpaque" />
            <feComposite in="teinteNuancee" in2="zoneOpaque" operator="in" result="retouche" />
            <feComposite in="retouche" in2="SourceGraphic" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div className="vv-cadre">
        <div className="vv-scene">
          {/* Le vendeur et son décor forment un bloc : le disque vert pâle
            derrière lui et les petits traits qui jaillissent de la
            tablette sont dessinés dans le repère de la photo, ils le
            suivent donc quelle que soit sa taille. */}
          <div className={portraitSrc ? "vv-personnage vv-personnage--photo" : "vv-personnage"} aria-hidden="true">
            {portraitSrc && (
              <svg className="vv-decor vv-decor--portrait" viewBox="0 0 100 100" focusable="false">
                <circle className="vv-disque" cx="50" cy="50" r="48" />
                <circle className="vv-anneau" cx="50" cy="50" r="38" />
              </svg>
            )}
            {!portraitSrc && <svg className="vv-decor" viewBox="0 0 455 694">
              <circle className="vv-disque" cx="227.5" cy="335" r="292" />
              <circle className="vv-anneau" cx="227.5" cy="335" r="232" />
              <g className="vv-eclats">
                <line x1="29.5" y1="281" x2="53.5" y2="288" />
                <line x1="46.5" y1="252" x2="63.5" y2="270" />
                <line x1="78.5" y1="239" x2="83.5" y2="262" />
              </g>
            </svg>}
            <img
              src={portraitSrc || vendeur}
              alt=""
              width={portraitSrc ? undefined : 640}
              height={portraitSrc ? undefined : 976}
              draggable={false}
              className="vv-vendeur"
              style={portraitSrc ? undefined : visuelTheme}
            />
          </div>

          {cercles.filter((c) => !portraitSrc || c.cle !== "commandes").map((c) => (
            <button
              key={c.cle}
              type="button"
              className={`vv-cercle vv-cercle--${c.cle}${portraitSrc && c.cle === "encaisser" ? " vv-cercle--encaisser-deplace" : ""}`}
              aria-label={c.libelle}
              title={c.onClick ? c.titre : INDISPONIBLE}
              disabled={!c.onClick}
              onClick={c.onClick}
            >
              <img src={c.image} alt="" width={360} height={360} draggable={false} style={visuelTheme} />
            </button>
          ))}
        </div>

        {(avecResultats || avecPaiements) && (
          <section className="vv-bandeau" aria-label="Ventes en un coup d’œil">
            {avecResultats && (
              <div className="vv-resultats">
                {chiffreAffaires !== undefined && (
                  <div className="vv-ca">
                    <span>Chiffre d’affaires</span>
                    <strong>{formatCurrency(chiffreAffaires)}</strong>
                  </div>
                )}
                {marge !== undefined && (
                  <div className="vv-marge">
                    <span>Marge</span>
                    <strong className={marge < 0 ? "t-danger" : "t-success"}>
                      {marge > 0 ? "+" : ""}{formatCurrency(marge)}
                    </strong>
                  </div>
                )}
              </div>
            )}
            {repartition && (
              <div className="vv-repartition" aria-hidden="true">
                {encaisse > 0 && <span className="vv-encaisse" style={{ flexGrow: encaisse }} />}
                {resteAEncaisser > 0 && <span className="vv-reste" style={{ flexGrow: resteAEncaisser }} />}
              </div>
            )}
            {avecPaiements && (
              <div className="vv-paiements">
                {encaisse !== undefined && (
                  <div className="vv-encaisse">
                    <span>Encaissé</span>
                    <strong>{formatCurrency(encaisse)}</strong>
                  </div>
                )}
                {resteAEncaisser !== undefined && (
                  <div className="vv-reste">
                    <span>Reste à encaisser</span>
                    <strong className={resteAEncaisser > 0 ? "t-warning" : undefined}>
                      {formatCurrency(resteAEncaisser)}
                    </strong>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </section>
  );
};
