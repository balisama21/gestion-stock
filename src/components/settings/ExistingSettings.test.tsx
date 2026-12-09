import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ExistingSettings } from "./ExistingSettings";
import { ChampsPersoSaisie } from "../shared/ChampsPersonnalises";
import type { ChampPerso } from "../../lib/champsPersonnalises";
import type { Personnalisation } from "../../lib/personnalisation";

const champ = {
  id: "c1",
  cle: "dossier",
  libelle: "Dossier",
  entite: "client",
  type: "texte",
  actif: true,
  obligatoire: false,
  ordre: 0,
} as ChampPerso;
const original: Personnalisation = {
  modules: { clients: { masque: true, libelle: "Patients" } },
  rappels: { veilleHeure: 17, memeJourMinutes: 60 },
};
afterEach(cleanup);

describe("maintenance des réglages existants", () => {
  it("réaffiche un module sans changer son nom, les rappels, l'autre boutique ou la valeur d'une fiche", async () => {
    const stores = { a: structuredClone(original), b: structuredClone(original) };
    function Harness() {
      const [p, setP] = useState(stores.a);
      return (
        <>
          <ExistingSettings
            champs={[champ]}
            personnalisation={p}
            initialOpen
            onUpdate={vi.fn()}
            onSave={async (next) => {
              stores.a = next;
              setP(next);
            }}
          />
          <ChampsPersoSaisie
            definitions={[champ]}
            entite="client"
            valeurs={{ dossier: "DOS-42" }}
            prefixe="fiche"
            onChange={vi.fn()}
          />
        </>
      );
    }
    const { unmount } = render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Réafficher Clients" }));
    await screen.findByText("Modification enregistrée.");
    expect(stores.a.modules?.clients).toEqual({ libelle: "Patients" });
    expect(stores.a.rappels).toEqual(original.rappels);
    expect(stores.b).toEqual(original);
    expect(screen.getByDisplayValue("DOS-42")).toBeTruthy();
    unmount();
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "Réafficher Clients" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Rétablir le nom/ }));
    await waitFor(() => expect(stores.a.modules?.clients).toEqual({}));
  });
  it("un échec ne prétend pas avoir enregistré et permet de réessayer", async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("Échec simulé"))
      .mockResolvedValueOnce(undefined);
    render(
      <ExistingSettings
        champs={[champ]}
        personnalisation={original}
        onUpdate={vi.fn()}
        onSave={save}
        initialOpen
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Réafficher Clients" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Échec simulé");
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Réafficher Clients" }));
    await screen.findByRole("status");
    expect(save).toHaveBeenCalledTimes(2);
  });
  it("renomme seulement la définition, jamais la clé ni les valeurs de fiches", async () => {
    const update = vi.fn().mockResolvedValue({ error: null });
    render(
      <ExistingSettings
        champs={[champ]}
        personnalisation={{}}
        onUpdate={update}
        onSave={vi.fn()}
        initialOpen
      />,
    );
    fireEvent.change(screen.getByLabelText("Dossier · client"), {
      target: { value: "Numéro de dossier" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le nom" }));
    await screen.findByRole("status");
    expect(update).toHaveBeenCalledExactlyOnceWith("c1", { libelle: "Numéro de dossier" });
  });
});
