-- Aucun ancien zéro ne permet de déduire si l'article a été offert.
ALTER TABLE public.products ADD COLUMN prix_achat_a_completer boolean NOT NULL DEFAULT false;
ALTER TABLE public.sales ADD COLUMN marge_en_attente boolean NOT NULL DEFAULT false;
ALTER TABLE public.order_items ADD COLUMN marge_en_attente boolean NOT NULL DEFAULT false;

-- Signature et permissions conservées. NULL indique un coût à compléter.
-- Un zéro explicite reste un coût connu.
CREATE OR REPLACE FUNCTION public.create_product(p_store_id uuid, p_designation text, p_prix_achat numeric, p_prix_vente_defaut numeric, p_fournisseur text, p_stock_initial integer, p_seuil_alerte integer, p_variant_suffix text, p_display_name text, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_owner uuid := auth.uid();
  v_existing uuid;
  v_product_id uuid;
BEGIN
  IF v_owner IS NULL OR NOT is_store_member(p_store_id) THEN
    RAISE EXCEPTION 'Non autorisé.';
  END IF;
  IF store_is_locked(p_store_id) THEN
    RAISE EXCEPTION 'Boutique verrouillée : aucune écriture possible.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_designation IS NULL OR btrim(p_designation) = '' THEN
    RAISE EXCEPTION 'Désignation obligatoire.';
  END IF;
  IF COALESCE(p_prix_achat, 0) < 0 OR COALESCE(p_prix_vente_defaut, 0) < 0 THEN
    RAISE EXCEPTION 'Les prix ne peuvent pas être négatifs.';
  END IF;
  IF COALESCE(p_stock_initial, 0) < 0 THEN
    RAISE EXCEPTION 'Le stock initial ne peut pas être négatif.';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing FROM products
    WHERE store_id = p_store_id AND idempotency_key = p_idempotency_key;
    IF v_existing IS NOT NULL THEN
      RETURN (SELECT to_jsonb(p) FROM products p WHERE p.id = v_existing);
    END IF;
  END IF;

  INSERT INTO products (
    store_id, owner_id, designation, variant_suffix, display_name,
    prix_achat_a_completer, prix_achat, prix_vente_defaut, fournisseur,
    stock_initial, stock_actuel, seuil_alerte, idempotency_key
  ) VALUES (
    p_store_id, v_owner, btrim(p_designation), COALESCE(p_variant_suffix, ''),
    COALESCE(NULLIF(btrim(p_display_name), ''), btrim(p_designation)),
    p_prix_achat IS NULL, COALESCE(p_prix_achat, 0), COALESCE(p_prix_vente_defaut, 0), COALESCE(p_fournisseur, ''),
    COALESCE(p_stock_initial, 0), COALESCE(p_stock_initial, 0), COALESCE(p_seuil_alerte, 0),
    p_idempotency_key
  ) RETURNING id INTO v_product_id;

  IF COALESCE(p_stock_initial, 0) > 0 THEN
    INSERT INTO stock_movements (
      store_id, product_id, type_mouvement, stock_actuel_delta,
      stock_reserve_delta, reference_type, reference_id, created_by, note
    ) VALUES (
      p_store_id, v_product_id, 'ajustement', p_stock_initial, 0,
      NULL, NULL, v_owner, 'Stock initial du produit'
    );
  END IF;

  RETURN (SELECT to_jsonb(p) FROM products p WHERE p.id = v_product_id);
END;
$function$;

CREATE SCHEMA tantana_couts;
REVOKE ALL ON SCHEMA tantana_couts FROM PUBLIC;
CREATE INDEX sales_cout_attente ON public.sales(store_id,product_id) WHERE marge_en_attente;
CREATE INDEX order_items_cout_attente ON public.order_items(product_id) WHERE marge_en_attente;

-- Seule la contribution à la marge est suspendue. Ni les montants facturés,
-- ni le règlement, ni les mouvements de stock ne sont modifiés.
CREATE FUNCTION tantana_couts.suspendre_marge_inconnue() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  boutique uuid;
  en_attente boolean;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.product_id IS NOT NULL THEN
    IF TG_TABLE_NAME = 'sales' THEN
      boutique := NEW.store_id;
    ELSE
      SELECT store_id INTO boutique FROM public.orders WHERE id = NEW.order_id;
    END IF;
    SELECT p.prix_achat_a_completer INTO en_attente
    FROM public.products p WHERE p.store_id = boutique AND p.id = NEW.product_id FOR SHARE;
    NEW.marge_en_attente := coalesce(en_attente,false);
  END IF;
  IF NEW.marge_en_attente THEN
    NEW.marge_totale := 0;
    NEW.total_achat_ref := 0;
    IF TG_TABLE_NAME = 'sales' THEN
      NEW.prix_achat_unit_ref := 0;
    ELSE
      NEW.prix_achat_unit := 0;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION tantana_couts.suspendre_marge_inconnue() FROM PUBLIC;
CREATE TRIGGER vente_cout_inconnu BEFORE INSERT OR UPDATE OF marge_totale,total_achat_ref ON public.sales
FOR EACH ROW EXECUTE FUNCTION tantana_couts.suspendre_marge_inconnue();
CREATE TRIGGER commande_cout_inconnu BEFORE INSERT OR UPDATE OF marge_totale,total_achat_ref ON public.order_items
FOR EACH ROW EXECUTE FUNCTION tantana_couts.suspendre_marge_inconnue();

CREATE FUNCTION tantana_couts.completer_cout_produit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.prix_achat > 0 THEN
    NEW.prix_achat_a_completer := false;
  END IF;
  IF OLD.prix_achat_a_completer AND NOT NEW.prix_achat_a_completer THEN
    -- Un seul rattrapage, même si le catalogue change ensuite de prix.
    UPDATE public.sales SET
      prix_achat_unit_ref = NEW.prix_achat,
      total_achat_ref = quantite * NEW.prix_achat,
      marge_totale = total_vente - quantite * NEW.prix_achat,
      marge_en_attente = false
    WHERE store_id = OLD.store_id AND product_id = OLD.id AND marge_en_attente;
    UPDATE public.order_items i SET
      prix_achat_unit = NEW.prix_achat,
      total_achat_ref = i.quantite * NEW.prix_achat,
      marge_totale = i.total_vente - i.quantite * NEW.prix_achat,
      marge_en_attente = false
    FROM public.orders o WHERE i.order_id = o.id AND o.store_id = OLD.store_id
      AND i.product_id = OLD.id AND i.marge_en_attente;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION tantana_couts.completer_cout_produit() FROM PUBLIC;
CREATE TRIGGER produit_cout_complete BEFORE UPDATE OF prix_achat,prix_achat_a_completer ON public.products
FOR EACH ROW EXECUTE FUNCTION tantana_couts.completer_cout_produit();
