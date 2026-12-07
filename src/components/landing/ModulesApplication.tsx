import React from "react";
import { GROUPES_ECRANS } from "./ecrans";
import { Revele } from "./Revele";
import pilotage from "./module-pilotage.svg";
import organisation from "./module-organisation.svg";
import ventes from "./module-ventes.svg";
import stock from "./module-stock.svg";
import finance from "./module-finance.svg";
import equipe from "./module-equipe.svg";
import reglages from "./module-reglages.svg";

/**
 * Tous les écrans livrés, rangés par groupe.
 *
 * La visite guidée montre le travail quotidien ; cette grille dit
 * l'étendue. Chaque écran porte le libellé exact du menu — le visiteur
 * retrouvera ces mots une fois entré. Les noms seuls, en étiquettes : la
 * phrase de chaque écran (`quoi`) reste en infobulle, pour qui la cherche.
 */

const ILLUSTRATIONS: Record<string, string> = {
  Pilotage: pilotage,
  Organisation: organisation,
  Ventes: ventes,
  Stock: stock,
  Finance: finance,
  Équipe: equipe,
  Réglages: reglages,
};

export const ModulesApplication: React.FC = () => (
  <section id="modules" className="reglure relative scroll-mt-16 px-5 py-20 sm:py-28">
    <div className="mx-auto max-w-6xl">
      <Revele>
        <h2 className="titre-section max-w-[20ch] text-[clamp(1.8rem,5vw,2.9rem)] font-bold leading-[1.1] tracking-tight">
          Tout ce qu'il y a dedans
        </h2>
        <p
          className="mt-5 max-w-[54ch] text-[1.0625rem] leading-relaxed"
          style={{ color: "var(--carbone-doux)" }}
        >
          Vous n'activez que ce qui vous sert.
        </p>
      </Revele>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GROUPES_ECRANS.map((groupe, i) => {
          const illustration = ILLUSTRATIONS[groupe.titre] ?? pilotage;
          return (
            <Revele key={groupe.titre} delai={(i % 3) * 70}>
              <div
                className="h-full rounded-3xl border bg-white p-5"
                style={{
                  borderColor: "var(--reglure)",
                  boxShadow: "0 14px 34px -26px rgba(28,27,24,.5)",
                }}
              >
                <div className="flex min-h-20 items-center justify-between gap-2">
                  <div className="relative z-10">
                    <h3 className="text-[1.05rem] font-bold" style={{ color: "var(--carbone)" }}>
                      {groupe.titre}
                    </h3>
                    <p className="mt-1 text-[0.78rem]" style={{ color: "var(--carbone-doux)" }}>
                      {groupe.ecrans.length} écran{groupe.ecrans.length > 1 ? "s" : ""}
                    </p>
                  </div>
                  <img
                    className="h-auto w-28 max-w-[51%] shrink-0 sm:w-32"
                    src={illustration}
                    width="180"
                    height="112"
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {groupe.ecrans.map((e) => (
                    <li
                      key={e.nom}
                      title={e.quoi}
                      className="rounded-lg border px-2.5 py-1 text-[0.82rem] font-medium"
                      style={{ borderColor: "var(--reglure)", color: "var(--carbone)" }}
                    >
                      {e.nom}
                    </li>
                  ))}
                </ul>
              </div>
            </Revele>
          );
        })}
      </div>
    </div>
  </section>
);
