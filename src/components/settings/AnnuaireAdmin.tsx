import { useContext } from "react";
import { SettingsPageTitle } from "./primitives";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, Eye, LockKeyhole, Search, Store } from "lucide-react";
import "./annuaire.css";

export type Statut = "actif" | "essai" | "expire" | "verrouille";
export type Filtre = "tous" | Statut | "sans";
export type Compte = { id: string; nom: string | null; inscrit_le: string; nb_boutiques: number; statuts: Statut[] };
type IdentiteCompte = Omit<Compte, "statuts">;
export type CompteConnecte = IdentiteCompte & {
  email: string;
  boutiques_connues: { nom: string; possede: boolean }[];
};
type CompteSelectionne = IdentiteCompte & Partial<Pick<CompteConnecte, "email" | "boutiques_connues">>;
type Boutique = { id: string; nom: string; statut: Statut };
type Activite = { id: number; date: string; action: "creation" | "modification" | "suppression"; entite: string; boutique: string };
export type Fiche = { id: string; nom: string | null; inscrit_le: string; boutiques: Boutique[]; activites: Activite[] };
export type Session = { ip: string | null; date: string };
export type PageComptes = { lignes: Compte[]; suite: boolean };
export type PageConnectes = { lignes: CompteConnecte[]; suite: boolean };
export type SourceAnnuaire = {
  liste: (q: string, filtre: Filtre, page: number, signal: AbortSignal) => Promise<PageComptes>;
  connectes: (q: string, page: number, signal: AbortSignal) => Promise<PageConnectes>;
  fiche: (id: string, signal: AbortSignal) => Promise<Fiche | null>;
  ip: (id: string, signal: AbortSignal) => Promise<Session | null>;
};

const STATUTS: Record<Statut, string> = {
  actif: "Actif", essai: "En essai", expire: "Expiré", verrouille: "Verrouillé",
};
const FILTRES: { id: Filtre; texte: string }[] = [
  { id: "tous", texte: "Tous" },
  { id: "actif", texte: "Actifs" },
  { id: "essai", texte: "En essai" },
  { id: "expire", texte: "Expirés" },
  { id: "verrouille", texte: "Verrouillés" },
  { id: "sans", texte: "Sans boutique" },
];
const ACTIONS: Record<Activite["action"], string> = { creation: "Création", modification: "Modification", suppression: "Suppression" };
const ENTITES: Record<string, string> = {
  sales: "Vente", purchases: "Achat", expenses: "Dépense", capital_apports: "Apport",
  quotes: "Devis", deliveries: "Livraison", clients: "Fiche client", orders: "Commande",
  payments: "Paiement", products: "Produit",
};
const HORLOGE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Indian/Antananarivo", dateStyle: "medium", timeStyle: "short",
});
const HORLOGE_JOUR = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Indian/Antananarivo", dateStyle: "medium",
});
const formatDate = (valeur: string, heure = true) => {
  const date = new Date(valeur);
  return Number.isNaN(date.getTime()) ? "Date indisponible" : (heure ? HORLOGE : HORLOGE_JOUR).format(date);
};
const nomCompte = (v: string | null) => v?.trim() || "Nom non renseigné";
const nbBoutiques = (n: number) => `${n} boutique${n > 1 ? "s" : ""}`;

type Chargement<T> = { type: "chargement" } | { type: "erreur" } | { type: "ok"; contenu: T };

