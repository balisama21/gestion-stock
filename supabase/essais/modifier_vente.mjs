import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const schema = `
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
CREATE TYPE payment_status AS ENUM ('impaye','partiel','paye');
CREATE TABLE clients (id uuid PRIMARY KEY, store_id uuid);
CREATE TABLE products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), display_name text, stock_actuel int, stock_disponible int);
CREATE TABLE stock_movements (id serial, store_id uuid, product_id uuid, type_mouvement text, stock_actuel_delta int, stock_reserve_delta int, reference_type text, reference_id uuid, created_by uuid);
CREATE TABLE sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid, owner_id uuid, ticket_id uuid,
  product_id uuid, quantite int DEFAULT 1, prix_achat_unit_ref numeric DEFAULT 0,
  total_vente numeric DEFAULT 0, total_achat_ref numeric DEFAULT 0, marge_totale numeric DEFAULT 0,
  montant_paye numeric DEFAULT 0, solde_du numeric DEFAULT 0, statut_credit text DEFAULT 'Payé',
  client_credit text, client_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz);
CREATE TABLE orders (id uuid PRIMARY KEY, montant_total numeric, montant_paye numeric, statut_paiement payment_status, updated_at timestamptz);
CREATE TABLE payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sale_id uuid, order_id uuid, montant numeric);
CREATE TABLE avoirs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid, ticket_id uuid, facture_numero text, client_id uuid, client_nom text, motif text, montant numeric, created_by uuid, date date DEFAULT current_date);
CREATE TABLE avoir_items (id serial, avoir_id uuid, store_id uuid, product_id uuid, designation text, quantite numeric, prix_unitaire numeric, total numeric, ordre int);
CREATE FUNCTION store_allows_write(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION can_modify_in_store(uuid, uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
`;


const db = new PGlite();
try {
  await db.exec(schema);
  await db.exec(`
    alter table sales add column commission numeric, add column prix_vente_unit numeric, add column montant_avoire numeric default 0;
    create function recalculer_solde_vente(uuid) returns void language sql as 'update sales set solde_du=total_vente-montant_paye-montant_avoire where id=$1';
    insert into products(display_name,stock_actuel,stock_disponible) values ('Test',3,2);
    insert into sales(product_id,quantite,prix_vente_unit,total_vente,montant_paye,prix_achat_unit_ref)
      select id,1,100,100,100,20 from products;
    insert into payments(sale_id,montant) select id,100 from sales;
  `);
  await db.exec(readFileSync(new URL("../migrations/20261217200000_modifier_vente.sql",import.meta.url),"utf8"));
  const edit = (qty, price) => db.query("select modifier_vente(id,$1,$2,100,1,null,null) from sales",[qty,price]);
  const state = async () => (await db.query("select quantite,prix_vente_unit::int prix,total_vente::int total,stock_actuel stock,(select count(*)::int from stock_movements) mouvements from sales cross join products")).rows[0];
  const initial = await state();
  await assert.rejects(edit(4,120),/Stock disponible/);
  await assert.rejects(edit(2,40),/paiements/);
  assert.deepEqual(await state(), initial);
  await edit(2,50);
  assert.deepEqual(await state(),{quantite:2,prix:50,total:100,stock:2,mouvements:1});
  await assert.rejects(edit(2,50),/chang/);
  console.log("OK : stock réservé, paiement, annulation des écritures et modification simultanée.");
} finally { await db.close(); }
