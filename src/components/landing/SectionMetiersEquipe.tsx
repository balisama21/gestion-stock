import React from "react";
import { Check, Store, Users } from "lucide-react";
import { NATURES } from "../../lib/natures";
import { ROLE_LABELS } from "../../lib/permissions";
import { ICONE_NATURE } from "../shared/iconesNature";
import { Revele } from "./Revele";

/**
 * Deux choses qu'on ne devine pas en regardant les écrans : la boutique
 * se crée selon son métier, et on y fait entrer toute son équipe.
 *
 * Les métiers et les rôles viennent des listes de l'application
 * (`lib/natures.ts`, `lib/permissions.ts`) : un métier ouvert là
 * apparaît ici, sans que la page soit retouchée. Les métiers pas encore
 * prêts sont montrés comme tels, « bientôt ».
 */

const POINTS_EQUIPE = [
  "Invitation par e-mail",
  "Un vendeur vend sans voir vos prix d'achat",
  "Les ventes de chacun, suivies à part",
];

const Carte: React.FC<{
  icone: React.ElementType;
  titre: string;
  phrase: string;
  children: React.ReactNode;
}> = ({ icone: Icone, titre, phrase, children }) => (
  <div
    className="h-full rounded-3xl border bg-white p-6 sm:p-7"
    style={{ borderColor: "var(--reglure)", boxShadow: "0 14px 34px -26px rgba(28,27,24,.5)" }}
  >
    <span
      className="grid h-11 w-11 place-items-center rounded-2xl"
      style={{
        background: "color-mix(in srgb, var(--primary) 13%, transparent)",
        color: "var(--primary)",
      }}
    >
      <Icone className="h-5 w-5" />
    </span>
    <h3 className="mt-4 text-xl font-bold" style={{ color: "var(--carbone)" }}>
      {titre}
    </h3>
    <p className="mt-1.5 text-[0.95rem]" style={{ color: "var(--carbone-doux)" }}>
      {phrase}
    </p>
    <div className="mt-5">{children}</div>
  </div>
);

export const SectionMetiersEquipe: React.FC = () => (
  <section id="metiers" className="reglure relative scroll-mt-16 px-5 py-20 sm:py-28">
    <div className="mx-auto max-w-6xl">
      <Revele>
        <h2 className="titre-section max-w-[20ch] text-[clamp(1.8rem,5vw,2.9rem)] font-bold leading-[1.1] tracking-tight">
          Votre métier. Votre équipe.
        </h2>
      </Revele>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <Revele>
          <Carte
            icone={Store}
            titre="Choisissez votre activité"
            phrase="À la création, l'application prend vos écrans et vos mots."
          >
            <ul className="grid grid-cols-2 gap-2">
              {NATURES.map((n) => {
                const Icone = ICONE_NATURE[n.cle];
                return (
                  <li
                    key={n.cle}
                    title={n.description}
                    className="flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-[0.82rem] font-medium"
                    style={{
                      borderColor: "var(--reglure)",
                      color: n.disponible ? "var(--carbone)" : "var(--carbone-doux)",
                      background: n.disponible ? "transparent" : "var(--papier-fond)",
                    }}
                  >
                    <Icone className={`h-4 w-4 shrink-0 ${n.disponible ? "" : "opacity-60"}`} />
                    <span className="min-w-0 leading-tight">
                      {n.nom}
                      {!n.disponible && (
                        <span className="block text-[0.68rem] font-normal">Bientôt</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Carte>
        </Revele>

        <Revele delai={100}>
          <Carte
            icone={Users}
            titre="Invitez votre équipe"
            phrase="Chacun son rôle, chacun ses accès."
          >
            <ul className="flex flex-wrap gap-2">
              {Object.values(ROLE_LABELS).map((role) => (
                <li
                  key={role}
                  className="rounded-full px-3 py-1.5 text-[0.82rem] font-semibold"
                  style={{
                    background: "color-mix(in srgb, var(--primary) 11%, transparent)",
                    color: "var(--primary)",
                  }}
                >
                  {role}
                </li>
              ))}
            </ul>
            <ul className="mt-5 space-y-2.5">
              {POINTS_EQUIPE.map((p) => (
                <li
                  key={p}
                  className="flex items-start gap-2.5 text-[0.95rem]"
                  style={{ color: "var(--carbone)" }}
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--primary)" }} />
                  {p}
                </li>
              ))}
            </ul>
          </Carte>
        </Revele>
      </div>
    </div>
  </section>
);
