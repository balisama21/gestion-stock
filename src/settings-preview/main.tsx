import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { ParametresView } from "../components/ParametresView";
import { ChampsPersoSaisie } from "../components/shared/ChampsPersonnalises";
import type { ChampPerso } from "../lib/champsPersonnalises";
import type { StoreSettings } from "../types";
import type { Personnalisation } from "../lib/personnalisation";
import type { SettingsTab } from "../components/settings/SettingsLayout";
import { REGLAGES_PAR_DEFAUT } from "../lib/prealerteStock";
import { role, store } from "./context";
import "../styles.css";

const query = new URLSearchParams(location.search);
const initial = {
  storeName: store.name,
  subtitle: "Objets et créations locales",
  address: "12 rue des Artisans, Antananarivo",
  phone: "034 00 000 00",
  email: "atelier@example.test",
  nifStat: "",
  currencySymbol: "Ar",
  tvaRate: 0,
  receiptFooter: "Merci pour votre visite !",
  suppliers: [],
} as unknown as StoreSettings;
const definition = {
  id: "demo-field",
  store_id: store.id,
  cle: "dossier",
  libelle: "Numéro de dossier",
  entite: "client",
  type: "texte",
  actif: true,
  obligatoire: false,
  ordre: 0,
} as ChampPerso;
const ok = async () => ({ error: null });
function Preview() {
  const [storeId, setStoreId] = useState(store.id);
  const [storeValues, setStoreValues] = useState<Record<string, StoreSettings>>({
    "demo-a": initial,
    "demo-b": { ...initial, storeName: "Boutique Tana", phone: "032 00 000 00" },
  });
  const settings = storeValues[storeId] || initial;
  const setSettings = (updater: (s: StoreSettings) => StoreSettings) =>
    setStoreValues((all) => ({ ...all, [storeId]: updater(all[storeId] || initial) }));
  const [personalValues, setPersonalValues] = useState<Record<string, Personnalisation>>({
    "demo-a": {
      modules: { clients: { masque: true, libelle: "Patients" } },
      rappels: { veilleHeure: 18, memeJourMinutes: 60 },
    },
    "demo-b": {},
  });
  const personnalisation = personalValues[storeId] || {};
  const setPersonnalisation = (p: Personnalisation) =>
    setPersonalValues((all) => ({ ...all, [storeId]: p }));
  const [fields, setFields] = useState([definition]);
  const [theme, setTheme] = useState<"light" | "dark">(query.has("sombre") ? "dark" : "light");
  const [locale, setLocale] = useState<"FR" | "US">("FR");
  const [failure, setFailure] = useState(false);
  document.documentElement.classList.toggle("dark", theme === "dark");
  const save = async (action: () => void) => {
    if (failure) throw new Error("Échec simulé : aucune modification enregistrée.");
    action();
  };
  const [alerts, setAlerts] = useState(REGLAGES_PAR_DEFAUT);
  return (
    <main className="mx-auto min-h-screen max-w-[1440px] bg-background p-4 text-foreground sm:p-6">
      <div className="mb-6 flex flex-wrap items-center gap-3 border-b border-border pb-3 text-xs text-muted-foreground">
        <label className="flex items-center gap-2">
          Boutique fictive
          <select
            aria-label="Boutique fictive"
            value={storeId}
            onChange={(e) => {
              store.id = e.target.value;
              store.name = storeValues[e.target.value].storeName;
              setStoreId(e.target.value);
            }}
          >
            <option value="demo-a">Atelier Ravinala</option>
            <option value="demo-b">Boutique Tana</option>
          </select>
        </label>
        <span>
          APERÇU LOCAL · données fictives · {role} · {store.id}
        </span>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={failure} onChange={(e) => setFailure(e.target.checked)} />
          Simuler un échec
        </label>
        <button
          className="app-btn-ghost"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          Clair / sombre
        </button>
      </div>
      {query.has("fiche") ? (
        <ChampsPersoSaisie
          definitions={fields}
          entite="client"
          valeurs={{ dossier: "DOS-0042" }}
          prefixe="demo"
          onChange={() => {}}
        />
      ) : (
        <ParametresView
          key={storeId}
          settings={settings}
          champsPersonnalises={storeId === "demo-a" ? fields : []}
          onAddChampPersonnalise={ok}
          onDeleteChampPersonnalise={ok}
          onUpdateChampPersonnalise={async (id, patch) => {
            if (failure) return { error: "Échec simulé" };
            setFields(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)));
            return { error: null };
          }}
          personnalisation={personnalisation}
          onSavePersonnalisation={(p) => save(() => setPersonnalisation(p))}
          alertesStock={{
            reglages: alerts,
            produits: [],
            chargement: false,
            enregistrer: async (p) => {
              if (failure) return { error: "Échec simulé" };
              setAlerts(p);
              return { error: null };
            },
          }}
          personnesExternes={[]}
          onAddPersonneExterne={async () => ({ personne: null, error: null })}
          onUpdatePersonneExterne={ok}
          categories={
            query.has("listes")
              ? ["Alimentation", "Hygiène et entretien de la maison", "Emballages"].map(
                  (nom, ordre) => ({
                    id: "demo-categorie-" + ordre,
                    nom,
                    ordre,
                    actif: true,
                    usage: "produit",
                    parent_id: null,
                    store_id: storeId,
                    taux_marge: null,
                    created_by: null,
                    created_at: "2026-01-01T00:00:00Z",
                    updated_at: "2026-01-01T00:00:00Z",
                  }),
                )
              : []
          }
          compteParValeur={{}}
          onAddCategorie={async () => ({ categorie: null, error: null })}
          onUpdateCategorie={ok}
          onDeleteCategorie={ok}
          onUpdateSettings={(p) => save(() => setSettings((s) => ({ ...s, ...p })))}
          sales={[]}
          products={[]}
          sellers={[]}
          onDeleteSeller={() => {}}
          locale={locale}
          setLocale={setLocale}
          capital={{} as any}
          onDownloadExcel={() => {}}
          theme={theme}
          setTheme={setTheme}
          isPlatformAdmin={role === "admin"}
          currentUserId="demo-user"
          sectionInitiale={(query.get("section") || undefined) as SettingsTab | undefined}
          onQuitter={() => {
            location.href = "/settings-preview/";
          }}
          parametres={{}}
          onSaveParametre={ok}
          devises={
            {
              catalogue: [],
              devises: [],
              historique: [],
              principale: "MGA",
              fichePrincipale: null,
              chargement: false,
              verrouillee: false,
              definirPrincipale: ok,
              ajouter: ok,
              modifier: ok,
              retirer: ok,
              creerDevise: ok,
              supprimerDevise: ok,
              actualiser: ok,
            } as any
          }
        />
      )}
      <Toaster />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Preview />);