function FicheCompte({ compte, source, onRetour }: { compte: CompteSelectionne; source: SourceAnnuaire; onRetour: () => void }) {
  const [detail, chargerDetail] = useState<Chargement<Fiche | null>>({ type: "chargement" });
  const [session, definirSession] = useState<Chargement<Session | null>>();
  const [demandeIp, definirDemandeIp] = useState(false);
  const titre = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    titre.current?.focus();
    const controle = new AbortController();
    void source.fiche(compte.id, controle.signal).then(
      (contenu) => { if (!controle.signal.aborted) chargerDetail({ type: "ok", contenu }); },
      () => { if (!controle.signal.aborted) chargerDetail({ type: "erreur" }); },
    );
    return () => controle.abort();
  }, [compte.id, source]);

  useEffect(() => {
    if (!demandeIp) return;
    const controle = new AbortController();
    void source.ip(compte.id, controle.signal).then(
      (contenu) => { if (!controle.signal.aborted) definirSession({ type: "ok", contenu }); },
      () => { if (!controle.signal.aborted) definirSession({ type: "erreur" }); },
    );
    return () => controle.abort();
  }, [compte.id, demandeIp, source]);

  const ouvrirIp = () => {
    definirSession({ type: "chargement" });
    definirDemandeIp(true);
  };
  const fermerIp = () => {
    definirDemandeIp(false);
    definirSession(undefined);
  };

  return (
    <article className="ann-card" aria-label="Fiche du compte">
      <button className="ann-btn ann-back" type="button" onClick={onRetour}><ArrowLeft size={16} aria-hidden /> Retour aux comptes</button>
      <div className="ann-profile">
        <div className="ann-avatar" aria-hidden>{nomCompte(compte.nom).slice(0, 1)}</div>
        <div><h3 ref={titre} tabIndex={-1}>{nomCompte(compte.nom)}</h3>
          {compte.email && <p className="ann-email">{compte.email}</p>}
          <p>Compte créé le {formatDate(compte.inscrit_le, false)}</p></div>
        <span className="ann-count">{nbBoutiques(compte.nb_boutiques)}</span>
      </div>
      {detail.type === "chargement" && <p role="status">Chargement de la fiche…</p>}
      {detail.type === "erreur" && <p role="alert">Impossible de charger la fiche.</p>}
      {detail.type === "ok" && !detail.contenu && <p>Ce compte n’est plus disponible.</p>}
      {detail.type === "ok" && detail.contenu && (
        <>
          <section className="ann-block" aria-label="Boutiques possédées">
            <h4>Boutiques possédées</h4>
            {detail.contenu.boutiques.length === 0 ? <p>Aucune boutique possédée dans Tantana.</p> :
              <ul>{detail.contenu.boutiques.map((b) => <li key={b.id} className="ann-line">
                <span><Store size={16} aria-hidden />{b.nom}</span>
                <span className={`ann-status ann-status--${b.statut}`}>{STATUTS[b.statut]}</span>
              </li>)}</ul>}
            {compte.boutiques_connues?.some((b) => !b.possede) && <p>Accès d’équipe :{" "}
              {compte.boutiques_connues.filter((b) => !b.possede).map((b) => b.nom).join(" · ")}</p>}
          </section>
          <section className="ann-block" aria-label="Dernières activités">
            <h4>Dernières activités</h4>
            <p>Jusqu’à 10 actions enregistrées dans les 30 derniers jours. Les simples consultations ne sont pas suivies.</p>
            {detail.contenu.activites.length === 0 ? <p>Aucune action enregistrée sur cette période.</p> :
              <ul>{detail.contenu.activites.map((a) => <li key={a.id} className="ann-line ann-event">
                <span><strong>{ACTIONS[a.action]} · {ENTITES[a.entite] ?? "Action dans Tantana"}</strong>
                  <small>{a.boutique}</small></span><time dateTime={a.date}>{formatDate(a.date)}</time>
              </li>)}</ul>}
          </section>
          <section className="ann-block" aria-label="Informations de connexion">
            <h4>Dernière session connue</h4>
            <p>Adresse réseau, pas une localisation. Affichée si une session récente existe et que le compte relève uniquement de Tantana.</p>
            <button type="button" className="ann-btn" onClick={demandeIp ? fermerIp : ouvrirIp} aria-expanded={demandeIp}>
              <Eye size={16} aria-hidden /> {demandeIp ? "Masquer l’adresse IP" : "Afficher l’adresse IP"}
            </button>
            {session?.type === "chargement" && <p role="status">Lecture de la dernière session…</p>}
            {session?.type === "erreur" && <p role="alert">Impossible de lire la dernière session.</p>}
            {session?.type === "ok" && <p role="status" className="ann-session">
              <strong>{session.contenu?.ip ?? "Adresse IP indisponible"}</strong>
              {session.contenu?.date && <time dateTime={session.contenu.date}>{formatDate(session.contenu.date)}</time>}
            </p>}
          </section>
        </>
      )}
    </article>
  );
}

