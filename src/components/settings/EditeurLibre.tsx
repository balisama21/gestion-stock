import { canAutoFocusInput, focusInputIfAppropriate } from "../../lib/inputFocus";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Lock,
  Minus,
  Move,
  RotateCcw,
  Save,
  Square,
  Redo2,
  Trash2,
  Type,
  Undo2,
  PenLine,
} from "lucide-react";
import { SettingsToggle } from "./primitives";
import { useReglagesModifiables } from "../../features/documents/contexteReglages";
import { ChoixCouleur } from "./ChoixCouleur";
import { BarreBloc } from "./BarreBloc";
import { BarreLigne } from "./BarreLigne";
import {
  appliquerBoutique,
  CHAMP_DE_COORDONNEE,
  coordonneeDuChamp,
  NOMS_CHAMPS_BOUTIQUE,
  type ChampBoutique,
  type ModifsBoutique,
} from "../../features/documents/lib/boutiqueSurLaFeuille";
import {
  accolerChamp,
  champsOrdonnes,
  toutSurUneLigne,
  uneParLigne,
  cleLibelle,
  deplacerChamp,
  estAccolee,
  LIBELLES_SUGGERES,
  lignesPresentees,
  masquerChamp,
  type ChampTiers,
  type PresentationCoordonnees,
} from "../../features/documents/lib/coordonnees";
import type { Document } from "../../features/documents/lib/buildDocument";
import { variablesDeCouleur, type ReglagesDocuments } from "../../features/documents/lib/reglages";
import { DocumentPreview } from "../../features/documents/DocumentPreview";
import {
  aimanterDeplacement,
  aimanterRedimension,
  ajouterElement,
  BLOCS,
  cleElement,
  afficherLeLogo,
  blocsResolus,
  cleCachet,
  clesPosees,
  ciblesAimant,
  contraindre,
  dupliquerElement,
  estCleCachet,
  estCleElement,
  estVerrouille,
  habiller,
  habillageDeDepart,
  idDuCachet,
  imagesPosees,
  placerCachet,
  poserBloc,
  retirerCachet,
  retirerElement,
  redimensionner,
  reinitialiserDisposition,
  type BlocPose,
  type Cibles,
  type ClePosee,
  type Disposition,
  type GenreElement,
  type Guide,
  type Habillage,
  type Poignee,
} from "../../features/documents/lib/disposition";
import {
  contenuDuBloc,
  echelleDuTexte,
  Libre,
  styleDuBloc,
} from "../../features/documents/templates/Libre";
import {
  envoyerCachet,
  imageCachet,
  imageVersPng,
} from "../../features/documents/lib/traiterCachet";
import {
  appliquerTextes,
  libelleParDefaut,
  lignesSimples,
  textesDuBloc,
  type TexteModifiable,
} from "../../features/documents/lib/textesLibres";
import { useDocumentAvecLogo } from "../../features/documents/lib/logoPrepare";
import { PPP_MINIMUM, pppEffectif } from "../../features/documents/lib/cachets";
import { useConfirmation } from "../../hooks/useConfirmation";
import "../../features/documents/index.css";

/** Pixels CSS par millimètre, à 96 points par pouce. */
const PX_MM = 96 / 25.4;
const LARGEUR_PX = 210 * PX_MM;
const HAUTEUR_PX = 297 * PX_MM;

interface Props {
  disposition: Disposition;
  /** Le document d'aperçu. Sans lui, les blocs s'affichent par leur nom. */
  document: Document | null;
  couleur: string;
  /** Les réglages de la boutique : l'aperçu montre les pages telles qu'elles sortiront. */
  reglages?: ReglagesDocuments;
  /** La boutique : sans elle, on ne peut pas envoyer d'image. */
  storeId?: string;
  enCours: boolean;
  onFermer: (d: Disposition) => void;
  onEnregistrer: (d: Disposition) => void;
}

interface Glisse {
  id: number;
  cle: ClePosee;
  x0: number;
  y0: number;
  depart: BlocPose;
  poignee: Poignee | null;
  cibles: Cibles;
  /** Le bloc était déjà choisi : un clic sans bouger ouvre l'écriture, comme sur Canva. */
  deja: boolean;
  bouge: boolean;
}

/** Au-delà, le doigt ou la souris déplace ; en deçà, c'est un clic. */
const SEUIL_GESTE_PX = 4;
/** Les blocs qui ne sont QUE leur texte : on l'écrit où que l'on touche. */
const TOUT_TEXTE = new Set<string>(["titre", "motDeFin", "mentions", "pied"]);
const normal = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();

/** Le fond réellement peint sous un élément : un texte blanc s'écrit sur son bandeau, pas sur du blanc. */
function fondSous(el: HTMLElement | null): string {
  for (let n = el; n && !n.classList.contains("doc-feuille"); n = n.parentElement) {
    const f = getComputedStyle(n).backgroundColor;
    if (f && f !== "transparent" && !/rgba\(.*,\s*0\)$/.test(f)) return f;
  }
  return "#ffffff";
}

/** La zone d'écriture posée sur le mot, un peu plus large pour qu'il puisse grandir. */
function placeDuMot(e: {
  cadre?: { left: number; top: number; width: number; height: number };
  style: React.CSSProperties;
}): React.CSSProperties {
  if (!e.cadre) return {};
  const { left, top, width, height } = e.cadre;
  const l = Math.max(width + 16, 48);
  const aDroite = e.style.textAlign === "right" || e.style.textAlign === "end";
  return { left: aDroite ? left + width - l : left, top, width: l, minHeight: height };
}

const POIGNEES: { cle: Poignee; x: 0 | 1; y: 0 | 1; curseur: string }[] = [
  { cle: "no", x: 0, y: 0, curseur: "nwse-resize" },
  { cle: "ne", x: 1, y: 0, curseur: "nesw-resize" },
  { cle: "so", x: 0, y: 1, curseur: "nesw-resize" },
  { cle: "se", x: 1, y: 1, curseur: "nwse-resize" },
];

const CHAMPS: { cle: "x" | "y" | "l" | "h"; nom: string }[] = [
  { cle: "x", nom: "Gauche" },
  { cle: "y", nom: "Haut" },
  { cle: "l", nom: "Largeur" },
  { cle: "h", nom: "Hauteur" },
];

const NOMS_ELEMENTS: Record<GenreElement, string> = {
  texte: "Texte libre",
  trait: "Trait",
  cadre: "Cadre",
  image: "Image",
  donnee: "Coordonnée",
};

const boutonIcone =
  "inline-flex h-[34px] w-[34px] items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40";

