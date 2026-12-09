import React, { useEffect, useMemo, useRef, useState } from "react";
import "./AgendaTab.css";
import { grilleDuMois } from "../../../lib/evenements";
import { useOrg } from "../contexte";
import {
  ajouterJours,
  ajouterMoisAuPremier,
  dateCourte,
  dateLongue,
  JOURS_COURTS,
  lundiDe,
  majuscule,
  MOIS_LONGS,
  versDate,
} from "../lib/dates";
import {
  CLASSE_TYPE,
  COULEUR_TYPE,
  elementsEntre,
  panneauDe,
  TOUS_LES_TYPES,
  type ElementOrg,
  type TypesAffiches,
} from "../lib/elements";
import { EtatVide, Segmente } from "../components/elements";
import { IcAgenda, IcCoche, IcPrecedent, IcSuivant } from "../components/icones";

type VueCal = "jour" | "semaine" | "mois";

const H0 = 7;
const H1 = 20;
const HEURES = Array.from({ length: H1 - H0 + 1 }, (_, i) => H0 + i);
const heureNum = (h: string): number => Number(h.slice(0, 2)) + Number(h.slice(3, 5)) / 60;
const heureRonde = (h: number) => String(h).padStart(2, "0") + ":00";
const decompte = (n: number) => n + (n === 1 ? " élément" : " éléments");

const FILTRES: { cle: keyof TypesAffiches; libelle: string; couleur: string }[] = [
  { cle: "rendez_vous", libelle: "Rendez-vous & réunions", couleur: COULEUR_TYPE.rdv },
  { cle: "tache", libelle: "Échéances de tâches", couleur: COULEUR_TYPE.tache },
  { cle: "rappel", libelle: "Rappels", couleur: COULEUR_TYPE.rappel },
  { cle: "echeance", libelle: "Échéances boutique", couleur: COULEUR_TYPE.echeance },
];

const DEPLACEMENTS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

function indexerParJour(items: ElementOrg[]) {
  const parJour = new Map<string, ElementOrg[]>();
  for (const x of items) {
    const deja = parJour.get(x.jour);
    if (deja) deja.push(x);
    else parJour.set(x.jour, [x]);
  }
  return parJour;
}

