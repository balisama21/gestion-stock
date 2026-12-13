// Simulation locale uniquement. Aucune connexion à Supabase.
const { PGlite }=require('@electric-sql/pglite')
const assert=require('node:assert/strict')
const fs=require('node:fs')
async function tester(){
const db=new PGlite()
try{
await db.exec(`
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql as 'select gen_random_uuid()';
create function is_store_member(uuid) returns boolean language sql as 'select true';
create function store_is_locked(uuid) returns boolean language sql as 'select false';
create table products(id uuid primary key default gen_random_uuid(),store_id uuid,owner_id uuid,designation text,variant_suffix text,display_name text,prix_achat numeric,prix_vente_defaut numeric,fournisseur text,stock_initial int,stock_actuel int,seuil_alerte int,idempotency_key text);
create table stock_movements(store_id uuid,product_id uuid,type_mouvement text,stock_actuel_delta int,stock_reserve_delta int,reference_type text,reference_id uuid,created_by uuid,note text);
create table orders(id uuid primary key,store_id uuid);
create table order_items(order_id uuid,product_id uuid,quantite int,total_vente numeric,prix_achat_unit numeric,total_achat_ref numeric,marge_totale numeric);
create table sales(store_id uuid,product_id uuid,quantite int,total_vente numeric,prix_achat_unit_ref numeric,total_achat_ref numeric,marge_totale numeric,montant_paye numeric);
insert into products(designation,prix_achat) values ('Ancien',0);
`)
await db.exec(fs.readFileSync('supabase/migrations/20261213190000_cout_a_completer.sql','utf8'))
await db.exec(`
select create_product('00000000-0000-0000-0000-000000000001','Cahier',null,3000,'',12,0,'','','k');
select create_product('00000000-0000-0000-0000-000000000001','Cahier',null,3000,'',12,0,'','','k');
select create_product('00000000-0000-0000-0000-000000000002','Cahier',null,3000,'',12,0,'','','k');
insert into sales select store_id,id,2,6000,0,0,6000,3500 from products;
insert into orders select gen_random_uuid(),store_id from products where store_id is not null;
insert into order_items select o.id,p.id,3,9000,0,0,9000 from orders o join products p using(store_id);
`)
const rows=async sql=>(await db.query(sql)).rows
const ventes=()=>rows("select marge_en_attente, marge_totale::int, total_vente::int,montant_paye::int from sales order by store_id")
const ligne=(attente,marge)=>({marge_en_attente:attente,marge_totale:marge,total_vente:6000,montant_paye:3500})
assert.deepEqual(await ventes(),[ligne(true,0),ligne(true,0),ligne(false,6000)])
await db.exec("update sales set marge_totale=total_vente-total_achat_ref;update products set prix_achat=2000 where store_id::text like '%1'")
assert.deepEqual(await ventes(),[ligne(false,2000),ligne(true,0),ligne(false,6000)])
assert.deepEqual(await rows("select marge_totale::int from order_items order by marge_totale"),[{marge_totale:0},{marge_totale:3000}])
await db.exec("update products set prix_achat=2400 where store_id::text like '%1';update products set prix_achat_a_completer=false where store_id::text like '%2'")
assert.deepEqual(await ventes(),[ligne(false,2000),ligne(false,6000),ligne(false,6000)])
assert.equal((await rows("select count(*)::int n from stock_movements"))[0].n,2)
console.log("OK : vente, marge en attente, commande, gratuité, deux boutiques, historique, paiement et idempotence")
}finally{await db.close()}
}
tester().catch(e=>{console.error(e.message,e.stack?.slice(0,300));process.exitCode=1})