import * as Popover from "@radix-ui/react-popover";
import React, { useMemo, useState } from "react";
import { ChevronDown, Plus, Search, CalendarDays, Edit3 } from "lucide-react";
import type { Product, Sale } from "../../types";
import { formatCurrency, quantiteEnMots } from "../../utils/formulas";
import { prixVenteDe, trouverParCode } from "../../lib/conditionnements";
import { versProduitAChoisir } from "../shared/SelecteurProduit";
import { BoutonScan } from "../shared/BoutonScan";
import { VignetteProduit } from "../shared/VignetteProduit";
import { Equivalents } from "../../lib/contexteDevises";

export function DateVente({
  date,
  aujourdHui,
  modifier,
}: {
  date: string;
  aujourdHui: string;
  modifier: (date: string) => void;
}) {
  return (
    <label className="relative flex min-h-9 items-center gap-1 text-xs font-medium text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
      <CalendarDays size={15} />
      {date === aujourdHui ? "Aujourd’hui" : date.split("-").reverse().join("/")}
      <input
        type="date"
        aria-label="Date de vente"
        form="sale-add-form"
        required
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        value={date}
        onChange={(e) => modifier(e.target.value || aujourdHui)}
        onClick={(e) => {
          if (e.nativeEvent.isTrusted) e.currentTarget.showPicker?.();
        }}
      />
    </label>
  );
}

