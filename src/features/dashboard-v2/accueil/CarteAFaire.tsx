import React, { useState } from "react";
import { Bell, CheckCircle2 } from "lucide-react";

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
      </header>

      <ul className="acc-liste">
        {montrees.map((a) => (
          <li key={a.cle} className={`acc-alerte acc-alerte--${a.ton}`}>
            <span className="acc-alerte-texte">
              <span className="acc-alerte-titre">{a.titre}</span>
              {a.detail && <span className="acc-libelle">{a.detail}</span>}
            </span>
            <button type="button" className="acc-alerte-action" onClick={a.onAction}>
              {a.action}
            </button>
          </li>
        ))}
      </ul>

      {(cachees > 0 || tout) && triees.length > VISIBLES && (
        <button type="button" className="acc-plus" onClick={() => setTout((t) => !t)}>
          {tout ? "Voir moins" : `Voir ${cachees} de plus`}
        </button>
      )}
    </section>
  );
};
