import { canAutoFocusInput } from "../../lib/inputFocus";
import { SettingsPageTitle } from "./primitives";
import "./settings.css";
import React, { useState, useRef, useEffect } from "react";
import { useAuth } from "../../hooks/useAuth";
import {
  BellRing,
  User,
  Shield,
  Store,
  Users,
  CreditCard,
  Bell,
  FileText,
  Settings as SettingsIcon,
  Calculator,
  ListChecks,
  PackageSearch,
  ArrowLeft,
  SlidersHorizontal,
  Leaf,
  Quote,
  Images,
  LayoutPanelTop,
  Sparkles,
  LockKeyhole,
} from "lucide-react";

export type SettingsTab =
  | "metier"
  | "compte"
  | "securite"
  | "boutique"
  | "documents"
  | "equipe"
  | "paiement"
  | "notifications"
  | "preferences"
  | "champs"
  | "vocabulaire"
  | "rappels"
  | "alertes-stock"
  | "categories"
  | "prix"
  | "inspiration"
  | "phrases"
  | "photos-haut"
  | "photos-sections"
  | "annuaire-admin"
  | "ia";

interface TabDef {
  id: SettingsTab;
  label: string;
  /** Résumé d'une ligne, affiché sous le libellé dans la barre latérale. */
  hint: string;
  keywords?: string;
  icon: React.ReactNode;
  ownerOnly: boolean;
  /** Réservé à l'administrateur de la plateforme, quelle que soit la boutique. */
  adminOnly?: boolean;
  annuaireOnly?: boolean;
}

interface GroupDef {
  title: string;
  tabs: TabDef[];
}

/**
 * Réglages personnels d'abord, réglages de la boutique ensuite.
 *
 * Ce découpage n'est pas seulement visuel : il correspond exactement à la
 * frontière de permissions. Un collaborateur avec la permission
 * "settings" ne voit que le premier groupe — le second est réservé au
 * propriétaire, quelle que soit la permission accordée. Accorder l'accès
 * aux réglages personnels ne doit jamais ouvrir la gestion de toute la
 * boutique.
 */