export const AgendaTab: React.FC = () => {
  const { sources, aujourdhui, maintenant, jourAgenda, setJourAgenda, droits, ouvrir, erreurs } =
    useOrg();
  const [vue, setVue] = useState<VueCal>("mois");
  const [curseur, setCurseur] = useState(jourAgenda);
  const [types, setTypes] = useState<TypesAffiches>(TOUS_LES_TYPES);
  const [toutesLesHeures, setToutesLesHeures] = useState(false);
  const [marquerLesQuotidiens, setMarquerLesQuotidiens] = useState(false);
  const grilleMois = useRef<HTMLDivElement>(null);
  const aFocaliser = useRef<string | null>(null);
  const premierFiltre = useRef<HTMLButtonElement>(null);

  const sel = jourAgenda;
  const ouvrirElement = (e: ElementOrg) => ouvrir(panneauDe(e.ref));
  const typesFiltres = FILTRES.some(({ cle }) => !types[cle]);

  useEffect(() => {
    const cible = aFocaliser.current;
    if (!cible) return;
    grilleMois.current?.querySelector<HTMLButtonElement>('[data-jour="' + cible + '"]')?.focus();
    aFocaliser.current = null;
  }, [sel, curseur]);

  const changerPeriode = (sens: 1 | -1) => {
    if (vue === "mois") return setCurseur(ajouterMoisAuPremier(curseur, sens));
    const cible = ajouterJours(
      vue === "semaine" ? curseur : sel,
      (vue === "semaine" ? 7 : 1) * sens,
    );
    setCurseur(cible);
    setJourAgenda(cible);
  };
  const choisirJour = (j: string) => {
    setJourAgenda(j);
    if (vue === "mois") setCurseur(j);
  };
  const naviguerMoisAuClavier = (e: React.KeyboardEvent<HTMLButtonElement>, j: string) => {
    const cible =
      e.key === "Home"
        ? lundiDe(j)
        : e.key === "End"
          ? ajouterJours(lundiDe(j), 6)
          : DEPLACEMENTS[e.key] === undefined
            ? null
            : ajouterJours(j, DEPLACEMENTS[e.key]);
    if (!cible) return;
    e.preventDefault();
    if (cible === j) return;
    aFocaliser.current = cible;
    choisirJour(cible);
  };

  const dCurseur = versDate(curseur);
  const lundi = lundiDe(curseur);
  const dimanche = ajouterJours(lundi, 6);
  const titre =
    vue === "mois"
      ? MOIS_LONGS[dCurseur.getMonth()] + " " + dCurseur.getFullYear()
      : vue === "semaine"
        ? dateCourte(lundi) + " au " + dateCourte(dimanche)
        : majuscule(dateLongue(sel));

  const duJourChoisi = useMemo(
    () => elementsEntre(sel, sel, sources, types),
    [sel, sources, types],
  );

  let corps: React.ReactNode;
  if (vue === "mois") {
    const cases = grilleDuMois(curseur);
    const elements = elementsEntre(cases[0], cases[cases.length - 1], sources, types);
    const quotidiens = new Set(
      sources.rappels.filter((r) => r.recurrence === "quotidien").map((r) => r.id),
    );
    const estQuotidien = (x: ElementOrg) => x.ref.kind === "rappel" && quotidiens.has(x.ref.id);
    const aDesQuotidiens = elements.some(estQuotidien);
    const parJour = indexerParJour(elements);
    const jourTabulable = cases.includes(sel) ? sel : curseur;
    corps = (
      <>
        <div className="month" ref={grilleMois} role="group" aria-label="Jours du mois">
          {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((nom) => (
            <span className="dw" key={nom}>
              {nom}
            </span>
          ))}
          {cases.map((j) => {
            const jour = parJour.get(j) ?? [];
            // Les rappels quotidiens restent dans le détail et dans le décompte lu
            // par les lecteurs d'écran ; on retire seulement leurs repères répétés.
            const reperes = marquerLesQuotidiens ? jour : jour.filter((x) => !estQuotidien(x));
            const typesDuJour = [...new Set(reperes.map((x) => x.type))];
            const dj = versDate(j);
            const dehors = dj.getMonth() !== dCurseur.getMonth();
            return (
              <button
                key={j}
                type="button"
                className={
                  "mday" +
                  (dehors ? " out" : "") +
                  (j === aujourdhui ? " today" : "") +
                  (j === sel ? " sel" : "")
                }
                onClick={() => choisirJour(j)}
                onKeyDown={(e) => naviguerMoisAuClavier(e, j)}
                tabIndex={j === jourTabulable ? 0 : -1}
                data-jour={j}
                aria-current={j === aujourdhui ? "date" : undefined}
                aria-pressed={j === sel}
                aria-label={`${dateLongue(j)} ${dj.getFullYear()}, ${decompte(jour.length)}`}
              >
                <span className="n">{dj.getDate()}</span>
                <span className="agenda-month-labels" aria-hidden="true">
                  {reperes.slice(0, 2).map((x) => (
                    <span key={x.cle} className="agenda-month-entry">
                      <i style={{ background: COULEUR_TYPE[x.type] }} />
                      <span>
                        {x.heure ? x.heure + " " : ""}
                        {x.titre}
                      </span>
                    </span>
                  ))}
                  {reperes.length > 2 && (
                    <span className="agenda-month-more">+{reperes.length - 2}</span>
                  )}
                </span>
                <span className="agenda-month-dots" aria-hidden="true">
                  {typesDuJour.map((type) => (
                    <i key={type} data-type={type} style={{ background: COULEUR_TYPE[type] }} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        {aDesQuotidiens && (
          <div className="agenda-month-routine">
            <span>
              {marquerLesQuotidiens
                ? "Rappels quotidiens visibles dans la grille."
                : "Rappels quotidiens dans le détail du jour."}
            </span>
            <button
              type="button"
              aria-label={
                marquerLesQuotidiens
                  ? "Masquer les repères des rappels quotidiens"
                  : "Afficher les repères des rappels quotidiens"
              }
              onClick={() => setMarquerLesQuotidiens((visible) => !visible)}
            >
              {marquerLesQuotidiens ? "Masquer les repères" : "Afficher les repères"}
            </button>
          </div>
        )}
      </>
    );
  } else if (vue === "semaine") {
    const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
    const parJour = indexerParJour(elementsEntre(jours[0], jours[6], sources, types));
    corps = (
      <>
        <div className="wgrid">
          <div className="hcol" aria-hidden="true">
            <span style={{ height: 46 }} />
            {HEURES.slice(0, -1).map((h) => (
              <span key={h}>{heureRonde(h)}</span>
            ))}
          </div>
          {jours.map((j) => {
            const dj = versDate(j);
            const items = parJour.get(j) ?? [];
            return (
              <div key={j} className={"wcol" + (j === aujourdhui ? " today" : "")}>
                <button
                  className="wh"
                  type="button"
                  aria-label={dateLongue(j) + ", " + decompte(items.length)}
                  aria-current={j === aujourdhui ? "date" : undefined}
                  aria-pressed={j === sel}
                  onClick={() => choisirJour(j)}
                >
                  <small>{JOURS_COURTS[dj.getDay()]}</small>
                  <b>{dj.getDate()}</b>
                </button>
                {HEURES.slice(0, -1).map((h) => (
                  <div className="wslot" key={h} />
                ))}
                {items.map((x) => {
                  const h = x.heure ? heureNum(x.heure) : H0;
                  const borne = Math.min(Math.max(h, H0), H1 - 1);
                  return (
                    <button
                      key={x.cle}
                      type="button"
                      className={"wev " + CLASSE_TYPE[x.type]}
                      style={{ top: 46 + (borne - H0) * 40 }}
                      onClick={() => ouvrirElement(x)}
                    >
                      <b>{x.heure ?? ""}</b> {x.titre}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div className="agenda-week-dates">
          {jours.map((j) => {
            const dj = versDate(j);
            const n = parJour.get(j)?.length ?? 0;
            return (
              <button
                key={j}
                type="button"
                onClick={() => choisirJour(j)}
                aria-pressed={j === sel}
                aria-current={j === aujourdhui ? "date" : undefined}
                aria-label={dateLongue(j) + ", " + decompte(n)}
              >
                <span>
                  {JOURS_COURTS[dj.getDay()]} <b>{dj.getDate()}</b>
                </span>
                <small aria-hidden="true">{n}</small>
              </button>
            );
          })}
        </div>
      </>
    );
  } else {
    const journee = duJourChoisi.filter((i) => !i.heure);
    const horaires = duJourChoisi.filter((i) => i.heure);
    const heureMaintenant = maintenant.getHours();
    // Les plages vides sont masquées pour la lecture, mais restent accessibles.
    // Les heures hors grille gardent leur libellé et restent dans la première ou dernière case.
    const creneaux = HEURES.map((h) => ({
      h,
      items: horaires.filter(
        (i) => Math.min(Math.max(Math.floor(heureNum(i.heure!)), H0), H1) === h,
      ),
    })).filter(({ items }) => toutesLesHeures || items.length > 0);
    corps = (
      <>
        <div className="agenda-hours">
          <strong>Horaires de la journée</strong>
          <button
            type="button"
            className="pill"
            aria-pressed={toutesLesHeures}
            onClick={() => setToutesLesHeures((valeur) => !valeur)}
          >
            Toutes les heures
          </button>
        </div>
        {journee.length > 0 && (
          <div className="allday">
            <span>Toute la journée</span>
            {journee.map((i) => (
              <button
                key={i.cle}
                type="button"
                className={"chipev " + CLASSE_TYPE[i.type]}
                onClick={() => ouvrirElement(i)}
              >
                {i.titre}
              </button>
            ))}
          </div>
        )}
        {creneaux.length === 0 ? (
          <p className="agenda-note">Aucun élément avec une heure précise.</p>
        ) : (
          <div className="day-line">
            {creneaux.map(({ h, items }) => (
              <div
                key={h}
                className={"slot" + (sel === aujourdhui && h === heureMaintenant ? " now" : "")}
              >
                <div className="h">{heureRonde(h)}</div>
                <div className="body">
                  {items.map((i) => (
                    <button
                      key={i.cle}
                      type="button"
                      className={"ev " + CLASSE_TYPE[i.type]}
                      onClick={() => ouvrirElement(i)}
                    >
                      <span className="bar" />
                      <span className="tx">
                        <b>{i.titre}</b>
                        <small>
                          {i.sous} · {i.heure}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="org-agenda">
      <div className="cal-top">
        <div className="cal-nav">
          <button
            className="navbtn"
            type="button"
            aria-label="Période précédente"
            onClick={() => changerPeriode(-1)}
          >
            <IcPrecedent />
          </button>
          <b aria-live="polite">{titre}</b>
          <button
            className="navbtn"
            type="button"
            aria-label="Période suivante"
            onClick={() => changerPeriode(1)}
          >
            <IcSuivant />
          </button>
        </div>
        <div className="agenda-nav-view">
          <button
            className="pill agenda-today"
            type="button"
            onClick={() => {
              setCurseur(aujourdhui);
              setJourAgenda(aujourdhui);
            }}
          >
            Aujourd'hui
          </button>
          <Segmente
            label="Vue du calendrier"
            valeur={vue}
            onChange={(v) => {
              setVue(v);
              if (v !== "mois") setCurseur(sel);
            }}
            options={[
              { valeur: "jour", libelle: "Jour" },
              { valeur: "semaine", libelle: "Semaine" },
              { valeur: "mois", libelle: "Mois" },
            ]}
          />
        </div>
      </div>

      <div className="agenda-filtres" role="group" aria-label="Types affichés">
        {FILTRES.map((f) => (
          <button
            key={f.cle}
            ref={f.cle === "rendez_vous" ? premierFiltre : undefined}
            className="pill"
            type="button"
            aria-pressed={types[f.cle]}
            onClick={() => setTypes((actifs) => ({ ...actifs, [f.cle]: !actifs[f.cle] }))}
          >
            <i
              className="agenda-filter-mark"
              style={{ background: f.couleur }}
              aria-hidden="true"
            />
            <span>{f.libelle}</span>
            <span className="agenda-filter-check" aria-hidden="true">
              {types[f.cle] && <IcCoche />}
            </span>
          </button>
        ))}
        {typesFiltres && (
          <button
            type="button"
            className="agenda-reset"
            onClick={() => {
              setTypes(TOUS_LES_TYPES);
              premierFiltre.current?.focus();
            }}
          >
            Afficher tous les types
          </button>
        )}
      </div>

      {erreurs.evenements && (
        <p className="erreur">Les événements n'ont pas pu être chargés : {erreurs.evenements}</p>
      )}

      <div className={"agenda-layout agenda-layout--" + vue}>
        <article className="card agenda-calendrier" aria-label="Calendrier">
          {corps}
        </article>
        <article className="card agenda-detail">
          <div className="agenda-detail-head">
            <span className="agenda-detail-icone" aria-hidden="true">
              <IcAgenda />
            </span>
            <div className="agenda-detail-date">
              <p>{sel === aujourdhui ? "Aujourd’hui" : "Jour sélectionné"}</p>
              <h2>{majuscule(dateLongue(sel))}</h2>
              <p aria-live="polite">{decompte(duJourChoisi.length)}</p>
            </div>
            {droits.creerEvenement && (
              <button
                className="btn sm ghost"
                type="button"
                onClick={() => ouvrir({ kind: "nouveau", quoi: "evenement", jour: sel })}
              >
                + Événement
              </button>
            )}
          </div>
          <div className="rows">
            {duJourChoisi.length === 0 ? (
              <EtatVide
                titre={typesFiltres ? "Aucun élément affiché" : "Rien de prévu"}
                detail={
                  typesFiltres
                    ? "Affichez d’autres types pour vérifier le reste de la journée."
                    : "Aucun rendez-vous, aucune échéance ce jour-là."
                }
              />
            ) : (
              duJourChoisi.map((i) => (
                <button key={i.cle} className="row" type="button" onClick={() => ouvrirElement(i)}>
                  <span className="pt" style={{ background: COULEUR_TYPE[i.type] }} />
                  <span className="rtxt">
                    <span className="title">{i.titre}</span>
                    <span className="meta">{i.sous}</span>
                  </span>
                  <span className={"when num" + (i.enRetard ? " crit" : "")}>
                    {i.heure ?? "Journée"}
                  </span>
                </button>
              ))
            )}
          </div>
        </article>
      </div>
    </div>
  );
};
