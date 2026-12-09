import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

/**
 * L'AJOUT DEPUIS UN FORMULAIRE NE DOIT PAS LE REFERMER.
 *
 * `loading` remplace toute l'application par l'écran d'attente. Il se
 * relevait à chaque rechargement — donc après chaque ajout — et l'écran
 * ouvert était démonté : la fiche d'achat en cours se refermait au
 * moment même où l'on venait d'y créer un fournisseur. Ces tests
 * tiennent la promesse inverse : un rafraîchissement est silencieux, et
 * la ligne créée est dans la liste avant même la relecture.
 */

const base = vi.hoisted(() => {
  const etat = {
    tables: {} as Record<string, Record<string, unknown>[]>,
    /** Tant qu'elle n'est pas résolue, les lectures attendent : une connexion lente. */
    retenue: null as Promise<void> | null,
    bloquer: null as ((table: string, boutique: unknown) => Promise<void> | undefined) | null,
    erreurs: {} as Record<string, string>,
    lectures: [] as { table: string; boutique: unknown }[],
    compteur: 0,
  };

  const requete = (table: string) => {
    let ligne: Record<string, unknown> | null = null;
    const filtres = new Map<string, unknown>();
    let tranche = [0, Infinity];
    const b: Record<string, unknown> = {};
    const soi = () => b;
    Object.assign(b, {
      select: soi,
      eq: (cle: string, valeur: unknown) => {
        filtres.set(cle, valeur);
        return b;
      },
      order: soi,
      limit: soi,
      single: soi,
      like: soi,
      range: (debut: number, fin: number) => {
        tranche = [debut, fin + 1];
        return b;
      },
      insert: (l: Record<string, unknown>) => {
        ligne = { id: `id-${++etat.compteur}`, ...l };
        return b;
      },
      then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => {
        const executer = async () => {
          if (ligne) {
            (etat.tables[table] ??= []).push(ligne);
            return { data: ligne, error: null };
          }
          const boutique = filtres.get("store_id");
          etat.lectures.push({ table, boutique });
          const error = etat.erreurs[table];
          const data = (etat.tables[table] ?? [])
            .filter((l) => [...filtres].every(([cle, valeur]) => l[cle] === valeur))
            .slice(tranche[0], tranche[1]);
          await (etat.bloquer?.(table, boutique) ?? etat.retenue);
          return error ? { data: null, error: { message: error } } : { data, error: null };
        };
        return executer().then(ok, ko);
      },
    });
    return b;
  };

  return { etat, supabase: { from: requete, rpc: vi.fn() } };
});

vi.mock("../lib/supabase", () => ({ supabase: base.supabase }));

import { ajouterSiAbsente, useStoreData } from "./useStoreData";

afterEach(() => {
  cleanup();
  base.etat.tables = {};
  base.etat.retenue = null;
  base.etat.bloquer = null;
  base.etat.erreurs = {};
  base.etat.lectures = [];
});

const monter = async () => {
  const rendu = renderHook(() => useStoreData("boutique-1", "moi"));
  await waitFor(() => expect(rendu.result.current.donneesPrincipalesPretes).toBe(true));
  return rendu;
};

describe("le rafraîchissement après un ajout", () => {
  it("ne relève pas l'écran de chargement", async () => {
    const { result } = await monter();

    let relacher!: () => void;
    base.etat.retenue = new Promise<void>((r) => (relacher = r));

    await act(async () => {
      await result.current.addSupplier({ nom: "Grossiste Analakely" });
    });

    // La relecture est en cours, et l'application reste affichée.
    expect(result.current.loading).toBe(false);

    await act(async () => relacher());
    expect(result.current.loading).toBe(false);
  });

  it("met la fiche créée dans la liste sans attendre la relecture", async () => {
    const { result } = await monter();
    base.etat.retenue = new Promise<void>(() => {}); // la relecture ne revient jamais

    let id: string | undefined;
    await act(async () => {
      const r = await result.current.addSupplier({ nom: "Grossiste Analakely" });
      id = r.supplier?.id;
    });

    expect(id).toBeTruthy();
    expect(result.current.suppliers.map((s) => s.id)).toContain(id);
  });

  it("fait de même pour les catégories, les clients et les personnes", async () => {
    const { result } = await monter();
    base.etat.retenue = new Promise<void>(() => {});

    await act(async () => {
      await result.current.addCategorie({ nom: "Quincaillerie", usage: "produit" });
      await result.current.addClient({ nom: "Rasoa" });
      await result.current.addPersonneExterne({ nom: "Lanto", telephone: "034" } as never);
    });

    expect(result.current.categories.map((c) => c.nom)).toContain("Quincaillerie");
    expect(result.current.clients.map((c) => c.nom)).toContain("Rasoa");
    expect(result.current.personnesExternes.map((p) => p.nom)).toContain("Lanto");
  });

  it("annonce bien le tout premier chargement", () => {
    base.etat.retenue = new Promise<void>(() => {});
    const { result } = renderHook(() => useStoreData("boutique-1", "moi"));
    expect(result.current.loading).toBe(true);
  });
});