const GROUPS: GroupDef[] = [
  {
    title: "Personnel",
    tabs: [
      {
        id: "compte",
        label: "Mon compte",
        hint: "Nom, e-mail, téléphone",
        icon: <User className="w-4 h-4" />,
        ownerOnly: false,
      },
      {
        id: "securite",
        label: "Sécurité",
        hint: "Code PIN, mot de passe",
        icon: <Shield className="w-4 h-4" />,
        ownerOnly: false,
      },
      {
        id: "notifications",
        label: "Notifications",
        hint: "Sur cet appareil et par e-mail",
        icon: <Bell className="w-4 h-4" />,
        ownerOnly: false,
      },
      {
        id: "preferences",
        label: "Préférences",
        hint: "Affichage et compte",
        icon: <SettingsIcon className="w-4 h-4" />,
        ownerOnly: false,
      },
    ],
  },
  {
    title: "Boutique",
    tabs: [
      {
        id: "metier",
        label: "Réglages métier",
        hint: "Commission, devises, taux",
        icon: <SlidersHorizontal className="w-4 h-4" />,
        ownerOnly: true,
      },
      {
        id: "boutique",
        label: "Ma boutique",
        hint: "Logo, coordonnées, taxes",
        keywords: "champs personnalisés vocabulaire modules masqués nom devise TVA",
        icon: <Store className="w-4 h-4" />,
        ownerOnly: true,
      },
      {
        id: "documents",
        label: "Factures et documents",
        hint: "Modèle, contenu, ticket",
        icon: <FileText className="w-4 h-4" />,
        ownerOnly: true,
      },
      {
        id: "categories",
        label: "Listes",
        hint: "Catégories, postes, types",
        icon: <ListChecks className="w-4 h-4" />,
        ownerOnly: true,
      },
      {
        id: "prix",
        label: "Prix de vente",
        hint: "Calcul depuis l'achat",
        icon: <Calculator className="w-4 h-4" />,
        ownerOnly: true,
      },
      {
        id: "rappels",
        label: "Rappels",
        hint: "Délais des rendez-vous de la boutique",
        icon: <BellRing className="w-4 h-4" />,
        ownerOnly: true,
      },
      {
        id: "alertes-stock",
        label: "Alertes de stock",
        hint: "Prévenir avant la rupture",
        icon: <PackageSearch className="w-4 h-4" />,
        ownerOnly: true,
      },
      {
        id: "equipe",
        label: "Équipe",
        hint: "Collaborateurs, invitations",
        icon: <Users className="w-4 h-4" />,
        ownerOnly: true,
      },
      {
        id: "paiement",
        label: "Abonnement",
        hint: "Activation, licence",
        icon: <CreditCard className="w-4 h-4" />,
        ownerOnly: true,
      },
    ],
  },
  {
    title: "Plateforme",
    tabs: [
      {
        id: "annuaire-admin",
        label: "Comptes et boutiques",
        hint: "Annuaire privé et dernières activités",
        keywords: "compte actif essai expiré activité adresse ip",
        icon: <LockKeyhole className="w-4 h-4" />,
        ownerOnly: false,
        adminOnly: true,
        annuaireOnly: true,
      },
      {
        id: "inspiration",
        label: "Inspiration du moment",
        hint: "Photos du tableau de bord",
        icon: <Leaf className="w-4 h-4" />,
        ownerOnly: false,
        adminOnly: true,
      },
      {
        id: "phrases",
        label: "Phrases du tableau de bord",
        hint: "Messages du jour et du soir",
        icon: <Quote className="w-4 h-4" />,
        ownerOnly: false,
        adminOnly: true,
      },
      {
        id: "photos-haut",
        label: "Photos du haut de page",
        hint: "Bannière du jour et du soir",
        icon: <Images className="w-4 h-4" />,
        ownerOnly: false,
        adminOnly: true,
      },
      {
        id: "photos-sections",
        label: "Photos des sections",
        hint: "Bannières entre les cartes",
        icon: <LayoutPanelTop className="w-4 h-4" />,
        ownerOnly: false,
        adminOnly: true,
      },
      {
        id: "ia",
        label: "Intelligence artificielle",
        hint: "Activation, budget, consommation",
        icon: <Sparkles className="w-4 h-4" />,
        ownerOnly: false,
        adminOnly: true,
      },
    ],
  },
];

export function settingsGroups(isOwner: boolean, admin: boolean, sansAbonnement = false, annuaireAutorise = false) {
  return GROUPS.map((g) => ({
    ...g,
    tabs: g.tabs.filter(
      (t) =>
        (isOwner || !t.ownerOnly) &&
        (admin || !t.adminOnly) &&
        (annuaireAutorise || !t.annuaireOnly) &&
        !(sansAbonnement && t.id === "paiement"),
    ),
  })).filter((g) => g.tabs.length);
}

export function resolveSettingsTab(
  tab: SettingsTab,
  isOwner: boolean,
  admin: boolean,
  sansAbonnement = false,
  annuaireAutorise = false,
): SettingsTab {
  const destination = tab === "champs" || tab === "vocabulaire" ? "boutique" : tab;
  return settingsGroups(isOwner, admin, sansAbonnement, annuaireAutorise).some((g) =>
    g.tabs.some((t) => t.id === destination),
  )
    ? destination
    : "compte";
}

interface SettingsLayoutProps {
  activeTab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  children: React.ReactNode;
  isOwner: boolean;
  sansAbonnement?: boolean;
  annuaireAutorise?: boolean;
  onRetour?: () => void;
  initialDirectory?: boolean;
}

