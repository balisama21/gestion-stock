import { focusInputIfAppropriate } from "../lib/inputFocus";
import { PiedActions } from "./shared/PiedActions";
import "./shared/fiches-integrees.css";
import React, { useMemo, useState } from "react";
import { repartirVentesParClient } from "../lib/ventesClients";
import { montantCommande, resteDuCommande } from "../lib/commandes";
import {
  AlertCircle,
  ArrowUpRight,
  Save,
  Building2,
  Check,
  Clock,
  CreditCard,
  History,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  User,
  Wallet,
  X,
} from "lucide-react";
import { formatCurrency } from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import { LignePersonne } from "./shared/LignePersonne";
import { ChampsPersoLecture, ChampsPersoSaisie } from "./shared/ChampsPersonnalises";
import {
  champObligatoireManquant,
  lireValeurs,
  type ChampPerso,
  type ValeursPerso,
} from "../lib/champsPersonnalises";
import type { Sale, Payment } from "../types";
import type { Database } from "../lib/database.types";
import { useFicheInitiale, useRechercheInitiale } from "../lib/cibleRecherche";
import { AvisIntrouvable } from "./shared/AvisIntrouvable";
import { AvatarPersonne } from "./shared/AvatarPersonne";
import { AvatarModifiable } from "./shared/ChoixAvatar";
import { avoirsDesVentes, chiffreAffairesNet, type AvoirDeVente } from "../lib/ventes";
import { Fiche, FicheBilan, FicheSection, FicheVide } from "./shared/Fiche";

import photoRepertoire from "./clients-repertoire.webp";
import photoActifs from "./clients-actifs.webp";
import photoSolde from "./clients-solde.webp";
import "./clients-lecture.css";

type FiltreClient = "tous" | "actifs" | "inactifs" | "impayes";

const AUCUN_AVOIR: AvoirDeVente[] = [];

type Client = Database["public"]["Tables"]["clients"]["Row"];
type ClientInsert = Database["public"]["Tables"]["clients"]["Insert"];
type Order = Database["public"]["Tables"]["orders"]["Row"] & {
  client?: Client | null;
  items?: Database["public"]["Tables"]["order_items"]["Row"][];
};

interface ClientsViewProps {
  /** Bouton d'import (fichier CSV, Excel, Word ; PDF et images avec l'IA). */
  importer?: React.ReactNode;
  clients: Client[];
  orders: Order[];
  /** Les ventes servent aux ventes à crédit rattachées à un client. */
  sales: Sale[];
  /** Les avoirs sur ces ventes : « Total acheté » en est net. */
  avoirs?: AvoirDeVente[];
  payments: Payment[];
  onAddClient: (
    data: Omit<ClientInsert, "store_id" | "created_by">,
  ) => Promise<{ client: Client | null; error: string | null }>;
  onUpdateClient: (
    id: string,
    data: Database["public"]["Tables"]["clients"]["Update"],
  ) => Promise<{ error: string | null }>;
  onDeleteClient: (id: string) => Promise<{ error: string | null }>;
  onNavigateToOrders?: (clientId: string) => void;
  /** Les champs que la boutique a ajoutés elle-même à cette fiche. */
  champsPersonnalises: ChampPerso[];
}

/* ─────────────────────────────────────────────────────────────
 * Libellés et pastilles
 * ───────────────────────────────────────────────────────────── */

const TYPES_CLIENT = [
  { valeur: "particulier", libelle: "Particulier" },
  { valeur: "entreprise", libelle: "Entreprise" },
  { valeur: "revendeur", libelle: "Revendeur" },
] as const;

const libelleType = (v: string | null) => TYPES_CLIENT.find((t) => t.valeur === v)?.libelle ?? null;

const LIBELLE_COMMANDE: Record<string, string> = {
  en_attente: "En attente",
  en_cours: "En cours",
  livre: "Livré",
  annule: "Annulé",
};

const PASTILLE_COMMANDE: Record<string, string> = {
  en_attente: "app-badge-neutral",
  en_cours: "app-badge-info",
  livre: "app-badge-success",
  annule: "app-badge-danger",
};

/**
 * L'état de paiement, dit par une icône ET un mot.
 *
 * Il était écrit avec des émojis — ✅ ⚠️ 🔴. Un émoji dépend de la
 * police du système : il ne se colore pas comme le reste, change d'un
 * téléphone à l'autre, et ne se pilote par aucun jeton. Une icône
 * vectorielle accompagnée du mot dit la même chose partout, et reste
 * lisible pour qui ne distingue pas le rouge du vert.
 */
