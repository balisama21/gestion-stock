import { type ReactNode } from "react";
import { ChevronDown, Search } from "lucide-react";
import "./parcours-lecture.css";

const visuels = import.meta.glob("./parcours-*.webp", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export function ParcoursReperes({
  page,
  items,
}: {
  page: "paiements" | "devis" | "commandes" | "livraisons";
  items: readonly { label: string; value: ReactNode; detail?: string }[];
}) {
  return (
    <ul className="parcours-reperes" aria-label="Repères de la page">
      {items.map((item, index) => {
        const photo = visuels[`./parcours-${page}-${index + 1}.webp`];
        return (
          <li key={item.label} className="parcours-repere" data-ton={index}>
            <div className="min-w-0">
              <p className="parcours-repere-titre">{item.label}</p>
              <p className="parcours-repere-valeur">{item.value}</p>
              {item.detail && <p className="parcours-repere-detail">{item.detail}</p>}
            </div>
            {photo && <img src={photo} width={280} height={220} alt="" aria-hidden="true" />}
          </li>
        );
      })}
    </ul>
  );
}

export function ParcoursFiltres({
  search,
  onSearch,
  placeholder,
  children,
  onReset,
}: {
  search: string;
  onSearch: (text: string) => void;
  placeholder: string;
  children?: ReactNode;
  onReset?: (() => void) | null | false;
}) {
  return (
    <div className="parcours-filtres" role="group" aria-label="Recherche et filtres">
      <label className="parcours-champ parcours-recherche">
        <span>Rechercher</span>
        <span className="parcours-saisie">
          <Search aria-hidden="true" />
          <input
            type="search"
            value={search}
            placeholder={placeholder}
            onChange={(e) => onSearch(e.target.value)}
          />
        </span>
      </label>
      {children}
      {onReset && (
        <button type="button" className="parcours-reset" onClick={onReset}>
          Réinitialiser
        </button>
      )}
    </div>
  );
}

export function ParcoursSelect<T extends string>({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  children: ReactNode;
}) {
  return (
    <label className="parcours-champ parcours-select">
      <span>{label}</span>
      <span className="parcours-saisie">
        <select value={value} onChange={(e) => onChange(e.target.value as T)}>
          {children}
        </select>
        <ChevronDown aria-hidden="true" />
      </span>
    </label>
  );
}
