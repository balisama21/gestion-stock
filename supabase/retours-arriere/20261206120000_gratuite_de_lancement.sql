-- Retour arrière de 20261206120000_gratuite_de_lancement.sql
-- Rétablit store_is_locked() tel que relevé en production le 06/12/2026
-- (pg_get_functiondef), puis retire la fonction et la table de réglages.
-- Aucune donnée des boutiques n'est touchée : les essais et échéances
-- passés pendant la gratuité referment aussitôt les boutiques concernées.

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
    -- Au mois : active tant que l echeance n est pas passee.
    WHEN s.activation_status = 'active'
         AND s.abonnement_jusqu_au IS NOT NULL
         AND s.abonnement_jusqu_au < now() THEN true
    WHEN s.activation_status = 'active' THEN false
    WHEN s.activation_status = 'trial' AND s.trial_ends_at < now() THEN true
    ELSE false
  END
  FROM public.stores s
  WHERE s.id = p_store_id;
$function$;

DROP FUNCTION IF EXISTS public.etat_gratuite();
DROP TABLE IF EXISTS public.reglages_plateforme;
