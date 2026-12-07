import { useId, type ReactNode } from "react";
import { ChevronDown, Search } from "lucide-react";
import carnet from "./repertoire-fournisseurs-carnet.webp";
import colis from "./repertoire-fournisseurs-colis.webp";
import facture from "./repertoire-fournisseurs-facture.webp";
import mallette from "./repertoire-prestataires-mallette.webp";
import atelier from "./repertoire-prestataires-atelier.webp";
import devis from "./repertoire-prestataires-devis.webp";
import "./repertoire-professionnels.css";

type Statut = "tous" | "actifs" | "inactifs";

export function RepertoireFiltres({
  search,
  onSearch,
  placeholder,
  filtre,
  onFiltre,
  total,
  actifs,
}: {
  search: string;
  onSearch: (search: string) => void;
  placeholder: string;
  filtre: Statut;
  onFiltre: (statut: Statut) => void;
  total: number;
  actifs: number;
}) {
  return (
    <div className="repro-filtres" role="group" aria-label="Filtres du répertoire">
      <label className="repro-champ repro-recherche">
        <span>Rechercher</span>
        <span className="repro-saisie">
          <Search aria-hidden="true" />
          <input
            type="search"
            value={search}
            placeholder={placeholder}
            onChange={(event) => onSearch(event.target.value)}
          />
        </span>
      </label>
      <label className="repro-champ repro-statut">
        <span>Afficher</span>
        <span className="repro-saisie">
          <select value={filtre} onChange={(event) => onFiltre(event.target.value as Statut)}>
            <option value="tous">Tous ({total})</option>
            <option value="actifs">Actifs ({actifs})</option>
            <option value="inactifs">Inactifs ({total - actifs})</option>
          </select>
          <ChevronDown aria-hidden="true" />
        </span>
      </label>
      {(search !== "" || filtre !== "tous") && (
        <button
          type="button"
          className="repro-reset"
          onClick={() => {
            onSearch("");
            onFiltre("tous");
          }}
        >
          Réinitialiser
        </button>
      )}
    </div>
  );
}

export function RepertoireListe({
  titre,
  count,
  children,
}: {
  titre: string;
  count: number;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="repro-liste" aria-labelledby={id}>
      <header className="repro-liste-titre">
        <h3 id={id}>{titre}</h3>
        <p aria-live="polite">
          {count} {count === 1 ? "résultat" : "résultats"}
        </p>
      </header>
      {children}
    </section>
  );
}

const illustrations = {
  fournisseurs: [carnet, colis, facture],
  prestataires: [mallette, atelier, devis],
};

export function RepertoireReperes({
  variant,
  items,
}: {
  variant: keyof typeof illustrations;
  items: readonly { label: string; value: ReactNode; detail?: string }[];
}) {
  return (
    <ul className="repro-reperes" aria-label="Repères du répertoire">
      {items.map((item, index) => (
        <li key={item.label} className="repro-repere" data-index={index}>
          <div>
            <p className="repro-repere-titre">{item.label}</p>
            <p className="repro-repere-valeur">{item.value}</p>
            {item.detail && <p className="repro-repere-detail">{item.detail}</p>}
          </div>
          {illustrations[variant][index] && (
            <img
              src={illustrations[variant][index]}
              alt=""
              aria-hidden="true"
              width="280"
              height="220"
            />
          )}
        </li>
      ))}
    </ul>
  );
}
