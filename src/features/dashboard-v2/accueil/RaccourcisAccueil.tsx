import React from "react";
import { ChevronRight } from "lucide-react";

/**
 * ALLER PLUS LOIN
 *
 * Le bilan, le stock, les meilleures ventes et l'équipe ont chacun leur
 * page. L'Accueil n'en garde qu'un chiffre, sur une petite tuile qui
 * mène à la page : rien ne manque, rien ne se répète.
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

export const RaccourcisAccueil: React.FC<{ raccourcis: Raccourci[] }> = ({ raccourcis }) => {
  if (raccourcis.length === 0) return null;
  return (
    <section className="acc-raccourcis" aria-labelledby="acc-raccourcis-titre">
      <h2 id="acc-raccourcis-titre" className="acc-sous-titre">
        Aller plus loin
      </h2>
      <div className="acc-tuiles">
        {raccourcis.map((r) => (
          <button key={r.cle} type="button" className="acc-tuile" onClick={r.onOuvrir}>
            <span className="acc-tuile-tete">
              <span className="acc-tuile-icone" aria-hidden="true">
                {r.icone}
              </span>
              {r.titre}
              <ChevronRight className="acc-chevron" aria-hidden="true" />
            </span>
            <span className="acc-tuile-valeur">{r.valeur}</span>
            {r.detail && (
              <span className={`acc-libelle${r.ton ? ` acc-${r.ton}` : ""}`}>{r.detail}</span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
};