function focusPrix(input: HTMLInputElement | null) {
  input?.focus();
  input?.select();
}
export function PrixLigne({
  nom,
  prix,
  unite,
  modifier,
}: {
  nom: string;
  prix: number;
  unite: string;
  modifier: (p: number) => void;
}) {
  const [edition, ouvrir] = useState(false);
  if (!edition)
    return (
      <button
        type="button"
        className="flex min-h-9 items-center gap-1 text-left text-sm t-success"
        aria-label={"Modifier le prix de " + nom}
        onClick={() => ouvrir(true)}
      >
        {formatCurrency(prix)} / {unite} <Edit3 size={14} className="shrink-0" />
      </button>
    );
  return (
    <div className="min-w-0 max-w-36">
      <input
        type="number"
        min="0"
        step="any"
        required
        inputMode="decimal"
        aria-label={"Prix de " + nom}
        defaultValue={prix}
        className="app-field max-w-36 invalid:border-danger"
        ref={focusPrix}
        onChange={(e) => {
          if (e.currentTarget.validity.valid) modifier(e.currentTarget.valueAsNumber);
        }}
        onBlur={(e) => {
          if (e.currentTarget.validity.valid) ouvrir(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
      <Equivalents montant={prix} saisie />
    </div>
  );
}

const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function CatalogueVente({
  products,
  sales,
  categories,
  vignettes,
  vide,
  ajouter,
}: {
  products: Product[];
  sales: Sale[];
  categories: ReadonlyMap<string, string>;
  vignettes: ReadonlyMap<string, string>;
  vide: boolean;
  ajouter: (id: string, n: number, prix: number, cond?: string) => boolean;
}) {
  const [recherche, saisir] = useState("");
  const [liste, afficher] = useState(false);
  const zone = React.useRef<HTMLDivElement>(null);
  const panneau = React.useRef<HTMLDivElement>(null);
  const fleche = React.useRef<HTMLButtonElement>(null);
  const premier = () =>
    panneau.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  const [message, informer] = useState("");
  const [limite, limiter] = useState(40);
  const catalogue = useMemo(
    () =>
      products
        .map((p) => {
          const opt = versProduitAChoisir(p, products, { categories });
          return {
            p,
            nom: opt.nom,
            infos: opt.categorie,
            texte: normaliser([opt.nom, opt.numero, opt.categorie, ...(opt.codes ?? [])].join(" ")),
          };
        })
        .sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
    [products, categories],
  );
  const favoris = useMemo(() => {
    const nombres = new Map<string, number>();
    for (const s of sales) nombres.set(s.productId, (nombres.get(s.productId) ?? 0) + s.quantite);
    return catalogue
      .filter(({ p }) => p.stockDisponible > 0 && (nombres.get(p.id) ?? 0) > 0)
      .sort((a, b) => nombres.get(b.p.id)! - nombres.get(a.p.id)!)
      .slice(0, 4);
  }, [catalogue, sales]);
  const mots = normaliser(recherche).split(/\s+/);
  const resultats = recherche
    ? catalogue.filter((o) => mots.every((m) => o.texte.includes(m)))
    : catalogue;
  function choisir(p: Product, cond?: Product["conditionnements"][number] | null) {
    if (ajouter(p.id, 1, cond ? prixVenteDe(cond, p) : p.prixVenteDefaut, cond?.id)) {
      saisir("");
      afficher(false);
      limiter(40);
      informer(p.designation + (cond ? " · " + cond.nom : "") + " ajouté au panier.");
    } else informer("");
  }
  function scanner(code: string) {
    const r = trouverParCode(products, code.trim());
    if (r) choisir(r.produit, r.conditionnement);
    else informer("Code inconnu. Vérifiez le produit.");
  }
  return (
    <div className="min-w-0 space-y-3">
      <Popover.Root open={liste} onOpenChange={afficher}>
        <Popover.Anchor asChild>
          <div className="flex items-center gap-1">
            <div
              ref={zone}
              className="flex min-w-0 flex-1 items-center rounded-xl border border-border bg-muted pl-2 focus-within:ring-2 focus-within:ring-ring"
            >
              <Search size={16} className="shrink-0 text-muted-foreground" />
              <input
                aria-label="Produit ou code-barres"
                type="search"
                autoComplete="off"
                placeholder="Produit ou code"
                className="min-w-0 flex-1 bg-transparent px-2 py-3 text-base outline-none"
                value={recherche}
                onChange={(e) => {
                  saisir(e.target.value);
                  afficher(true);
                  informer("");
                  limiter(40);
                }}
                onClick={() => {
                  if (recherche) afficher(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    afficher(true);
                    requestAnimationFrame(premier);
                  }
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (!recherche.trim()) return;
                    if (trouverParCode(products, recherche.trim())) scanner(recherche);
                    else if (
                      resultats.length === 1 &&
                      normaliser(resultats[0].nom) === normaliser(recherche)
                    )
                      choisir(resultats[0].p);
                    else afficher(true);
                  }
                }}
              />
              <Popover.Trigger asChild>
                <button
                  ref={fleche}
                  type="button"
                  aria-label="Liste des produits"
                  aria-expanded={liste}
                  className="app-btn-icon shrink-0"
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      afficher(true);
                      requestAnimationFrame(premier);
                    }
                  }}
                  onClick={() => {
                    if (!liste) saisir("");
                    informer("");
                    limiter(40);
                  }}
                >
                  <ChevronDown size={19} className={liste ? "rotate-180" : ""} />
                </button>
              </Popover.Trigger>
            </div>
            <BoutonScan
              onCode={scanner}
              libelle="Scanner le code-barres du produit à vendre"
              titre="Scanner le produit"
            />
          </div>
        </Popover.Anchor>
        {message && (
          <p
            role="status"
            className={message.endsWith("ajouté au panier.") ? "sr-only" : "text-sm t-danger"}
          >
            {message}
          </p>
        )}
        {vide && favoris.length > 0 && (
          <div className="space-y-3" style={{ visibility: liste ? "hidden" : "visible" }}>
            <h4 className="text-sm font-semibold">Produits fréquents</h4>
            <div className="grid grid-cols-2 gap-2">
              {favoris.map(({ p, nom }) => (
                <button
                  type="button"
                  key={p.id}
                  aria-label={liste ? undefined : "Ajouter au panier : " + nom}
                  onClick={() => choisir(p)}
                  className="min-w-0 rounded-xl border border-border p-3 text-left hover:bg-muted"
                >
                  <span className="mb-2 flex items-center justify-between">
                    <VignetteProduit nom={nom} chemin={vignettes.get(p.id)} taille={30} />
                    <Plus size={20} className="t-success" />
                  </span>
                  <strong className="block break-words text-sm">{nom}</strong>
                  <span className="text-xs text-muted-foreground">
                    {formatCurrency(p.prixVenteDefaut)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <Popover.Portal>
          <Popover.Content
            ref={panneau}
            align="start"
            sideOffset={6}
            collisionPadding={10}
            hideWhenDetached
            aria-label="Catalogue"
            className="z-[85] flex flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl"
            style={{
              width: "var(--radix-popover-trigger-width)",
              maxHeight: "min(24rem, var(--radix-popover-content-available-height))",
            }}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (document.activeElement === document.body)
                fleche.current?.focus({ preventScroll: true });
            }}
            onInteractOutside={(e) => {
              if (zone.current?.contains(e.target as Node)) e.preventDefault();
            }}
            onKeyDown={(e) => {
              if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
              e.preventDefault();
              const choix = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
              );
              const index = choix.indexOf(document.activeElement as HTMLButtonElement);
              if (e.key === "ArrowUp" && index === 0) fleche.current?.focus();
              else choix[index + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
            }}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2.5">
              <h4 className="text-sm font-semibold">Catalogue</h4>
              <span className="text-xs text-muted-foreground">
                {resultats.length} produit{resultats.length > 1 ? "s" : ""}
              </span>
            </div>
            <div
              key={recherche}
              className="min-h-0 divide-y divide-border overflow-y-auto overscroll-contain px-3"
            >
              {!resultats.length && (
                <p className="py-3 text-sm text-muted-foreground">Aucun produit trouvé.</p>
              )}
              {resultats.slice(0, limite).map(({ p, nom, infos }) => (
                <div key={p.id} className="py-1">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-2 text-left hover:bg-muted focus-visible:bg-muted disabled:opacity-60"
                    disabled={p.stockDisponible <= 0}
                    aria-label={"Ajouter au panier : " + nom}
                    onClick={() => choisir(p)}
                  >
                    <span className="min-w-0 break-words text-sm font-semibold">
                      {nom}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {p.numero} ·{" "}
                        {p.stockDisponible > 0
                          ? quantiteEnMots(p.stockDisponible, p.unite) + " disponibles"
                          : "Rupture"}
                        {p.stockReserve > 0 ? " · " + p.stockReserve + " réservé(s)" : ""}
                        {infos ? " · " + infos : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-sm font-medium t-success">
                      {formatCurrency(p.prixVenteDefaut)}
                    </span>
                  </button>
                  {p.conditionnements.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      disabled={p.stockDisponible < c.quantite}
                      className="mr-1 mt-1 rounded-xl border border-border px-3 py-2 text-xs disabled:opacity-50"
                      onClick={() => choisir(p, c)}
                    >
                      + {c.nom} de {quantiteEnMots(c.quantite, p.unite)} ·{" "}
                      {formatCurrency(prixVenteDe(c, p))}
                    </button>
                  ))}
                </div>
              ))}
              {resultats.length > limite && (
                <button
                  type="button"
                  className="app-btn-secondary w-full"
                  onClick={() => limiter((n) => n + 40)}
                >
                  Voir plus
                </button>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
