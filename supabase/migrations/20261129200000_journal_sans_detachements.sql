-- ═══════════════════════════════════════════════════════════════════
-- Le journal n'écrit plus les liens qu'une suppression vide d'elle-même.
--
-- Supprimer un produit vide, dans la base, le lien `product_id` des
-- ventes et des achats qui le portaient (clé étrangère `ON DELETE SET
-- NULL`). Le déclencheur voyait passer cette mise à jour et l'écrivait
-- comme une « Vente modifiée » ou un « Achat modifié » : six produits
-- supprimés faisaient apparaître des ventes que personne n'avait
-- touchées. Vérifié le 29/11/2026 : les modifications de V020, V021,
-- ACH012… ne changeaient que `product_id` → null, à la seconde même de
-- la suppression du produit.
--
-- Même mécanisme pour un client (ventes, commandes, devis, livraisons),
-- un fournisseur (achats, produits), une catégorie (produits,
-- dépenses), un prestataire, une personne externe ou un membre.
--
-- ── Le changement ──
--
-- 3. Une modification dont TOUS les changements sont un de ces liens
--    passé à null n'est pas écrite. Une vraie correction change
--    toujours autre chose (une quantité, un prix, un nom) : elle reste
--    journalisée, lien vidé compris.
--
-- L'écran tait déjà ces lignes (`estDetachementAutomatique`, dans
-- src/lib/activite.ts) : il nettoie celles écrites avant cette
-- migration. Les deux listes de colonnes doivent rester les mêmes.
--
-- Le reste de la fonction est celui en service (migration
-- 20260919172133_journal_retouches_de_creation), à l'identique.
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.journaliser_activite()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ligne   jsonb;
  v_avant   jsonb;
  v_store   uuid;
  v_action  text;
  v_diff    jsonb := NULL;
  v_ignores text[] := ARRAY['updated_at', 'created_at'];
  v_cle     text;
  v_ne      timestamptz;
  -- CHANGEMENT 3 : les liens que la base vide toute seule quand la ligne
  -- visée est supprimée (`ON DELETE SET NULL`).
  v_liens   text[] := ARRAY[
    'product_id', 'client_id', 'supplier_id', 'category_id', 'provider_id',
    'personne_id', 'membre_id', 'owner_id', 'created_by', 'recorded_by',
    'livreur_id', 'argent_remis_a'
  ];
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_ligne := to_jsonb(OLD);
    v_action := 'suppression';
  ELSIF TG_OP = 'UPDATE' THEN
    v_ligne := to_jsonb(NEW);
    v_avant := to_jsonb(OLD);
    v_action := 'modification';
  ELSE
    v_ligne := to_jsonb(NEW);
    v_action := 'creation';
  END IF;

  v_store := NULLIF(v_ligne ->> 'store_id', '')::uuid;
  IF v_store IS NULL THEN
    RETURN NULL;
  END IF;

  -- Les colonnes que d'autres declencheurs font bouger toutes seules.
  IF TG_TABLE_NAME = 'products' THEN
    v_ignores := v_ignores || ARRAY['stock_actuel', 'stock_reserve', 'stock_disponible'];
  ELSIF TG_TABLE_NAME = 'orders' THEN
    v_ignores := v_ignores
      || ARRAY['montant_paye', 'montant_rembourse', 'reste_a_payer', 'statut_paiement'];
  ELSIF TG_TABLE_NAME = 'sales' THEN
    -- CHANGEMENT 1
    v_ignores := v_ignores
      || ARRAY['montant_paye', 'montant_rembourse', 'solde_du', 'statut_credit', 'ticket_id'];
  ELSIF TG_TABLE_NAME = 'purchases' THEN
    v_ignores := v_ignores || ARRAY['montant_paye', 'solde_du', 'statut_paiement'];
  END IF;

  -- CHANGEMENT 2 : `now()` vaut l'heure de debut de transaction, donc pour
  -- une ligne creee puis modifiee dans la meme transaction l'egalite est
  -- exacte. `->>` rend NULL si la colonne n'existe pas : un seul test suffit.
  IF v_action = 'modification' THEN
    v_ne := (v_ligne ->> 'created_at')::timestamptz;
    IF v_ne IS NOT NULL AND v_ne > now() - interval '10 seconds' THEN
      RETURN NULL;
    END IF;
  END IF;

  IF v_action = 'modification' THEN
    v_diff := '{}'::jsonb;
    FOR v_cle IN SELECT jsonb_object_keys(v_ligne) LOOP
      CONTINUE WHEN v_cle = ANY (v_ignores);
      IF (v_ligne -> v_cle) IS DISTINCT FROM (v_avant -> v_cle) THEN
        v_diff := v_diff || jsonb_build_object(
          v_cle, jsonb_build_object('avant', v_avant -> v_cle, 'apres', v_ligne -> v_cle)
        );
      END IF;
    END LOOP;
    IF v_diff = '{}'::jsonb THEN
      RETURN NULL;
    END IF;

    -- CHANGEMENT 3 : rien d'autre qu'un lien vidé par une suppression.
    IF NOT EXISTS (
      SELECT 1
      FROM jsonb_each(v_diff) AS c(cle, valeur)
      WHERE NOT (c.cle = ANY (v_liens))
         OR jsonb_typeof(c.valeur -> 'apres') IS DISTINCT FROM 'null'
    ) THEN
      RETURN NULL;
    END IF;
  END IF;

  INSERT INTO public.journal_activite (
    store_id, acteur_id, entite, entite_id, action, etiquette, montant, changements
  )
  VALUES (
    v_store,
    auth.uid(),
    TG_TABLE_NAME,
    NULLIF(v_ligne ->> 'id', '')::uuid,
    v_action,
    COALESCE(
      v_ligne ->> 'numero',
      v_ligne ->> 'designation',
      v_ligne ->> 'nom',
      v_ligne ->> 'destinataire',
      v_ligne ->> 'client_nom',
      v_ligne ->> 'source'
    ),
    COALESCE(
      (v_ligne ->> 'total_vente')::numeric,
      (v_ligne ->> 'total_achat')::numeric,
      (v_ligne ->> 'montant')::numeric,
      (v_ligne ->> 'montant_total')::numeric,
      (v_ligne ->> 'total')::numeric
    ),
    v_diff
  );

  RETURN NULL;
EXCEPTION
  WHEN OTHERS THEN
    -- Perdre une ligne de journal est un incident, perdre une vente est un
    -- client qui repart. Le declencheur n'a pas le droit d'echouer.
    RETURN NULL;
END;
$function$;

COMMENT ON FUNCTION public.journaliser_activite() IS
  'Écrit une ligne de journal. N''échoue jamais : une panne ici ne doit pas bloquer une vente.';
