import { StrictMode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BesoinDonnees } from "../registry";
import { useDashboardData } from "./useDashboardData";

type Reponse = { data: unknown[] | null; error: unknown };
type Lecture = {
  table: string;
  boutique: string;
  signal?: AbortSignal;
  page?: [number, number];
  resolve: (v: Reponse) => void;
  reject: (raison: unknown) => void;
};

const { lectures } = vi.hoisted(() => ({ lectures: [] as Lecture[] }));

vi.mock("../../../lib/supabase", () => ({
  supabase: {
    from(table: string) {
      let boutique = "";
      let signal: AbortSignal | undefined;
      let page: [number, number] | undefined;
      const requete = {
        select: () => requete,
        eq: (colonne: string, valeur: string) => {
          if (colonne === "store_id") boutique = valeur;
          return requete;
        },
        gte: () => requete,
        order: () => requete,
        range: (a: number, b: number) => {
          page = [a, b];
          return requete;
        },
        limit: () => requete,
        abortSignal: (s: AbortSignal) => {
          signal = s;
          return requete;
        },
        then: (resolve: (v: Reponse) => void, reject: (raison: unknown) => void) => {
          // Transport volontairement non coopératif : même après un abort
          // il peut terminer, pour vérifier qu'aucune ancienne réponse ne passe.
          lectures.push({ table, boutique, signal, page, resolve, reject });
        },
      };
      return requete;
    },
  },
}));

const PERIODE = { debut: "2026-09-01", fin: "2026-09-30" };
const DEUX_SOURCES = new Set<BesoinDonnees>(["mouvements", "journal"]);
const JOURNAL = new Set<BesoinDonnees>(["journal"]);
const AUCUNE = new Set<BesoinDonnees>();
const MOUVEMENT = {
  id: "mouvement-demo",
  product_id: "produit-demo",
  type_mouvement: "achat",
  stock_actuel_delta: 2,
  created_at: "2026-09-04T12:00:00Z",
};

const attendre = (n: number) => waitFor(() => expect(lectures).toHaveLength(n));
const reponses = async (liste: Lecture[], id: number) => {
  await act(async () => {
    for (const l of liste) {
      l.resolve({
        data: l.table === "journal_activite" ? [{ id }] : [MOUVEMENT],
        error: null,
      });
    }
  });
};

afterEach(() => {
  cleanup();
  lectures.length = 0;
});

describe("Lectures du tableau de bord v2", () => {
  it("ne lance qu'une requête par source quand React rejoue l'effet à l'ouverture", async () => {
    const { result } = renderHook(() => useDashboardData("demo-a", PERIODE, DEUX_SOURCES), {
      wrapper: StrictMode,
    });
    await attendre(2);
    expect(lectures.map((l) => l.table).sort()).toEqual(["journal_activite", "stock_movements"]);
    await reponses(lectures, 1);
    expect(lectures).toHaveLength(2);
    expect(result.current.chargement).toBe(false);
    expect(result.current.mouvements).toEqual([MOUVEMENT]);
    expect(result.current.journal).toEqual([{ id: 1 }]);
  });

  it("annule les deux lectures en quittant et relit sur un vrai retour dans la même boutique", async () => {
    const premier = renderHook(() => useDashboardData("demo-a", PERIODE, DEUX_SOURCES));
    await attendre(2);
    const ancien = lectures.slice();
    premier.unmount();
    expect(ancien.every((l) => l.signal?.aborted)).toBe(true);

    const retour = renderHook(() => useDashboardData("demo-a", PERIODE, DEUX_SOURCES));
    await attendre(4);
    await reponses(lectures.slice(2), 2);
    await reponses(ancien, 1);
    expect(retour.result.current.journal).toEqual([{ id: 2 }]);
  });

  it("n'envoie pas la page de stock suivante après la fermeture, même si la page en cours se termine", async () => {
    const { unmount } = renderHook(() => useDashboardData("demo-a", PERIODE, DEUX_SOURCES));
    await attendre(2);
    const stock = lectures.find(({ table }) => table === "stock_movements")!;
    const journal = lectures.find(({ table }) => table === "journal_activite")!;
    expect(stock.page).toEqual([0, 999]);
    unmount();
    await act(async () => {
      stock.resolve({ data: Array.from({ length: 1000 }, () => MOUVEMENT), error: null });
      journal.resolve({ data: [], error: null });
    });
    expect(lectures).toHaveLength(2);
  });

  it("change de boutique sans afficher la réponse précédente et ne lit pas une source masquée", async () => {
    const hook = renderHook(({ id, besoins }) => useDashboardData(id, PERIODE, besoins), {
      initialProps: { id: "demo-a", besoins: DEUX_SOURCES },
    });
    await attendre(2);
    const ancien = lectures.slice();
    hook.rerender({ id: "demo-b", besoins: JOURNAL });
    await attendre(3);
    expect(ancien.every((l) => l.signal?.aborted)).toBe(true);
    expect(lectures.slice(2).map((l) => [l.table, l.boutique])).toEqual([
      ["journal_activite", "demo-b"],
    ]);
    await reponses(lectures.slice(2), 2);
    await reponses(ancien, 1);
    expect(hook.result.current.journal).toEqual([{ id: 2 }]);
    expect(hook.result.current.mouvements).toEqual([]);
  });

  it("force une lecture fraîche quand l'utilisateur recharge, sans réutiliser de résultat", async () => {
    const { result } = renderHook(() => useDashboardData("demo-a", PERIODE, DEUX_SOURCES));
    await attendre(2);
    const ancien = lectures.slice();
    await act(async () => result.current.recharger());
    await attendre(4);
    expect(ancien.every((l) => l.signal?.aborted)).toBe(true);
    await reponses(lectures.slice(2), 2);
    await reponses(ancien, 1);
    expect(result.current.journal).toEqual([{ id: 2 }]);
  });

  it("délivre le stock même si la lecture du journal échoue", async () => {
    const { result } = renderHook(() => useDashboardData("demo-a", PERIODE, DEUX_SOURCES));
    await attendre(2);
    await act(async () => {
      lectures.find(({ table }) => table === "journal_activite")!.reject(new Error("Indisponible"));
      lectures
        .find(({ table }) => table === "stock_movements")!
        .resolve({
          data: [MOUVEMENT],
          error: null,
        });
    });
    expect(result.current.mouvements).toEqual([MOUVEMENT]);
    expect(result.current.erreurs).toEqual({ mouvements: null, journal: "Indisponible" });
    expect(result.current.chargement).toBe(false);
  });

  it("ne laisse pas de lecture active quand il n'y a plus de carte qui en a besoin", async () => {
    const hook = renderHook((besoins) => useDashboardData("demo-a", PERIODE, besoins), {
      initialProps: DEUX_SOURCES,
    });
    await attendre(2);
    hook.rerender(AUCUNE);
    await reponses(lectures, 3);
    expect(lectures.every((l) => l.signal?.aborted)).toBe(true);
    expect(lectures).toHaveLength(2);
    expect(hook.result.current.chargement).toBe(false);
    expect(hook.result.current.luA).toBe(null);
    expect(hook.result.current.journal).toEqual([]);
  });
});