export const SettingsLayout: React.FC<SettingsLayoutProps> = ({
  activeTab,
  onTabChange,
  children,
  isOwner,
  sansAbonnement = false,
  annuaireAutorise = false,
  onRetour,
  initialDirectory = false,
}) => {
  const { profile } = useAuth();
  const groups = settingsGroups(isOwner, profile?.is_platform_admin === true, sansAbonnement, annuaireAutorise);
  const current = groups.flatMap((g) => g.tabs).find((t) => t.id === activeTab);
  const [directory, setDirectory] = useState(initialDirectory);
  useEffect(() => setDirectory(initialDirectory), [initialDirectory]);
  const [query, setQuery] = useState("");
  const shell = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const normalise = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const filtered = groups
    .map((g) => ({
      ...g,
      tabs: g.tabs.filter((t) =>
        normalise(`${t.label} ${t.hint} ${t.keywords ?? ""}`).includes(normalise(query)),
      ),
    }))
    .filter((g) => g.tabs.length);
  useEffect(() => {
    if (!current) onTabChange("compte");
  }, [!!current, onTabChange]);
  const directoryTitle = React.useRef<HTMLHeadingElement>(null);
  const select = (tab: SettingsTab) => {
    onTabChange(tab);
    setDirectory(false);
    requestAnimationFrame(() => {
      shell.current?.scrollIntoView({ block: "start" });
      heading.current?.focus({ preventScroll: true });
    });
  };
  return (
    <div ref={shell} data-directory={directory} className="settings-shell min-w-0 space-y-5 pb-16">
      <div className="app-page-head settings-directory-head">
        <div className="app-page-head-text">
          <span className="app-page-icon" aria-hidden="true">
            <SettingsIcon />
          </span>
          <div className="min-w-0">
            <h1 ref={directoryTitle} tabIndex={-1} className="app-page-title">
              Paramètres
            </h1>
            <p className="app-page-subtitle">Votre compte, votre boutique.</p>
          </div>
        </div>
        {onRetour && (
          <button type="button" onClick={onRetour} className="app-btn-secondary shrink-0">
            <ArrowLeft className="h-4 w-4" />
            Retour
          </button>
        )}
      </div>
      <div className="settings-section-back lg:hidden">
        <button
          type="button"
          className="app-btn-ghost"
          onClick={() => {
            setDirectory(true);
            requestAnimationFrame(() => {
              shell.current?.scrollIntoView({ block: "start" });
              if (canAutoFocusInput()) search.current?.focus({ preventScroll: true });
              else directoryTitle.current?.focus({ preventScroll: true });
            });
          }}
        >
          <ArrowLeft className="h-4 w-4" />
          Tous les réglages
        </button>
      </div>
      <div className="flex flex-col gap-6 lg:flex-row">
        <nav
          aria-label="Tous les réglages"
          className={`${directory ? "block" : "hidden"} min-w-0 lg:block lg:w-64 lg:shrink-0`}
        >
          <div className="space-y-5">
            <label className="block text-sm font-semibold">
              Tous les réglages
              <input
                ref={search}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un réglage"
                className="app-field mt-2"
              />
            </label>
            {filtered.length === 0 && (
              <p role="status" className="text-sm text-muted-foreground">
                Aucun réglage trouvé. Essayez « logo », « stock » ou « équipe ».
              </p>
            )}
            {filtered.map((group) => (
              <div key={group.title}>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.title}
                </h2>
                <ul className="divide-y divide-border">
                  {group.tabs.map((tab) => (
                    <li key={tab.id}>
                      <button
                        type="button"
                        onClick={() => select(tab.id)}
                        aria-current={activeTab === tab.id ? "page" : undefined}
                        className={`flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-3 text-left ${activeTab === tab.id ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"}`}
                      >
                        <span className="shrink-0" aria-hidden="true">
                          {tab.icon}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">{tab.label}</span>
                          <span className="block text-xs text-muted-foreground">{tab.hint}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div className={`${directory ? "hidden" : "block"} min-w-0 flex-1 space-y-5 lg:block`}>
          {current && (
            <div className="border-b border-border pb-4">
              <p className="mb-1 text-xs font-medium text-muted-foreground">
                {groups.find((g) => g.tabs.includes(current))?.title}
              </p>
              <h2
                ref={heading}
                tabIndex={-1}
                className="text-xl font-bold text-foreground outline-none"
              >
                {current.label}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{current.hint}</p>
            </div>
          )}
          {current ? (
            <SettingsPageTitle.Provider value={current.label}>
              {children}
            </SettingsPageTitle.Provider>
          ) : (
            <p role="status">Ce réglage n’est pas accessible. Retour à votre compte…</p>
          )}
        </div>
      </div>
    </div>
  );
};
