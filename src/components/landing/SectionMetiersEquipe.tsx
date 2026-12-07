import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Monitor, Pause, Play } from "lucide-react";
import { NATURES, type CleNature } from "../../lib/natures";
import { ROLE_LABELS } from "../../lib/permissions";
import boutiquePersonne from "./metiers-boutique-personne.webp";
import boutiqueEcran from "./metiers-boutique-ecran.webp";
import pharmaciePersonne from "./metiers-pharmacie-personne.webp";
import pharmacieEcran from "./metiers-pharmacie-ecran.webp";
import karaokePersonne from "./metiers-karaoke-personne.webp";
import karaokeEcran from "./metiers-karaoke-ecran.webp";
import "./metiers-carrousel.css";

const apercus = [
  {
    cle: "standard",
    titre: "Tenez votre stock sans deviner",
    phrase:
      "Retrouvez les quantités disponibles et repérez ce qu’il faut racheter avant de manquer.",
    points: ["Produits et stock", "Alertes de stock bas"],
    ecran: "Produits",
    image: boutiqueEcran,
    personne: boutiquePersonne,
    alt: "Liste des produits avec prix, stock disponible et seuils d’alerte. Données fictives.",
  },
  {
    cle: "pharmacie",
    titre: "Repérez les lots à surveiller",
    phrase: "Voyez ce qui arrive à expiration et retrouvez chaque lot grâce à sa référence.",
    points: ["Lots et péremptions", "Rappel de lot"],
    ecran: "Officine · Péremptions",
    image: pharmacieEcran,
    personne: pharmaciePersonne,
    alt: "Écran des péremptions avec des lots classés par échéance. Données fictives.",
  },
  {
    cle: "karaoke",
    titre: "Gardez un œil sur chaque table",
    phrase:
      "Repérez les tables libres, ouvrez une note et suivez les additions pendant le service.",
    points: ["Tables par zone", "Notes en cours"],
    ecran: "Bar-karaoké · Salle",
    image: karaokeEcran,
    personne: karaokePersonne,
    alt: "Écran de salle avec des tables libres et occupées. Données fictives.",
  },
] satisfies Array<{
  cle: CleNature;
  titre: string;
  phrase: string;
  points: string[];
  ecran: string;
  image: string;
  personne: string;
  alt: string;
}>;

const scenes = apercus.flatMap((apercu) => {
  const nature = NATURES.find((n) => n.cle === apercu.cle && n.disponible);
  return nature ? [{ ...apercu, nom: nature.nom }] : [];
});
const autresActivites = NATURES.filter((n) => !scenes.some((a) => a.cle === n.cle));
const total = scenes.length;
const duree = 8500;
const entier = (n: number) => String(n).padStart(2, "0");

