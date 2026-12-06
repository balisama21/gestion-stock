-- LA GRATUITÉ DE LANCEMENT : UN SEUL INTERRUPTEUR POUR TOUTE LA PLATEFORME.
--
-- Décision du 6 décembre 2026 : Tantana Suite devient gratuit pour un
-- temps non fixé à l'avance. L'abonnement reprendra plus tard, avec un
-- préavis.
--
-- Rien du système d'abonnement n'est retiré : essais, échéances, codes
-- d'accès et activations continuent d'exister et de se calculer. Une
-- seule ligne de réglage dit si la gratuité est en cours, et
-- `store_is_locked()` — par lequel passent toutes les règles d'accès
-- (`store_allows_write` et les RPC) — la lit avant tout le reste.
--
--   gratuite_debut  NULL : pas de gratuité ; sinon, son point de départ.
--   gratuite_fin    NULL : « jusqu'à nouvel ordre » ;
--                   une date : la fin annoncée de la gratuité.
--
-- LE JOUR DE LA REPRISE. Pendant la gratuité, les fins d'essai et les
-- échéances mensuelles continuent de passer. Pour que personne ne soit
-- fermé du jour au lendemain, une boutique reste ouverte jusqu'à
-- gratuite_fin + 30 jours : chacun dispose d'un mois pour s'abonner.
-- Passé ce délai, les règles habituelles reprennent, sans qu'aucune
-- donnée n'ait eu à changer.
--
-- Une boutique explicitement verrouillée (`activation_status = 'locked'`)
-- le reste, gratuité ou pas : c'est une décision prise à la main.
--
-- PILOTER L'INTERRUPTEUR (éditeur SQL de Supabase) :
--   annoncer la reprise :  UPDATE public.reglages_plateforme
--                            SET gratuite_fin = '2027-03-01', mis_a_jour_le = now();
--   reprendre aussitôt  :  UPDATE public.reglages_plateforme
--                            SET gratuite_fin = now(), mis_a_jour_le = now();
--   (le délai d'un mois s'applique dans les deux cas)
--
-- L'application lit ce réglage par `etat_gratuite()` pour savoir, comme
-- la base, si une boutique est ouverte. Les textes publics (page
-- d'accueil, tarifs, conditions) suivent la constante GRATUITE_LANCEMENT
-- de src/lib/offres.ts, à changer dans le même geste.
--
-- Retour arrière : supabase/retours-arriere/20261206120000_gratuite_de_lancement.sql

CREATE TABLE public.reglages_plateforme (
  -- Une seule ligne, toujours : la clé ne peut valoir que true.
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  gratuite_debut timestamptz,
  gratuite_fin timestamptz,
  mis_a_jour_le timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gratuite_fin_apres_debut CHECK (
    gratuite_fin IS NULL OR (gratuite_debut IS NOT NULL AND gratuite_fin > gratuite_debut)
  )
);

COMMENT ON TABLE public.reglages_plateforme IS
  'Réglages de toute la plateforme, une seule ligne. Gratuité : voir la migration 20261206120000_gratuite_de_lancement.';

-- Aucune politique : personne ne lit ni n'écrit la table directement
-- depuis l'application. La lecture passe par etat_gratuite(), l'écriture
-- par l'éditeur SQL.
ALTER TABLE public.reglages_plateforme ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reglages_plateforme FROM PUBLIC, anon, authenticated;

-- La gratuité commence dès l'application de la migration.
INSERT INTO public.reglages_plateforme (id, gratuite_debut) VALUES (true, now());

CREATE OR REPLACE FUNCTION public.etat_gratuite()
RETURNS TABLE (gratuite_debut timestamptz, gratuite_fin timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT r.gratuite_debut, r.gratuite_fin
  FROM public.reglages_plateforme r
  WHERE r.id;
$function$;

REVOKE ALL ON FUNCTION public.etat_gratuite() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.etat_gratuite() TO authenticated;

CREATE OR REPLACE FUNCTION public.store_is_locked(p_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN s.marque_id IS NOT NULL THEN false
    WHEN s.activation_status = 'locked' THEN true
    -- Gratuite en cours, ou terminee depuis moins de 30 jours : ouvert.
    WHEN r.gratuite_debut IS NOT NULL
         AND r.gratuite_debut <= now()
         AND (r.gratuite_fin IS NULL OR now() < r.gratuite_fin + interval '30 days') THEN false
    -- Au mois : active tant que l echeance n est pas passee.
    WHEN s.activation_status = 'active'
         AND s.abonnement_jusqu_au IS NOT NULL
         AND s.abonnement_jusqu_au < now() THEN true
    WHEN s.activation_status = 'active' THEN false
    WHEN s.activation_status = 'trial' AND s.trial_ends_at < now() THEN true
    ELSE false
  END
  FROM public.stores s
  LEFT JOIN public.reglages_plateforme r ON r.id
  WHERE s.id = p_store_id;
$function$;
