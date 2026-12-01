// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  imprimerFeuille,
  poserPageDImpression,
  reglePage,
  retirerPageDImpression,
} from "./imprimer";

const regle = () => document.getElementById("page-d-impression-document")?.textContent ?? null;

const ticketDe = (hauteurPx: number) => {
  const t = document.createElement("div");
  Object.defineProperty(t, "offsetHeight", { value: hauteurPx });
  return t;
};

afterEach(() => {
  retirerPageDImpression();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("la page d'impression", () => {
  it("une feuille : A4 sans marge", () => {
    expect(reglePage(null)).toBe("size: A4; margin: 0;");
  });

  it("un rouleau : sa largeur et la hauteur du ticket, jamais « auto »", () => {
    // 378 px = 100 mm.
    expect(reglePage({ largeurMm: 80, ticket: ticketDe(378) })).toBe(
      "size: 80mm 103mm; margin: 0;",
    );
    expect(reglePage({ largeurMm: 58, ticket: null })).toBe("size: 58mm 297mm; margin: 0;");
  });

  it("reste posée après window.print() : Android rend la main avant la mise en pages", () => {
    vi.spyOn(window, "print").mockImplementation(() => {});
    imprimerFeuille({ largeurMm: 80, ticket: ticketDe(378) });
    expect(regle()).toContain("size: 80mm 103mm");
    // Une seule règle, remplacée à chaque document.
    poserPageDImpression(null);
    expect(document.querySelectorAll("#page-d-impression-document")).toHaveLength(1);
    expect(regle()).toContain("size: A4");
    retirerPageDImpression();
    expect(regle()).toBeNull();
  });

  it("avec une simple largeur : mesurée sur le reçu affiché, retirée après l'impression", () => {
    const recu = ticketDe(378);
    recu.className = "printable-receipt";
    document.body.appendChild(recu);
    let pendant: string | null = null;
    vi.spyOn(window, "print").mockImplementation(() => {
      pendant = regle();
    });
    imprimerFeuille(80);
    expect(pendant).toContain("size: 80mm 103mm");
    expect(regle()).not.toBeNull();
    window.dispatchEvent(new Event("afterprint"));
    expect(regle()).toBeNull();
  });
});
