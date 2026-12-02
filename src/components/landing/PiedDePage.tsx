import React from "react";
import { Mail } from "lucide-react";
import { APP_CONTACT_EMAIL, APP_NAME, APP_TAGLINE } from "../../lib/appConfig";
import { MotSymbole } from "../shared/MotSymbole";

/**
 * Le pied de la vitrine, et des pages légales.
 *
 * Trois colonnes : le produit, le compte, l'aide. Des liens simples vers
 * la page d'accueil (`/#section`) : ils marchent aussi bien depuis
 * l'accueil, où le navigateur défile, que depuis une page légale.
 *
 * Sur l'accueil, `onCompte` ouvre directement le bon formulaire
 * (connexion ou inscription). Ailleurs, `/#inscription` y mène à la
 * place (`AuthPage` lit l'ancre).
 */

type ModeCompte = "login" | "register";

const PRODUIT = [
  { href: "/#visite", libelle: "Visite guidée" },
  { href: "/#metiers", libelle: "Métiers et équipe" },
  { href: "/#modules", libelle: "Fonctions" },
  { href: "/#tarif", libelle: "Prix" },
  { href: "/#questions", libelle: "Questions" },
];

const lienClasse = "transition-colors hover:underline";

export const PiedDePage: React.FC<{ onCompte?: (mode: ModeCompte) => void }> = ({ onCompte }) => {
  const compte = (mode: ModeCompte) => (e: React.MouseEvent) => {
    if (!onCompte) return;
    e.preventDefault();
    onCompte(mode);
  };

  return (
    <footer className="reglure px-5 pb-8 pt-12 sm:px-8" style={{ background: "var(--papier)" }}>
      <div className="mx-auto max-w-6xl">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div className="col-span-2 lg:col-span-1">
            <a href="/" className="inline-flex items-center gap-3" aria-label="Accueil">
              <img src="/logo.svg" alt="" width={42} height={40} className="h-10 w-auto" />
              <MotSymbole hauteur={32} couleur="var(--carbone)" />
            </a>
            <p className="mt-3 max-w-[30ch] text-sm" style={{ color: "var(--carbone-doux)" }}>
              {APP_TAGLINE}
            </p>
          </div>

          <Colonne titre="Produit">
            {PRODUIT.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={lienClasse}>
                  {l.libelle}
                </a>
              </li>
            ))}
          </Colonne>

          <Colonne titre="Compte">
            <li>
              <a href="/#connexion" onClick={compte("login")} className={lienClasse}>
                Se connecter
              </a>
            </li>
            <li>
              <a href="/#inscription" onClick={compte("register")} className={lienClasse}>
                Créer un compte
              </a>
            </li>
          </Colonne>

          <Colonne titre="Aide" className="col-span-2 lg:col-span-1">
            <li>
              <a
                href={`mailto:${APP_CONTACT_EMAIL}`}
                className={`inline-flex items-center gap-1.5 break-all ${lienClasse}`}
              >
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {APP_CONTACT_EMAIL}
              </a>
            </li>
            <li>
              <a href="/confidentialite" className={lienClasse}>
                Confidentialité
              </a>
            </li>
            <li>
              <a href="/cgu" className={lienClasse}>
                Conditions d'utilisation
              </a>
            </li>
          </Colonne>
        </div>

        <p
          className="mt-10 border-t pt-6 text-center text-xs"
          style={{ borderColor: "var(--reglure)", color: "var(--carbone-doux)" }}
        >
          © {new Date().getFullYear()} {APP_NAME} · Tous droits réservés
        </p>
      </div>
    </footer>
  );
};

const Colonne: React.FC<{ titre: string; className?: string; children: React.ReactNode }> = ({
  titre,
  className,
  children,
}) => (
  <nav aria-label={titre} className={className}>
    <p
      className="text-[11px] font-semibold uppercase tracking-[0.18em]"
      style={{ color: "var(--terre)" }}
    >
      {titre}
    </p>
    <ul className="mt-4 space-y-2.5 text-sm" style={{ color: "var(--carbone)" }}>
      {children}
    </ul>
  </nav>
);
