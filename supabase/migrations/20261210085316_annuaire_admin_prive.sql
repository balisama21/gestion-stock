-- Annuaire privé Tantana : accès fermé par défaut.
-- Inactif tant qu'un opérateur autorisé n'a pas configuré l'unique UID.
BEGIN;

CREATE SCHEMA IF NOT EXISTS tantana_annuaire_prive;
REVOKE ALL ON SCHEMA tantana_annuaire_prive FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS tantana_annuaire_prive.acces_unique (
  unique_ligne boolean PRIMARY KEY DEFAULT true CHECK (unique_ligne),
  utilisateur_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);
ALTER TABLE tantana_annuaire_prive.acces_unique ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE tantana_annuaire_prive.acces_unique FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION tantana_annuaire_prive.autorise()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM tantana_annuaire_prive.acces_unique a
      JOIN public.profiles p ON p.id = a.utilisateur_id
     WHERE a.unique_ligne AND a.utilisateur_id = (SELECT auth.uid())
       AND p.is_platform_admin IS TRUE
  );
$$;

-- Fonctions de calcul internes : pas d'EXECUTE accordé à l'application.
CREATE OR REPLACE FUNCTION tantana_annuaire_prive.compte_tantana(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  -- La dernière boutique ouverte (profiles.store_id) n'accorde pas d'accès.
  -- Un profil sans lien courant vérifié n'a pas de domaine d'inscription fiable.
  SELECT EXISTS (
    SELECT 1 FROM public.stores s WHERE s.owner_id = p_id AND s.marque_id IS NULL
    UNION ALL
    SELECT 1 FROM public.store_members m
      JOIN public.stores s ON s.id = m.store_id WHERE m.user_id = p_id AND s.marque_id IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION tantana_annuaire_prive.statut_boutique(p_id uuid, p_activation text)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_activation = 'locked' THEN 'verrouille'
    WHEN public.store_is_locked(p_id) THEN 'expire'
    WHEN p_activation = 'trial' THEN 'essai'
    ELSE 'actif'
  END;
$$;

CREATE OR REPLACE FUNCTION tantana_annuaire_prive.comptes(p_recherche text, p_filtre text, p_page integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  q text := lower(left(btrim(coalesce(p_recherche, '')), 120));
  filtre text := coalesce(p_filtre, 'tous');
  page integer := LEAST(GREATEST(coalesce(p_page, 0), 0), 10000);
  resultat jsonb;
BEGIN
  IF NOT tantana_annuaire_prive.autorise() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur désigné.' USING ERRCODE = '42501';
  END IF;
  IF filtre NOT IN ('tous', 'actif', 'essai', 'expire', 'verrouille', 'sans') THEN
    RAISE EXCEPTION 'Filtre inconnu.' USING ERRCODE = '22023';
  END IF;

  WITH page_compte AS (
    SELECT p.id, nullif(btrim(p.full_name), '') AS nom, p.created_at AS inscrit_le
    FROM public.profiles p
    WHERE tantana_annuaire_prive.compte_tantana(p.id)
      AND (
        q = '' OR strpos(lower(coalesce(p.full_name,'')), q) > 0
        OR EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.owner_id = p.id AND s.marque_id IS NULL AND strpos(lower(s.name), q) > 0
        )
      )
      AND (
        filtre = 'tous'
        OR (filtre = 'sans' AND NOT EXISTS (
          SELECT 1 FROM public.stores s WHERE s.owner_id = p.id AND s.marque_id IS NULL
        ))
        OR (filtre <> 'sans' AND EXISTS (
          SELECT 1 FROM public.stores s WHERE s.owner_id = p.id AND s.marque_id IS NULL
            AND tantana_annuaire_prive.statut_boutique(s.id, s.activation_status::text) = filtre
        ))
      )
    ORDER BY lower(coalesce(nullif(btrim(p.full_name),''),'')), p.id
    OFFSET page * 20 LIMIT 21
  ), lignes AS (
    SELECT
      p.*,
      (SELECT count(*) FROM public.stores s WHERE s.owner_id = p.id AND s.marque_id IS NULL) AS nb_boutiques,
      ARRAY(
        SELECT DISTINCT tantana_annuaire_prive.statut_boutique(s.id, s.activation_status::text)
        FROM public.stores s WHERE s.owner_id = p.id AND s.marque_id IS NULL
        ORDER BY 1
      ) AS statuts
    FROM page_compte p ORDER BY lower(coalesce(p.nom,'')), p.id LIMIT 20
  )
  SELECT jsonb_build_object(
    'lignes', coalesce(
      (SELECT jsonb_agg(to_jsonb(l) ORDER BY lower(coalesce(l.nom,'')), l.id) FROM lignes l), '[]'::jsonb
    ),
    'suite', (SELECT count(*) > 20 FROM page_compte)
  ) INTO resultat;
  RETURN resultat;
END;
$$;

CREATE OR REPLACE FUNCTION tantana_annuaire_prive.fiche(p_compte_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  resultat jsonb;
BEGIN
  IF NOT tantana_annuaire_prive.autorise() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur désigné.' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'id', p.id, 'nom', nullif(btrim(p.full_name),''), 'inscrit_le', p.created_at,
    'boutiques', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', s.id, 'nom', s.name,
        'statut', tantana_annuaire_prive.statut_boutique(s.id, s.activation_status::text)) ORDER BY s.name, s.id)
      FROM public.stores s WHERE s.owner_id = p.id AND s.marque_id IS NULL
    ), '[]'::jsonb),
    'activites', coalesce((
      SELECT jsonb_agg(to_jsonb(recentes) ORDER BY recentes.date DESC, recentes.id DESC)
      FROM (
        SELECT j.id, j.cree_le AS date, j.action, j.entite, s.name AS boutique
        FROM public.journal_activite j
        JOIN public.stores s ON s.id = j.store_id AND s.marque_id IS NULL
        WHERE j.acteur_id = p.id AND j.cree_le >= now() - interval '30 days'
          AND j.entite IN ('sales','purchases','expenses','capital_apports','quotes','deliveries','clients','orders','payments','products')
        ORDER BY j.cree_le DESC, j.id DESC LIMIT 10
      ) recentes
    ), '[]'::jsonb)
  ) INTO resultat
  FROM public.profiles p
  WHERE p.id = p_compte_id AND tantana_annuaire_prive.compte_tantana(p.id);
  RETURN resultat;