const PastillePaiement: React.FC<{ statut: string; reste: number }> = ({ statut, reste }) => {
  if (statut === "paye") {
    return (
      <span className="app-badge app-badge-success">
        <Check className="h-3 w-3" aria-hidden="true" />
        Payé
      </span>
    );
  }
  if (statut === "partiel") {
    return (
      <span className="app-badge app-badge-warning">
        <Clock className="h-3 w-3" aria-hidden="true" />
        Reste {formatCurrency(reste)}
      </span>
    );
  }
  return (
    <span className="app-badge app-badge-danger">
      <AlertCircle className="h-3 w-3" aria-hidden="true" />
      Impayé
    </span>
  );
};

const FORMULAIRE_VIDE = {
  nom: "",
  prenom: "",
  entreprise: "",
  telephone: "",
  email: "",
  adresse: "",
  ville: "",
  pays: "",
  type_client: "",
  statut: "actif",
  note: "",
};

/** Ce qui va en base : les chaînes vides deviennent des nuls. */
const versBase = (f: typeof FORMULAIRE_VIDE) => {
  const vide = (v: string) => (v.trim() === "" ? null : v.trim());
  return {
    nom: f.nom.trim(),
    prenom: vide(f.prenom),
    entreprise: vide(f.entreprise),
    telephone: vide(f.telephone),
    email: vide(f.email),
    adresse: vide(f.adresse),
    ville: vide(f.ville),
    pays: vide(f.pays),
    type_client: vide(f.type_client),
    statut: f.statut,
    note: vide(f.note),
  };
};

const depuisClient = (c: Client) => ({
  nom: c.nom ?? "",
  prenom: c.prenom ?? "",
  entreprise: c.entreprise ?? "",
  telephone: c.telephone ?? "",
  email: c.email ?? "",
  adresse: c.adresse ?? "",
  ville: c.ville ?? "",
  pays: c.pays ?? "",
  type_client: c.type_client ?? "",
  statut: c.statut ?? "actif",
  note: c.note ?? "",
});

/* ─────────────────────────────────────────────────────────────
 * L'écran
 * ───────────────────────────────────────────────────────────── */

