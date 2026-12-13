import * as Popover from "@radix-ui/react-popover";
import { canAutoFocusInput, focusInputIfAppropriate } from "../../lib/inputFocus";
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { useClicExterieur } from "../../hooks/useClicExterieur";
import { cleDeListe, correspond, valeurEquivalente } from "../../lib/listes";

export interface OptionDeSelecteur {
  id: string;
  nom: string;
  /** Une mention grise à droite du nom : « externe », « archivé », un téléphone. */
  mention?: string | null;
  /** Une valeur archivée, gardée visible parce qu'un ancien enregistrement la porte. */
  archive?: boolean;
  /** Regroupe les options sous un intertitre. Sans groupe, elles se suivent. */
  groupe?: string;
  /** Une seconde ligne, petite et grise, sous le nom : référence, prix. */
  detail?: string | null;
  /** Une pastille à droite, sur la liste comme sur le champ : le stock. */
  pastille?: { texte: string; ton: "ok" | "bas" | "vide" } | null;
  /** Ce que la recherche trouve en plus du nom : référence, code-barres. */
  motsCles?: string | null;
}

const TON_PASTILLE = {
  ok: "app-badge-success",
  bas: "app-badge-warning",
  vide: "app-badge-danger",
} as const;

const Pastille: React.FC<{ p: NonNullable<OptionDeSelecteur["pastille"]> }> = ({ p }) => (
  <span className={`app-badge ${TON_PASTILLE[p.ton]} shrink-0 px-2 py-0.5 text-[10.5px]`}>
    {p.texte}
  </span>
);

/**
 * Sur un écran tactile, ouvrir la liste ne fait pas surgir le clavier :
 * il en cacherait la moitié. On touche la recherche pour taper.
 */
const ecranTactile = () => !canAutoFocusInput();

interface SelecteurListeProps {
  /** Détache la liste du conteneur défilant de la modale. */
  flottant?: boolean;
  renduSelection?: React.ReactNode;
  /**
   * L'intitulé du champ. Rendu en `<label>` lié au bouton d'ouverture.
   * Absent, l'appelant pose le sien avec `htmlFor={id}`.
   */
  label?: string;
  options: OptionDeSelecteur[];
  valeur: string | null;
  onChange: (id: string | null) => void;
  /** Absente, le sélecteur ne propose pas d'ajouter. */
  onCreer?: (nom: string) => Promise<{ id: string | null; error: string | null }>;
  /**
   * Demander la création au lieu de la faire : une personne externe a
   * besoin d'un téléphone, donc d'un formulaire. L'emporte sur `onCreer`.
   */
  onDemanderCreation?: (nom: string) => void;
  /** Le texte du choix vide. Absent, le champ ne peut pas être vidé. */
  libelleVide?: string;
  placeholder?: string;
  /** Une phrase sous le champ : d'où viennent les valeurs, ce qu'on peut taper. */
  aide?: React.ReactNode;
  requis?: boolean;
  desactive?: boolean;
  /** Rendu compact, pour une ligne de tableau ou un formulaire dense. */
  compact?: boolean;
  id?: string;
  /** Ce que dit une recherche sans résultat, quand on ne peut rien ajouter. */
  messageVide?: string;
}

/**
 * Le sélecteur unique de toutes les listes : catégories, postes, types,
 * fournisseurs, personnes. Recherche insensible aux accents et à la
 * casse, entièrement au clavier (flèches, Entrée, Échap).
 *
 * « + Ajouter » disparaît quand la valeur existe déjà sous une autre
 * graphie : c'est l'anti-doublon vu du côté de qui tape.
 */
