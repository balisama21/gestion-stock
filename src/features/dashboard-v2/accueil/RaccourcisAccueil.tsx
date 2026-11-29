import React from "react";
import { ChevronRight } from "lucide-react";
import commercante from "./images/commercante-pensive.webp";
import "./pensee.css";

/**
 * ALLER PLUS LOIN : LA COMMERÇANTE ET SA BULLE DE PENSÉE
 *
 * Le bilan, le stock, les meilleures ventes et l'équipe ont chacun leur
 * page. L'Accueil n'en garde qu'un chiffre, sur une carte qui mène à la
 * page : rien ne manque, rien ne se répète.
 *
 * Ces cartes sont les pensées d'une commerçante accoudée à sa table, en
 * bas à gauche : une grande bulle verte très pâle les rassemble, deux
 * petits ronds la relient à sa tête. Tout est dessiné à l'échelle de la
 * largeur (unités `cqw`, voir pensee.css) : la composition garde
 * exactement ses proportions, du téléphone à la colonne de l'ordinateur.
 */

export interface Raccourci {
  cle: string;
  icone: React.ReactNode;
  titre: string;
  valeur: string;
  detail?: string;
  /** Le détail en rouge (une baisse) ou en vert (une hausse). */
  ton?: "baisse" | "hausse";
  onOuvrir: () => void;
}

/**
 * La bulle : une union de lobes ronds, relevée sur la maquette (repère
 * de 945 × 843). Le contour n'est tracé que sur le bord de l'union — le
 * remplissage blanc recouvre les traits intérieurs.
 */
const LOBES: [cx: number, cy: number, r: number][] = [
  [608, 176, 161],
  [792, 162, 108],
  [850, 248, 72],
  [805, 341, 88],
  [683, 370, 103],
  [540, 381, 84],
  [450, 378, 70],
  [400, 333, 80],
  [365, 238, 82],
  [432, 165, 109],
];
/** Les deux petits ronds qui mènent à la tête. */
const RONDS: [cx: number, cy: number, r: number][] = [
  [436, 448, 19],
  [403, 477, 13],
];

const Formes: React.FC = () => (
  <>
    {[...LOBES, ...RONDS].map(([cx, cy, r]) => (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
    ))}
    {/* Le cœur de la bulle : aucun trou entre les lobes. */}
    <ellipse cx={610} cy={250} rx={215} ry={175} />
  </>
);

const Bulle: React.FC = () => (
  <svg className="acc-pensee-bulle" viewBox="0 0 945 843" aria-hidden="true" focusable="false">
    <defs>
      <filter id="pensee-halo" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="7" />
      </filter>
      {/* Un voile vert à l'intérieur, le long du bord, qui pâlit vers le centre. */}
      <filter id="pensee-voile" x="0" y="0" width="100%" height="100%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="16" result="flou" />
        <feComponentTransfer in="flou" result="bord">
          <feFuncA type="table" tableValues="1 0" />
        </feComponentTransfer>
        <feFlood floodColor="#d8eed0" />
        <feComposite in2="bord" operator="in" result="teinte" />
        <feComposite in="teinte" in2="SourceAlpha" operator="in" result="interieur" />
        <feMerge>
          <feMergeNode in="SourceGraphic" />
          <feMergeNode in="interieur" />
        </feMerge>
      </filter>
    </defs>
    <g className="pensee-halo" filter="url(#pensee-halo)">
      <Formes />
    </g>
    <g className="pensee-trait">
      <Formes />
    </g>
    <g className="pensee-fond" filter="url(#pensee-voile)">
      <Formes />
    </g>
  </svg>
);

export const RaccourcisAccueil: React.FC<{ raccourcis: Raccourci[] }> = ({ raccourcis }) => {
  if (raccourcis.length === 0) return null;
  return (
    <section className="acc-pensee" aria-labelledby="acc-pensee-titre">
      <h2 id="acc-pensee-titre" className="acc-pensee-titre">
        Aller plus loin
      </h2>
      <Bulle />
      <img className="acc-pensee-femme" src={commercante} alt="" decoding="async" loading="lazy" />
      <div className="acc-pensee-cartes">
        {raccourcis.slice(0, 4).map((r) => (
          <button key={r.cle} type="button" className="acc-pensee-carte" onClick={r.onOuvrir}>
            <span className="acc-pensee-tete">
              <span className="acc-pensee-icone" aria-hidden="true">
                {r.icone}
              </span>
              <span className="acc-pensee-nom">{r.titre}</span>
              <ChevronRight className="acc-pensee-chevron" aria-hidden="true" />
            </span>
            <span className="acc-pensee-valeur">{r.valeur}</span>
            {r.detail && (
              <span className={`acc-pensee-detail${r.ton ? ` acc-${r.ton}` : ""}`}>{r.detail}</span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
};