function SelecteurConnectes({ source, ouvrir }: { source: SourceAnnuaire; ouvrir: (compte: CompteConnecte) => void }) {
  const [saisie, definirSaisie] = useState("");
  const [requete, definirRequete] = useState({ recherche: "", page: 0 });
  const [liste, definirListe] = useState<Chargement<PageConnectes>>({ type: "chargement" });
  const rechercheEnAttente = saisie.trim() !== requete.recherche;

  useEffect(() => {
    const controle = new AbortController();
    void source.connectes(requete.recherche, requete.page, controle.signal).then(
      (contenu) => { if (!controle.signal.aborted) definirListe({ type: "ok", contenu }); },
      () => { if (!controle.signal.aborted) definirListe({ type: "erreur" }); },
    );
    return () => controle.abort();
  }, [source, requete]);

  useEffect(() => {
    if (!rechercheEnAttente) return;
    const delai = window.setTimeout(() => {
      definirListe({ type: "chargement" });
      definirRequete({ recherche: saisie.trim(), page: 0 });
    }, 240);
    return () => window.clearTimeout(delai);
  }, [saisie, rechercheEnAttente]);

  function charger(page: number, recherche = requete.recherche) {
    definirListe({ type: "chargement" });
    definirRequete({ recherche, page });
  }

  const page = requete.page;
  return <section className="ann-selector" aria-label="Comptes déjà connectés">
    <form className="ann-picker-search" onSubmit={(e) => {
      e.preventDefault();
      if (rechercheEnAttente) charger(0, saisie.trim());
    }}>
      <label htmlFor="ann-selecteur-q">Comptes déjà connectés</label>
      <div className="ann-picker-input">
        <Search size={17} aria-hidden />
        <input id="ann-selecteur-q" type="search" value={saisie} maxLength={180}
          aria-label="Rechercher par e-mail, nom ou boutique" placeholder="E-mail, nom ou boutique…"
          onChange={(e) => definirSaisie(e.target.value)} />
      </div>
    </form>
    {(rechercheEnAttente || liste.type === "chargement") && <p role="status">Recherche des comptes…</p>}
    {!rechercheEnAttente && liste.type === "erreur" && <div role="alert" className="ann-picker-error">
      <p>Impossible de charger les comptes.</p>
      <button type="button" className="ann-btn" onClick={() => charger(page)}>Réessayer</button>
    </div>}
    {!rechercheEnAttente && liste.type === "ok" && <>
      {liste.contenu.lignes.length ? <ul className="ann-picker-list" aria-label="E-mails et boutiques">
        {liste.contenu.lignes.map((ligne) => <li key={ligne.id}>
          <button type="button" className="ann-picker-option" onClick={() => ouvrir(ligne)}>
            <span className="ann-picker-copy">
              <strong className="ann-email">{ligne.email}</strong>
              <small>{ligne.boutiques_connues.length
                ? ligne.boutiques_connues.map((b) => b.possede ? b.nom : b.nom + " (équipe)").join(" · ")
                : "Sans boutique"}</small>
            </span>
            <ChevronRight size={16} aria-hidden />
          </button>
        </li>)}
      </ul> : <p role="status">Aucun compte trouvé.</p>}
      {(page > 0 || liste.contenu.suite) && <nav className="ann-pages ann-pages--selector" aria-label="Pages du sélecteur">
        <button className="ann-btn" type="button" disabled={page === 0} onClick={() => charger(page - 1)}>Précédent</button>
        <span>Page {page + 1}</span>
        <button className="ann-btn" type="button" disabled={!liste.contenu.suite} onClick={() => charger(page + 1)}>Suivant</button>
      </nav>}
    </>}
  </section>;
}

