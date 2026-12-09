import React, { useState } from "react";
import type { ChampPerso } from "../../lib/champsPersonnalises";
import { MODULES_PERSONNALISABLES, type Personnalisation } from "../../lib/personnalisation";
import { SettingsAdvanced } from "./primitives";

/** Maintenance des choix existants. Aucun champ ni module n'est créé ou supprimé ici. */
export function ExistingSettings({
  champs,
  personnalisation,
  onUpdate,
  onSave,
  initialOpen = false,
}: {
  champs: ChampPerso[];
  personnalisation: Personnalisation;
  onUpdate: (
    id: string,
    patch: { actif?: boolean; libelle?: string },
  ) => Promise<{ error: string | null }>;
  onSave: (p: Personnalisation) => Promise<void> | void;
  initialOpen?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await action();
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  };
  const modules = MODULES_PERSONNALISABLES.filter((m) => {
    const r = personnalisation.modules?.[m.cle];
    return r?.masque || r?.libelle;
  });
  const restore = (cle: string, part: "masque" | "libelle") =>
    run(async () => {
      const modules = {
        ...personnalisation.modules,
        [cle]: { ...personnalisation.modules?.[cle] },
      };
      delete modules[cle][part];
      await onSave({ ...personnalisation, modules });
    });
  return (
    <SettingsAdvanced
      description="Entretenir les champs et les modules déjà personnalisés."
      initialOpen={initialOpen}
    >
      <p className="text-sm text-muted-foreground">
        Ces actions concernent cette boutique. Les valeurs des fiches restent conservées.
      </p>
      {error && (
        <p role="alert" className="text-sm t-danger">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="text-sm t-success">
          Modification enregistrée.
        </p>
      )}
      <h3 className="font-semibold">Modules déjà personnalisés</h3>
      {modules.length === 0 && (
        <p className="text-sm text-muted-foreground">Aucun module à rétablir.</p>
      )}
      <ul className="divide-y divide-border">
        {modules.map((m) => {
          const r = personnalisation.modules![m.cle];
          return (
            <li
              key={m.cle}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="min-w-0 text-sm">
                {r.libelle || m.libelleParDefaut}
                <span className="block text-xs text-muted-foreground">
                  {r.masque ? "Masqué dans les menus" : "Visible"}
                </span>
              </span>
              <div className="flex flex-wrap gap-2">
                {r.masque && (
                  <button
                    className="app-btn-secondary"
                    disabled={busy}
                    onClick={() => restore(m.cle, "masque")}
                  >
                    Réafficher {m.libelleParDefaut}
                  </button>
                )}
                {r.libelle && (
                  <button
                    className="app-btn-ghost"
                    disabled={busy}
                    onClick={() => restore(m.cle, "libelle")}
                  >
                    Rétablir le nom « {m.libelleParDefaut} »
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <h3 className="font-semibold">Champs déjà présents dans les fiches</h3>
      {champs.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucun champ personnalisé dans cette boutique.
        </p>
      )}
      <div className="divide-y divide-border">
        {champs.map((champ) => (
          <form
            key={`${champ.id}:${champ.libelle}`}
            className="space-y-2 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              const libelle = String(new FormData(e.currentTarget).get("libelle") ?? "").trim();
              if (!libelle || libelle === champ.libelle) return;
              void run(async () => {
                const r = await onUpdate(champ.id, { libelle });
                if (r.error) throw new Error(r.error);
              });
            }}
          >
            <label htmlFor={`existing-${champ.id}`} className="block text-sm font-medium">
              {champ.libelle} · {champ.entite}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id={`existing-${champ.id}`}
                name="libelle"
                required
                defaultValue={champ.libelle}
                className="app-field min-w-0 flex-1"
              />
              <button type="submit" disabled={busy} className="app-btn-primary">
                Enregistrer le nom
              </button>
              <button
                type="button"
                disabled={busy}
                className="app-btn-ghost"
                onClick={() =>
                  run(async () => {
                    const r = await onUpdate(champ.id, { actif: !champ.actif });
                    if (r.error) throw new Error(r.error);
                  })
                }
              >
                {champ.actif ? "Masquer à la saisie" : "Réafficher à la saisie"}
              </button>
            </div>
          </form>
        ))}
      </div>
    </SettingsAdvanced>
  );
}