export const SectionMetiersEquipe: React.FC = () => {
  const racine = useRef<HTMLElement>(null);
  const toucher = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [pause, setPause] = useState(false);
  const [mouvementReduit, setMouvementReduit] = useState(true);
  const [visible, setVisible] = useState(false);
  const [visibleOnglet, setVisibleOnglet] = useState(true);
  const [survol, setSurvol] = useState(false);
  const [focus, setFocus] = useState(false);
  const [annonce, setAnnonce] = useState("");

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const synchro = () => setMouvementReduit(media.matches);
    const visibilite = () => setVisibleOnglet(!document.hidden);
    synchro();
    visibilite();
    media.addEventListener("change", synchro);
    document.addEventListener("visibilitychange", visibilite);
    const observation =
      typeof IntersectionObserver === "function" && racine.current
        ? new IntersectionObserver(([entree]) => setVisible(entree.isIntersecting))
        : null;
    if (observation && racine.current) observation.observe(racine.current);
    else setVisible(true);
    return () => {
      observation?.disconnect();
      media.removeEventListener("change", synchro);
      document.removeEventListener("visibilitychange", visibilite);
    };
  }, []);

  useEffect(() => {
    if (total < 2 || pause || mouvementReduit || !visible || !visibleOnglet || survol || focus)
      return;
    const id = window.setTimeout(() => setIndex((courant) => (courant + 1) % total), duree);
    return () => window.clearTimeout(id);
  }, [index, pause, mouvementReduit, visible, visibleOnglet, survol, focus]);

  const choisir = (cible: number) => {
    if (!total) return;
    const suivant = (cible + total) % total;
    setPause(true);
    setIndex(suivant);
    setAnnonce(`${scenes[suivant].nom}, ${suivant + 1} sur ${total}`);
  };

  return (
    <section
      id="metiers"
      ref={racine}
      className="landing-metiers scroll-mt-16 py-12 sm:py-20"
      aria-labelledby="titre-metiers"
      onFocusCapture={() => setFocus(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false);
      }}
    >
      <div className="wrap">
        <header className="intro">
          <div>
            <p className="eyebrow">Un logiciel adapté à votre activité</p>
            <h2 id="titre-metiers" className="metiers-title">
              Votre métier. Votre équipe.
            </h2>
          </div>
          <p>
            Retrouvez les bons écrans pour votre métier et donnez à chacun les accès dont il a
            besoin.
          </p>
        </header>
        {total > 0 && (
          <div
            role="region"
            aria-roledescription="carrousel"
            aria-label="Aperçus des métiers"
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              choisir(index + (event.key === "ArrowRight" ? 1 : -1));
            }}
          >
            <nav aria-label="Choisir un métier">
              {scenes.map((scene, i) => (
                <button
                  key={scene.cle}
                  type="button"
                  aria-pressed={i === index}
                  onClick={() => choisir(i)}
                >
                  {scene.nom}
                </button>
              ))}
            </nav>
            <div
              className="viewport"
              onMouseEnter={() => setSurvol(true)}
              onMouseLeave={() => setSurvol(false)}
              onTouchStart={(event) => {
                const t = event.changedTouches[0];
                toucher.current = { x: t.clientX, y: t.clientY };
              }}
              onTouchEnd={(event) => {
                const debut = toucher.current;
                toucher.current = null;
                if (!debut) return;
                const t = event.changedTouches[0];
                const dx = t.clientX - debut.x;
                const dy = t.clientY - debut.y;
                if (Math.abs(dx) > 45 && Math.abs(dx) > 1.4 * Math.abs(dy)) {
                  choisir(index + (dx < 0 ? 1 : -1));
                }
              }}
              onTouchCancel={() => {
                toucher.current = null;
              }}
            >
              <div className="track" style={{ transform: `translateX(-${100 * index}%)` }}>
                {scenes.map((scene, i) => (
                  <article
                    key={scene.cle}
                    className="scene"
                    aria-roledescription="diapositive"
                    aria-label={`${i + 1} sur ${total} : ${scene.nom}`}
                    aria-hidden={i !== index}
                    inert={i !== index}
                  >
                    <div className="story">
                      <p className="scene-type">
                        <span>Disponible</span> {scene.nom}
                      </p>
                      <h3>{scene.titre}</h3>
                      <p>{scene.phrase}</p>
                      <ul>
                        {scene.points.map((point) => (
                          <li key={point}>{point}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="visual">
                      <img
                        className="people"
                        src={scene.personne}
                        alt=""
                        draggable={false}
                        loading="lazy"
                        decoding="async"
                      />
                      <figure className="display">
                        <div className="screen">
                          <div className="chrome">
                            <Monitor size={14} aria-hidden="true" />
                            {scene.ecran}
                            <em>Tantana Suite</em>
                          </div>
                          <img src={scene.image} alt={scene.alt} loading="lazy" decoding="async" />
                        </div>
                        <figcaption>Écran de Tantana Suite · Données fictives</figcaption>
                      </figure>
                    </div>
                  </article>
                ))}
              </div>
            </div>
            {total > 1 && (
              <div className="controls">
                <div className="progress" aria-hidden="true">
                  <b>{entier(index + 1)}</b>
                  <span className="trackline" />
                  <span>{entier(total)}</span>
                </div>
                <div className="controls-right" aria-label="Commandes du diaporama">
                  <button
                    className="nav-button"
                    type="button"
                    aria-label="Métier précédent"
                    onClick={() => choisir(index - 1)}
                  >
                    <ArrowLeft size={20} aria-hidden="true" />
                  </button>
                  <button
                    className="nav-button"
                    type="button"
                    aria-label="Métier suivant"
                    onClick={() => choisir(index + 1)}
                  >
                    <ArrowRight size={20} aria-hidden="true" />
                  </button>
                  {!mouvementReduit && (
                    <button
                      className="pause"
                      type="button"
                      aria-label={
                        pause ? "Lancer le défilement automatique" : "Mettre le défilement en pause"
                      }
                      onClick={() => setPause((etat) => !etat)}
                    >
                      {pause ? (
                        <Play size={14} aria-hidden="true" />
                      ) : (
                        <Pause size={14} aria-hidden="true" />
                      )}
                      {pause ? "Lancer" : "Pause"}
                    </button>
                  )}
                </div>
              </div>
            )}
            <p role="status" className="sr-only">
              {annonce}
            </p>
          </div>
        )}
        <aside className="team" aria-label="Accès de l’équipe">
          <div>
            <h3>Invitez votre équipe par e-mail.</h3>
            <p>
              Chacun son rôle, chacun ses accès. Suivez les ventes de chaque vendeur sans lui
              montrer vos prix d’achat.
            </p>
          </div>
          <details>
            <summary>Voir les rôles disponibles</summary>
            <ul className="roles">
              {Object.values(ROLE_LABELS).map((role) => (
                <li key={role}>{role}</li>
              ))}
            </ul>
          </details>
        </aside>
        {autresActivites.length > 0 && (
          <details className="coming">
            <summary>Autres métiers</summary>
            <ul className="roles">
              {autresActivites.map((n) => (
                <li key={n.cle}>
                  {n.nom}
                  {n.disponible ? "" : " · Bientôt"}
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="notice">Illustrations générées · Données de démonstration</p>
      </div>
    </section>
  );
};