export const EditeurLibre: React.FC<Props> = ({
  disposition,
  document: docFiche,
  couleur,
  reglages,
  storeId: storeIdPasse,
  enCours,
  onFermer,
  onEnregistrer,
}) => {
  const { confirmer, modaleConfirmation } = useConfirmation();
  const contexte = useReglagesModifiables();
  const storeId = storeIdPasse ?? contexte?.storeId;
  const [d, setD] = useState(disposition);
  /** Le nom et les coordonnées de la boutique écrits sur la feuille, en attente d'enregistrement. */
  const [boutique, setBoutique] = useState<ModifsBoutique>({});
  const [envoiFiche, setEnvoiFiche] = useState(false);
  const peutEcrireBoutique = !!contexte?.enregistrerBoutique;
  const docEcritBoutique = useMemo(
    () => (docFiche ? appliquerBoutique(docFiche, boutique) : null),
    [docFiche, boutique],
  );
  // Le même logo rogné que sur le document imprimé : la feuille montre ce qui sortira.
  const { doc } = useDocumentAvecLogo(docEcritBoutique);
  /** Annuler / Rétablir : un pas par geste, les changements rapprochés font un seul pas. */
  const passe = useRef<Disposition[]>([]);
  const futur = useRef<Disposition[]>([]);
  const [, setVersion] = useState(0);
  const suivi = useRef({ avant: disposition, t: 0, ignorer: false });
  const courant = useRef(disposition);
  courant.current = d;
  const [enGeste, setEnGeste] = useState(false);
  const [depot, setDepot] = useState(false);
  const [aAjuster, setAAjuster] = useState<ClePosee | null>(null);
  /** Une seule coordonnée choisie dans le bloc : le téléphone, l'e-mail… */
  const [ligne, setLigne] = useState<{ cle: ClePosee; champ: string } | null>(null);
  const [rectLigne, setRectLigne] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [apercu, setApercu] = useState(false);
  const [choisi, setChoisi] = useState<ClePosee | null>(null);
  const [echelle, setEchelle] = useState(1);
  const [debords, setDebords] = useState<string>("");
  const [lignesCachees, setLignesCachees] = useState(0);
  const [guides, setGuides] = useState<Guide[]>([]);
  /** Le texte qu'on écrit à même la feuille, et l'allure qu'il y a. */
  const [ecrit, setEcrit] = useState<{
    cle: ClePosee;
    k: string;
    valeur: string;
    defaut: string;
    multiligne?: boolean;
    /** Le mot visé, en pixels dans le cadre du bloc ; absent, tout le bloc. */
    cadre?: { left: number; top: number; width: number; height: number };
    style: React.CSSProperties;
  } | null>(null);
  const scene = useRef<HTMLDivElement>(null);
  const feuille = useRef<HTMLDivElement>(null);
  const glisse = useRef<Glisse | null>(null);

  const blocs = blocsResolus(d);
  const visibles = clesPosees(blocs).filter((c) => !blocs[c].masque);
  const cachets = reglages?.cachets ?? [];
  const [images, setImages] = useState<Record<string, string>>({});
  const [envoi, setEnvoi] = useState<{ enCours: boolean; erreur: string | null }>({
    enCours: false,
    erreur: null,
  });
  const nomDe = (cle: ClePosee) =>
    estCleCachet(cle)
      ? (cachets.find((c) => c.id === idDuCachet(cle))?.nom ?? "Cachet")
      : estCleElement(cle)
        ? NOMS_ELEMENTS[blocs[cle]?.element?.genre ?? "texte"]
        : (BLOCS.find((b) => b.cle === cle)?.nom ?? cle);
  const elements = Object.keys(blocs).filter(estCleElement);
  const chemins = [...cachets.map((c) => c.chemin), ...imagesPosees(d)].join("|");

  useEffect(() => {
    let actif = true;
    for (const c of chemins ? chemins.split("|") : []) {
      if (images[c]) continue;
      void imageCachet(c).then((url) => actif && url && setImages((m) => ({ ...m, [c]: url })));
    }
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chemins]);
  const modifie =
    JSON.stringify(d) !== JSON.stringify(disposition) || Object.keys(boutique).length > 0;

  useEffect(() => {
    const s = suivi.current;
    if (s.avant === d) return;
    const maintenant = Date.now();
    if (s.ignorer) {
      s.ignorer = false;
    } else if (maintenant - s.t > 700) {
      passe.current = [...passe.current.slice(-99), s.avant];
      futur.current = [];
      setVersion((v) => v + 1);
    }
    s.avant = d;
    s.t = maintenant;
  }, [d]);

  const revenir = useCallback((de: typeof passe, vers: typeof passe) => {
    const cible = de.current.at(-1);
    if (!cible) return;
    de.current = de.current.slice(0, -1);
    vers.current = [...vers.current, courant.current];
    suivi.current.ignorer = true;
    suivi.current.t = 0;
    setD(cible);
    setVersion((v) => v + 1);
  }, []);
  const annuler = useCallback(() => revenir(passe, futur), [revenir]);

  useLayoutEffect(() => {
    if (!aAjuster) return;
    const el = feuille.current?.querySelector<HTMLElement>(`.doc-libre [data-bloc="${aAjuster}"]`);
    const b = blocsResolus(d)[aAjuster];
    setAAjuster(null);
    if (!el || !b) return;
    const mm = el.scrollHeight / PX_MM;
    if (mm > b.h + 0.2) setD((p) => poserBloc(p, aAjuster, { h: Math.ceil(mm * 2) / 2 + 0.5 }));
  }, [aAjuster, d]);

  useLayoutEffect(() => {
    const vise = ligne && ligne.cle === choisi ? ligne : null;
    const el = vise ? rangees(vise.cle).find((x) => x.cle === vise.champ)?.el : null;
    const rb = el?.closest<HTMLElement>("[data-bloc]")?.getBoundingClientRect();
    const r = el?.getBoundingClientRect();
    const n =
      r && rb
        ? {
            left: (r.left - rb.left) / echelle,
            top: (r.top - rb.top) / echelle,
            width: r.width / echelle,
            height: r.height / echelle,
          }
        : null;
    const change =
      (n === null) !== (rectLigne === null) ||
      (n &&
        rectLigne &&
        (["left", "top", "width", "height"] as const).some(
          (k) => Math.abs(n[k] - rectLigne[k]) > 0.5,
        ));
    if (change) setRectLigne(n);
  });
  const retablir = useCallback(() => revenir(futur, passe), [revenir]);

  /** Retire le bloc : un élément ou un cachet s'en va, un bloc du modèle se masque. */
  const supprimerBloc = useCallback((cle: ClePosee) => {
    if (estVerrouille(cle)) return;
    setD((p) =>
      estCleElement(cle)
        ? retirerElement(p, cle)
        : estCleCachet(cle)
          ? retirerCachet(p, idDuCachet(cle))
          : poserBloc(p, cle, { masque: true }),
    );
    setChoisi(null);
  }, []);

  const poser = useCallback(
    (cle: ClePosee, patch: Partial<BlocPose>) => setD((p) => poserBloc(p, cle, patch)),
    [],
  );
  const habillerBloc = (cle: ClePosee, patch: Partial<Habillage>) =>
    setD((p) => habiller(p, cle, patch));
  const couleurDoc = d.couleur ?? couleur;
  const deplacer = useCallback(
    (cle: ClePosee, dx: number, dy: number) =>
      setD((p) => {
        const b = blocsResolus(p)[cle];
        return poserBloc(p, cle, { x: b.x + dx, y: b.y + dy });
      }),
    [],
  );

  useLayoutEffect(() => {
    const el = scene.current;
    if (!el) return;
    const mesurer = () => setEchelle(Math.min(1, el.clientWidth / LARGEUR_PX) || 1);
    mesurer();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Relève les blocs dont le contenu dépasse le cadre, et les lignes que le tableau ne montre pas.
  useLayoutEffect(() => {
    const racine = feuille.current;
    if (!racine) return;
    const trop: string[] = [];
    let cachees = 0;
    racine.querySelectorAll<HTMLElement>(".doc-libre [data-bloc]").forEach((el) => {
      const cle = el.dataset.bloc!;
      if (cle === "tableau") {
        const k = Number(el.querySelector<HTMLElement>(".doc-libre-echelle")?.style.zoom) || 1;
        el.querySelectorAll<HTMLElement>("tbody tr").forEach((tr) => {
          if ((tr.offsetTop + tr.offsetHeight) * k > el.clientHeight + 1) cachees++;
        });
      } else if (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2) {
        trop.push(cle);
      }
    });
    const cle = trop.join(",");
    if (cle !== debords) setDebords(cle);
    if (cachees !== lignesCachees) setLignesCachees(cachees);
  });

  useEffect(() => {
    const clavier = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      const touche = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (touche === "z" || touche === "y")) {
        e.preventDefault();
        if (touche === "y" || e.shiftKey) retablir();
        else annuler();
        return;
      }
      if (e.key === "Escape") {
        if (ligneActive) return setLigne(null);
        return setChoisi(null);
      }
      if (!choisi) return;
      if ((e.key === "Delete" || e.key === "Backspace") && ligneActive) {
        e.preventDefault();
        masquerLigne();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        supprimerBloc(choisi);
        return;
      }
      const pas = e.shiftKey ? 5 : 1;
      const v = {
        ArrowLeft: [-pas, 0],
        ArrowRight: [pas, 0],
        ArrowUp: [0, -pas],
        ArrowDown: [0, pas],
      }[e.key];
      if (!v) return;
      e.preventDefault();
      deplacer(choisi, v[0], v[1]);
    };
    window.addEventListener("keydown", clavier);
    return () => window.removeEventListener("keydown", clavier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choisi, deplacer, annuler, retablir, supprimerBloc, ligne]);

  useEffect(() => {
    const coller = (e: ClipboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (!f || !storeId) return;
      e.preventDefault();
      void ajouterImageRef.current(f);
    };
    window.addEventListener("paste", coller);
    return () => window.removeEventListener("paste", coller);
  }, [storeId]);

  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = avant;
    };
  }, []);

  const saisir = (
    e: React.PointerEvent<HTMLElement>,
    touche: ClePosee,
    poignee: Poignee | null,
  ) => {
    e.stopPropagation();
    const cle = poignee === null ? plusPetitDessous(touche, e.clientX, e.clientY) : touche;
    if (cle !== choisi) setLigne(null);
    // Au doigt, le premier appui sélectionne : sans cela, on ne pourrait plus faire défiler l'écran.
    if (e.pointerType !== "mouse" && choisi !== cle) {
      setChoisi(cle);
      return;
    }
    setChoisi(cle);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointeur déjà relâché : le geste se suit quand même par les événements du cadre.
    }
    setEnGeste(true);
    glisse.current = {
      id: e.pointerId,
      cle,
      x0: e.clientX,
      y0: e.clientY,
      depart: blocs[cle],
      poignee,
      cibles: ciblesAimant(blocs, cle, d.base),
      deja: choisi === cle && poignee === null,
      bouge: false,
    };
  };

  /**
   * Le bloc choisi passe devant les autres ; un petit bloc posé sur lui (un
   * texte sur le tableau) resterait inaccessible. On le lui préfère.
   */
  const plusPetitDessous = (cle: ClePosee, x: number, y: number): ClePosee => {
    if (cle !== choisi || typeof document.elementsFromPoint !== "function") return cle;
    const aire = (k: ClePosee) => blocs[k].l * blocs[k].h;
    let meilleur = cle;
    for (const n of document.elementsFromPoint(x, y)) {
      const k = (n as HTMLElement).dataset?.cadre as ClePosee | undefined;
      if (k && k !== cle && blocs[k] && !blocs[k].masque && aire(k) < aire(meilleur)) meilleur = k;
    }
    return meilleur;
  };

  const suivre = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = glisse.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.bouge && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < SEUIL_GESTE_PX) return;
    g.bouge = true;
    const k = echelle * PX_MM;
    const dx = (e.clientX - g.x0) / k;
    const dy = (e.clientY - g.y0) / k;
    // Six pixels à l'écran, quelle que soit l'échelle de la feuille.
    const seuil = e.altKey ? 0 : Math.max(0.8, 6 / k);
    const r = g.poignee
      ? aimanterRedimension(redimensionner(g.depart, g.poignee, dx, dy), g.poignee, g.cibles, seuil)
      : aimanterDeplacement(
          contraindre({ ...g.depart, x: g.depart.x + dx, y: g.depart.y + dy }),
          g.cibles,
          seuil,
        );
    poser(g.cle, { x: r.bloc.x, y: r.bloc.y, l: r.bloc.l, h: r.bloc.h });
    setGuides(r.guides);
  };

  const lacher = (e?: React.PointerEvent<HTMLElement>) => {
    const g = glisse.current;
    glisse.current = null;
    setEnGeste(false);
    setGuides([]);
    if (e && g?.deja && !g.bouge) toucherLeTexte(g.cle, { x: e.clientX, y: e.clientY }, true);
  };

  /** Ce bloc porte-t-il des mots qu'on peut réécrire sur la feuille ? */
  const peutEcrire = (cle: ClePosee): boolean =>
    champsDe(cle).length > 0 || (peutEcrireBoutique && (cle === "emetteur" || cle === "nom"));

  /**
   * Le bouton « Écrire » du bloc choisi : le premier mot s'ouvre sur la
   * feuille, à sa place. Un bloc de plusieurs mots s'écrit aussi dans le
   * panneau, dont le premier champ prend la main.
   */
  const ecrireLeBloc = (cle: ClePosee) => {
    const el = feuille.current?.querySelector<HTMLElement>(`.doc-libre [data-bloc="${cle}"]`);
    if (el && (cle === "nom" || cle === "emetteur") && peutEcrireBoutique) {
      const cible = el.querySelector<HTMLElement>(".doc-nom, [data-champ]");
      if (cible) {
        const r = cible.getBoundingClientRect();
        if (ecrireValeurSous(cle, { x: r.left + r.width / 2, y: r.top + r.height / 2 })) return;
      }
    }
    const champs = champsDe(cle);
    const premier = champs[0];
    if (premier && el) {
      const valeur = blocs[cle]?.textes?.[premier.cle] ?? premier.valeur;
      const porteur =
        [...el.querySelectorAll<HTMLElement>("*")].find(
          (n) => normal(n.textContent ?? "") === normal(valeur) && normal(valeur) !== "",
        ) ?? el;
      if (ouvrirEcriture(cle, null, false, { c: premier, el: porteur, valeur })) return;
    }
    requestAnimationFrame(() =>
      focusInputIfAppropriate(document.querySelector<HTMLElement>("[data-champ-texte]")),
    );
  };

  /** Un mot s'écrit ; une coordonnée se choisit ; ailleurs, rien. */
  const toucherLeTexte = (cle: ClePosee, point: { x: number; y: number }, clic: boolean) => {
    if (ouvrirEcriture(cle, point, clic)) return;
    if (!clic && ecrireValeurSous(cle, point)) return;
    const champ = champSous(cle, point);
    setLigne(champ ? { cle, champ } : null);
  };

  /** Chaque ligne affichée du bloc, avec l'élément qui la porte sur la feuille. */
  const rangees = (cle: ClePosee): { cle: string; el: HTMLElement }[] => {
    const el = feuille.current?.querySelector<HTMLElement>(`.doc-libre [data-bloc="${cle}"]`);
    if (!el) return [];
    if (champsTiers(cle)) {
      return [...el.querySelectorAll<HTMLElement>("[data-champ]")].map((c) => ({
        cle: c.dataset.champ ?? "",
        el: c,
      }));
    }
    if (!doc) return [];
    const retirees = new Set(blocs[cle]?.masquees ?? []);
    const lignes = lignesSimples(cle, doc);
    const tous = (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
    switch (cle) {
      case "reperes": {
        const visibles = lignes.filter((l) => l.obligatoire || !retirees.has(l.cle));
        return tous(".doc-meta > div").flatMap((n, i) =>
          visibles[i] ? [{ cle: visibles[i].cle, el: n }] : [],
        );
      }
      case "totaux":
        return tous(".doc-totaux > .l").flatMap((n) =>
          n.classList.contains("reste")
            ? [{ cle: "reste", el: n }]
            : normal(n.firstElementChild?.textContent ?? "").startsWith(
                  normal(docEcrit?.totaux.libellePaye ?? "\u0000"),
                )
              ? [{ cle: "paye", el: n }]
              : [],
        );
      case "paiement":
        return tous(".doc-paiement > div").map((n) => ({ cle: n.textContent ?? "", el: n }));
      case "signatures":
        return tous(".doc-signatures > .ligne").map((n, i) => ({
          cle: i === 0 ? "gauche" : "droite",
          el: n,
        }));
      case "nom":
        return tous(".doc-sous-titre").map((n) => ({ cle: "sousTitre", el: n }));
      default:
        return [];
    }
  };

  const champSous = (cle: ClePosee, point: { x: number; y: number }): string | null => {
    if (typeof document.elementsFromPoint !== "function") return null;
    const lignes = rangees(cle);
    if (lignes.length === 0) return null;
    for (const touche of document.elementsFromPoint(point.x, point.y)) {
      const l = lignes.find((x) => x.el === touche || x.el.contains(touche));
      if (l) return l.cle;
    }
    return null;
  };

  const trop = new Set(debords ? debords.split(",") : []);
  const bloc = choisi ? blocs[choisi] : null;
  const nomChoisi = choisi ? nomDe(choisi) : null;
  const docEcrit = doc ? appliquerTextes(doc, blocs) : null;
  /** Les mots qu'on écrit dans ce bloc. Un texte libre n'a pas de mot des réglages. */
  /** Les coordonnées, champ par champ, du bloc de la boutique ou du client. */
  const champsTiers = (cle: ClePosee | null): ChampTiers[] | undefined =>
    cle === "emetteur"
      ? doc?.emetteur.champs
      : cle === "destinataire"
        ? doc?.destinataire.champs
        : undefined;
  const champsDe = (cle: ClePosee): TexteModifiable[] => {
    if (!estCleElement(cle)) return doc ? textesDuBloc(cle, doc, d.base) : [];
    const e = blocs[cle]?.element;
    if (e?.genre === "texte") return [{ cle: "texte", nom: "Texte", valeur: "", long: true }];
    if (e?.genre === "donnee" && e.source) {
      const c = champsTiers(e.source.bloc)?.find((x) => x.cle === e.source!.champ);
      return c
        ? [{ cle: "libelle", nom: `Libellé « ${c.nom} »`, valeur: libelleParDefaut(c) }]
        : [];
    }
    return [];
  };
  const champsTexte = choisi ? champsDe(choisi) : [];

  const ajouter = (genre: Exclude<GenreElement, "image">) => {
    const { disposition: suite, cle } = ajouterElement(d, { genre });
    setD(suite);
    setChoisi(cle);
    if (genre === "texte") {
      requestAnimationFrame(() =>
        focusInputIfAppropriate(document.querySelector<HTMLElement>("[data-champ-texte]")),
      );
    }
  };

  const ajouterImage = async (fichier: File, centre?: { x: number; y: number }) => {
    if (!storeId) return;
    setEnvoi({ enCours: true, erreur: null });
    try {
      const png = await imageVersPng(fichier);
      const r = await envoyerCachet(storeId, png.blob);
      if (!r.chemin) return setEnvoi({ enCours: false, erreur: r.error });
      const chemin = r.chemin;
      const url = await new Promise<string>((ok) => {
        const lecteur = new FileReader();
        lecteur.onload = () => ok(lecteur.result as string);
        lecteur.readAsDataURL(png.blob);
      });
      setImages((m) => ({ ...m, [chemin]: url }));
      const cle = cleElement();
      const image = { chemin, largeur: png.largeur, hauteur: png.hauteur };
      setD((p) => ajouterElement(p, { genre: "image", image }, { cle, centre }).disposition);
      setChoisi(cle);
      setEnvoi({ enCours: false, erreur: null });
    } catch (e) {
      setEnvoi({
        enCours: false,
        erreur: e instanceof Error ? e.message : "L'image n'a pas pu être ajoutée.",
      });
    }
  };

  const ajouterImageRef = useRef(ajouterImage);
  ajouterImageRef.current = ajouterImage;

  /** Un mot rendu à sa valeur des réglages n'est plus gardé : il suivra les réglages. */
  const ecrireTexte = (cle: ClePosee, k: string, valeur: string, defaut: string) =>
    setD((p) => {
      const actuels = { ...blocsResolus(p)[cle]?.textes };
      if (valeur === defaut) delete actuels[k];
      else actuels[k] = valeur;
      return poserBloc(p, cle, { textes: Object.keys(actuels).length ? actuels : undefined });
    });

  /**
   * Écrire le mot touché, à l'endroit exact où il est. Le mot se reconnaît
   * à son texte ; un bloc qui n'est que du texte s'écrit où que l'on touche.
   * Un clic qui ne vise aucun mot ne fait rien : il reste un clic.
   */
  const ouvrirEcriture = (
    cle: ClePosee,
    point: { x: number; y: number } | null,
    clic: boolean,
    impose?: { c: TexteModifiable; el: HTMLElement; valeur: string },
  ): boolean => {
    const champs = impose ? [impose.c] : champsDe(cle);
    if (champs.length === 0) return false;
    const el =
      feuille.current?.querySelector<HTMLElement>(`.doc-libre [data-bloc="${cle}"]`) ?? null;
    const valeurDe = (c: TexteModifiable) => blocs[cle]?.textes?.[c.cle] ?? c.valeur;
    let vise: { c: TexteModifiable; el: HTMLElement } | null = impose
      ? { c: impose.c, el: impose.el }
      : null;
    if (!vise && el && point && typeof document.elementsFromPoint === "function") {
      for (const touche of document.elementsFromPoint(point.x, point.y)) {
        if (!(touche instanceof HTMLElement) || !el.contains(touche)) continue;
        for (let n: HTMLElement | null = touche; n; n = n === el ? null : n.parentElement) {
          const premier = [...n.childNodes].find((x) => x.nodeType === 3 && x.textContent?.trim());
          const lus = [normal(n.textContent ?? ""), normal(premier?.textContent ?? "")];
          const c = champs.find((x) => {
            const v = normal(valeurDe(x));
            return v !== "" && lus.includes(v);
          });
          if (c) {
            vise = { c, el: n };
            break;
          }
        }
        if (vise) break;
      }
    }
    const tout = !impose && champs.length === 1 && (estCleElement(cle) || TOUT_TEXTE.has(cle));
    if (!vise && !tout) {
      if (!clic) setChoisi(cle);
      return false;
    }
    const c = vise?.c ?? champs[0];
    const cible =
      vise?.el ??
      el?.querySelector<HTMLElement>(
        ".doc-libre-texte, .doc-titre, .merci, .doc-mentions, footer",
      ) ??
      el;
    const cs = cible ? getComputedStyle(cible) : null;
    const k = echelleDuTexte(blocs[cle]);
    let cadre: { left: number; top: number; width: number; height: number } | undefined;
    if (vise && el) {
      const r = vise.el.getBoundingClientRect();
      const rb = el.getBoundingClientRect();
      cadre = {
        left: (r.left - rb.left) / echelle,
        top: (r.top - rb.top) / echelle,
        width: r.width / echelle,
        height: r.height / echelle,
      };
    }
    setChoisi(cle);
    setEcrit({
      cle,
      k: c.cle,
      valeur: impose?.valeur ?? valeurDe(c),
      defaut: c.valeur,
      multiligne: c.long || c.multiligne,
      cadre,
      style: cs
        ? {
            fontFamily: cs.fontFamily,
            fontSize: `${parseFloat(cs.fontSize) * k}px`,
            fontWeight: cs.fontWeight,
            fontStyle: cs.fontStyle,
            letterSpacing: cs.letterSpacing,
            lineHeight: cs.lineHeight.endsWith("px")
              ? `${parseFloat(cs.lineHeight) * k}px`
              : cs.lineHeight,
            textTransform: cs.textTransform as React.CSSProperties["textTransform"],
            textAlign: cs.textAlign as React.CSSProperties["textAlign"],
            color: cs.color,
            background: fondSous(cible),
            ...(vise
              ? {
                  padding: cs.padding
                    .split(" ")
                    .map((v) => `${(parseFloat(v) || 0) * k}px`)
                    .join(" "),
                }
              : {}),
          }
        : {},
    });
    return true;
  };

  const validerEcrit = () => {
    if (!ecrit) return;
    if (ecrit.k.startsWith("valeur:")) {
      const champ = ecrit.k.slice(7) as ChampBoutique;
      const v = ecrit.valeur.trim();
      setBoutique((m) => {
        const suite = { ...m };
        if (v === ecrit.defaut.trim() || (champ === "storeName" && !v)) delete suite[champ];
        else suite[champ] = v;
        return suite;
      });
    } else {
      ecrireTexte(ecrit.cle, ecrit.k, ecrit.valeur, ecrit.defaut);
    }
    setEcrit(null);
  };

  /** La valeur de la fiche telle qu'elle est en base, avant ce qu'on écrit ici. */
  const valeurDeLaFiche = (champ: ChampBoutique): string => {
    const e = docFiche?.emetteur;
    if (!e) return "";
    if (champ === "storeName") return e.nom;
    if (champ === "subtitle") return e.sousTitre ?? "";
    return e.champs?.find((c) => c.cle === coordonneeDuChamp(champ))?.valeur ?? "";
  };

  const ecrireValeur = (cle: ClePosee, champ: ChampBoutique, el: HTMLElement) =>
    ouvrirEcriture(cle, null, false, {
      c: {
        cle: `valeur:${champ}`,
        nom: NOMS_CHAMPS_BOUTIQUE[champ],
        valeur: valeurDeLaFiche(champ),
      },
      el,
      valeur: boutique[champ] ?? valeurDeLaFiche(champ),
    });

  /** Double-clic sur une valeur de la boutique : elle s'écrit sur place. */
  const ecrireValeurSous = (cle: ClePosee, point: { x: number; y: number }): boolean => {
    if (!peutEcrireBoutique || (cle !== "emetteur" && cle !== "nom")) return false;
    if (typeof document.elementsFromPoint !== "function") return false;
    const el = feuille.current?.querySelector<HTMLElement>(`.doc-libre [data-bloc="${cle}"]`);
    for (const n of document.elementsFromPoint(point.x, point.y)) {
      if (!(n instanceof HTMLElement) || !el?.contains(n)) continue;
      const champ = n.closest<HTMLElement>("[data-champ]");
      const k = champ ? CHAMP_DE_COORDONNEE[champ.dataset.champ ?? ""] : undefined;
      if (champ && k) return ecrireValeur(cle, k, champ);
      const nom = n.closest<HTMLElement>(".doc-nom, .doc-bloc > b");
      if (nom) return ecrireValeur(cle, "storeName", nom);
      const activite = n.closest<HTMLElement>(".doc-sous-titre");
      if (activite) return ecrireValeur(cle, "subtitle", activite);
    }
    return false;
  };

  /** Le bloc grandit juste assez pour montrer tout son contenu, une fois la feuille redessinée. */
  const ajusterHauteur = (cle: ClePosee) => setAAjuster(cle);

  /** La fiche d'abord : si elle refuse, la mise en page attend. */
  const enregistrerTout = async () => {
    if (Object.keys(boutique).length > 0) {
      if (!contexte?.enregistrerBoutique) return;
      setEnvoiFiche(true);
      const echec = await contexte.enregistrerBoutique(boutique);
      setEnvoiFiche(false);
      if (echec) {
        window.alert(`Les coordonnées de la boutique n'ont pas été enregistrées : ${echec}`);
        return;
      }
      setBoutique({});
    }
    onEnregistrer(d);
  };
  const ligneActive = ligne && ligne.cle === choisi ? ligne : null;
  const champsDuChoisi = champsTiers(choisi) ?? [];
  const presentation = bloc?.coordonnees;
  const lignesDuChoisi = choisi && doc && !champsTiers(choisi) ? lignesSimples(choisi, doc) : [];
  const champLigne: { cle: string; nom: string; obligatoire?: boolean } | undefined = ligneActive
    ? (champsDuChoisi.find((c) => c.cle === ligneActive.champ) ??
      lignesDuChoisi.find((l) => l.cle === ligneActive.champ))
    : undefined;
  const ligneDeTiers = champsDuChoisi.some((c) => c.cle === ligneActive?.champ);

  const retirerLigne = (cle: ClePosee, k: string, retiree: boolean) =>
    setD((p) => {
      const actuelles = new Set(blocsResolus(p)[cle]?.masquees ?? []);
      if (retiree) actuelles.add(k);
      else actuelles.delete(k);
      return poserBloc(p, cle, { masquees: [...actuelles] });
    });

  const presenter = (
    cle: ClePosee,
    f: (p: PresentationCoordonnees | undefined) => PresentationCoordonnees,
  ) => setD((p) => poserBloc(p, cle, { coordonnees: f(blocsResolus(p)[cle]?.coordonnees) }));

  const masquerLigne = () => {
    if (!ligneActive || !champLigne || champLigne.obligatoire) return;
    if (ligneDeTiers) presenter(ligneActive.cle, (p) => masquerChamp(p, ligneActive.champ, true));
    else retirerLigne(ligneActive.cle, ligneActive.champ, true);
    setLigne(null);
  };

  /** Le libellé s'écrit devant la valeur ; vide, on propose celui d'usage. */
  const ecrireLibelle = () => {
    if (!ligneActive || !champLigne || !ligneDeTiers) return;
    const el = feuille.current?.querySelector<HTMLElement>(
      `.doc-libre [data-bloc="${ligneActive.cle}"] [data-champ="${champLigne.cle}"]`,
    );
    if (!el) return;
    const k = cleLibelle(champLigne.cle);
    const actuel = bloc?.textes?.[k] ?? libelleParDefaut(champLigne as ChampTiers);
    ouvrirEcriture(ligneActive.cle, null, false, {
      c: {
        cle: k,
        nom: `Libellé « ${champLigne.nom} »`,
        valeur: libelleParDefaut(champLigne as ChampTiers),
      },
      el,
      valeur: actuel || LIBELLES_SUGGERES[champLigne.cle] || "",
    });
  };

  /** La coordonnée quitte son bloc et devient un bloc à part, posé à l'endroit même. */
  const detacherLigne = () => {
    if (!ligneActive || !champLigne || !rectLigne || !bloc || !ligneDeTiers) return;
    const source = ligneActive.cle as "emetteur" | "destinataire";
    const cle = cleElement();
    const l = Math.max(rectLigne.width / PX_MM + 4, 30);
    const h = Math.max(rectLigne.height / PX_MM + 1, 6);
    const centre = {
      x: bloc.x + rectLigne.left / PX_MM + l / 2,
      y: bloc.y + rectLigne.top / PX_MM + h / 2,
    };
    const libelle = bloc.textes?.[cleLibelle(champLigne.cle)];
    setD((p) => {
      const sans = poserBloc(p, source, {
        coordonnees: masquerChamp(blocsResolus(p)[source]?.coordonnees, champLigne.cle, true),
      });
      const { disposition } = ajouterElement(
        sans,
        { genre: "donnee", source: { bloc: source, champ: champLigne.cle } },
        { cle, centre },
      );
      return poserBloc(disposition, cle, {
        l,
        h,
        x: centre.x - l / 2,
        y: centre.y - h / 2,
        ...(libelle !== undefined ? { textes: { libelle } } : {}),
      });
    });
    setLigne(null);
    setChoisi(cle);
  };

  const choisiCachet = choisi !== null && estCleCachet(choisi);
  const genre = bloc?.element?.genre;
  /** Ce qui n'a pas de texte : ni police, ni alignement, ni texte clair. */
  const sansTexte = choisiCachet || genre === "trait" || genre === "cadre" || genre === "image";

  const ecran = (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-background"
      role="dialog"
      aria-modal="true"
      aria-label="Éditeur de disposition"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2 sm:px-4">
        <button
          type="button"
          onClick={async () => {
            if (
              Object.keys(boutique).length > 0 &&
              !(await confirmer(
                "Les coordonnées écrites sur la feuille ne sont pas enregistrées. Quitter ?",
                { danger: true, libelle: "Quitter" },
              ))
            ) {
              return;
            }
            onFermer(d);
          }}
          className={boutonIcone}
          aria-label="Revenir aux réglages"
          title="Revenir aux réglages"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <input
          type="text"
          value={d.nom}
          onChange={(e) => setD((p) => ({ ...p, nom: e.target.value }))}
          aria-label="Nom de la disposition"
          className="app-field min-w-0 flex-1 sm:max-w-xs"
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="flex">
            <button
              type="button"
              onClick={annuler}
              disabled={passe.current.length === 0}
              className={boutonIcone}
              aria-label="Annuler"
              title="Annuler (Ctrl+Z)"
            >
              <Undo2 className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={retablir}
              disabled={futur.current.length === 0}
              className={boutonIcone}
              aria-label="Rétablir"
              title="Rétablir (Ctrl+Y)"
            >
              <Redo2 className="h-5 w-5" />
            </button>
          </div>
          {reglages && doc && (
            <button
              type="button"
              onClick={() => setApercu((a) => !a)}
              aria-pressed={apercu}
              aria-label={apercu ? "Retour à la feuille" : "Aperçu"}
              className="app-btn-secondary"
              title="Les pages telles qu'elles s'imprimeront, pagination comprise"
            >
              {apercu ? <Move className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
              <span className="hidden sm:inline">{apercu ? "Retour à la feuille" : "Aperçu"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setD((p) => reinitialiserDisposition(p))}
            aria-label="Revenir au modèle d'origine"
            className="app-btn-secondary"
            title="Remet chaque bloc à sa place dans le modèle de départ. Les autres réglages ne bougent pas."
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">Revenir au modèle d&apos;origine</span>
          </button>
          <button
            type="button"
            onClick={() => void enregistrerTout()}
            disabled={enCours || envoiFiche}
            className="app-btn-primary"
          >
            <Save className="h-4 w-4" />
            {enCours || envoiFiche ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="min-w-0 flex-1 bg-muted/40 p-3 sm:p-5 lg:overflow-y-auto">
          {apercu && reglages && doc && (
            <DocumentPreview
              document={doc}
              reglages={{
                ...reglages,
                libre: {
                  ...reglages.libre,
                  dispositions: { ...reglages.libre.dispositions, [d.id]: d },
                },
              }}
              dispositionId={d.id}
              sansActions
            />
          )}
          {!apercu && (
            <p
              className="mx-auto mb-2 flex w-full items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs leading-relaxed text-foreground"
              style={{ maxWidth: LARGEUR_PX }}
            >
              <PenLine className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span>
                <b>Écrivez directement sur la feuille</b> : double-cliquez sur un texte, ou
                choisissez un bloc puis « Écrire ». Glissez un bloc pour le déplacer, tirez ses
                coins pour l&apos;agrandir. Les chiffres et le client viennent de vos ventes.
              </span>
            </p>
          )}
          {!apercu && (
            <div
              role="toolbar"
              aria-label="Ajouter sur la feuille"
              className="mx-auto mb-3 flex w-full flex-wrap items-center gap-2"
              style={{ maxWidth: LARGEUR_PX }}
            >
              <button type="button" onClick={() => ajouter("texte")} className="app-btn-secondary">
                <Type className="h-4 w-4" />
                Texte
              </button>
              <button type="button" onClick={() => ajouter("trait")} className="app-btn-secondary">
                <Minus className="h-4 w-4" />
                Trait
              </button>
              <button type="button" onClick={() => ajouter("cadre")} className="app-btn-secondary">
                <Square className="h-4 w-4" />
                Cadre
              </button>
              <label
                className={`app-btn-secondary cursor-pointer${
                  !storeId || envoi.enCours ? " pointer-events-none opacity-50" : ""
                }`}
                title={
                  storeId
                    ? "Logo, photo, cachet : une image de votre téléphone ou de l'ordinateur. Elle se glisse aussi sur la feuille, ou se colle."
                    : "Ouvrez l'éditeur depuis une boutique pour ajouter une image"
                }
              >
                <ImagePlus className="h-4 w-4" />
                {envoi.enCours ? "Envoi…" : "Image"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label="Ajouter une image"
                  disabled={!storeId || envoi.enCours}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void ajouterImage(f);
                  }}
                />
              </label>
              {envoi.erreur && (
                <p role="alert" className="basis-full text-xs t-danger">
                  {envoi.erreur}
                </p>
              )}
            </div>
          )}
          <div
            ref={scene}
            className={`relative mx-auto w-full${apercu ? " hidden" : ""}`}
            style={{ maxWidth: LARGEUR_PX }}
            onDragOver={(e) => {
              if (!storeId || !e.dataTransfer.types.includes("Files")) return;
              e.preventDefault();
              if (!depot) setDepot(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDepot(false);
            }}
            onDrop={(e) => {
              setDepot(false);
              const f = [...e.dataTransfer.files].find((x) => x.type.startsWith("image/"));
              if (!f || !storeId) return;
              e.preventDefault();
              const r = e.currentTarget.getBoundingClientRect();
              const k = echelle * PX_MM;
              void ajouterImage(f, { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k });
            }}
          >
            {depot && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded border-2 border-dashed border-primary bg-primary/5 text-sm font-medium text-primary"
              >
                Déposez l&apos;image sur la feuille
              </div>
            )}
            <div
              className="relative"
              style={{ width: LARGEUR_PX * echelle, height: HAUTEUR_PX * echelle }}
            >
              <div
                ref={feuille}
                className={`doc-racine doc-feuille doc-feuille--libre m-${d.base}`}
                style={{
                  ...(variablesDeCouleur(couleurDoc) as React.CSSProperties),
                  transform: `scale(${echelle})`,
                  transformOrigin: "top left",
                  position: "absolute",
                  left: 0,
                  top: 0,
                }}
                onPointerDown={() => setChoisi(null)}
              >
                {doc && (
                  <Libre
                    document={doc}
                    base={d.base}
                    blocs={blocs}
                    lignes={doc.lignes}
                    cles={visibles}
                    pagination={null}
                    cachets={{ cachets, images }}
                  />
                )}
                <div className="absolute inset-0" style={{ zIndex: 5 }}>
                  {visibles.map((cle) => {
                    const b = blocs[cle];
                    const vide =
                      !docEcrit ||
                      contenuDuBloc(
                        cle,
                        docEcrit,
                        d.base,
                        docEcrit.lignes,
                        null,
                        { cachets, images },
                        b,
                      ) === null;
                    const actif = choisi === cle;
                    return (
                      <div
                        key={cle}
                        data-cadre={cle}
                        onPointerDown={(e) => saisir(e, cle, null)}
                        onDoubleClick={(e) =>
                          toucherLeTexte(cle, { x: e.clientX, y: e.clientY }, false)
                        }
                        onPointerMove={suivre}
                        onPointerUp={lacher}
                        onPointerCancel={() => lacher()}
                        className={`absolute cursor-move select-none ${
                          actif
                            ? "outline outline-2 outline-primary"
                            : trop.has(cle)
                              ? "outline outline-1 outline-warning"
                              : "outline-dashed outline-1 outline-transparent hover:outline-muted-foreground/50"
                        }`}
                        style={{
                          ...styleDuBloc(b, 1),
                          zIndex: actif ? 3 : 1,
                          touchAction: actif ? "none" : undefined,
                        }}
                      >
                        {vide && (
                          <span className="flex h-full w-full items-center justify-center overflow-hidden border border-dashed border-border px-1 text-center text-[9pt] text-muted-foreground">
                            {nomDe(cle)}
                          </span>
                        )}
                        {ecrit?.cle === cle && (
                          <textarea
                            autoFocus={canAutoFocusInput()}
                            data-ecriture
                            aria-label={`Écrire : ${nomDe(cle)}`}
                            value={ecrit.valeur}
                            onChange={(e) => setEcrit({ ...ecrit, valeur: e.target.value })}
                            ref={(el) => {
                              // La zone suit le texte : une ligne de trop ne doit pas cacher la première.
                              if (!el) return;
                              el.style.height = "auto";
                              el.style.height = `${el.scrollHeight}px`;
                            }}
                            onBlur={validerEcrit}
                            onPointerDown={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                e.preventDefault();
                                setEcrit(null);
                              } else if (
                                e.key === "Enter" &&
                                (e.ctrlKey || e.metaKey || (!ecrit.multiligne && !e.shiftKey))
                              ) {
                                e.preventDefault();
                                validerEcrit();
                              }
                            }}
                            className={`absolute z-10 resize-none overflow-hidden border-0 p-0 outline outline-2 outline-primary${
                              ecrit.cadre ? "" : " left-0 top-0 min-h-full w-full"
                            }`}
                            style={{ ...ecrit.style, ...placeDuMot(ecrit) }}
                          />
                        )}
                        {actif && ligneActive && rectLigne && (
                          <span
                            aria-hidden="true"
                            data-ligne-choisie
                            className="pointer-events-none absolute rounded-sm bg-primary/10 outline outline-1 outline-primary"
                            style={{
                              left: rectLigne.left - 2,
                              top: rectLigne.top - 1,
                              width: rectLigne.width + 4,
                              height: rectLigne.height + 2,
                            }}
                          />
                        )}
                        {actif && (
                          <span className="absolute -top-[7mm] left-0 flex items-stretch overflow-hidden whitespace-nowrap rounded bg-primary text-[8pt] font-medium text-primary-foreground">
                            <span className="px-[2mm] py-[0.5mm]">{nomChoisi}</span>
                            {!ecrit && peutEcrire(cle) && (
                              <button
                                type="button"
                                data-ecrire-bloc
                                onPointerDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  ecrireLeBloc(cle);
                                }}
                                className="flex items-center gap-[1mm] border-l border-primary-foreground/30 px-[2mm] py-[0.5mm] hover:bg-primary-foreground/15"
                                style={{ minHeight: 0 }}
                                title="Écrire ce texte directement sur la feuille"
                              >
                                <PenLine style={{ width: "3mm", height: "3mm" }} />
                                Écrire
                              </button>
                            )}
                          </span>
                        )}
                        {actif &&
                          POIGNEES.map((p) => (
                            <span
                              key={p.cle}
                              data-poignee={p.cle}
                              aria-hidden="true"
                              onPointerDown={(e) => saisir(e, cle, p.cle)}
                              className="absolute flex items-center justify-center"
                              style={{
                                // Zone de prise de 28 px à l'écran, carré visible de 10 px, poussée
                                // vers l'extérieur : le texte du coin reste touchable.
                                width: 28 / echelle,
                                height: 28 / echelle,
                                left: `calc(${p.x * 100}% - ${(p.x ? 6 : 22) / echelle}px)`,
                                top: `calc(${p.y * 100}% - ${(p.y ? 6 : 22) / echelle}px)`,
                                cursor: p.curseur,
                                touchAction: "none",
                              }}
                            >
                              <span
                                className="absolute block border-primary bg-card"
                                style={{
                                  left: ((p.x ? 6 : 22) - 5) / echelle,
                                  top: ((p.y ? 6 : 22) - 5) / echelle,
                                  width: 10 / echelle,
                                  height: 10 / echelle,
                                  borderWidth: 2 / echelle,
                                  borderStyle: "solid",
                                }}
                              />
                            </span>
                          ))}
                      </div>
                    );
                  })}
                  {guides.map((g) => (
                    <span
                      key={`${g.axe}${g.pos}`}
                      data-guide={g.axe}
                      className="pointer-events-none absolute bg-primary"
                      style={
                        g.axe === "x"
                          ? { left: `${g.pos}mm`, top: 0, bottom: 0, width: 1 / echelle }
                          : { top: `${g.pos}mm`, left: 0, right: 0, height: 1 / echelle }
                      }
                    />
                  ))}
                </div>
              </div>
              {bloc && choisi && !enGeste && !ecrit && ligneActive && champLigne && rectLigne && (
                <BarreLigne
                  nom={champLigne.nom}
                  cadre={{
                    gauche: (bloc.x * PX_MM + rectLigne.left) * echelle,
                    haut: (bloc.y * PX_MM + rectLigne.top) * echelle,
                    bas: (bloc.y * PX_MM + rectLigne.top + rectLigne.height) * echelle,
                  }}
                  largeurScene={LARGEUR_PX * echelle}
                  accolee={
                    ligneDeTiers
                      ? estAccolee(presentation, champLigne.cle, toutSurUneLigne(choisi, d.base))
                      : undefined
                  }
                  premiere={
                    lignesPresentees(
                      champsDuChoisi,
                      presentation,
                      toutSurUneLigne(choisi, d.base),
                    ).flat()[0]?.cle === champLigne.cle
                  }
                  derniere={
                    lignesPresentees(champsDuChoisi, presentation, toutSurUneLigne(choisi, d.base))
                      .flat()
                      .at(-1)?.cle === champLigne.cle
                  }
                  obligatoire={champLigne.obligatoire === true}
                  onLibelle={ligneDeTiers ? ecrireLibelle : undefined}
                  onAccoler={
                    ligneDeTiers
                      ? (v) => presenter(choisi, (p) => accolerChamp(p, champLigne.cle, v))
                      : undefined
                  }
                  onDeplacer={
                    ligneDeTiers
                      ? (sens) =>
                          presenter(choisi, (p) =>
                            deplacerChamp(champsDuChoisi, p, champLigne.cle, sens),
                          )
                      : undefined
                  }
                  onMasquer={masquerLigne}
                  onDetacher={ligneDeTiers ? detacherLigne : undefined}
                  onModifier={
                    peutEcrireBoutique &&
                    ((choisi === "emetteur" && CHAMP_DE_COORDONNEE[champLigne.cle]) ||
                      (choisi === "nom" && champLigne.cle === "sousTitre"))
                      ? () => {
                          const k =
                            choisi === "nom"
                              ? ("subtitle" as const)
                              : CHAMP_DE_COORDONNEE[champLigne.cle];
                          const el = rangees(choisi).find((x) => x.cle === champLigne.cle)?.el;
                          if (el) ecrireValeur(choisi, k, el);
                        }
                      : undefined
                  }
                  onFermer={() => setLigne(null)}
                />
              )}
              {bloc &&
                choisi &&
                !enGeste &&
                !ecrit &&
                !(ligneActive && champLigne && rectLigne) && (
                  <BarreBloc
                    nom={nomChoisi ?? ""}
                    bloc={bloc}
                    genre={choisiCachet ? "cachet" : (genre ?? null)}
                    verrouille={estVerrouille(choisi)}
                    cadre={{
                      gauche: bloc.x * PX_MM * echelle,
                      haut: bloc.y * PX_MM * echelle,
                      bas: (bloc.y + bloc.h) * PX_MM * echelle,
                    }}
                    largeurScene={LARGEUR_PX * echelle}
                    onHabiller={(patch) => habillerBloc(choisi, patch)}
                    onAligner={(align) => poser(choisi, { align })}
                    onDupliquer={
                      estCleElement(choisi)
                        ? () => {
                            const copie = dupliquerElement(d, choisi);
                            if (!copie) return;
                            setD(copie.disposition);
                            setChoisi(copie.cle);
                          }
                        : undefined
                    }
                    onSupprimer={() => supprimerBloc(choisi)}
                    {...(champsDuChoisi.length > 0
                      ? {
                          uneParLigne: lignesPresentees(
                            champsDuChoisi,
                            presentation,
                            toutSurUneLigne(choisi, d.base),
                          ).every((l) => l.length === 1),
                          onUneParLigne: (v: boolean) => {
                            presenter(choisi, (p) => uneParLigne(champsDuChoisi, p, v));
                            ajusterHauteur(choisi);
                          },
                        }
                      : {})}
                  />
                )}
            </div>
          </div>
          {lignesCachees > 0 && (
            <p className="mx-auto mt-3 max-w-[794px] text-xs text-muted-foreground">
              {lignesCachees} ligne{lignesCachees > 1 ? "s" : ""} du tableau continuera sur la page
              suivante.
            </p>
          )}
        </div>

        <aside className="border-t border-border bg-card lg:w-80 lg:overflow-y-auto lg:border-l lg:border-t-0">
          {bloc && choisi && nomChoisi ? (
            <section className="space-y-4 border-b border-border p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{nomChoisi}</p>
                <button
                  type="button"
                  onClick={() => setChoisi(null)}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Fermer
                </button>
              </div>
              {lignesDuChoisi.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-foreground">Lignes</p>
                  <ul className="divide-y divide-border">
                    {lignesDuChoisi.map((l) => {
                      const retiree = !l.obligatoire && (bloc.masquees ?? []).includes(l.cle);
                      return (
                        <li key={l.cle} className="flex items-center gap-2">
                          <span
                            className={`min-w-0 flex-1 truncate py-1.5 text-sm ${
                              retiree ? "text-muted-foreground" : "text-foreground"
                            }`}
                          >
                            {l.nom}
                          </span>
                          {l.obligatoire ? (
                            <span
                              className={`${boutonIcone} cursor-help`}
                              title="Exigé sur la pièce : il ne se retire pas."
                            >
                              <Lock className="h-4 w-4" />
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-label={retiree ? `Afficher ${l.nom}` : `Masquer ${l.nom}`}
                              title={retiree ? "Afficher" : "Masquer"}
                              onClick={() => retirerLigne(choisi, l.cle, !retiree)}
                              className={boutonIcone}
                            >
                              {retiree ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Touchez une ligne sur la feuille, puis Suppr pour la retirer.
                  </p>
                </div>
              )}
              {champsDuChoisi.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-foreground">Lignes</p>
                  <ul className="divide-y divide-border">
                    {champsOrdonnes(champsDuChoisi, presentation).map((c) => {
                      const masquee =
                        !c.obligatoire && (presentation?.masques ?? []).includes(c.cle);
                      return (
                        <li key={c.cle} className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={masquee}
                            onClick={() => setLigne({ cle: choisi, champ: c.cle })}
                            className={`min-w-0 flex-1 truncate py-1.5 text-left text-sm ${
                              masquee ? "text-muted-foreground" : "text-foreground"
                            }`}
                          >
                            {c.nom}
                          </button>
                          {c.obligatoire ? (
                            <span
                              className={`${boutonIcone} cursor-help`}
                              title="Exigé sur une facture : il ne se masque pas."
                            >
                              <Lock className="h-4 w-4" />
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-label={masquee ? `Afficher ${c.nom}` : `Masquer ${c.nom}`}
                              title={masquee ? "Afficher" : "Masquer"}
                              onClick={() =>
                                presenter(choisi, (p) => masquerChamp(p, c.cle, !masquee))
                              }
                              className={boutonIcone}
                            >
                              {masquee ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Touchez une ligne sur la feuille pour lui mettre un libellé, la déplacer ou la
                    détacher.
                  </p>
                </div>
              )}
              {champsTexte.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-foreground">Textes</p>
                  {champsTexte.map((c, i) => {
                    const v = bloc.textes?.[c.cle];
                    const Champ = c.long ? "textarea" : "input";
                    return (
                      <label key={c.cle} className="block text-xs text-muted-foreground">
                        <span className="flex items-center justify-between gap-2">
                          {c.nom}
                          {v !== undefined && !estCleElement(choisi) && (
                            <button
                              type="button"
                              onClick={() => ecrireTexte(choisi, c.cle, c.valeur, c.valeur)}
                              className="inline-flex h-[26px] w-[26px] items-center justify-center text-muted-foreground hover:text-foreground"
                              aria-label={`Rétablir ${c.nom}`}
                              title="Reprendre le mot des réglages"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </span>
                        <Champ
                          {...(i === 0 ? { "data-champ-texte": "" } : {})}
                          value={v ?? c.valeur}
                          onChange={(
                            e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
                          ) => ecrireTexte(choisi, c.cle, e.target.value, c.valeur)}
                          {...(c.long ? { rows: 3 } : { type: "text" })}
                          className="app-field mt-1 w-full"
                        />
                      </label>
                    );
                  })}
                  {!estCleElement(choisi) && (
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      {peutEcrireBoutique
                        ? "Le nom et les coordonnées de la boutique s'écrivent sur la feuille (double-clic) et mettent à jour sa fiche à l'enregistrement. Le client et les chiffres viennent de la base."
                        : "Les chiffres, le client et les coordonnées de la boutique viennent de la base : ils ne s'écrivent pas ici."}
                    </p>
                  )}
                </div>
              )}
              {bloc.habillage && genre !== "image" && !choisiCachet && (
                <button
                  type="button"
                  onClick={() => poser(choisi, { habillage: habillageDeDepart(genre) })}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                  title="Reprendre l'allure du modèle"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Style du modèle
                </button>
              )}
              {trop.has(choisi) && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning">
                  <span>Le contenu dépasse du cadre.</span>
                  <button
                    type="button"
                    onClick={() => ajusterHauteur(choisi)}
                    className="shrink-0 font-medium underline underline-offset-2"
                  >
                    Ajuster la hauteur
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {CHAMPS.map((c) => (
                  <label key={c.cle} className="text-xs text-muted-foreground">
                    {c.nom} (mm)
                    <input
                      type="number"
                      step={0.5}
                      value={bloc[c.cle]}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) poser(choisi, { [c.cle]: v });
                      }}
                      className="app-field mt-1 w-full"
                    />
                  </label>
                ))}
              </div>
              <div className="flex items-center justify-end gap-2">
                <div className="flex">
                  {(
                    [
                      ["Vers la gauche", ArrowLeft, -1, 0],
                      ["Vers le haut", ArrowUp, 0, -1],
                      ["Vers le bas", ArrowDown, 0, 1],
                      ["Vers la droite", ArrowRight, 1, 0],
                    ] as const
                  ).map(([nom, Icone, dx, dy]) => (
                    <button
                      key={nom}
                      type="button"
                      aria-label={nom}
                      title={nom}
                      onClick={() => deplacer(choisi, dx, dy)}
                      className={boutonIcone}
                    >
                      <Icone className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-foreground">Répéter sur chaque page</span>
                <SettingsToggle
                  size="sm"
                  checked={bloc.repete === true}
                  onChange={(v) => poser(choisi, { repete: v })}
                  label="Répéter sur chaque page"
                />
              </div>
              {choisiCachet &&
                (() => {
                  const c = cachets.find((x) => x.id === idDuCachet(choisi as `cachet:${string}`));
                  const ppp = c ? pppEffectif(c, bloc.l) : PPP_MINIMUM;
                  return ppp < PPP_MINIMUM ? (
                    <p className="rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning">
                      À cette taille, l&apos;image n&apos;a que {ppp} points par pouce : elle sera
                      floue à l&apos;impression. Réduisez-la, ou importez une photo plus nette.
                    </p>
                  ) : null;
                })()}
              {!estCleElement(choisi) && !choisiCachet && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-foreground">Texte clair, sur fond de couleur</span>
                  <SettingsToggle
                    size="sm"
                    checked={bloc.inverse === true}
                    onChange={(v) => poser(choisi, { inverse: v })}
                    label="Texte clair"
                  />
                </div>
              )}
            </section>
          ) : (
            <p className="border-b border-border p-4 text-xs leading-relaxed text-muted-foreground">
              Touchez un bloc pour le choisir, puis faites-le glisser ; tirez un coin pour le
              redimensionner. Touchez-le une seconde fois sur un mot pour l&apos;écrire, sur une
              ligne (téléphone, « Vendeur »…) pour la régler ou la retirer. Suppr retire, Ctrl+Z
              annule. Les blocs s&apos;aimantent aux marges et entre eux (Alt pour s&apos;en
              affranchir) ; les flèches du clavier déplacent d&apos;un millimètre, de cinq avec Maj.
            </p>
          )}

          <section className="space-y-3 border-b border-border p-4">
            <p className="text-sm font-semibold text-foreground">Éléments ajoutés</p>
            {elements.length === 0 && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Ajoutez un texte, un trait, un cadre ou une image avec la barre au-dessus de la
                feuille. Une image se glisse aussi sur la feuille, ou se colle (Ctrl+V).
              </p>
            )}
            {elements.length > 0 && (
              <ul className="divide-y divide-border">
                {elements.map((cle) => (
                  <li key={cle} className="flex items-center gap-2 py-0.5">
                    <button
                      type="button"
                      onClick={() => setChoisi(cle)}
                      className={`min-w-0 flex-1 truncate py-1.5 text-left text-sm ${
                        choisi === cle ? "font-medium text-primary" : "text-foreground"
                      }`}
                    >
                      {nomDe(cle)}
                      {blocs[cle].textes?.texte ? ` · ${blocs[cle].textes?.texte}` : ""}
                    </button>
                    <button
                      type="button"
                      aria-label={`Supprimer ${nomDe(cle)}`}
                      title="Supprimer"
                      onClick={() => {
                        setD((p) => retirerElement(p, cle));
                        if (choisi === cle) setChoisi(null);
                      }}
                      className={boutonIcone}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-2 border-b border-border p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">Couleur du document</p>
              {d.couleur && (
                <button
                  type="button"
                  onClick={() => setD(({ couleur: _, ...p }) => p)}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                  title="Reprendre la couleur des réglages"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Celle des réglages
                </button>
              )}
            </div>
            <ChoixCouleur
              nom="Couleur du document"
              valeur={couleurDoc}
              onChange={(v) => setD((p) => ({ ...p, couleur: v }))}
            />
          </section>

          <ul className="divide-y divide-border">
            {BLOCS.map(({ cle, nom, verrouille }) => {
              const masque = blocs[cle].masque === true;
              return (
                <li key={cle} className="flex items-center gap-2 px-4 py-1.5">
                  <button
                    type="button"
                    disabled={masque}
                    onClick={() => setChoisi(cle)}
                    className={`min-w-0 flex-1 truncate py-1.5 text-left text-sm ${
                      choisi === cle
                        ? "font-medium text-primary"
                        : masque
                          ? "text-muted-foreground"
                          : "text-foreground"
                    }`}
                  >
                    {nom}
                  </button>
                  {verrouille ? (
                    <span
                      className={`${boutonIcone} cursor-help`}
                      title="Mention obligatoire : elle se déplace, mais ne se masque pas."
                      aria-label="Mention obligatoire"
                    >
                      <Lock className="h-4 w-4" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label={masque ? `Afficher ${nom}` : `Masquer ${nom}`}
                      title={masque ? "Afficher" : "Masquer"}
                      onClick={() => {
                        // Le logo réaffiché reprend sa place si le nom l'occupait.
                        if (cle === "logo" && masque) setD((p) => afficherLeLogo(p));
                        else poser(cle, { masque: !masque });
                        if (!masque && choisi === cle) setChoisi(null);
                      }}
                      className={boutonIcone}
                    >
                      {masque ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <section className="border-t border-border p-4">
            <p className="mb-2 text-sm font-semibold text-foreground">Cachet et signature</p>
            {cachets.length === 0 ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Ajoutez votre cachet et votre signature dans Paramètres → Factures et documents →
                Identité et cachets, puis placez-les ici.
              </p>
            ) : (
              <ul className="space-y-2">
                {cachets.map((c) => {
                  const cle = cleCachet(c.id);
                  const place = blocs[cle] !== undefined;
                  return (
                    <li key={c.id} className="flex items-center gap-2">
                      <span
                        className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded"
                        style={{
                          background:
                            "repeating-conic-gradient(#eef1ef 0% 25%, #ffffff 0% 50%) 50% / 10px 10px",
                        }}
                      >
                        {images[c.chemin] && (
                          <img
                            src={images[c.chemin]}
                            alt=""
                            className="max-h-full max-w-full object-contain"
                          />
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={!place}
                        onClick={() => setChoisi(cle)}
                        className={`min-w-0 flex-1 truncate text-left text-sm ${
                          choisi === cle ? "font-medium text-primary" : "text-foreground"
                        }`}
                      >
                        {c.nom}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {c.role === "signature" ? "Signature" : "Cachet"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (place) {
                            setD((p) => retirerCachet(p, c.id));
                            if (choisi === cle) setChoisi(null);
                          } else {
                            setD((p) => placerCachet(p, c));
                            setChoisi(cle);
                          }
                        }}
                        className="app-btn-secondary"
                      >
                        {place ? "Retirer" : "Placer"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {modifie && (
            <p className="p-4 text-xs text-muted-foreground">Modifications non enregistrées.</p>
          )}
        </aside>
      </div>
      {modaleConfirmation}
    </div>
  );

  return typeof document === "undefined" ? null : createPortal(ecran, document.body);
};
