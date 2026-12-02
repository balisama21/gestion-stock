import React from "react";
import { ArrowLeft } from "lucide-react";
import { APP_CONTACT_EMAIL } from "../../lib/appConfig";
import { MotSymbole } from "../shared/MotSymbole";
import { PiedDePage } from "./PiedDePage";
import type { TexteLegal } from "./textesLegaux";

/**
 * Une page légale de la vitrine : la même barre et le même papier que
 * l'accueil, un sommaire, puis des sections courtes et numérotées.
 */

/** L'adresse de contact, cliquable partout où elle apparaît. */
function avecContact(texte: string): React.ReactNode {
  const morceaux = texte.split(APP_CONTACT_EMAIL);
  if (morceaux.length === 1) return texte;
  return morceaux.map((m, i) => (
    <React.Fragment key={i}>
      {m}
      {i < morceaux.length - 1 && (
        <a
          href={`mailto:${APP_CONTACT_EMAIL}`}
          className="font-semibold underline"
          style={{ color: "var(--primary)" }}
        >
          {APP_CONTACT_EMAIL}
        </a>
      )}
    </React.Fragment>
  ));
}

const ancre = (i: number) => `section-${i + 1}`;

export const PageLegale: React.FC<{ texte: TexteLegal }> = ({ texte }) => {
  return (
    <div className="page-accueil min-h-screen">
      <div
        className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{
          borderColor: "var(--reglure)",
          background: "color-mix(in srgb, var(--papier) 88%, transparent)",
        }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <a href="/" className="flex items-center gap-3" aria-label="Accueil">
            <img src="/logo.svg" alt="" width={51} height={48} className="h-10 w-auto sm:h-12" />
            <MotSymbole hauteur={40} couleur="var(--carbone)" />
          </a>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold"
            style={{ borderColor: "var(--reglure)", color: "var(--carbone)" }}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Accueil
          </a>
        </div>
      </div>

      <main className="px-5 py-12 sm:px-8 sm:py-16">
        <article className="mx-auto max-w-3xl">
          <h1 className="titre-section text-[clamp(1.8rem,5vw,2.6rem)] font-bold leading-[1.1] tracking-tight">
            {texte.titre}
          </h1>
          <p className="mt-3 text-sm" style={{ color: "var(--carbone-doux)" }}>
            Mise à jour le {texte.miseAJour}
          </p>
          <p className="mt-6 text-[1.0625rem] leading-relaxed">{texte.intro}</p>

          <nav
            aria-label="Sommaire"
            className="mt-8 rounded-2xl border bg-white p-5"
            style={{ borderColor: "var(--reglure)" }}
          >
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.18em]"
              style={{ color: "var(--terre)" }}
            >
              Sommaire
            </p>
            <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              {texte.sections.map((s, i) => (
                <li key={s.titre}>
                  <a href={`#${ancre(i)}`} className="hover:underline">
                    <span style={{ color: "var(--carbone-doux)" }}>{i + 1}.</span> {s.titre}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="mt-10 space-y-9">
            {texte.sections.map((s, i) => (
              <section key={s.titre} id={ancre(i)} className="scroll-mt-24">
                <h2 className="flex items-baseline gap-3 text-lg font-bold sm:text-xl">
                  <span
                    className="font-mono text-sm font-semibold"
                    style={{ color: "var(--primary)" }}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {s.titre}
                </h2>
                {s.points && (
                  <ul className="mt-3 space-y-2">
                    {s.points.map((p) => (
                      <li key={p} className="flex gap-2.5 leading-relaxed">
                        <span
                          className="mt-[0.6rem] h-1.5 w-1.5 flex-none rounded-full"
                          style={{ background: "var(--primary)" }}
                        />
                        <span>{avecContact(p)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {s.texte && (
                  <p
                    className={`${s.points ? "mt-3" : "mt-2"} leading-relaxed`}
                    style={{ color: s.points ? "var(--carbone-doux)" : undefined }}
                  >
                    {avecContact(s.texte)}
                  </p>
                )}
              </section>
            ))}
          </div>
        </article>
      </main>

      <PiedDePage />
    </div>
  );
};