export const SelecteurListe: React.FC<SelecteurListeProps> = ({
  label,
  options,
  valeur,
  onChange,
  onCreer,
  onDemanderCreation,
  libelleVide,
  placeholder = "Rechercher…",
  aide,
  requis = false,
  desactive = false,
  compact = false,
  flottant = false,
  renduSelection,
  id,
  messageVide = "Rien ne correspond. Cette liste se complète dans Paramètres → Listes.",
}) => {
  const idAuto = useId();
  const idChamp = id ?? idAuto;
  const zone = useRef<HTMLDivElement>(null);
  const champRecherche = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLUListElement>(null);

  const [ouvert, setOuvert] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [survol, setSurvol] = useState(0);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  /*
   * La valeur qu'on vient d'ajouter d'ici. La liste des options arrive
   * du parent, qui ne la connaît qu'au rendu suivant — parfois après un
   * aller-retour avec la base. En attendant, c'est elle qu'on affiche :
   * le champ ne doit pas retomber sur « Aucun » juste après l'ajout.
   */
  const [creee, setCreee] = useState<OptionDeSelecteur | null>(null);
  const [annoncer, setAnnoncer] = useState(false);
  /** Un double clic, ou Entrée frappée deux fois, ne crée qu'une valeur. */
  const creationEnCours = useRef(false);

  useClicExterieur(zone, ouvert && !flottant, () => setOuvert(false));

  /** Les options, plus la valeur ajoutée d'ici tant que le parent ne l'a pas encore. */
  const toutes = useMemo(
    () => (creee && !options.some((o) => o.id === creee.id) ? [...options, creee] : options),
    [options, creee],
  );

  const choisie = toutes.find((o) => o.id === valeur) ?? null;

  // L'annonce de l'ajout ne survit pas à un autre choix.
  const annonce =
    annoncer && creee && creee.id === valeur
      ? `Ajout réussi : « ${creee.nom} » est sélectionné ici.`
      : null;

  const filtrees = useMemo(() => {
    if (!recherche.trim()) return toutes;
    return toutes.filter(
      (o) =>
        correspond(o.nom, recherche) || (o.motsCles ? correspond(o.motsCles, recherche) : false),
    );
  }, [toutes, recherche]);

  // Pas de création si la valeur existe déjà, même archivée, même hors
  // du filtre courant.
  const dejaLa = valeurEquivalente(toutes, recherche);
  const peutCreer =
    Boolean(onCreer || onDemanderCreation) && Boolean(cleDeListe(recherche)) && !dejaLa;

  /** Un seul groupe n'a pas besoin d'intertitre : il ne distingue rien. */
  const plusieursGroupes = new Set(toutes.map((o) => o.groupe ?? "")).size > 1;

  /** Les lignes, dans l'ordre où les flèches les parcourent. */
  const lignes = useMemo(() => {
    const l: { type: "vide" | "option" | "creer"; option?: OptionDeSelecteur }[] = [];
    if (libelleVide && !recherche.trim()) l.push({ type: "vide" });
    for (const o of filtrees) l.push({ type: "option", option: o });
    if (peutCreer) l.push({ type: "creer" });
    return l;
  }, [filtrees, libelleVide, peutCreer, recherche]);

  useEffect(() => {
    if (!ouvert) return;
    setRecherche("");
    setErreur(null);
    setAnnoncer(false);
    setSurvol(0);
    // Au tour suivant : le champ n'est pas encore dans le document.
    if (flottant || ecranTactile()) return;
    const t = window.setTimeout(() => focusInputIfAppropriate(champRecherche.current), 0);
    return () => window.clearTimeout(t);
  }, [ouvert, flottant]);

  useEffect(() => {
    setSurvol((s) => (s >= lignes.length ? Math.max(0, lignes.length - 1) : s));
  }, [lignes.length]);

  // Sans cela, les flèches descendent hors de la fenêtre.
  useEffect(() => {
    if (!ouvert) return;
    const el = liste.current?.children[survol] as HTMLElement | undefined;
    // Appel optionnel : jsdom ne le fournit pas, et un environnement
    // sans `scrollIntoView` ne doit pas faire tomber le champ.
    el?.scrollIntoView?.({ block: "nearest" });
  }, [survol, ouvert]);

  const creer = async () => {
    const nom = recherche.trim();
    if (!nom || creationEnCours.current) return;
    if (onDemanderCreation) {
      setOuvert(false);
      onDemanderCreation(nom);
      return;
    }
    if (!onCreer) return;
    creationEnCours.current = true;
    setEnCours(true);
    setErreur(null);
    let resultat: { id: string | null; error: string | null };
    try {
      resultat = await onCreer(nom);
    } catch {
      // Connexion coupée : la promesse rejette au lieu de rendre une erreur.
      resultat = { id: null, error: "Connexion impossible. Vérifiez le réseau, puis réessayez." };
    } finally {
      creationEnCours.current = false;
      setEnCours(false);
    }
    const { id: cree, error } = resultat;
    if (error || !cree) {
      setErreur(error ?? "La valeur n'a pas pu être ajoutée.");
      return;
    }
    setCreee({ id: cree, nom });
    setAnnoncer(true);
    onChange(cree);
    setOuvert(false);
  };

  const activer = (index: number) => {
    const ligne = lignes[index];
    if (!ligne) return;
    if (ligne.type === "creer") {
      void creer();
      return;
    }
    onChange(ligne.type === "vide" ? null : (ligne.option?.id ?? null));
    setOuvert(false);
  };

  const surTouche = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSurvol((s) => Math.min(s + 1, lignes.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSurvol((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      // Sans cela, Entrée enverrait le formulaire qui contient le champ.
      e.preventDefault();
      activer(survol);
    }
  };

  /*
   * Échap referme la liste, et seulement elle. La frappe est marquée
   * comme traitée : la fiche qui contient le champ (voir Modal) ne se
   * referme pas avec, et ce qui y était saisi reste en place. Posé sur
   * toute la zone, pour valoir aussi quand le focus est sur une option.
   */
  const surToucheZone = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && ouvert) {
      e.preventDefault();
      setOuvert(false);
    }
  };

  const champ = compact ? "app-field-sm" : "app-field";

  const bouton = (
    <button
      type="button"
      id={idChamp}
      disabled={desactive}
      onClick={flottant ? undefined : () => setOuvert((o) => !o)}
      aria-haspopup="listbox"
      aria-expanded={ouvert}
      className={`${renduSelection ? "w-full rounded-xl border border-border bg-card p-2.5" : champ} flex items-center justify-between gap-2 text-left disabled:opacity-50`}
    >
      {renduSelection ?? (
        <>
          <span className={`min-w-0 flex-1 truncate ${choisie ? "" : "text-muted-foreground"}`}>
            {choisie ? choisie.nom : (libelleVide ?? placeholder)}
          </span>
          {choisie?.pastille && <Pastille p={choisie.pastille} />}
        </>
      )}
      <ChevronDown
        className={`h-4 w-4 shrink-0 text-muted-foreground ${flottant && ouvert ? "rotate-180" : ""}`}
        aria-hidden="true"
      />
    </button>
  );

  const contenu = (
    <div ref={zone} className="relative" onKeyDown={surToucheZone}>
      {label && (
        <label
          htmlFor={idChamp}
          className={
            renduSelection ? "sr-only" : "mb-1.5 block text-sm font-medium text-foreground"
          }
        >
          {label}
          {requis && <span className="t-danger"> *</span>}
        </label>
      )}

      {flottant ? <Popover.Trigger asChild>{bouton}</Popover.Trigger> : bouton}

      {choisie?.archive && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          « {choisie.nom} » est archivée. Elle reste affichée ici parce que cet enregistrement la
          porte.
        </p>
      )}

      {annonce && !ouvert ? (
        <p role="status" className="mt-1 text-[11px] font-medium text-primary">
          {annonce}
        </p>
      ) : (
        aide && !ouvert && <p className="mt-1 text-[11px] text-muted-foreground">{aide}</p>
      )}

      {ouvert && (
        <PanneauOptions flottant={flottant} label={label} recherche={champRecherche}>
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              ref={champRecherche}
              type="text"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              onKeyDown={surTouche}
              placeholder={placeholder}
              aria-label={label ? `Rechercher dans ${label.toLowerCase()}` : "Rechercher"}
              aria-controls={`${idChamp}-liste`}
              className="w-full bg-transparent py-1 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />
            {recherche && (
              <button
                type="button"
                onClick={() => {
                  setRecherche("");
                  focusInputIfAppropriate(champRecherche.current);
                }}
                aria-label="Effacer la recherche"
                className="app-btn-icon h-7 w-7"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {erreur && (
            <p role="alert" className="border-b border-border px-3 py-2 text-xs t-danger">
              {erreur}
            </p>
          )}

          <ul
            ref={liste}
            id={`${idChamp}-liste`}
            role="listbox"
            className={
              flottant
                ? "min-h-0 divide-y divide-border overflow-y-auto overscroll-contain py-1"
                : "max-h-64 overflow-y-auto py-1"
            }
          >
            {lignes.map((ligne, i) => {
              const actif = i === survol;
              const fond = actif ? "bg-accent" : "";

              if (ligne.type === "vide") {
                return (
                  <li key="vide" role="option" aria-selected={valeur === null}>
                    <button
                      type="button"
                      onMouseEnter={() => setSurvol(i)}
                      onClick={() => activer(i)}
                      className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-muted-foreground ${fond}`}
                    >
                      {libelleVide}
                    </button>
                  </li>
                );
              }

              if (ligne.type === "creer") {
                return (
                  <li key="creer" role="option" aria-selected={false}>
                    <button
                      type="button"
                      disabled={enCours}
                      onMouseEnter={() => setSurvol(i)}
                      onClick={() => activer(i)}
                      className={`flex w-full items-center gap-2 border-t border-border px-3 py-2.5 text-left text-sm font-medium text-primary ${fond}`}
                    >
                      <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 truncate">
                        {enCours ? "Ajout…" : `Ajouter « ${recherche.trim()} »`}
                      </span>
                    </button>
                  </li>
                );
              }

              const o = ligne.option!;
              const precedent = lignes[i - 1]?.option?.groupe;
              const intertitre =
                plusieursGroupes && o.groupe && o.groupe !== precedent ? o.groupe : null;

              return (
                <li key={o.id} role="option" aria-selected={o.id === valeur}>
                  {intertitre && (
                    <span className="mt-1 block px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {intertitre}
                    </span>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSurvol(i)}
                    onClick={() => activer(i)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm text-foreground ${fond}`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {o.id === valeur ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      ) : (
                        <span className="w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      {o.detail ? (
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate">{o.nom}</span>
                          <span className="truncate text-[11px] text-muted-foreground">
                            {o.detail}
                          </span>
                        </span>
                      ) : (
                        <span className="min-w-0 truncate">{o.nom}</span>
                      )}
                    </span>
                    {o.mention && (
                      <span className="shrink-0 text-xs text-muted-foreground">{o.mention}</span>
                    )}
                    {o.pastille && <Pastille p={o.pastille} />}
                  </button>
                </li>
              );
            })}

            {lignes.length === 0 && (
              <li className="px-3 py-3 text-sm text-muted-foreground">
                {onCreer || onDemanderCreation ? "Tapez un nom pour l'ajouter." : messageVide}
              </li>
            )}
          </ul>

          {dejaLa && recherche.trim() && dejaLa.nom.trim() !== recherche.trim() && (
            <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
              « {dejaLa.nom} » existe déjà : c'est la même valeur, écrite autrement.
            </p>
          )}
        </PanneauOptions>
      )}
    </div>
  );
  return flottant ? (
    <Popover.Root open={ouvert} onOpenChange={setOuvert}>
      {contenu}
    </Popover.Root>
  ) : (
    contenu
  );
};

function PanneauOptions({
  flottant,
  label,
  recherche,
  children,
}: {
  flottant: boolean;
  label?: string;
  recherche: React.RefObject<HTMLInputElement | null>;
  children: React.ReactNode;
}) {
  if (!flottant) {
    return (
      <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-border bg-card shadow-lg">
        {children}
      </div>
    );
  }
  return (
    <Popover.Portal>
      <Popover.Content
        aria-label={label}
        align="start"
        sideOffset={6}
        collisionPadding={10}
        hideWhenDetached
        className="z-[85] flex flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl"
        style={{
          width: "var(--radix-popover-trigger-width)",
          maxHeight: "min(24rem, var(--radix-popover-content-available-height))",
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (!ecranTactile()) focusInputIfAppropriate(recherche.current);
        }}
      >
        {children}
      </Popover.Content>
    </Popover.Portal>
  );
}