END;
$$;

-- Lecture volontaire des e-mails de connexion, séparée de l'annuaire ordinaire.
CREATE OR REPLACE FUNCTION tantana_annuaire_prive.comptes_connectes(p_recherche text, p_page integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  q text := lower(left(btrim(coalesce(p_recherche, '')), 180));
  page integer := LEAST(GREATEST(coalesce(p_page, 0), 0), 10000);
  resultat jsonb;
BEGIN
  IF NOT tantana_annuaire_prive.autorise() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur désigné.' USING ERRCODE = '42501';
  END IF;
  WITH page_compte AS (
    SELECT p.id, btrim(u.email) AS email, nullif(btrim(p.full_name),'') AS nom,
           p.created_at AS inscrit_le
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE u.last_sign_in_at IS NOT NULL AND nullif(btrim(u.email), '') IS NOT NULL
      AND tantana_annuaire_prive.compte_tantana(p.id)
      AND (
        q = '' OR strpos(lower(btrim(u.email)), q) > 0
        OR strpos(lower(coalesce(p.full_name,'')), q) > 0
        OR EXISTS (
          SELECT 1 FROM public.stores b WHERE b.marque_id IS NULL
            AND strpos(lower(b.name),q) > 0
            AND (b.owner_id = p.id OR EXISTS (
              SELECT 1 FROM public.store_members m WHERE m.user_id = p.id AND m.store_id = b.id
            ))
        )
      )
    ORDER BY lower(btrim(u.email)), p.id
    OFFSET page * 20 LIMIT 21
  ), lignes AS (
    SELECT p.id, p.email, p.nom, p.inscrit_le,
      (SELECT count(*) FROM public.stores s WHERE s.owner_id = p.id AND s.marque_id IS NULL) AS nb_boutiques,
      coalesce((
        SELECT jsonb_agg(jsonb_build_object('nom', b.name, 'possede', b.owner_id = p.id)
                ORDER BY (b.owner_id = p.id) DESC, lower(b.name), b.id)
        FROM public.stores b WHERE b.marque_id IS NULL
          AND (b.owner_id = p.id OR EXISTS (
            SELECT 1 FROM public.store_members m WHERE m.user_id = p.id AND m.store_id = b.id
          ))
      ), '[]'::jsonb) AS boutiques_connues
    FROM page_compte p ORDER BY lower(p.email), p.id LIMIT 20
  )
  SELECT jsonb_build_object(
    'lignes', coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY lower(l.email), l.id) FROM lignes l), '[]'::jsonb),
    'suite', (SELECT count(*) > 20 FROM page_compte)
  ) INTO resultat;
  RETURN resultat;
