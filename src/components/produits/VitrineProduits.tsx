import React, { useLayoutEffect, useRef, useState } from "react";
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
 * bouton, et le bandeau du bas est redessiné ici en SVG + HTML pour
 * afficher les chiffres réels de la boutique.
 *
 * Les coordonnées ci-dessous sont celles de l'image recadrée
 * (1190 × 845 px) : tout est exprimé en pourcentage de sa largeur, donc
 * l'ensemble garde ses proportions du téléphone à l'ordinateur.
 */

/**
 * Le contour du bandeau, d'un seul tenant : la vague du haut suit celle
 * de l'illustration (elle passe devant le tablier), les deux bouts sont
 * arrondis en coussin, le bas est légèrement bombé.
 *
 * Deux versions : celle de l'illustration pour les écrans larges, et une
 * plus haute pour le téléphone, où les chiffres passent sur trois lignes.
 */
const CONTOUR_LARGE =
  "M70 768 C85 761 102 753 120 748 C138 742 157 738 180 736 C203 735 233 735 260 737 C287 739 313 745 340 750 C367 755 393 762 420 768 C447 773 473 781 500 784 C527 788 553 791 580 791 C607 791 633 790 660 786 C687 784 713 778 740 773 C767 768 793 762 820 758 C847 753 873 749 900 746 C927 744 955 743 980 744 C1005 746 1028 748 1050 753 C1072 758 1093 766 1110 774 C1127 781 1140 785 1150 798 C1160 811 1167 835 1172 852 C1177 868 1178 881 1178 896 C1178 910 1177 923 1172 939 C1167 956 1160 980 1150 993 C1140 1006 1127 1011 1110 1018 C1093 1024 1072 1028 1050 1033 C1028 1038 1005 1041 980 1044 C955 1048 927 1051 900 1054 C873 1056 847 1059 820 1060 C793 1062 767 1063 740 1064 C713 1065 687 1065 660 1065 C633 1065 607 1064 580 1062 C553 1060 527 1058 500 1055 C473 1052 447 1048 420 1044 C393 1039 367 1034 340 1030 C313 1026 287 1021 260 1020 C233 1018 203 1019 180 1020 C157 1022 138 1027 120 1028 C102 1028 85 1028 70 1024 C55 1019 40 1012 30 998 C20 984 13 959 8 942 C3 925 2 911 2 896 C2 881 3 867 8 850 C13 833 20 808 30 794 C40 780 55 776 70 768 Z";

const CONTOUR_HAUT =
  "M70 768 C85 759 102 753 120 748 C138 742 157 738 180 736 C203 735 233 735 260 737 C287 739 313 745 340 750 C367 755 393 762 420 768 C447 773 473 781 500 784 C527 788 553 791 580 791 C607 791 633 790 660 786 C687 784 713 778 740 773 C767 768 793 762 820 758 C847 753 873 749 900 746 C927 744 955 743 980 744 C1005 746 1028 748 1050 753 C1072 758 1093 764 1110 774 C1127 783 1140 790 1150 808 C1160 826 1167 861 1172 884 C1177 907 1178 925 1178 946 C1178 966 1177 984 1172 1007 C1167 1030 1160 1065 1150 1083 C1140 1101 1127 1109 1110 1118 C1093 1126 1072 1128 1050 1133 C1028 1138 1005 1141 980 1144 C955 1148 927 1151 900 1154 C873 1156 847 1159 820 1160 C793 1162 767 1163 740 1164 C713 1165 687 1165 660 1165 C633 1165 607 1164 580 1162 C553 1160 527 1158 500 1155 C473 1152 447 1148 420 1144 C393 1139 367 1134 340 1130 C313 1126 287 1121 260 1120 C233 1118 203 1119 180 1120 C157 1122 138 1127 120 1128 C102 1128 85 1130 70 1124 C55 1117 40 1107 30 1088 C20 1069 13 1034 8 1010 C3 986 2 967 2 946 C2 925 3 906 8 882 C13 858 20 823 30 804 C40 785 55 778 70 768 Z";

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

  return (
    <section className="vitrine-produits" aria-label={titre}>
      <h2 className="sr-only">{titre}</h2>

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

        <div className="vitrine-bandeau">
          <svg
            className="vitrine-forme vitrine-forme--large"
            viewBox="0 730 1190 342"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={CONTOUR_LARGE} />
          </svg>
          <svg
            className="vitrine-forme vitrine-forme--haute"
            viewBox="0 730 1190 442"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={CONTOUR_HAUT} />
          </svg>

          <div className={`vitrine-chiffres${montrerValeurStock ? "" : " sans-valeur"}`}>
            <div className="vitrine-chiffre">
              <Layers className="vitrine-icone" aria-hidden="true" />
              <p className="vitrine-titre">Références</p>
              <p className="vitrine-valeur">{totalReferences}</p>
              <p className="vitrine-detail">produit{totalReferences > 1 ? "s" : ""} au catalogue</p>
            </div>

            {montrerValeurStock && (
              <div className="vitrine-chiffre">
                <Database className="vitrine-icone" aria-hidden="true" />
                <p className="vitrine-titre">Valeur du stock</p>
                <p className="vitrine-valeur">{formatCurrency(totalValeurStock)}</p>
                <p className="vitrine-detail">au prix d'achat</p>
              </div>
            )}

            <div className={`vitrine-chiffre${enAlerte ? " est-alerte" : ""}`}>
              <AlertTriangle className="vitrine-icone" aria-hidden="true" />
              <p className="vitrine-titre">Stock bas</p>
              <p className="vitrine-valeur">{totalAlertesStock}</p>
              <p className="vitrine-detail">
                {enAlerte
                  ? `produit${totalAlertesStock > 1 ? "s" : ""} sous le seuil ou en rupture`
                  : "tout est approvisionné"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {importer && (
        <div ref={importRef} hidden>
          {importer}
        </div>
      )}
    </section>
  );
};
