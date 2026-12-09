import { canAutoFocusInput } from "../../lib/inputFocus";
import React from "react";
import { ChevronRight, MapPin, Phone } from "lucide-react";
import { NATURES, motsDeCreation, type CleNature } from "../../lib/natures";
import { ICONE_NATURE } from "./iconesNature";

/**
 * CRÉER UNE BOUTIQUE, DANS L'ORDRE DU MÉTIER
 *
 * On demandait le nom, puis le type d'activité — à l'envers de ce que
 * l'on a en tête en ouvrant son commerce : on sait d'abord QUE l'on tient
 * une pharmacie, ensuite comment elle s'appelle. Et l'activité décide du
 * reste : les écrans, le vocabulaire, jusqu'à l'exemple de nom. Deux
 * étapes, les mêmes à l'accueil d'un nouveau compte et dans le menu des
 * boutiques :
 *
 *   1. `ChoixMetier` : une carte par métier prêt, les autres en petit,
 *      « Bientôt » ;
 *   2. `FormulaireNouvelleBoutique` : le nom, puis le téléphone et
 *      l'adresse — facultatifs, repris sur les factures et les tickets.
 */

const DISPONIBLES = NATURES.filter((n) => n.disponible);
const BIENTOT = NATURES.filter((n) => !n.disponible);

/** Étape 1 : « Quelle est votre activité ? ». Choisir passe à l'étape 2. */
export const ChoixMetier: React.FC<{ onChoisir: (cle: CleNature) => void }> = ({ onChoisir }) => (
  <>
    <ul className="grid gap-3 sm:grid-cols-3">
      {DISPONIBLES.map((n) => {
        const Icone = ICONE_NATURE[n.cle];
        return (
          <li key={n.cle}>
            <button type="button" onClick={() => onChoisir(n.cle)} className="app-carte-metier">
              <span className="app-carte-metier-icone">
                <Icone className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-foreground">{n.nom}</span>
                <span className="mt-1 block text-xs leading-snug text-muted-foreground">
                  {n.description}
                </span>
              </span>
              <ChevronRight
                className="app-carte-metier-fleche h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            </button>
          </li>
        );
      })}
    </ul>

    {BIENTOT.length > 0 && (
      <div className="mt-5">
        <p className="mb-2 text-xs font-medium text-muted-foreground">Bientôt disponibles</p>
        <ul className="flex flex-wrap gap-1.5">
          {BIENTOT.map((n) => {
            const Icone = ICONE_NATURE[n.cle];
            return (
              <li key={n.cle} title={n.description} className="app-puce-bientot">
                <Icone className="h-3.5 w-3.5" aria-hidden="true" />
                {n.nom}
              </li>
            );
          })}
        </ul>
      </div>
    )}
  </>
);

/** La petite barre « étape 1 sur 2 ». */
export const BarreEtapes: React.FC<{ etape: 1 | 2 }> = ({ etape }) => (
  <div className="app-etapes" aria-hidden="true">
    <span className="est-faite" />
    <span className={etape === 2 ? "est-faite" : ""} />
  </div>
);

/**
 * Étape 2 : le nom et les coordonnées. Le bouton qui envoie est au pied de
 * la fenêtre, relié par `id` (`<button form={id}>`).
 */
export const FormulaireNouvelleBoutique: React.FC<{
  id: string;
  nature: CleNature;
  nom: string;
  onNom: (v: string) => void;
  telephone: string;
  onTelephone: (v: string) => void;
  adresse: string;
  onAdresse: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  /** Sous les champs : l'essai offert, l'abonnement qui s'applique… */
  note?: React.ReactNode;
  erreur?: string | null;
}> = ({
  id,
  nature,
  nom,
  onNom,
  telephone,
  onTelephone,
  adresse,
  onAdresse,
  onSubmit,
  note,
  erreur,
}) => {
  const mots = motsDeCreation(nature);
  return (
    <form id={id} onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor={`${id}-nom`} className="mb-1.5 block text-sm font-semibold text-foreground">
          {mots.libelleNom}
        </label>
        <input
          id={`${id}-nom`}
          type="text"
          required
          autoFocus={canAutoFocusInput()}
          autoComplete="organization"
          maxLength={80}
          value={nom}
          onChange={(e) => onNom(e.target.value)}
          placeholder={mots.exemple}
          className="app-field"
        />
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-1 text-sm font-semibold text-foreground">
          Coordonnées <span className="font-normal text-muted-foreground">— facultatif</span>
        </legend>
        <p className="-mt-1 text-xs text-muted-foreground">
          Reprises sur vos factures et vos tickets. Modifiables plus tard dans les réglages.
        </p>
        <div className="relative">
          <Phone
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-label="Téléphone"
            value={telephone}
            onChange={(e) => onTelephone(e.target.value)}
            placeholder="Téléphone"
            className="app-field pl-9"
          />
        </div>
        <div className="relative">
          <MapPin
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="text"
            autoComplete="street-address"
            aria-label="Adresse ou ville"
            value={adresse}
            onChange={(e) => onAdresse(e.target.value)}
            placeholder="Adresse ou ville"
            className="app-field pl-9"
          />
        </div>
      </fieldset>

      {note}

      {erreur && <p className="text-center text-sm font-medium t-danger">{erreur}</p>}
    </form>
  );
};