export const ClientsView: React.FC<ClientsViewProps> = ({
  importer,
  clients,
  orders,
  sales,
  avoirs = AUCUN_AVOIR,
  payments,
  onAddClient,
  onUpdateClient,
  onDeleteClient,
  champsPersonnalises,
  onNavigateToOrders,
}) => {
  const rechercheRef = React.useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  // Une notification peut viser une ligne précise : la recherche
  // s'ouvre alors remplie dessus. Voir `src/lib/cibleRecherche.ts`.
  useRechercheInitiale("clients", setSearch);
  const [filtre, setFiltre] = useState<FiltreClient>("tous");
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const [enEdition, setEnEdition] = useState<Client | null>(null);
  const [selection, setSelection] = useState<Client | null>(null);
  const [formulaire, setFormulaire] = useState(FORMULAIRE_VIDE);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [suppressionDemandee, setSuppressionDemandee] = useState(false);
  const [valeursPerso, setValeursPerso] = useState<ValeursPerso>({});

  // La fiche dont parle une notification : on la sélectionne, on retire
  // le filtre qui pourrait la cacher, et on l'amène à l'écran (sur
  // téléphone, la fiche est SOUS la liste). Supprimée : on le dit.
  const [introuvable, setIntrouvable] = useState(false);
  useFicheInitiale("clients", (id) => {
    const client = clients.find((c) => c.id === id);
    if (!client) {
      setIntrouvable(true);
      return;
    }
    setFiltre("tous");
    setSelection(client);
    setSuppressionDemandee(false);
  });

  /**
   * Une vente enregistrée depuis l'étape 6 porte la clé du client
   * (`sales.client_id`) dès qu'une fiche a été choisie à la caisse.
   * Les ventes plus anciennes, elles, n'ont que le nom saisi à la main
   * dans `client_credit` : on les rapproche par ce nom. Les règles, et
   * ce qui empêche de mélanger deux clients : `lib/ventesClients.ts`.
   */
  const ventesParClient = useMemo(() => repartirVentesParClient(clients, sales), [clients, sales]);

  /**
   * Le compte de chaque client.
   *
   * Les commandes annulées sortent du reste dû — c'est déjà la règle de
   * l'écran « Paiements à recevoir », et deux écrans qui annoncent une
   * dette différente pour le même client seraient pires que pas de
   * chiffre du tout.
   */
  const comptes = useMemo(() => {
    const table: Record<
      string,
      {
        commandes: number;
        ventesCredit: number;
        totalAchete: number;
        totalPaye: number;
        resteDu: number;
        rembourse: number;
        enCours: number;
      }
    > = {};
    for (const c of clients) {
      const sesCommandes = orders.filter((o) => o.client_id === c.id);
      const sesVentes = ventesParClient[c.id] ?? [];
      table[c.id] = {
        commandes: sesCommandes.length,
        ventesCredit: sesVentes.length,
        // Net des avoirs posés sur SES tickets : la même règle que le
        // chiffre d'affaires du tableau de bord.
        totalAchete:
          sesCommandes.reduce((s, o) => s + montantCommande(o), 0) +
          chiffreAffairesNet(sesVentes, avoirsDesVentes(avoirs, sesVentes)),
        totalPaye:
          sesCommandes.reduce((s, o) => s + o.montant_paye, 0) +
          sesVentes.reduce((s, v) => s + v.montantPaye, 0),
        resteDu:
          sesCommandes.reduce((s, o) => s + resteDuCommande(o), 0) +
          sesVentes.reduce((s, v) => s + v.soldeDu, 0),
        rembourse:
          sesCommandes.reduce((s, o) => s + (o.montant_rembourse ?? 0), 0) +
          sesVentes.reduce((s, v) => s + v.montantRembourse, 0),
        enCours: sesCommandes.filter(
          (o) => o.statut_commande === "en_cours" || o.statut_commande === "en_attente",
        ).length,
      };
    }
    return table;
  }, [clients, avoirs, orders, ventesParClient]);

  const compteVide = {
    commandes: 0,
    ventesCredit: 0,
    totalAchete: 0,
    totalPaye: 0,
    resteDu: 0,
    rembourse: 0,
    enCours: 0,
  };

  /** Chiffres du répertoire, indépendants de la recherche saisie. */
  const compteFiltres = useMemo(() => {
    let actifs = 0;
    let inactifs = 0;
    let impayes = 0;
    for (const c of clients) {
      if ((c.statut ?? "actif") === "actif") actifs++;
      if (c.statut === "inactif") inactifs++;
      if ((comptes[c.id]?.resteDu ?? 0) > 0) impayes++;
    }
    return { actifs, inactifs, impayes };
  }, [clients, comptes]);

  const listeFiltree = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      const compte = comptes[c.id] ?? compteVide;
      if (filtre === "actifs" && (c.statut ?? "actif") !== "actif") return false;
      if (filtre === "inactifs" && (c.statut ?? "actif") !== "inactif") return false;
      if (filtre === "impayes" && compte.resteDu <= 0) return false;
      if (!q) return true;
      return [c.nom, c.prenom, c.entreprise, c.telephone, c.email, c.ville]
        .filter(Boolean)
        .some((v) => (v as string).toLowerCase().includes(q));
    });
    // `compteVide` est une constante littérale, pas une dépendance utile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, comptes, filtre, search]);

  const optionsFiltre: { cle: FiltreClient; libelle: string; compte: number }[] = [
    { cle: "tous", libelle: "Tous les clients", compte: clients.length },
    { cle: "actifs", libelle: "Clients actifs", compte: compteFiltres.actifs },
    { cle: "inactifs", libelle: "Clients inactifs", compte: compteFiltres.inactifs },
    { cle: "impayes", libelle: "Avec un reste dû", compte: compteFiltres.impayes },
  ];
  const reperes = [
    { cle: "repertoire", libelle: "Clients enregistrés", compte: clients.length, photo: photoRepertoire },
    { cle: "actifs", libelle: "Clients actifs", compte: compteFiltres.actifs, photo: photoActifs },
    { cle: "solde", libelle: "Clients avec un reste dû", compte: compteFiltres.impayes, photo: photoSolde },
  ];

  /* ── Actions ─────────────────────────────────────────────── */

  const ouvrirCreation = () => {
    setEnEdition(null);
    setFormulaire(FORMULAIRE_VIDE);
    setValeursPerso({});
    setErreur(null);
    setFormulaireOuvert(true);
  };

  const ouvrirEdition = (c: Client) => {
    setEnEdition(c);
    setFormulaire(depuisClient(c));
    setValeursPerso(lireValeurs(c.champs_perso));
    setErreur(null);
    setFormulaireOuvert(true);
  };

  const fermerFormulaire = () => {
    setFormulaireOuvert(false);
    setEnEdition(null);
    setErreur(null);
  };

  const annoncer = (message: string) => {
    setSucces(message);
    window.setTimeout(() => setSucces(null), 4000);
  };

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formulaire.nom.trim()) {
      setErreur("Le nom est obligatoire.");
      return;
    }
    // La base ne valide pas le contenu du JSON — c'est le prix du
    // stockage en colonne libre, assumé dans la migration. Un champ
    // obligatoire se vérifie donc ici, à la saisie.
    const manquant = champObligatoireManquant(champsPersonnalises, "client", valeursPerso);
    if (manquant) {
      setErreur(`« ${manquant.libelle} » est obligatoire.`);
      return;
    }
    setEnregistrement(true);
    setErreur(null);
    const donnees = { ...versBase(formulaire), champs_perso: valeursPerso };

    if (enEdition) {
      const { error } = await onUpdateClient(enEdition.id, donnees);
      setEnregistrement(false);
      if (error) {
        setErreur(error);
        return;
      }
      // La sélection affichée doit refléter tout de suite ce qu'on vient
      // d'écrire, sans attendre le prochain rafraîchissement des données.
      if (selection?.id === enEdition.id) setSelection({ ...selection, ...donnees });
      annoncer(`${donnees.nom} a été mis à jour.`);
    } else {
      const { error } = await onAddClient(donnees);
      setEnregistrement(false);
      if (error) {
        setErreur(error);
        return;
      }
      annoncer(`${donnees.nom} a été ajouté.`);
    }
    fermerFormulaire();
  };

  const supprimer = async () => {
    if (!selection) return;
    setEnregistrement(true);
    const { error } = await onDeleteClient(selection.id);
    setEnregistrement(false);
    setSuppressionDemandee(false);
    if (error) {
      setErreur(error);
      return;
    }
    annoncer(`${selection.nom} a été supprimé.`);
    setSelection(null);
  };

  /* ── Détail du client sélectionné ────────────────────────── */

  const commandesDuClient = selection ? orders.filter((o) => o.client_id === selection.id) : [];
  const ventesDuClient = selection ? (ventesParClient[selection.id] ?? []) : [];
  const paiementsDuClient = selection
    ? payments
        .filter(
          (p) =>
            (p.orderId && commandesDuClient.some((o) => o.id === p.orderId)) ||
            (p.saleId && ventesDuClient.some((v) => v.id === p.saleId)),
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];
  const compteSelection = selection ? (comptes[selection.id] ?? compteVide) : compteVide;
  // Le bilan n'a rien à dire quand tout est à zéro : il ne s'affiche pas.
  const aDesChiffres =
    compteSelection.totalAchete > 0 ||
    compteSelection.totalPaye > 0 ||
    compteSelection.resteDu > 0 ||
    compteSelection.commandes > 0 ||
    compteSelection.ventesCredit > 0;

  const champ = (cle: keyof typeof FORMULAIRE_VIDE) => ({
    value: formulaire[cle],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setFormulaire((p) => ({ ...p, [cle]: e.target.value })),
  });

  return (
    <div className="lecture-clients space-y-6 pb-10">
      <PageHeader
        icon={<User className="w-5 h-5 t-success" />}
        module="clients"
        title={`Clients (${clients.length})`}
        subtitle="Leur fiche, leurs commandes et ce qu'ils doivent encore."
        actions={
          <>
            {importer}
            <button onClick={ouvrirCreation} className="app-btn-primary w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              Nouveau client
            </button>
          </>
        }
      />

      {succes && (
        <p
          role="status"
          className="rounded-xl border border-success-border bg-success-soft px-4 py-2.5 text-sm font-medium t-success"
        >
          {succes}
        </p>
      )}

      {/* ── Formulaire, en création comme en modification ── */}
      {formulaireOuvert && (
        <div className="app-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-bold text-foreground">
              {enEdition ? `Modifier ${enEdition.nom}` : "Nouveau client"}
            </h3>
            <button
              type="button"
              onClick={fermerFormulaire}
              className="app-btn-icon h-8 w-8"
              aria-label="Fermer le formulaire"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {erreur && (
            <p
              role="alert"
              className="mb-4 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-3 text-sm t-danger"
            >
              {erreur}
            </p>
          )}

          <form onSubmit={enregistrer} className="space-y-5">
            <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Identité
              </legend>
              <div>
                <label
                  htmlFor="cl-nom"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Nom <span className="t-danger">*</span>
                </label>
                <input id="cl-nom" type="text" required className="app-field" {...champ("nom")} />
              </div>
              <div>
                <label
                  htmlFor="cl-prenom"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Prénom
                </label>
                <input id="cl-prenom" type="text" className="app-field" {...champ("prenom")} />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="cl-entreprise"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Entreprise
                </label>
                <input
                  id="cl-entreprise"
                  type="text"
                  className="app-field"
                  {...champ("entreprise")}
                />
              </div>
            </fieldset>

            <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Contact
              </legend>
              <div>
                <label
                  htmlFor="cl-tel"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Téléphone
                </label>
                {/* `type=tel` fait apparaître le pavé numérique sur mobile. */}
                <input
                  id="cl-tel"
                  type="tel"
                  autoComplete="tel"
                  className="app-field"
                  {...champ("telephone")}
                />
              </div>
              <div>
                <label
                  htmlFor="cl-email"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  E-mail
                </label>
                <input
                  id="cl-email"
                  type="email"
                  autoComplete="email"
                  className="app-field"
                  {...champ("email")}
                />
              </div>
            </fieldset>

            <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Adresse
              </legend>
              <div className="sm:col-span-2">
                <label
                  htmlFor="cl-adresse"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Adresse
                </label>
                <input id="cl-adresse" type="text" className="app-field" {...champ("adresse")} />
              </div>
              <div>
                <label
                  htmlFor="cl-ville"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Ville
                </label>
                <input id="cl-ville" type="text" className="app-field" {...champ("ville")} />
              </div>
              <div>
                <label
                  htmlFor="cl-pays"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Pays
                </label>
                <input id="cl-pays" type="text" className="app-field" {...champ("pays")} />
              </div>
            </fieldset>

            <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Classement
              </legend>
              <div>
                <label
                  htmlFor="cl-type"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Type
                </label>
                <select id="cl-type" className="app-field" {...champ("type_client")}>
                  <option value="">Non précisé</option>
                  {TYPES_CLIENT.map((t) => (
                    <option key={t.valeur} value={t.valeur}>
                      {t.libelle}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="cl-statut"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Statut
                </label>
                <select id="cl-statut" className="app-field" {...champ("statut")}>
                  <option value="actif">Actif</option>
                  <option value="inactif">Inactif</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="cl-note"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Note
                </label>
                <textarea
                  id="cl-note"
                  rows={2}
                  className="app-field resize-none"
                  {...champ("note")}
                />
              </div>
            </fieldset>

            <ChampsPersoSaisie
              definitions={champsPersonnalises}
              entite="client"
              valeurs={valeursPerso}
              onChange={setValeursPerso}
              prefixe="cl"
            />

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={fermerFormulaire} className="app-btn-secondary">
                Annuler
              </button>
              <button type="submit" disabled={enregistrement} className="app-btn-primary">
                <Save className="h-4 w-4" />
                {enregistrement
                  ? "Enregistrement…"
                  : enEdition
                    ? "Enregistrer les modifications"
                    : "Créer le client"}
              </button>
            </div>
          </form>
        </div>
      )}

      <section className="lecture-clients-reperes" aria-label="Résumé du répertoire">
        {reperes.map(({cle, libelle, compte, photo}) => (
          <article className="lecture-clients-repere" data-ton={cle} key={cle}>
            <div>
              <h3>{libelle}</h3>
              <p>{compte.toLocaleString("fr-FR")}</p>
            </div>
            <img src={photo} alt="" width="480" height="340" decoding="async" />
          </article>
        ))}
      </section>

      <section className="lecture-clients-filtres" aria-label="Filtres clients">
        <div className="lecture-clients-recherche">
          <label htmlFor="clients-recherche">Rechercher</label>
          <div className="lecture-clients-champ">
            <Search aria-hidden="true" />
            <input
              id="clients-recherche"
              ref={rechercheRef}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom, entreprise, téléphone, ville…"
            />
          </div>
        </div>
        <div className="lecture-clients-statut">
          <label htmlFor="clients-filtre">Afficher</label>
          <select id="clients-filtre" value={filtre}
            onChange={(e) => setFiltre(e.target.value as FiltreClient)}>
            {optionsFiltre.map(({cle, libelle, compte}) => (
              <option value={cle} key={cle}>{libelle} ({compte})</option>
            ))}
          </select>
        </div>
        {(search || filtre !== "tous") && (
          <button type="button" className="lecture-clients-reset" onClick={() => {
            setSearch("");
            setFiltre("tous");
            focusInputIfAppropriate(rechercheRef.current);
          }}>Réinitialiser les filtres</button>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className={`lecture-clients-annuaire min-w-0 ${selection ? "lg:col-span-1" : "lg:col-span-3"}`} aria-labelledby="clients-annuaire">
          <header className="lecture-clients-annuaire-entete">
            <h3 id="clients-annuaire">Répertoire clients</h3>
            <p role="status">{listeFiltree.length} {listeFiltree.length === 1 ? "client affiché" : "clients affichés"}</p>
          </header>
          {listeFiltree.length === 0 ? (
            <div className="lecture-clients-vide">
              <User className="mx-auto mb-3 h-10 w-10 opacity-30" />
              <p className="text-sm">
                {clients.length === 0
                  ? "Aucun client enregistré pour l'instant."
                  : "Aucun client ne correspond à ces filtres."}
              </p>
              {clients.length === 0 && (
                <button onClick={ouvrirCreation} className="app-btn-secondary mt-4">
                  <Plus className="h-4 w-4" />
                  Ajouter le premier client
                </button>
              )}
            </div>
          ) : (
            /* ── La liste des personnes ──
               Le clic SÉLECTIONNE le client pour le panneau de droite, il
               n'ouvre pas une modale : c'est un écran maître-détail, pas
               un journal. Le bouton d'appel est À CÔTÉ du bouton de la
               ligne, jamais dedans : deux boutons imbriqués ne seraient
               ni valides ni utilisables au clavier. */
            <div className="app-personnes" role="list" aria-label="Clients">
              {listeFiltree.map((client) => {
                const compte = comptes[client.id] ?? compteVide;
                const choisi = selection?.id === client.id;
                return (
                  <LignePersonne
                    key={client.id}
                    nom={`${client.nom}${client.prenom ? ` ${client.prenom}` : ""}`}
                    portrait={<AvatarPersonne nom={client.nom} taille={38} />}
                    contact={[client.entreprise, client.telephone, client.ville]}
                    puces={[
                      (client.statut ?? "actif") === "inactif" ? "Inactif" : null,
                      // Le nombre de VENTES du client, payées ou non : ce
                      // qu'il doit encore a sa propre pastille, à droite.
                      compte.ventesCredit > 0
                        ? `${compte.ventesCredit} vente${compte.ventesCredit > 1 ? "s" : ""}`
                        : null,
                      compte.commandes > 0
                        ? `${compte.commandes} commande${compte.commandes > 1 ? "s" : ""}`
                        : null,
                      compte.enCours > 0 ? `${compte.enCours} en cours` : null,
                    ]}
                    total={formatCurrency(compte.totalAchete)}
                    legende="acheté"
                    dette={compte.resteDu > 0 ? formatCurrency(compte.resteDu) : null}
                    inactif={(client.statut ?? "actif") === "inactif"}
                    telephone={client.telephone}
                    choisie={choisi}
                    onChoisir={() => {
                      setSelection(choisi ? null : client);
                      setSuppressionDemandee(false);
                    }}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* ── Colonne de droite : la fiche ── */}
        {selection && (
          <Fiche
            id="fiche-client"
            cle={selection.id}
            libelle={`Fiche de ${selection.nom}`}
            className="lg:col-span-2 fiche-integree"
          >
            {/* ── Identité ── */}
            <FicheSection className="space-y-4 fiche-integree-identite">
              <div className="flex items-start justify-between gap-3">
                <AvatarModifiable nom={selection.nom} taille={52} />
                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-lg font-bold text-foreground">
                    {selection.nom}
                    {selection.prenom ? ` ${selection.prenom}` : ""}
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {libelleType(selection.type_client) && (
                      <span className="app-badge app-badge-info">
                        {libelleType(selection.type_client)}
                      </span>
                    )}
                    <span
                      className={`app-badge ${
                        (selection.statut ?? "actif") === "actif"
                          ? "app-badge-success"
                          : "app-badge-neutral"
                      }`}
                    >
                      {(selection.statut ?? "actif") === "actif" ? "Actif" : "Inactif"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Client depuis le {new Date(selection.created_at).toLocaleDateString("fr-FR")}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelection(null)}
                  className="app-btn-icon h-9 w-9"
                  aria-label="Fermer la fiche"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="fiche-integree-actions">
                <PiedActions key={selection.id} rangerDanger>
                  <button
                    type="button"
                    onClick={() => ouvrirEdition(selection)}
                    className="app-btn-secondary"
                    aria-label={`Modifier ${selection.nom}`}
                  >
                    <Pencil className="h-4 w-4" /> Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuppressionDemandee(true)}
                    className="app-btn-danger"
                    aria-label={`Supprimer ${selection.nom}`}
                  >
                    <Trash2 className="h-4 w-4" /> Supprimer
                  </button>
                </PiedActions>
              </div>

              {/* Une suppression ne se déclenche jamais au premier clic. */}
              {suppressionDemandee && (
                <div className="rounded-xl border border-danger-border bg-danger-soft p-4">
                  <p className="text-sm font-semibold t-danger">
                    Supprimer {selection.nom} définitivement ?
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Ses commandes et ses paiements restent enregistrés, mais ils ne seront plus
                    rattachés à personne.
                  </p>
                  <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => setSuppressionDemandee(false)}
                      className="app-btn-secondary"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={supprimer}
                      disabled={enregistrement}
                      className="app-btn-danger"
                    >
                      {enregistrement ? "Suppression…" : "Oui, supprimer"}
                    </button>
                  </div>
                </div>
              )}

              {/* Coordonnées : seules celles qui existent s'affichent. */}
              {(selection.telephone ||
                selection.email ||
                selection.entreprise ||
                selection.adresse ||
                selection.ville) && (
                <div className="fiche-integree-coordonnees">
                  {selection.entreprise && (
                    <span className="flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {selection.entreprise}
                    </span>
                  )}
                  {/* `-my-1` compense le rembourrage : la cible atteint les
                      24 px exigés d'un lien pointable sans que l'espacement
                      visible de la ligne ne bouge. */}
                  {selection.telephone && (
                    <a
                      href={`tel:${selection.telephone.replace(/\s/g, "")}`}
                      className="-my-1 flex items-center gap-1.5 py-1 hover:text-foreground"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {selection.telephone}
                    </a>
                  )}
                  {selection.email && (
                    <a
                      href={`mailto:${selection.email}`}
                      className="-my-1 flex items-center gap-1.5 py-1 hover:text-foreground"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {selection.email}
                    </a>
                  )}
                  {(selection.adresse || selection.ville || selection.pays) && (
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {[selection.adresse, selection.ville, selection.pays]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  )}
                </div>
              )}
            </FicheSection>

            {/* ── Le bilan d'argent : absent quand tout est à zéro ── */}
            {aDesChiffres && (
              <FicheSection>
                <FicheBilan
                  libelle="Total acheté"
                  total={formatCurrency(compteSelection.totalAchete)}
                  regle={compteSelection.totalPaye}
                  reste={compteSelection.resteDu}
                  libelleRegle="Déjà payé"
                  libelleReste="Reste dû"
                  format={formatCurrency}
                  compteurs={[
                    compteSelection.commandes > 0 &&
                      `${compteSelection.commandes} commande${compteSelection.commandes > 1 ? "s" : ""}`,
                    compteSelection.ventesCredit > 0 &&
                      `${compteSelection.ventesCredit} vente${compteSelection.ventesCredit > 1 ? "s" : ""} à crédit`,
                  ]}
                  precision={
                    compteSelection.rembourse > 0
                      ? `Dont ${formatCurrency(compteSelection.rembourse)} remboursés.`
                      : null
                  }
                  action={
                    onNavigateToOrders && compteSelection.commandes > 0 ? (
                      <button
                        type="button"
                        onClick={() => onNavigateToOrders(selection.id)}
                        className="app-btn-secondary w-full sm:w-auto sm:self-start"
                      >
                        Voir dans Commandes
                        <ArrowUpRight className="h-4 w-4" />
                      </button>
                    ) : null
                  }
                />
              </FicheSection>
            )}

            {/* Rien d'enregistré pour ce client : une phrase, pas des
                sections vides. */}
            {!aDesChiffres &&
              commandesDuClient.length === 0 &&
              ventesDuClient.length === 0 &&
              paiementsDuClient.length === 0 && <FicheVide />}

            {/* ── Éléments associés : les commandes (masquées si aucune) ── */}
            {commandesDuClient.length > 0 && (
              <FicheSection
                titre={`Commandes (${commandesDuClient.length})`}
                icone={<ShoppingBag className="h-4 w-4 t-info" aria-hidden="true" />}
              >
                <div className="app-list">
                  {commandesDuClient.map((commande) => (
                    <div key={commande.id} className="app-list-row justify-between gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="app-list-primary block font-mono">{commande.numero}</span>
                        <span className="app-list-secondary block">
                          {new Date(commande.created_at).toLocaleDateString("fr-FR")}
                          {" · "}
                          <span
                            className={`app-badge ${
                              PASTILLE_COMMANDE[commande.statut_commande] ?? "app-badge-neutral"
                            }`}
                          >
                            {LIBELLE_COMMANDE[commande.statut_commande] ?? commande.statut_commande}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="app-list-amount block tabular-nums">
                          {formatCurrency(commande.montant_total)}
                        </span>
                        <span className="mt-1 block">
                          <PastillePaiement
                            statut={commande.statut_paiement}
                            reste={commande.reste_a_payer ?? 0}
                          />
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </FicheSection>
            )}

            {/* ── Ventes à crédit ── */}
            {ventesDuClient.length > 0 && (
              <FicheSection
                titre={`Ventes à crédit (${ventesDuClient.length})`}
                icone={<CreditCard className="h-4 w-4 t-warning" aria-hidden="true" />}
                sousTitre="Rapprochées par le nom saisi lors de la vente."
              >
                <div className="app-list">
                  {ventesDuClient.map((vente) => (
                    <div key={vente.id} className="app-list-row justify-between gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="app-list-primary block font-mono">{vente.numero}</span>
                        <span className="app-list-secondary block">
                          {new Date(vente.date).toLocaleDateString("fr-FR")} · {vente.designation}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="app-list-amount block tabular-nums">
                          {formatCurrency(vente.totalVente)}
                        </span>
                        <span className="mt-1 block">
                          <PastillePaiement
                            statut={
                              vente.soldeDu <= 0
                                ? "paye"
                                : vente.montantPaye > 0
                                  ? "partiel"
                                  : "impaye"
                            }
                            reste={vente.soldeDu}
                          />
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </FicheSection>
            )}

            {/* ── Historique : les paiements (masqués si aucun) ── */}
            {paiementsDuClient.length > 0 && (
              <FicheSection
                titre={`Paiements reçus (${paiementsDuClient.length})`}
                icone={<History className="h-4 w-4 t-success" aria-hidden="true" />}
              >
                <div className="app-list">
                  {paiementsDuClient.map((paiement) => (
                    <div key={paiement.id} className="app-list-row justify-between gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="app-list-primary block font-mono">{paiement.numero}</span>
                        <span className="app-list-secondary block">
                          {new Date(paiement.createdAt).toLocaleDateString("fr-FR")} ·{" "}
                          {paiement.methode}
                          {paiement.reference ? ` · ${paiement.reference}` : ""}
                        </span>
                      </span>
                      <span className="app-list-amount shrink-0 tabular-nums t-success">
                        + {formatCurrency(paiement.montant)}
                      </span>
                    </div>
                  ))}
                </div>
              </FicheSection>
            )}

            {/* ── Autres informations ── */}
            <ChampsPersoLecture
              definitions={champsPersonnalises}
              entite="client"
              valeurs={lireValeurs(selection.champs_perso)}
            />

            {selection.note && (
              <FicheSection titre="Note">
                <p className="text-sm text-foreground">{selection.note}</p>
              </FicheSection>
            )}
          </Fiche>
        )}
      </div>

      <AvisIntrouvable open={introuvable} onClose={() => setIntrouvable(false)} />
    </div>
  );
};
