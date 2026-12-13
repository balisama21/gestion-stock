import React, { useState } from "react";
import { Bell, CheckCircle2, ChevronRight } from "lucide-react";
import photoPriorites from "./accueil-priorites.webp";

/**
 * À FAIRE MAINTENANT
 *
 * Seulement ce qui demande un geste : une alerte sans nombre ou sans
 * action n'est pas transmise. Les plus urgentes passent en premier ; au
 * delà de trois, un lien les déplie pour ne pas allonger la page.
 *
 * Sans aucune alerte, le bloc entier disparaît — sauf si l'écran veut
 * rassurer d'une ligne (`toutEstAJour`).
 */

export interface AlerteAFaire {
  cle: string;
  /** `danger` : en retard, en rupture. `attention` : à prévoir. */
  ton: "danger" | "attention";
  titre: string;
  detail?: string;
  action: string;
  onAction: () => void;
}

interface CarteAFaireProps {
  alertes: AlerteAFaire[];
  /** Montrer une ligne « Tout est à jour » plutôt que rien. */
  toutEstAJour?: boolean;
}

const VISIBLES = 3;

export const CarteAFaire: React.FC<CarteAFaireProps> = ({ alertes, toutEstAJour = false }) => {
  const [tout, setTout] = useState(false);

  if (alertes.length === 0) {
    if (!toutEstAJour) return null;
    return (
      <p className="acc-carte acc-a-jour">
        <CheckCircle2 aria-hidden="true" />
        Tout est à jour
      </p>
    );
  }

  // Le plus urgent d'abord, l'ordre reçu ensuite.
  const triees = [...alertes].sort(
    (a, b) => (a.ton === "danger" ? 0 : 1) - (b.ton === "danger" ? 0 : 1),
  );
  const urgentes = triees.filter((a) => a.ton === "danger").length;
  const montrees = tout ? triees : triees.slice(0, VISIBLES);
  const cachees = triees.length - montrees.length;

  return (
    <section className="acc-carte acc-a-faire" aria-labelledby="acc-a-faire-titre">
      <header className="acc-tete">
        <span className="acc-pastille acc-pastille--alerte" aria-hidden="true">
          <Bell />
        </span>
        <h2 id="acc-a-faire-titre" className="acc-titre">
          À faire maintenant
        </h2>
        <span className="acc-compteur">{alertes.length}</span>
        <img
          className="acc-priorites-photo"
          src={photoPriorites}
          alt=""
          width="480"
          height="340"
          decoding="async"
        />
      </header>

      {urgentes > 0 && urgentes < triees.length && (
        <p className="acc-urgences">
          {urgentes} urgence{urgentes > 1 ? "s" : ""} · {triees.length - urgentes} à prévoir
        </p>
      )}
      <ul className="acc-liste">
        {montrees.map((a) => (
          <li key={a.cle} className={`acc-alerte acc-alerte--${a.ton}`}>
            <button type="button" className="acc-alerte-ligne" onClick={a.onAction}>
              <span className="acc-alerte-texte">
                <span className="acc-alerte-titre">{a.titre}</span>
                {a.detail && <span className="acc-libelle">{a.detail}</span>}
              </span>
              <span className="acc-alerte-action">
                {a.action}
                <ChevronRight aria-hidden="true" />
              </span>
            </button>
          </li>
        ))}
      </ul>

      {(cachees > 0 || tout) && triees.length > VISIBLES && (
        <button
          type="button"
          className="acc-plus"
          aria-expanded={tout}
          onClick={() => setTout((t) => !t)}
        >
          {tout ? "Voir moins" : `Voir ${cachees} de plus`}
        </button>
      )}
    </section>
  );
};
