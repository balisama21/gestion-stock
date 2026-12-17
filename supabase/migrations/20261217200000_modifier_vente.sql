CREATE OR REPLACE FUNCTION public.modifier_vente(p_sale_id uuid, p_new_quantite integer, p_prix numeric, p_ancien_prix numeric, p_ancienne_quantite integer, p_client_credit text, p_client_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_sale record;
  v_prod record;
  v_delta int;
  v_total_achat_ref numeric;
  v_new_total numeric;
  v_paid numeric;
BEGIN
  SELECT * INTO v_sale FROM sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Vente introuvable.'; END IF;
  IF auth.uid() IS NULL OR can_modify_in_store(v_sale.owner_id, v_sale.store_id) IS NOT TRUE THEN RAISE EXCEPTION 'Non autorisé.'; END IF;
  IF p_new_quantite IS NULL OR p_new_quantite <= 0 THEN RAISE EXCEPTION 'Quantité invalide.'; END IF;
  IF p_client_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM clients WHERE id = p_client_id AND store_id = v_sale.store_id
  ) THEN
    RAISE EXCEPTION 'Client introuvable dans cette boutique.';
  END IF;

  IF v_sale.quantite IS DISTINCT FROM p_ancienne_quantite OR v_sale.prix_vente_unit IS DISTINCT FROM p_ancien_prix THEN
    RAISE EXCEPTION 'Cette vente a changé. Actualisez-la avant de la modifier.';
  END IF;
  IF p_prix IS NULL OR p_prix < 0 OR p_prix >= 'Infinity'::numeric THEN
    RAISE EXCEPTION 'Prix invalide.';
  END IF;
  v_new_total := round(p_new_quantite * p_prix, 2);
  IF coalesce(v_sale.commission,0) > v_new_total THEN
    RAISE EXCEPTION 'La commission dépasse le nouveau total.';
  END IF;
  v_delta := p_new_quantite - v_sale.quantite;

  -- FIX : stock_disponible au lieu de stock_actuel pour l'augmentation de
  -- quantité, pour respecter les réservations de commandes.
  IF v_sale.product_id IS NOT NULL AND v_delta <> 0 THEN
    SELECT id, display_name, stock_actuel, stock_disponible INTO v_prod
      FROM products WHERE id = v_sale.product_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Produit introuvable.'; END IF;
    IF v_delta > 0 AND v_delta > v_prod.stock_disponible THEN
      RAISE EXCEPTION 'Stock disponible insuffisant pour "%" : disponible %, augmentation demandée %.',
        v_prod.display_name, v_prod.stock_disponible, v_delta;
    END IF;
    IF FOUND THEN
      UPDATE products SET stock_actuel = stock_actuel - v_delta WHERE id = v_sale.product_id;
      INSERT INTO stock_movements (store_id, product_id, type_mouvement, stock_actuel_delta, stock_reserve_delta, reference_type, reference_id, created_by)
      VALUES (v_sale.store_id, v_sale.product_id, 'vente_modification', -v_delta, 0, 'sale', p_sale_id, auth.uid());
    END IF;
  END IF;

  SELECT COALESCE(SUM(montant), 0) INTO v_paid FROM payments WHERE sale_id = p_sale_id;
  v_total_achat_ref := p_new_quantite * v_sale.prix_achat_unit_ref;


  -- Le total ne descend ni sous ce qui a été payé, ni sous ce que les
  -- avoirs ont déjà annulé.
  IF v_paid + coalesce(v_sale.montant_avoire,0) > v_new_total THEN
    RAISE EXCEPTION 'Modification refusée : les paiements (%) et les avoirs (%) déjà enregistrés dépasseraient le nouveau total (%).',
      v_paid, v_sale.montant_avoire, v_new_total;
  END IF;

  UPDATE sales SET
    prix_vente_unit = p_prix,
    quantite = p_new_quantite,
    total_vente = v_new_total,
    total_achat_ref = v_total_achat_ref,
    marge_totale = v_new_total - v_total_achat_ref,
    client_credit = p_client_credit,
    client_id = p_client_id,
    updated_at = NOW()
  WHERE id = p_sale_id;

  PERFORM recalculer_solde_vente(p_sale_id);

  RETURN (SELECT to_jsonb(s) FROM sales s WHERE s.id = p_sale_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.modifier_vente(uuid,integer,numeric,numeric,integer,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.modifier_vente(uuid,integer,numeric,numeric,integer,text,uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
