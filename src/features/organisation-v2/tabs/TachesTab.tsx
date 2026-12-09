import React, { useMemo, useRef, useState } from "react";
import type { Tache } from "../../../lib/taches";
import { estEnRetard, estPourAujourdhui } from "../../../lib/taches";
import { useOrg } from "../contexte";
import { ecartJours, relatif } from "../lib/dates";
import { termineeCetteSemaine } from "../lib/stats";
import { Avatar, EtatVide, Segmente } from "../components/elements";
import { IcAgenda, IcAlerte, IcCoche, IcFermer, IcRecherche, IcTache } from "../components/icones";
import { TacheLigne } from "../components/TacheLigne";
import "./TachesTab.css";

type Filtre = "ouvertes" | "aujourdhui" | "retard" | "terminees" | "tout";
type Affichage = "liste" | "colonnes";

const normaliserRecherche = (texte: string) =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export const TachesTab: React.FC = () => {
  const {
    tachesPortee,
    aujourdhui,
    chargement,
    erreurs,
    droits,
    ouvrir,
    nom,
    moiId,
    cibleTaches,
    setCibleTaches,
  } = useOrg();
  const [filtre, setFiltre] = useState<Filtre>("ouvertes");
  const [affichage, setAffichage] = useState<Affichage>("liste");
  const [recherche, setRecherche] = useState("");
  const titreListe = useRef<HTMLHeadingElement>(null);

  const personne = cibleTaches?.type === "personne" ? cibleTaches : null;
  const libellePersonne = personne
    ? personne.id === null
      ? "Sans attribution"
      : personne.id === moiId
        ? "Vos tâches attribuées"
        : `Attribuées à ${nom(personne.id)}`
    : null;
  const registre = useMemo(
    () => (personne ? tachesPortee.filter((t) => t.assignee_id === personne.id) : tachesPortee),
    [tachesPortee, personne],
  );
  const filtreActif = cibleTaches?.type === "retards" ? "retard" : filtre;
  const choisirFiltre = (f: Filtre) => {
    if (cibleTaches?.type === "retards") setCibleTaches(null);
    setFiltre(f);
  };

  const ouvertes = registre.filter((t) => t.statut !== "termine");
  const enRetard = ouvertes.filter((t) => estEnRetard(t, aujourdhui));
  const duJour = ouvertes.filter((t) => estPourAujourdhui(t, aujourdhui));
  const faitesSemaine = registre.filter((t) => termineeCetteSemaine(t, aujourdhui));

  const liste = useMemo(() => {
    let l = registre;
    if (filtreActif === "ouvertes") l = l.filter((t) => t.statut !== "termine");
    else if (filtreActif === "aujourdhui") l = l.filter((t) => estPourAujourdhui(t, aujourdhui));
    else if (filtreActif === "retard") l = l.filter((t) => estEnRetard(t, aujourdhui));
    else if (filtreActif === "terminees") l = l.filter((t) => t.statut === "termine");
    const q = normaliserRecherche(recherche);
    if (q) {
      const mots = q.split(/\s+/);
      l = l.filter((t) => {
        const texte = normaliserRecherche(`${t.titre} ${t.numero ?? ""} ${nom(t.assignee_id)}`);
        return mots.every((mot) => texte.includes(mot));
      });
    }
    return l;
  }, [registre, filtreActif, recherche, aujourdhui, nom]);

  // Les groupes de la maquette, dans son ordre ; un groupe vide disparaît.
  const groupes: [string, Tache[], boolean][] = (
    [
      ["En retard", liste.filter((t) => estEnRetard(t, aujourdhui)), true],
      ["Aujourd'hui", liste.filter((t) => estPourAujourdhui(t, aujourdhui)), false],
      [
        "Cette semaine",
        liste.filter(
          (t) =>
            t.statut !== "termine" &&
            !!t.echeance &&
            t.echeance > aujourdhui &&
            ecartJours(aujourdhui, t.echeance) <= 7,
        ),
        false,
      ],
      [
        "Plus tard",
        liste.filter(
          (t) => t.statut !== "termine" && !!t.echeance && ecartJours(aujourdhui, t.echeance) > 7,
        ),
        false,
      ],
      ["Sans échéance", liste.filter((t) => t.statut !== "termine" && !t.echeance), false],
      ["Terminées", liste.filter((t) => t.statut === "termine"), false],
    ] as [string, Tache[], boolean][]
  ).filter(([, rows]) => rows.length > 0);

  const colonnes: [string, string][] = [
    ["À faire", "a_faire"],
    ["En cours", "en_cours"],
    ["Terminées", "termine"],
  ];

  if (erreurs.taches) {
    return <p className="erreur">Les tâches n'ont pas pu être chargées : {erreurs.taches}</p>;
  }

  const premierChargement = chargement.taches && tachesPortee.length === 0;

  return (
    <div className="org-tasks">
      <div className="org-tasks-summary" role="group" aria-label="Résumé des tâches">
        <div className="org-task-metric">
          <span className="org-task-metric-icon" aria-hidden="true">
            <IcTache />
          </span>
          <b>{premierChargement ? "—" : ouvertes.length}</b>
          <small>tâches ouvertes</small>
        </div>
        <div className="org-task-metric org-task-metric--today">
          <span className="org-task-metric-icon" aria-hidden="true">
            <IcAgenda />
          </span>
          <b>{premierChargement ? "—" : duJour.length}</b>
          <small>à boucler aujourd'hui</small>
        </div>
        <div className={`org-task-metric${enRetard.length ? " org-task-metric--late" : ""}`}>
          <span className="org-task-metric-icon" aria-hidden="true">
            <IcAlerte />
          </span>
          <b>{premierChargement ? "—" : enRetard.length}</b>
          <small>échéance dépassée</small>
        </div>
        <div className="org-task-metric org-task-metric--done">
          <span className="org-task-metric-icon" aria-hidden="true">
            <IcCoche />
          </span>
          <b>{premierChargement ? "—" : faitesSemaine.length}</b>
          <small>terminée{faitesSemaine.length > 1 ? "s" : ""} cette semaine</small>
        </div>
      </div>

      <div className="org-tasks-head">
        <h2 ref={titreListe} tabIndex={-1}>
          Suivi des tâches
        </h2>
        {!premierChargement && tachesPortee.length > 0 && (
          <span className="org-tasks-count" role="status">
            {liste.length} {liste.length <= 1 ? "tâche affichée" : "tâches affichées"}
          </span>
        )}
      </div>

      <div className="toolbar org-tasks-finder">
        <label className="search">
          <IcRecherche />
          <input
            type="search"
            placeholder="Titre, référence ou personne"
            aria-label="Chercher une tâche"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
        </label>
        <Segmente
          label="Filtrer les tâches"
          valeur={filtreActif}
          onChange={choisirFiltre}
          options={[
            { valeur: "ouvertes", libelle: "À faire" },
            { valeur: "aujourdhui", libelle: "Aujourd’hui" },
            { valeur: "retard", libelle: "En retard" },
            { valeur: "terminees", libelle: "Terminées" },
            { valeur: "tout", libelle: "Tout" },
          ]}
        />
        <Segmente
          label="Affichage"
          valeur={affichage}
          onChange={setAffichage}
          options={[
            { valeur: "liste", libelle: "Liste" },
            { valeur: "colonnes", libelle: "Colonnes" },
          ]}
        />
      </div>

      {libellePersonne && (
        <div className="org-tasks-focus">
          <span>{libellePersonne}</span>
          <button
            type="button"
            className="org-tasks-focus-clear"
            aria-label={`Retirer le filtre : ${libellePersonne}`}
            onClick={() => {
              setCibleTaches(null);
              titreListe.current?.focus();
            }}
          >
            <IcFermer />
          </button>
        </div>
      )}

      {premierChargement ? (
        <p className="none" role="status">
          Chargement des tâches…
        </p>
      ) : tachesPortee.length === 0 ? (
        <div className="org-tasks-empty">
          <EtatVide
            neutre
            titre="Aucune tâche pour l'instant"
            detail="Les tâches de cette vue apparaîtront ici."
          />
          {droits.creerTache && (
            <button
              className="btn sm ghost"
              type="button"
              onClick={() => ouvrir({ kind: "nouveau", quoi: "tache" })}
            >
              + Nouvelle tâche
            </button>
          )}
        </div>
      ) : liste.length === 0 ? (
        <div className="org-tasks-empty">
          <EtatVide
            neutre
            titre="Aucune tâche pour ce filtre"
            detail="Élargissez votre recherche ou affichez toutes les tâches."
          />
          <button
            className="btn sm ghost"
            type="button"
            onClick={() => {
              setRecherche("");
              setFiltre("tout");
              setCibleTaches(null);
              titreListe.current?.focus();
            }}
          >
            Voir toutes les tâches
          </button>
        </div>
      ) : affichage === "liste" ? (
        <div className="org-tasks-list">
          {groupes.map(([libelle, rows, crit]) => (
            <section className="rows org-tasks-group" key={libelle} aria-label={libelle}>
              <h3 className={`group-h${crit ? " crit" : ""}`}>
                <span>{libelle}</span>
                <span className="num">{rows.length}</span>
              </h3>
              {rows.map((t) => (
                <TacheLigne key={t.id} t={t} />
              ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="board">
          {colonnes.map(([libelle, statut]) => {
            const rows = liste.filter((t) => t.statut === statut);
            return (
              <div className="col" key={statut}>
                <h3>
                  <span>{libelle}</span>
                  <span className="num">{rows.length}</span>
                </h3>
                {rows.length === 0 ? (
                  <p className="none">—</p>
                ) : (
                  rows.map((t) => {
                    const retard = estEnRetard(t, aujourdhui);
                    const qui = nom(t.assignee_id);
                    return (
                      <button
                        key={t.id}
                        className="mini-card"
                        type="button"
                        onClick={() => ouvrir({ kind: "tache", id: t.id })}
                      >
                        <b>{t.titre}</b>
                        <span className="meta">
                          {t.numero && <span className="num">{t.numero}</span>}
                          <span className="who">
                            <Avatar id={t.assignee_id} nom={qui} moiId={moiId} taille="xs" />
                            {qui}
                          </span>
                          {t.echeance && (
                            <span className={`tag ${retard ? "crit" : "grey"}`}>
                              {retard ? "en retard" : relatif(t.echeance, aujourdhui)}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
