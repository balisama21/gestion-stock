// BANC D'ESSAI — migration 20261206120000_gratuite_de_lancement
//
// Rejoue la migration et son retour arrière dans un Postgres embarqué
// (PGlite), sur une réplique minimale de `stores`, sans jamais toucher à
// la base de production. Scénarios : gratuité jusqu'à nouvel ordre, fin
// annoncée, mois de grâce après la fin, retour aux règles habituelles,
// verrou manuel, boutiques de marque, droits de etat_gratuite(), garde-fous
// de la table, retour arrière.
//
// Lancer depuis la racine du projet :
//   node supabase/essais/gratuite_de_lancement.mjs . \
//     supabase/migrations/20261206120000_gratuite_de_lancement.sql \
//     supabase/retours-arriere/20261206120000_gratuite_de_lancement.sql
//
// Résultat au 6 décembre 2026 : 14 contrôles, tous verts.

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const [, , dossierPg, fichierMigration, fichierRetour] = process.argv;
const { PGlite } = await import(
  pathToFileURL(path.join(dossierPg, "node_modules/@electric-sql/pglite/dist/index.js")).href
);

const migration = readFileSync(fichierMigration, "utf8");
const retour = readFileSync(fichierRetour, "utf8");

// La fonction d'origine = le début du retour arrière, sans les DROP.
const fonctionOrigine = retour.split("DROP FUNCTION")[0];

const SCHEMA = `
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE TABLE public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  marque_id uuid,
  activation_status text NOT NULL,
  trial_ends_at timestamptz,
  abonnement_jusqu_au timestamptz
);
INSERT INTO public.stores (nom, marque_id, activation_status, trial_ends_at, abonnement_jusqu_au) VALUES
  ('essai-expire',  NULL, 'trial',  now() - interval '40 days', NULL),
  ('essai-en-cours', NULL, 'trial', now() + interval '10 days', NULL),
  ('mois-echu',     NULL, 'active', now() - interval '60 days', now() - interval '5 days'),
  ('mois-valide',   NULL, 'active', now() - interval '60 days', now() + interval '20 days'),
  ('a-vie',         NULL, 'active', now() - interval '60 days', NULL),
  ('verrou-manuel', NULL, 'locked', now() + interval '10 days', NULL),
  ('marque',        gen_random_uuid(), 'trial', now() - interval '90 days', NULL);
`;

const db = new PGlite();
await db.exec(SCHEMA);
await db.exec(fonctionOrigine);

let ok = 0;
let ko = 0;
function verifier(nom, obtenu, attendu) {
  const bon = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (bon) ok++;
  else ko++;
  console.log(`${bon ? "✔" : "✘"} ${nom}${bon ? "" : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
}

async function verrous() {
  const { rows } = await db.query(
    "SELECT nom, public.store_is_locked(id) AS v FROM public.stores ORDER BY nom",
  );
  return Object.fromEntries(rows.map((r) => [r.nom, r.v]));
}

const AVANT = {
  "a-vie": false,
  "essai-en-cours": false,
  "essai-expire": true,
  marque: false,
  "mois-echu": true,
  "mois-valide": false,
  "verrou-manuel": true,
};
const TOUT_OUVERT = { ...AVANT, "essai-expire": false, "mois-echu": false };

verifier("avant la migration : les règles habituelles", await verrous(), AVANT);

await db.exec(migration);
verifier("gratuité jusqu'à nouvel ordre : tout est ouvert sauf le verrou manuel", await verrous(), TOUT_OUVERT);

const regler = (debut, fin) =>
  db.exec(`UPDATE public.reglages_plateforme SET gratuite_debut = ${debut}, gratuite_fin = ${fin}`);

await regler("now() - interval '100 days'", "now() + interval '15 days'");
verifier("fin annoncée, pas encore atteinte : tout reste ouvert", await verrous(), TOUT_OUVERT);

await regler("now() - interval '100 days'", "now() - interval '10 days'");
verifier("fin passée depuis 10 jours : le mois de grâce garde tout ouvert", await verrous(), TOUT_OUVERT);

await regler("now() - interval '100 days'", "now() - interval '31 days'");
verifier("fin passée depuis 31 jours : les règles habituelles reprennent", await verrous(), AVANT);

await regler("now() + interval '5 days'", "NULL");
verifier("gratuité programmée, pas encore commencée : règles habituelles", await verrous(), AVANT);

await regler("NULL", "NULL");
verifier("aucune gratuité : règles habituelles", await verrous(), AVANT);

await regler("now()", "NULL");
const { rows: etat } = await db.query("SELECT gratuite_debut IS NOT NULL AS d, gratuite_fin FROM public.etat_gratuite()");
verifier("etat_gratuite() renvoie la ligne de réglage", etat, [{ d: true, gratuite_fin: null }]);

const { rows: droits } = await db.query(`
  SELECT has_function_privilege('anon', 'public.etat_gratuite()', 'EXECUTE') AS anon,
         has_function_privilege('authenticated', 'public.etat_gratuite()', 'EXECUTE') AS auth,
         has_table_privilege('authenticated', 'public.reglages_plateforme', 'SELECT') AS lecture_directe`);
verifier("droits : authenticated seulement, jamais la table en direct", droits, [
  { anon: false, auth: true, lecture_directe: false },
]);

async function refuse(sql) {
  try {
    await db.exec(sql);
    return false;
  } catch {
    return true;
  }
}
verifier(
  "une seule ligne de réglage",
  await refuse("INSERT INTO public.reglages_plateforme (id) VALUES (false)"),
  true,
);
verifier(
  "une fin avant le début est refusée",
  await refuse("UPDATE public.reglages_plateforme SET gratuite_fin = gratuite_debut - interval '1 day'"),
  true,
);
verifier(
  "une fin sans début est refusée",
  await refuse("UPDATE public.reglages_plateforme SET gratuite_debut = NULL, gratuite_fin = now()"),
  true,
);

await db.exec(retour);
verifier("retour arrière : les règles habituelles", await verrous(), AVANT);
const { rows: reste } = await db.query(
  "SELECT to_regclass('public.reglages_plateforme') IS NULL AS table_partie, to_regprocedure('public.etat_gratuite()') IS NULL AS fonction_partie",
);
verifier("retour arrière : table et fonction retirées", reste, [{ table_partie: true, fonction_partie: true }]);

console.log(`\n${ok} contrôles verts, ${ko} rouges.`);
process.exit(ko === 0 ? 0 : 1);
