import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { AlertTriangle, Database, Layers } from "lucide-react";
import { formatCurrency } from "../../utils/formulas";
import { titreAvecLibelle, usePersonnalisation } from "../../lib/personnalisation";
import vitrine from "../../assets/produits/vitrine-produits.webp";
import "./VitrineProduits.css";

/**
 * EN-TÊTE ILLUSTRÉ DE LA PAGE PRODUITS.
 *
 * L'illustration (la vendeuse et ses quatre cercles) vient de
 * `produit/stock.png`, recadrée et privée de son bandeau de chiffres :
 * les cercles portent leur dessin, mais chacun est recouvert d'un vrai
 * bouton. Le résumé affiche les chiffres réels de la boutique.
 *
 * Les coordonnées ci-dessous sont celles de l'image recadrée
 * (1190 × 845 px) : tout est exprimé en pourcentage de sa largeur, donc
 * l'ensemble garde ses proportions du téléphone à l'ordinateur.
 */

interface VitrineProduitsProps {
  /** Le bouton d'import fourni par l'application (il porte sa fenêtre). */
  importer?: React.ReactNode;
  peutCreer: boolean;
  onNouveauProduit: () => void;
  /** L'écran Réapprovisionnement n'existe que si le réglage est allumé. */
  reapproActive: boolean;
  vueReappro: boolean;
  onChoisirVue: (reappro: boolean) => void;
  nbSousLeSeuil: number;
  totalReferences: number;
  totalValeurStock: number;
  montrerValeurStock: boolean;
  totalAlertesStock: number;
}

type Cercle = "nouveau" | "importer" | "catalogue" | "reappro";

export const VitrineProduits: React.FC<VitrineProduitsProps> = ({
  importer,
  peutCreer,
  onNouveauProduit,
  reapproActive,
  vueReappro,
  onChoisirVue,
  nbSousLeSeuil,
  totalReferences,
  totalValeurStock,
  montrerValeurStock,
  totalAlertesStock,
}) => {
  const perso = usePersonnalisation();
  const titre = titreAvecLibelle(perso, "produits", "Produits");

  /* Le bouton d'import reste celui de l'application, avec sa fenêtre et
     ses règles (boutique choisie, droits) : on le garde caché et le
     cercle « Importer » le déclenche. La fenêtre s'ouvre dans un portail,
     elle s'affiche donc normalement. */
  const importRef = useRef<HTMLDivElement>(null);
  const [importDispo, setImportDispo] = useState(false);
  useLayoutEffect(() => {
    const bouton = importRef.current?.querySelector("button");
    setImportDispo(!!bouton && !bouton.disabled);
    // Le bouton est recréé par l'application à chaque rendu : `importer`
    // change alors, et l'on relit s'il est utilisable.
  }, [importer]);
  const ouvrirImport = () => {
    importRef.current?.querySelector("button")?.click();
  };

  const catalogueActif = !reapproActive || !vueReappro;

  const cercles: {
    cle: Cercle;
    libelle: string;
    actif: boolean;
    pressed?: boolean;
    titre?: string;
    onClick: () => void;
    badge?: number;
  }[] = [
    {
      cle: "nouveau",
      libelle: "Nouveau produit",
      actif: peutCreer,
      titre: peutCreer ? undefined : "Vous n'avez pas le droit de créer un produit",
      onClick: onNouveauProduit,
    },
    {
      cle: "importer",
      libelle: "Importer",
      actif: peutCreer && importDispo,
      titre:
        peutCreer && importDispo
          ? "Importer un fichier (Excel, CSV, Word, PDF…)"
          : "Import indisponible",
      onClick: ouvrirImport,
    },
    {
      cle: "catalogue",
      libelle: "Catalogue",
      actif: true,
      pressed: catalogueActif,
      onClick: () => onChoisirVue(false),
    },
    {
      cle: "reappro",
      libelle: `Réapprovisionnement (${nbSousLeSeuil})`,
      actif: reapproActive,
      pressed: reapproActive && vueReappro,
      titre: reapproActive
        ? undefined
        : "À activer dans Réglages › Alertes de stock (niveau cible de réapprovisionnement)",
      onClick: () => onChoisirVue(true),
      badge: reapproActive ? nbSousLeSeuil : undefined,
    },
  ];

  const enAlerte = totalAlertesStock > 0;
  const titreResume = useId();
  const filtreVert = useId();

  return (
    <section className="vitrine-produits" aria-label={titre}>
      <h2 className="sr-only">{titre}</h2>

      {/* Un filtre d’affichage adapte uniquement les pixels verts à la
          couleur du thème. L’image, ses ombres et les zones de clic ne bougent pas. */}
      <svg width="0" height="0" className="vitrine-palette" aria-hidden="true" focusable="false">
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
            <feFlood className="vitrine-teinte-theme" result="teinte" />
            <feBlend in="teinte" in2="SourceGraphic" mode="hue" result="teinteNuancee" />
            <feComposite in="zoneVerte" in2="SourceAlpha" operator="in" result="zoneOpaque" />
            <feComposite in="teinteNuancee" in2="zoneOpaque" operator="in" result="retouche" />
            <feComposite in="retouche" in2="SourceGraphic" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div className="vitrine-cadre">
        <div className="vitrine-scene">
          <img
            src={vitrine}
            alt=""
            aria-hidden="true"
            width={1190}
            height={845}
            draggable={false}
            className="vitrine-image"
            style={{ filter: `url("#${filtreVert}")` }}
          />
          {cercles.map((c) => (
            <button
              key={c.cle}
              type="button"
              className={`vitrine-cercle vitrine-cercle--${c.cle}${c.pressed ? " est-choisi" : ""}`}
              aria-label={c.libelle}
              aria-pressed={c.pressed}
              title={c.titre ?? c.libelle}
              disabled={!c.actif}
              onClick={c.onClick}
            >
              {c.badge !== undefined && (
                <span
                  className={`vitrine-pastille${c.badge > 0 ? " est-alerte" : ""}`}
                  aria-hidden="true"
                >
                  {c.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <section className="vitrine-bandeau" aria-labelledby={titreResume}>
          <h3 className="vitrine-resume-titre" id={titreResume}>Stock en un coup d’œil</h3>
          <div className={`vitrine-chiffres${montrerValeurStock ? "" : " sans-valeur"}`}>
            <div className="vitrine-chiffre">
              <p className="vitrine-titre">
                <Layers className="vitrine-icone" aria-hidden="true" />
                Références
              </p>
              <p className="vitrine-valeur">{totalReferences}</p>
              <p className="vitrine-detail">produit{totalReferences > 1 ? "s" : ""} au catalogue</p>
            </div>

            {montrerValeurStock && (
              <div className="vitrine-chiffre">
                <p className="vitrine-titre">
                  <Database className="vitrine-icone" aria-hidden="true" />
                  Valeur du stock
                </p>
                <p className="vitrine-valeur">{formatCurrency(totalValeurStock)}</p>
                <p className="vitrine-detail">au prix d’achat</p>
              </div>
            )}

            <div className={`vitrine-chiffre${enAlerte ? " est-alerte" : ""}`}>
              <p className="vitrine-titre">
                <AlertTriangle className="vitrine-icone" aria-hidden="true" />
                Stock bas
              </p>
              <p className="vitrine-valeur">{totalAlertesStock}</p>
              <p className="vitrine-detail">
                {enAlerte
                  ? "sous le seuil ou en rupture"
                  : "tout est approvisionné"}
              </p>
            </div>
          </div>
        </section>
      </div>

      {importer && (
        <div ref={importRef} hidden>
          {importer}
        </div>
      )}
    </section>
  );
};
