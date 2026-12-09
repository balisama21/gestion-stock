import { ReglageRappelsAppareil } from "../../../components/ReglageRappelsAppareil";
import React, { useState } from "react";
import { Smartphone } from "lucide-react";
import { libelleQuand, prochaineOccurrence } from "../../../lib/rappels";
import { useNotificationPrefs } from "../../../lib/notificationPrefs";
import { useOrg } from "../contexte";
import { heureMinute, jourLocal, majuscule, relatif } from "../lib/dates";
import { EtatVide, Interrupteur } from "../components/elements";
import {
  IcAgenda,
  IcAlerte,
  IcArgent,
  IcCarton,
  IcCloche,
  IcHorloge,
  IcPlus,
  IcSuivant,
  IcTache,
} from "../components/icones";
import "./RappelsTab.css";

/**
 * LES ALERTES AUTOMATIQUES — lecture seule
 *
 * Il n'existe en base aucune table de « règles d'alerte » : ces alertes
 * sont écrites dans le code de la cloche (`lib/activite.ts`), et seuls
 * les délais des rendez-vous se règlent (Paramètres → Rappels). La
 * maquette les montrait avec des interrupteurs ; ils les auraient fait
 * paraître réglables alors que rien ne serait enregistré. On les montre
 * donc comme ce qu'elles sont, des règles fixes du système, décrites
 * d'après leur vrai comportement, et seulement pour les modules que
 * cette personne voit.
 *
 * Exception honnête : l'alerte de stock bas peut être coupée dans les
 * Paramètres de CE navigateur (`notificationPrefs`, déjà existant). Son
 * état réel est affiché, pas modifié d'ici.
 */
interface Regle {
  cle: string;
  module: string;
  Ic: React.FC;
  titre: string;
  sous: string;
  actif?: boolean;
}

type FiltreRappel = "tous" | "actifs" | "desactives";