function retenir() {
  let relacher!: () => void;
  const attente = new Promise<void>((r) => {
    relacher = r;
  });
  return { attente, relacher };
}

const boutique1 = (id: string) => ({ id, store_id: "boutique-1" });
const ids = (lignes: { id: string }[]) => lignes.map((l) => l.id);

describe("les lectures initiales par boutique et compte", () => {
  it("rend les 23 sources principales sans attendre les 3 détails", async () => {
    const service = retenir();
    const facture = retenir();
    const salaire = retenir();
    base.etat.tables = {
      products: [boutique1("produit-1")],
      paiements_salaire: [boutique1("paiement-salaire-1")],
      custom_field_definitions: [boutique1("champ-1")],
      provider_services: [boutique1("service-1")],
      supplier_invoice_items: [boutique1("ligne-1")],
      salaires: [boutique1("fiche-salaire-1")],
    };
    const retards: Record<string, Promise<void>> = {
      provider_services: service.attente,
      supplier_invoice_items: facture.attente,
      salaires: salaire.attente,
    };
    base.etat.bloquer = (table) => retards[table];
    const { result } = await monter();
    expect(base.etat.lectures).toHaveLength(26);
    expect(base.etat.lectures.filter((l) => !retards[l.table])).toHaveLength(23);
    expect(result.current.loading).toBe(false);
    expect(ids(result.current.products)).toEqual(["produit-1"]);
    expect(ids(result.current.paiementsSalaire)).toEqual(["paiement-salaire-1"]);
    expect(ids(result.current.customFields)).toEqual(["champ-1"]);
    expect(
      Object.values(result.current.lecturesSecondaires).every((l) => l.statut === "chargement"),
    ).toBe(true);
    await act(async () => facture.relacher());
    expect(ids(result.current.supplierInvoiceItems)).toEqual(["ligne-1"]);
    expect(result.current.lecturesSecondaires.supplierInvoiceItems.statut).toBe("prete");
    expect(result.current.lecturesSecondaires.salaires.statut).toBe("chargement");
    await act(async () => {
      service.relacher();
      salaire.relacher();
    });
    expect(ids(result.current.providerServices)).toEqual(["service-1"]);
    expect(ids(result.current.salaires)).toEqual(["fiche-salaire-1"]);
  });

  it("garde le snapshot de l'éditeur pendant un refresh qui attend les détails", async () => {
    base.etat.tables = {
      supplier_invoices: [boutique1("ancienne-facture")],
      supplier_invoice_items: [boutique1("ancienne-ligne")],
    };
    const { result } = await monter();
    const blocage = retenir();
    base.etat.tables = {
      supplier_invoices: [boutique1("nouvelle-facture")],
      supplier_invoice_items: [boutique1("nouvelle-ligne")],
    };
    base.etat.bloquer = (table) =>
      table === "supplier_invoice_items" ? blocage.attente : undefined;
    let termine = false;
    let refresh!: Promise<void>;
    await act(async () => {
      refresh = result.current.refresh().then(() => {
        termine = true;
      });
    });
    expect(termine).toBe(false);
    expect(result.current.loading).toBe(false);
    expect(ids(result.current.supplierInvoices)).toEqual(["ancienne-facture"]);
    expect(ids(result.current.supplierInvoiceItems)).toEqual(["ancienne-ligne"]);
    await act(async () => {
      blocage.relacher();
      await refresh;
    });
    expect(termine).toBe(true);
    expect(ids(result.current.supplierInvoices)).toEqual(["nouvelle-facture"]);
    expect(ids(result.current.supplierInvoiceItems)).toEqual(["nouvelle-ligne"]);
  });

  it("distingue l'erreur d'un détail de la liste vide autorisée", async () => {
    base.etat.erreurs = { provider_services: "Permission refusée" };
    const { result } = await monter();
    expect(result.current.error).toBeNull();
    expect(result.current.lecturesSecondaires.providerServices).toEqual({
      statut: "erreur",
      erreur: "Permission refusée",
    });
    expect(result.current.lecturesSecondaires.supplierInvoiceItems.statut).toBe("prete");
    expect(result.current.supplierInvoiceItems).toEqual([]);
    base.etat.erreurs = {};
    base.etat.tables.provider_services = [boutique1("service-réessayé")];
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.lecturesSecondaires.providerServices.statut).toBe("prete");
    expect(ids(result.current.providerServices)).toEqual(["service-réessayé"]);
  });

  it("ne valide pas un premier bilan partiel, puis se rétablit au nouvel essai", async () => {
    base.etat.tables = { products: [boutique1("produit-1")] };
    base.etat.erreurs = { sales: "Lecture interrompue" };
    const { result } = renderHook(() => useStoreData("boutique-1", "moi"));
    await waitFor(() => expect(result.current.error).toBe("Lecture interrompue"));
    expect(result.current.loading).toBe(false);
    expect(result.current.donneesPrincipalesPretes).toBe(false);
    expect(result.current.products).toEqual([]);
    base.etat.erreurs = {};
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.donneesPrincipalesPretes).toBe(true);
    expect(ids(result.current.products)).toEqual(["produit-1"]);
  });

  it("conserve le dernier snapshot principal complet si une relecture échoue", async () => {
    base.etat.tables = { products: [boutique1("produit-1")], sales: [boutique1("vente-1")] };
    const { result } = await monter();
    base.etat.tables.products = [boutique1("produit-2")];
    base.etat.erreurs = { sales: "Lecture interrompue" };
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.donneesPrincipalesPretes).toBe(true);
    expect(result.current.error).toBe("Lecture interrompue");
    expect(ids(result.current.products)).toEqual(["produit-1"]);
    expect(ids(result.current.sales)).toEqual(["vente-1"]);
  });

  it("rejette la réponse tardive et le callback de l'ancienne boutique", async () => {
    const ancien = retenir();
    base.etat.tables = {
      products: [boutique1("produit-a"), { id: "produit-b", store_id: "boutique-2" }],
      salaires: [boutique1("salaire-a"), { id: "salaire-b", store_id: "boutique-2" }],
    };
    base.etat.bloquer = (_table, boutique) =>
      boutique === "boutique-1" ? ancien.attente : undefined;
    const { result, rerender } = renderHook(({ boutique }) => useStoreData(boutique, "moi"), {
      initialProps: { boutique: "boutique-1" },
    });
    const refreshA = result.current.refresh;
    await waitFor(() => expect(base.etat.lectures).toHaveLength(26));
    rerender({ boutique: "boutique-2" });
    await waitFor(() => expect(result.current.donneesPrincipalesPretes).toBe(true));
    await act(async () => {
      ancien.relacher();
      await refreshA();
    });
    expect(base.etat.lectures).toHaveLength(52);
    expect(ids(result.current.products)).toEqual(["produit-b"]);
    expect(ids(result.current.salaires)).toEqual(["salaire-b"]);
  });

  it("efface la disponibilité du même magasin quand le compte connecté change", async () => {
    base.etat.tables = { products: [boutique1("produit-compte-a")] };
    const { result, rerender } = renderHook(({ user }) => useStoreData("boutique-1", user), {
      initialProps: { user: "compte-a" },
    });
    await waitFor(() => expect(result.current.donneesPrincipalesPretes).toBe(true));
    const ancien = retenir();
    base.etat.retenue = ancien.attente;
    let refresh!: Promise<void>;
    await act(async () => {
      refresh = result.current.refresh();
    });
    base.etat.tables = { products: [boutique1("produit-compte-b")] };
    const suivant = retenir();
    base.etat.retenue = suivant.attente;
    rerender({ user: "compte-b" });
    expect(result.current.loading).toBe(true);
    expect(result.current.products).toEqual([]);
    expect(result.current.lecturesSecondaires.salaires.statut).toBe("chargement");
    await act(async () => {
      suivant.relacher();
    });
    expect(ids(result.current.products)).toEqual(["produit-compte-b"]);
    await act(async () => {
      ancien.relacher();
      await refresh;
    });
    expect(ids(result.current.products)).toEqual(["produit-compte-b"]);
  });
});

describe("ajouterSiAbsente", () => {
  it("n'ajoute pas deux fois la même ligne", () => {
    const liste = [{ id: "a" }];
    expect(ajouterSiAbsente(liste, { id: "a" })).toBe(liste);
    expect(ajouterSiAbsente(liste, { id: "b" })).toEqual([{ id: "a" }, { id: "b" }]);
  });
});
