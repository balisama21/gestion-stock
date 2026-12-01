import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DataList } from "./DataList";
import { ProgressionPaiement } from "./ProgressionPaiement";
afterEach(cleanup);
it("la fiche regroupe les informations, conserve les valeurs nulles utiles et range la suppression", () => {
  const supprimer = vi.fn();
  render(
    <DataList
      items={[
        {
          id: "1",
          primary: "Dépense",
          details: [
            { label: "Montant", value: "120 Ar", prominent: true },
            { label: "Payé", value: "0 Ar", group: "Paiement" },
            { label: "Note", value: "", hideIfEmpty: true },
          ],
          actions: (
            <>
              <button className="app-btn-secondary">Modifier</button>
              <button className="app-btn-danger" onClick={supprimer}>
                Supprimer
              </button>
            </>
          ),
        },
      ]}
    />,
  );
  fireEvent.click(screen.getByText("Dépense"));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText("120 Ar")).toBeTruthy();
  expect(dialog.getByText("0 Ar")).toBeTruthy();
  expect(dialog.queryByText("Note")).toBeNull();
  expect(dialog.queryByText("Supprimer")).toBeNull();
  fireEvent.click(dialog.getByText("Plus"));
  fireEvent.click(dialog.getByText("Supprimer"));
  expect(supprimer).toHaveBeenCalledTimes(1);
});
it("la progression ne produit pas de pourcentage invalide et suit les règlements", () => {
  const { rerender } = render(<ProgressionPaiement paye={0} reste={0} />);
  expect(screen.queryByRole("progressbar")).toBeNull();
  rerender(<ProgressionPaiement paye={20000} reste={1000} />);
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("95");
  rerender(<ProgressionPaiement paye={21000} reste={0} />);
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
});