export const RappelsTab: React.FC = () => {
  const {
    rappelsPortee,
    maintenant,
    aujourdhui,
    moiId,
    nom,
    droits,
    actionsRappels,
    delaisRappel,
    ouvrir,
    erreurs,
    chargement,
  } = useOrg();
  const [prefs] = useNotificationPrefs();
  const [filtre, setFiltre] = useState<FiltreRappel>("tous");

  const nbActifs = rappelsPortee.filter((r) => r.actif).length;
  const rappelsAffiches = rappelsPortee.filter(
    (r) => filtre === "tous" || r.actif === (filtre === "actifs"),
  );
  const filtres: { cle: FiltreRappel; libelle: string; nombre: number }[] = [
    { cle: "tous", libelle: "Tous", nombre: rappelsPortee.length },
    { cle: "actifs", libelle: "Actifs", nombre: nbActifs },
    { cle: "desactives", libelle: "Désactivés", nombre: rappelsPortee.length - nbActifs },
  ];
  const chargementInitial = chargement.rappels && rappelsPortee.length === 0;

  const prochains = rappelsPortee
    .filter((r) => r.actif)
    .map((r) => ({ r, quand: prochaineOccurrence(r, maintenant) }))
    .filter((x): x is { r: (typeof rappelsPortee)[number]; quand: Date } => x.quand !== null)
    .sort((a, b) => a.quand.getTime() - b.quand.getTime())
    .slice(0, 6);

  const regles: Regle[] = (
    [
      {
        cle: "rdv",
        module: "agenda",
        Ic: IcAgenda,
        titre: "Un rendez-vous qui approche",
        sous: `La veille à ${delaisRappel.veilleHeure} h, ou ${delaisRappel.memeJourMinutes} minutes avant s'il tombe aujourd'hui`,
      },
      {
        cle: "confiee",
        module: "taches",
        Ic: IcTache,
        titre: "Une tâche qu'on vous confie",
        sous: "Dès qu'un membre vous assigne une tâche, jusqu'à ce que vous la commenciez",
      },
      {
        cle: "echeance-tache",
        module: "taches",
        Ic: IcTache,
        titre: "Une tâche à échéance ou en retard",
        sous: "Le jour de l'échéance, puis chaque jour de retard",
      },
      {
        cle: "stock",
        module: "produits",
        Ic: IcCarton,
        titre: "Un stock bas",
        sous: "Quand un produit passe sous son seuil d'alerte",
        actif: prefs.stockAlerts,
      },
      {
        cle: "creance",
        module: "ventes",
        Ic: IcArgent,
        titre: "Une créance client",
        sous: "Tant qu'une vente attend son règlement",
      },
      {
        cle: "achat",
        module: "achats",
        Ic: IcArgent,
        titre: "Une échéance d'achat",
        sous: "Quand un achat fournisseur dépasse sa date d'échéance",
      },
    ] as Regle[]
  ).filter((r) => droits.voitModule(r.module));

  return (
    <div className="org-rappels">
      <article className="org-rappels-panel" aria-labelledby="org-rappels-liste">
        <header className="org-rappels-entete">
          <div className="org-rappels-titre">
            <span className="org-rappels-icone" aria-hidden="true">
              <IcCloche />
            </span>
            <div>
              <h2 id="org-rappels-liste">Rappels enregistrés</h2>
              <p>Consultez ou mettez en pause vos rappels.</p>
            </div>
          </div>
          {droits.creerRappel && (
            <button
              className="btn org-rappels-nouveau"
              type="button"
              onClick={() => ouvrir({ kind: "nouveau", quoi: "rappel" })}
            >
              <IcPlus /> Nouveau rappel
            </button>
          )}
        </header>

        {erreurs.rappels ? (
          <p className="erreur">Les rappels n'ont pas pu être chargés : {erreurs.rappels}</p>
        ) : chargementInitial ? (
          <p className="none">Chargement des rappels…</p>
        ) : rappelsPortee.length === 0 ? (
          <EtatVide
            neutre
            titre="Aucun rappel"
            detail={
              droits.creerRappel
                ? "Créez un rappel pour ne pas oublier une action à faire."
                : "Les rappels de cette vue apparaîtront ici."
            }
          />
        ) : (
          <>
            <div className="org-rappels-filtres" role="group" aria-label="Filtrer les rappels">
              {filtres.map(({ cle, libelle, nombre }) => (
                <button
                  key={cle}
                  type="button"
                  aria-pressed={filtre === cle}
                  onClick={() => setFiltre(cle)}
                >
                  {libelle}{" "}
                  <span className="num" aria-hidden="true">
                    {nombre}
                  </span>
                </button>
              ))}
            </div>

            {rappelsAffiches.length === 0 ? (
              <p className="none" role="status">
                {filtre === "actifs"
                  ? "Aucun rappel actif dans la liste"
                  : "Aucun rappel désactivé"}
              </p>
            ) : (
              <ul className="org-rappels-lignes" role="list">
                {rappelsAffiches.map((r) => {
                  const suivant = r.actif ? prochaineOccurrence(r, maintenant) : null;
                  const pour =
                    r.destinataire_id !== moiId ? ` · pour ${nom(r.destinataire_id)}` : "";
                  return (
                    <li className="org-rappels-ligne" key={r.id}>
                      <button
                        className="org-rappels-ouvrir"
                        type="button"
                        onClick={() => ouvrir({ kind: "rappel", id: r.id })}
                      >
                        <span
                          className="org-rappels-icone org-rappels-icone-ligne"
                          aria-hidden="true"
                        >
                          <IcCloche />
                        </span>
                        <span className="org-rappels-libelle">
                          <b>{r.titre}</b>
                          <small>
                            {libelleQuand(r)}
                            {pour}
                          </small>
                          {r.actif && !suivant && <small>Plus de déclenchement à venir</small>}
                        </span>
                        <IcSuivant />
                      </button>
                      <span className="org-rappels-etat">
                        <Interrupteur
                          actif={r.actif}
                          label={`Activer ${r.titre}`}
                          disabled={actionsRappels.occupe !== null}
                          onChange={() => actionsRappels.basculer(r.id, !r.actif)}
                        />
                        <small aria-hidden="true">{r.actif ? "Actif" : "Désactivé"}</small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </article>

      <div className="org-rappels-a-cote">
        <article
          className="org-rappels-panel org-rappels-prochains"
          aria-labelledby="org-rappels-prochains"
        >
          <header className="org-rappels-titre">
            <span className="org-rappels-icone" aria-hidden="true">
              <IcHorloge />
            </span>
            <div>
              <h2 id="org-rappels-prochains">Prochains déclenchements</h2>
              <p>Les rappels à venir, du plus proche au plus éloigné.</p>
            </div>
          </header>
          {erreurs.rappels ? (
            <p className="none">Horaires indisponibles pour le moment.</p>
          ) : chargementInitial ? (
            <p className="none">Chargement des horaires…</p>
          ) : prochains.length === 0 ? (
            <p className="none">
              {nbActifs > 0 ? "Aucun déclenchement à venir" : "Aucun rappel actif"}
            </p>
          ) : (
            <ol className="org-rappels-lignes" role="list">
              {prochains.map(({ r, quand }) => (
                <li key={r.id}>
                  <button
                    className="org-rappels-horaire"
                    type="button"
                    onClick={() => ouvrir({ kind: "rappel", id: r.id })}
                  >
                    <span className="org-rappels-libelle">
                      <b>{r.titre}</b>
                      {r.destinataire_id !== moiId && <small>Pour {nom(r.destinataire_id)}</small>}
                    </span>
                    <time className="num" dateTime={quand.toISOString()}>
                      <small>{majuscule(relatif(jourLocal(quand), aujourdhui))}</small>
                      <b>{heureMinute(quand)}</b>
                    </time>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </article>

        <div className="org-rappels-appareil">
          <span className="org-rappels-icone" aria-hidden="true">
            <Smartphone />
          </span>
          <ReglageRappelsAppareil />
        </div>
      </div>

      {regles.length > 0 && (
        <article className="org-rappels-automatiques" aria-labelledby="org-rappels-regles">
          <header className="org-rappels-entete">
            <div className="org-rappels-titre">
              <span className="org-rappels-icone" aria-hidden="true">
                <IcAlerte />
              </span>
              <div>
                <h2 id="org-rappels-regles">Alertes automatiques</h2>
                <p>Ce que la boutique vous signale dans la cloche.</p>
              </div>
            </div>
            <button className="link" type="button" onClick={() => ouvrir({ kind: "params" })}>
              Paramètres → Rappels
            </button>
          </header>
          <ul className="org-rappels-regles" role="list">
            {regles.map(({ cle, Ic, titre, sous, actif }) => (
              <li className="org-rappels-regle" key={cle}>
                <span className="org-rappels-icone org-rappels-icone-ligne" aria-hidden="true">
                  <Ic />
                </span>
                <div className="org-rappels-libelle">
                  <b>{titre}</b>
                  <small>{sous}</small>
                  {actif === false ? (
                    <span className="tag grey">Coupée sur cet appareil</span>
                  ) : (
                    <span className="tag ok">Toujours active</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </article>
      )}
    </div>
  );
};
