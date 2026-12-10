/**
 * PRÉPARER LES PAGES PRINCIPALES PENDANT QUE RIEN NE SE PASSE
 *
 * Chaque page (Stock, Ventes, Achats…) est un fichier téléchargé au
 * premier clic, suivi de son image d'en-tête. Sur une connexion lente,
 * ce premier clic attendait une à deux secondes. Une fois l'espace
 * ouvert, ces fichiers sont demandés un par un, quand le navigateur n'a
 * rien d'autre à faire : au clic, ils sont déjà là.
 *
 * Rien n'est préparé quand la personne a demandé d'économiser ses
 * données, ni sur une connexion 2G : la page arrivera au clic, comme avant.
 */

type Chargement = () => Promise<unknown>;

interface ConnexionReseau {
  saveData?: boolean;
  effectiveType?: string;
}

function connexionEconome(): boolean {
  const c = (navigator as Navigator & { connection?: ConnexionReseau }).connection;
  return Boolean(c?.saveData) || /(^|-)2g$/.test(c?.effectiveType ?? "");
}

/** Attend un moment calme ; un navigateur sans `requestIdleCallback` attend un peu. */
function auRepos(suite: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(suite, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(suite, 400);
  return () => window.clearTimeout(id);
}

/**
 * Lance les chargements l'un après l'autre, chacun à un moment calme.
 * Rend la fonction qui arrête ce qui n'est pas encore parti.
 */
export function prechargerAuRepos(chargements: Chargement[]): () => void {
  if (typeof window === "undefined" || connexionEconome()) return () => {};
  let arrete = false;
  let annulerAttente = () => {};
  const suivant = (i: number) => {
    if (arrete || i >= chargements.length) return;
    annulerAttente = auRepos(() => {
      // Un fichier qui n'arrive pas n'empêche pas les suivants : la page
      // concernée se chargera simplement au clic.
      chargements[i]()
        .catch(() => undefined)
        .then(() => suivant(i + 1));
    });
  };
  suivant(0);
  return () => {
    arrete = true;
    annulerAttente();
  };
}

/** Une image demandée d'avance : le navigateur la garde pour l'affichage. */
export function prechargerImage(url: string): Promise<void> {
  return new Promise((resolve) => {
    const connexion = (navigator as Navigator & { connection?: ConnexionReseau }).connection;
    if (connexionEconome() || connexion?.effectiveType === "3g") {
      resolve();
      return;
    }
    const img = new Image();
    img.fetchPriority = "low";
    img.decoding = "async";
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = url;
  });
}