export function AnnuaireAdmin({ source, exemple = false }: { source: SourceAnnuaire; exemple?: boolean }) {
  const [saisie, definirSaisie] = useState("");
  const [recherche, definirRecherche] = useState("");
  const [filtre, definirFiltre] = useState<Filtre>("tous");
  const [page, definirPage] = useState(0);
  const [version, relancer] = useState(0);
  const [compte, definirCompte] = useState<CompteSelectionne>();
  const [selecteurVisible, definirSelecteurVisible] = useState(false);
  const [liste, definirListe] = useState<Chargement<PageComptes>>({ type: "chargement" });
  const titre = useRef<HTMLElement>(null);
  const boutonSelecteur = useRef<HTMLButtonElement>(null);
  const panneauSelecteur = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controle = new AbortController();
    void source.liste(recherche, filtre, page, controle.signal).then(
      (contenu) => { if (!controle.signal.aborted) definirListe({ type: "ok", contenu }); },
      () => { if (!controle.signal.aborted) definirListe({ type: "erreur" }); },
    );
    return () => controle.abort();
  }, [recherche, filtre, page, version, source]);

  useEffect(() => {
    if (!selecteurVisible) return;
    function fermerDehors(e: PointerEvent) {
      if (!(e.target instanceof Node) || boutonSelecteur.current?.contains(e.target)
        || panneauSelecteur.current?.contains(e.target)) return;
      definirSelecteurVisible(false);
    }
    document.addEventListener("pointerdown", fermerDehors);
    return () => document.removeEventListener("pointerdown", fermerDehors);
  }, [selecteurVisible]);

  const embedded = useContext(SettingsPageTitle) !== null;
  function revenir() {
    definirCompte(undefined);
    requestAnimationFrame(() => titre.current?.focus());
  }

  return (
    <section ref={titre} tabIndex={-1} className="annuaire" aria-label={embedded ? "Administration privée" : undefined} aria-labelledby={embedded ? undefined : "titre-annuaire-admin"}>
      <header className={embedded ? "ann-header ann-header-embedded" : "ann-header"}>
        <p className="ann-eyebrow"><LockKeyhole size={15} aria-hidden /> Administration privée · Lecture seule</p>
        {!embedded && <h2 id="titre-annuaire-admin">Comptes et boutiques</h2>}
        {!embedded && <p>Retrouve un compte, ses boutiques et les dernières actions enregistrées dans Tantana.</p>}
        {exemple && <p className="ann-demo">Aperçu privé · Données et adresses IP fictives</p>}
      </header>
      {compte ? <FicheCompte key={compte.id} compte={compte} source={source} onRetour={revenir} /> : (
        <div className="ann-card">
          <form className="ann-search" onSubmit={(e) => {
            e.preventDefault();
            definirListe({ type: "chargement" });
            definirPage(0);
            definirRecherche(saisie.trim());
            relancer((n) => n + 1);
          }}>
            <label htmlFor="ann-recherche">Rechercher un nom de compte ou de boutique</label>
            <div className="ann-inputs">
              <input id="ann-recherche" type="search" value={saisie} maxLength={120}
                placeholder="Ex. Aina ou Optique Mika" onChange={(e) => definirSaisie(e.target.value)} />
              <button type="submit" className="ann-btn ann-primary"><Search size={16} aria-hidden /> Rechercher</button>
            </div>
          </form>
          <div className="ann-refine" onKeyDown={(e) => {
            if (e.key !== "Escape" || !selecteurVisible) return;
            e.preventDefault();
            definirSelecteurVisible(false);
            boutonSelecteur.current?.focus();
          }}>
            <label htmlFor="ann-filtre">Statut de la boutique</label>
            <div className="ann-filter-row">
              <select id="ann-filtre" value={filtre} onChange={(e) => {
                definirListe({ type: "chargement" });
                definirPage(0);
                definirFiltre(e.target.value as Filtre);
              }}>{FILTRES.map((f) => <option key={f.id} value={f.id}>{f.texte}</option>)}</select>
              <button ref={boutonSelecteur} className="ann-btn ann-picker-trigger" type="button"
                aria-expanded={selecteurVisible} aria-controls="ann-selecteur"
                onClick={() => definirSelecteurVisible((visible) => !visible)}>
                E-mails et boutiques <ChevronDown size={16} aria-hidden />
              </button>
            </div>
            <div id="ann-selecteur" ref={panneauSelecteur} hidden={!selecteurVisible}>
              {selecteurVisible && <SelecteurConnectes source={source} ouvrir={(choix) => {
                definirSelecteurVisible(false);
                definirCompte(choix);
              }} />}
            </div>
            <p>Un compte peut posséder plusieurs boutiques avec des statuts différents.</p>
          </div>

          {liste.type === "chargement" && <p role="status" className="ann-result">Chargement des comptes…</p>}
          {liste.type === "erreur" && <div role="alert" className="ann-result">Impossible de charger les comptes.{" "}
            <button className="ann-btn" type="button" onClick={() => {
              definirListe({ type: "chargement" }); relancer((n) => n + 1);
            }}>Réessayer</button></div>}
          {liste.type === "ok" && (
            <>
              {liste.contenu.lignes.length === 0 ? <p className="ann-result" role="status">Aucun compte ne correspond.</p> :
                <ul className="ann-list" aria-label="Résultats">{liste.contenu.lignes.map((ligne) => (
                  <li key={ligne.id}>
                    <button className="ann-account" type="button" onClick={() => definirCompte(ligne)}
                      aria-label={`Ouvrir la fiche de ${nomCompte(ligne.nom)}`}>
                      <span className="ann-avatar" aria-hidden>{nomCompte(ligne.nom).slice(0, 1)}</span>
                      <span className="ann-account-detail"><strong>{nomCompte(ligne.nom)}</strong>
                        <small>{ligne.statuts.map((s) => STATUTS[s]).filter(Boolean).join(" · ") || "Sans boutique possédée"}</small></span>
                      <span className="ann-count">{nbBoutiques(ligne.nb_boutiques)}</span>
                      <ChevronRight size={17} aria-hidden />
                    </button>
                  </li>
                ))}</ul>}
              {(page > 0 || liste.contenu.suite) && <nav className="ann-pages" aria-label="Pages des comptes">
                <button className="ann-btn" type="button" disabled={page === 0} onClick={() => {
                  definirListe({ type: "chargement" }); definirPage((n) => n - 1);
                }}>Précédent</button><span>Page {page + 1}</span>
                <button className="ann-btn" type="button" disabled={!liste.contenu.suite} onClick={() => {
                  definirListe({ type: "chargement" }); definirPage((n) => n + 1);
                }}>Suivant</button></nav>}
            </>
          )}
        </div>
      )}
    </section>
  );
}