END;
$$;

CREATE OR REPLACE FUNCTION tantana_annuaire_prive.derniere_ip(p_compte_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  resultat jsonb;
BEGIN
  IF NOT tantana_annuaire_prive.autorise() THEN
    RAISE EXCEPTION 'Accès réservé à l’administrateur désigné.' USING ERRCODE = '42501';
  END IF;
  -- IP déjà disponible dans Supabase Auth ; aucune collecte ni rétention ajoutée.
  -- Ne prend pas une ancienne IP si la session la plus récente n'en a pas.
  SELECT jsonb_build_object('ip', host(s.ip), 'date', s.created_at)
    INTO resultat
    FROM auth.sessions s
    JOIN public.profiles p ON p.id = s.user_id
    WHERE s.user_id = p_compte_id AND s.created_at >= now() - interval '30 days'
      -- Une session Auth ne dit pas quel domaine a servi à la connexion.
      -- On n'expose l'IP que pour un compte rattaché à Tantana sans marque tierce.
      AND EXISTS (
        SELECT 1 FROM public.stores b WHERE b.marque_id IS NULL AND
          (b.owner_id = p.id OR EXISTS (
            SELECT 1 FROM public.store_members m WHERE m.user_id = p.id AND m.store_id = b.id
          ))
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.stores b WHERE b.marque_id IS NOT NULL AND
          (b.owner_id = p.id OR b.id = p.store_id OR EXISTS (
            SELECT 1 FROM public.store_members m WHERE m.user_id = p.id AND m.store_id = b.id
          ))
      )
    ORDER BY s.created_at DESC NULLS LAST, s.id DESC
    LIMIT 1;
  RETURN resultat;
END;
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tantana_annuaire_prive FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA tantana_annuaire_prive TO authenticated;
GRANT EXECUTE ON FUNCTION tantana_annuaire_prive.autorise(),
  tantana_annuaire_prive.comptes(text,text,integer),
  tantana_annuaire_prive.comptes_connectes(text,integer),
  tantana_annuaire_prive.fiche(uuid),
  tantana_annuaire_prive.derniere_ip(uuid) TO authenticated;

-- En façade, fonctions SECURITY INVOKER seulement. Le schéma privé ne doit
-- pas être ajouté aux schémas exposés par la Data API.
CREATE OR REPLACE FUNCTION public.annuaire_admin_autorise()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT tantana_annuaire_prive.autorise(); $$;
CREATE OR REPLACE FUNCTION public.annuaire_admin_comptes(p_recherche text, p_filtre text, p_page integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT tantana_annuaire_prive.comptes(p_recherche, p_filtre, p_page); $$;
CREATE OR REPLACE FUNCTION public.annuaire_admin_fiche(p_compte_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT tantana_annuaire_prive.fiche(p_compte_id); $$;
CREATE OR REPLACE FUNCTION public.annuaire_admin_selecteur(p_recherche text, p_page integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT tantana_annuaire_prive.comptes_connectes(p_recherche, p_page); $$;
CREATE OR REPLACE FUNCTION public.annuaire_admin_ip(p_compte_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT tantana_annuaire_prive.derniere_ip(p_compte_id); $$;

REVOKE ALL ON FUNCTION public.annuaire_admin_autorise(),
  public.annuaire_admin_comptes(text,text,integer), public.annuaire_admin_fiche(uuid),
  public.annuaire_admin_selecteur(text,integer),
  public.annuaire_admin_ip(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.annuaire_admin_autorise(),
  public.annuaire_admin_comptes(text,text,integer), public.annuaire_admin_fiche(uuid),
  public.annuaire_admin_selecteur(text,integer),
  public.annuaire_admin_ip(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
