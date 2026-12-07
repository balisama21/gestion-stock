import { PiedActions } from "./shared/PiedActions";
import "./shared/fiches-integrees.css";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Building2,
  Save,
  AlertCircle,
  CalendarClock,
  Check,
  Clock,
  Hammer,
  Laptop,
  Mail,
  MapPin,
  NotebookPen,
  Package,
  PackageOpen,
  Pencil,
  Phone,
  Pill,
  Plus,
  Search,
  Shirt,
  ShoppingBasket,
  ShoppingCart,
  Trash2,
  Truck,
  Upload,
  Wallet,
  Warehouse,
  X,
} from "lucide-react";
import { formatCurrency } from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import {
  RepertoireFiltres,
  RepertoireListe,
  RepertoireReperes,
} from "./shared/RepertoireProfessionnels";
import { LignePersonne, PortraitIcone } from "./shared/LignePersonne";
import { SelecteurListe } from "./shared/SelecteurListe";
import { ChampsPersoLecture, ChampsPersoSaisie } from "./shared/ChampsPersonnalises";
import {
  champObligatoireManquant,
  lireValeurs,
  type ChampPerso,
  type ValeursPerso,
} from "../lib/champsPersonnalises";
import type { Purchase, Product } from "../types";
import type { Database } from "../lib/database.types";
import { dateDuJour } from "../lib/dates";
import { cleDeListe, lireLignesCsv, trierValeurs } from "../lib/listes";
import { FILTRE_CREATION, useFicheInitiale, useFiltreInitial } from "../lib/cibleRecherche";
import { AvisIntrouvable } from "./shared/AvisIntrouvable";
import { Fiche, FicheBilan, FicheSection, FicheVide } from "./shared/Fiche";

type Supplier = Database["public"]["Tables"]["suppliers"]["Row"];
type SupplierInsert = Database["public"]["Tables"]["suppliers"]["Insert"];

const portraitsFournisseur = [
  {
    type: "papeterie",
    mots: /papeterie|scolaire|fournitures? de bureau|imprimerie/,
    Icône: NotebookPen,
  },
  { type: "emballages", mots: /emballage|conditionnement|carton|packaging/, Icône: PackageOpen },
  { type: "alimentation", mots: /epicerie|aliment|boisson|agro|primeur/, Icône: ShoppingBasket },
  { type: "materiel", mots: /materiel|outill|quincaill|bricolage|equipement/, Icône: Hammer },
  { type: "sante", mots: /pharma|medicament|officine/, Icône: Pill },
  { type: "textile", mots: /textile|vetement|habillement|merc(e|erie)/, Icône: Shirt },
  { type: "tech", mots: /informatique|electronique|telecom/, Icône: Laptop },
] as const;

function PortraitFournisseur({ type }: { type: string | null }) {
  const nom = (type ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const choix = portraitsFournisseur.find((portrait) => portrait.mots.test(nom));
  const Icone = choix?.Icône ?? Warehouse;
  return (
    <PortraitIcone taille={40}>
      <Icone
        className="h-5 w-5"
        data-fournisseur-icone={choix?.type ?? "general"}
        strokeWidth={1.8}
      />
    </PortraitIcone>
  );
}

interface FournisseursViewProps {
  /** Bouton d'import (fichier CSV, Excel, Word ; PDF et images avec l'IA). */
  importer?: React.ReactNode;
  suppliers: Supplier[];
  purchases: Purchase[];
  products: Product[];
  onAddSupplier: (
    data: Omit<SupplierInsert, "store_id" | "created_by">,
  ) => Promise<{ supplier: Supplier | null; error: string | null }>;
  onUpdateSupplier: (
    id: string,
    data: Database["public"]["Tables"]["suppliers"]["Update"],
  ) => Promise<{ error: string | null }>;
  onDeleteSupplier: (id: string) => Promise<{ error: string | null }>;
  /** Enregistre ce qui vient d'être versé au fournisseur pour un achat. */
  onAddSupplierPayment: (data: {
    purchase_id: string;
    montant: number;
    methode: string;
    date?: string;
    reference?: string | null;
    note?: string | null;
  }) => Promise<{ error: string | null }>;
  /** Les champs que la boutique a ajoutés elle-même à cette fiche. */
  champsPersonnalises: ChampPerso[];
  /** La liste « types de fournisseur » de la boutique. */
  typesFournisseur?: Database["public"]["Tables"]["categories"]["Row"][];
  /** Ajouter un type sans quitter la fiche. Absente, le sélecteur ne le propose pas. */
  onCreerTypeFournisseur?: (nom: string) => Promise<{ id: string | null; error: string | null }>;
  /** Autorisations de l'utilisateur sur ce module. */
  peutCreer?: boolean;
  peutModifier?: boolean;
  peutSupprimer?: boolean;
}

const FORMULAIRE_VIDE = {
  nom: "",
  entreprise: "",
  contact_principal: "",
  telephone: "",
  email: "",
  adresse: "",
  ville: "",
  pays: "",
  numero_fiscal: "",
  // Conservée, plus jamais saisie : c'est l'ancien type en texte libre,
  // gardé comme filet derrière `type_id`. Le formulaire le recopie tel
  // quel pour ne pas l'effacer en enregistrant autre chose.
  categorie: "",
  type_id: "",
  conditions_paiement: "",
  delai_livraison_jours: "",
  statut: "actif",
  note: "",
};

const versBase = (f: typeof FORMULAIRE_VIDE) => {
  const vide = (v: string) => (v.trim() === "" ? null : v.trim());
  const delai = f.delai_livraison_jours.trim();
  return {
    nom: f.nom.trim(),
    entreprise: vide(f.entreprise),
    contact_principal: vide(f.contact_principal),
    telephone: vide(f.telephone),
    email: vide(f.email),
    adresse: vide(f.adresse),
    ville: vide(f.ville),
    pays: vide(f.pays),
    numero_fiscal: vide(f.numero_fiscal),
    categorie: vide(f.categorie),
    type_id: f.type_id === "" ? null : f.type_id,
    conditions_paiement: vide(f.conditions_paiement),
    delai_livraison_jours: delai === "" ? null : Number(delai),
    statut: f.statut,
    note: vide(f.note),
  };
};

const depuisFournisseur = (s: Supplier) => ({
  nom: s.nom ?? "",
  entreprise: s.entreprise ?? "",
  contact_principal: s.contact_principal ?? "",
  telephone: s.telephone ?? "",
  email: s.email ?? "",
  adresse: s.adresse ?? "",
  ville: s.ville ?? "",
  pays: s.pays ?? "",
  numero_fiscal: s.numero_fiscal ?? "",
  categorie: s.categorie ?? "",
  type_id: s.type_id ?? "",
  conditions_paiement: s.conditions_paiement ?? "",
  delai_livraison_jours:
    s.delai_livraison_jours === null || s.delai_livraison_jours === undefined
      ? ""
      : String(s.delai_livraison_jours),
  statut: s.statut ?? "actif",
  note: s.note ?? "",
});

/**
 * L'état de règlement d'un achat, dit par une icône ET un mot.
 *
 * Même règle que côté client : la couleur seule ne suffit pas, et un
 * émoji dépendrait de la police du système.
 */
const PastilleReglement: React.FC<{ statut: string; reste: number }> = ({ statut, reste }) => {
  if (statut === "paye") {
    return (
      <span className="app-badge app-badge-success">
        <Check className="h-3 w-3" aria-hidden="true" />
        Réglé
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
      <AlertCircle className="h-3 w-3" aria-hidden="true" />À régler
    </span>
  );
};

/**
 * Les fournisseurs.
 *
 * Le fournisseur n'était jusqu'ici qu'un mot tapé dans la case d'un
 * achat, sans fiche ni mémoire. Il a maintenant sa table, et cet écran
 * rapproche de chaque fiche ce que la boutique lui a acheté.
 *
 * Ce que l'écran ne montre PAS, faute de donnée : ce qu'on doit encore
 * au fournisseur. Un achat n'a ni montant payé ni échéance en base — il
 * sort intégralement de la caisse au moment où on l'enregistre. Une
 * dette fournisseur suppose donc d'abord un suivi de paiement sur les
 * achats, qui relève de leur propre étape. Afficher « reste à payer :
 * 0 » serait affirmer quelque chose que la base ne sait pas.
 *
 * Le rattachement des achats se fait par `supplier_id` quand il existe,
 * et à défaut par le nom — les achats saisis avant la création de la
 * table ne portent que du texte.
 */
export const FournisseursView: React.FC<FournisseursViewProps> = ({
  importer: assistantImport,
  suppliers,
  purchases,
  products,
  onAddSupplier,
  onUpdateSupplier,
  onDeleteSupplier,
  onAddSupplierPayment,
  champsPersonnalises,
  typesFournisseur = [],
  onCreerTypeFournisseur,
  peutCreer = true,
  peutModifier = true,
  peutSupprimer = true,
}) => {
  const [search, setSearch] = useState("");
  const [filtre, setFiltre] = useState<"tous" | "actifs" | "inactifs">("tous");
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const [enEdition, setEnEdition] = useState<Supplier | null>(null);
  const [selection, setSelection] = useState<Supplier | null>(null);
  const [formulaire, setFormulaire] = useState(FORMULAIRE_VIDE);

  /**
   * Les actifs, plus celui que la fiche ouverte porte encore s'il a été
   * archivé : sinon l'enregistrer lui ferait perdre son type.
   */
  const typesActifs = useMemo(
    () =>
      trierValeurs(
        typesFournisseur.filter(
          (t) =>
            (t.usage ?? "produit") === "type_fournisseur" &&
            (t.actif || t.id === formulaire.type_id),
        ),
      ),
    [typesFournisseur, formulaire.type_id],
  );

  /** La liste d'abord, l'ancien texte libre ensuite. */
  const nomDuType = useCallback(
    (f: Supplier): string | null =>
      typesFournisseur.find((t) => t.id === f.type_id)?.nom ?? f.categorie ?? null,
    [typesFournisseur],
  );
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [suppressionDemandee, setSuppressionDemandee] = useState(false);
  const [valeursPerso, setValeursPerso] = useState<ValeursPerso>({});

  // Le règlement se saisit dans la ligne de l'achat concerné : c'est
  // l'achat que l'on solde, pas le fournisseur en général.
  const [reglementPour, setReglementPour] = useState<string | null>(null);
  const [montantReglement, setMontantReglement] = useState(0);
  const [dateReglement, setDateReglement] = useState(() => dateDuJour());
  const [methodeReglement, setMethodeReglement] = useState("especes");
  const [referenceReglement, setReferenceReglement] = useState("");
  const [reglementEnCours, setReglementEnCours] = useState(false);
  const [erreurReglement, setErreurReglement] = useState<string | null>(null);

  const ouvrirReglement = (achat: Purchase) => {
    setReglementPour(achat.id);
    // Pré-rempli avec ce qui reste : solder est le geste le plus courant,
    // et le montant reste modifiable pour un acompte.
    setMontantReglement(achat.soldeDu);
    setDateReglement(dateDuJour());
    setMethodeReglement("especes");
    setReferenceReglement("");
    setErreurReglement(null);
  };

  const problemeMontant = (achat: Purchase) => {
    if (!(montantReglement > 0)) return "Le montant doit être supérieur à zéro.";
    if (montantReglement > achat.soldeDu) {
      return `Ne peut pas dépasser ce qui reste dû (${formatCurrency(achat.soldeDu)}).`;
    }
    return null;
  };

  const enregistrerReglement = async (achat: Purchase) => {
    const probleme = problemeMontant(achat);
    if (probleme) {
      setErreurReglement(probleme);
      return;
    }
    setReglementEnCours(true);
    setErreurReglement(null);
    const { error } = await onAddSupplierPayment({
      purchase_id: achat.id,
      montant: montantReglement,
      methode: methodeReglement,
      date: dateReglement,
      reference: referenceReglement.trim() || null,
    });
    setReglementEnCours(false);
    if (error) {
      setErreurReglement(error);
      return;
    }
    setSucces(`Règlement de ${formatCurrency(montantReglement)} enregistré.`);
    setReglementPour(null);
  };

  const achatsParFournisseur = useMemo(() => {
    const table: Record<string, Purchase[]> = {};
    for (const f of suppliers) {
      const nom = f.nom.trim().toLowerCase();
      table[f.id] = purchases.filter(
        (a) =>
          a.supplierId === f.id ||
          (!a.supplierId && (a.fournisseur ?? "").trim().toLowerCase() === nom),
      );
    }
    return table;
  }, [suppliers, purchases]);

  /** Ce que chaque fournisseur livre, d'après les produits enregistrés. */
  const produitsParFournisseur = useMemo(() => {
    const table: Record<string, string[]> = {};
    for (const f of suppliers) {
      const nom = f.nom.trim().toLowerCase();
      table[f.id] = products
        .filter((p) => (p.fournisseur ?? "").trim().toLowerCase() === nom)
        .map((p) => p.designation);
    }
    return table;
  }, [suppliers, products]);

  const comptes = useMemo(() => {
    const table: Record<
      string,
      {
        achats: number;
        total: number;
        regle: number;
        du: number;
        dernier: string | null;
        produits: number;
      }
    > = {};
    for (const f of suppliers) {
      const sesAchats = achatsParFournisseur[f.id] ?? [];
      const dates = sesAchats.map((a) => a.date).sort();
      table[f.id] = {
        achats: sesAchats.length,
        total: sesAchats.reduce((s, a) => s + a.totalAchat, 0),
        regle: sesAchats.reduce((s, a) => s + a.montantPaye, 0),
        du: sesAchats.reduce((s, a) => s + a.soldeDu, 0),
        dernier: dates.length ? dates[dates.length - 1] : null,
        produits: (produitsParFournisseur[f.id] ?? []).length,
      };
    }
    return table;
  }, [suppliers, achatsParFournisseur, produitsParFournisseur]);

  const compteVide = {
    achats: 0,
    total: 0,
    regle: 0,
    du: 0,
    dernier: null as string | null,
    produits: 0,
  };

  /** Combien d'actifs : les onglets disent leur compte avant le clic. */
  const nbActifs = useMemo(
    () => suppliers.filter((x) => (x.statut ?? "actif") === "actif").length,
    [suppliers],
  );

  const nbAvecSolde = suppliers.filter((f) => (comptes[f.id]?.du ?? 0) > 0).length;

  const listeFiltree = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((f) => {
      if (filtre === "actifs" && (f.statut ?? "actif") !== "actif") return false;
      if (filtre === "inactifs" && (f.statut ?? "actif") !== "inactif") return false;
      if (!q) return true;
      return [f.nom, f.entreprise, f.contact_principal, f.telephone, f.email, f.ville, nomDuType(f)]
        .filter(Boolean)
        .some((v) => (v as string).toLowerCase().includes(q));
    });
  }, [suppliers, filtre, search, nomDuType]);

  /* ── Actions ─────────────────────────────────────────────── */

  const ouvrirCreation = () => {
    setEnEdition(null);
    setFormulaire(FORMULAIRE_VIDE);
    setValeursPerso({});
    setErreur(null);
    setFormulaireOuvert(true);
  };

  // Le tableau de bord (ou une notification) peut viser une fiche précise,
  // ou demander le formulaire de création. Voir lib/cibleRecherche.ts.
  const [introuvable, setIntrouvable] = useState(false);
  useFicheInitiale("fournisseurs", (id) => {
    const fiche = suppliers.find((x) => x.id === id);
    if (!fiche) {
      setIntrouvable(true);
      return;
    }
    setFiltre("tous");
    setSelection(fiche);
  });
  useFiltreInitial("fournisseurs", (f) => {
    if (f === FILTRE_CREATION && peutCreer) ouvrirCreation();
  });

  const ouvrirEdition = (f: Supplier) => {
    setEnEdition(f);
    setFormulaire(depuisFournisseur(f));
    setValeursPerso(lireValeurs(f.champs_perso));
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
    const manquant = champObligatoireManquant(champsPersonnalises, "fournisseur", valeursPerso);
    if (manquant) {
      setErreur(`« ${manquant.libelle} » est obligatoire.`);
      return;
    }
    setEnregistrement(true);
    setErreur(null);
    const donnees = { ...versBase(formulaire), champs_perso: valeursPerso };

    if (enEdition) {
      const { error } = await onUpdateSupplier(enEdition.id, donnees);
      setEnregistrement(false);
      if (error) {
        setErreur(error);
        return;
      }
      if (selection?.id === enEdition.id) setSelection({ ...selection, ...donnees });
      annoncer(`${donnees.nom} a été mis à jour.`);
    } else {
      const { error } = await onAddSupplier(donnees);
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
    const { error } = await onDeleteSupplier(selection.id);
    setEnregistrement(false);
    setSuppressionDemandee(false);
    if (error) {
      setErreur(error);
      return;
    }
    annoncer(`${selection.nom} a été supprimé.`);
    setSelection(null);
  };

  /* ── L'import d'un annuaire déjà constitué ── */

  const fichierImport = useRef<HTMLInputElement>(null);

  /**
   * Un nom par ligne, le téléphone en deuxième colonne si on l'a : la
   * forme que prend un annuaire recopié d'un carnet. Les fournisseurs
   * déjà connus sont ignorés, donc réimporter ne crée pas de doublons.
   */
  const importer = async (f: File) => {
    const lignes = lireLignesCsv(await f.text());
    if (lignes.length === 0) {
      setErreur("Aucun nom lisible dans ce fichier.");
      return;
    }
    setEnregistrement(true);
    setErreur(null);
    let ajoutes = 0;
    let ignores = 0;
    for (const l of lignes) {
      const existe = suppliers.some(
        (x) => cleDeListe(x.nom) === cleDeListe(l.nom) && (x.statut ?? "actif") === "actif",
      );
      if (existe) {
        ignores += 1;
        continue;
      }
      const { error } = await onAddSupplier({ nom: l.nom, telephone: l.second });
      if (error) ignores += 1;
      else ajoutes += 1;
    }
    setEnregistrement(false);
    annoncer(
      `${ajoutes} fournisseur${ajoutes > 1 ? "s" : ""} ajouté${ajoutes > 1 ? "s" : ""}` +
        (ignores > 0
          ? `, ${ignores} déjà connu${ignores > 1 ? "s" : ""} ou refusé${ignores > 1 ? "s" : ""}.`
          : "."),
    );
  };

  const achatsDuFournisseur = selection ? (achatsParFournisseur[selection.id] ?? []) : [];
  const produitsDuFournisseur = selection ? (produitsParFournisseur[selection.id] ?? []) : [];
  const compteSelection = selection ? (comptes[selection.id] ?? compteVide) : compteVide;
  // Le bilan n'a rien à dire quand tout est à zéro : il ne s'affiche pas.
  const aDesChiffres =
    compteSelection.total > 0 || compteSelection.du > 0 || compteSelection.achats > 0;

  const champ = (cle: keyof typeof FORMULAIRE_VIDE) => ({
    value: formulaire[cle],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setFormulaire((p) => ({ ...p, [cle]: e.target.value })),
  });

  const etiquette = (pour: string, texte: string) => (
    <label htmlFor={pour} className="mb-1 block text-xs font-medium text-muted-foreground">
      {texte}
    </label>
  );

  return (
    <div className="repro-page space-y-6" data-repertoire="fournisseurs">
      <PageHeader
        icon={<Truck className="w-5 h-5 t-success" />}
        module="fournisseurs"
        title="Fournisseurs"
        subtitle="Qui vous livre, à quelles conditions, et ce que vous leur avez acheté."
        actions={
          peutCreer ? (
            <>
              {/* L'import est le geste du premier jour. L'assistant complet
                  (colonnes, aperçu, doublons) remplace l'import simple quand
                  l'écran parent le fournit. */}
              {assistantImport ?? (
                <>
                  <input
                    ref={fichierImport}
                    type="file"
                    accept=".csv,.txt,text/csv,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void importer(f);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fichierImport.current?.click()}
                    disabled={enregistrement}
                    className="app-btn-secondary w-full sm:w-auto"
                  >
                    <Upload className="w-4 h-4" />
                    Importer
                  </button>
                </>
              )}
              <button onClick={ouvrirCreation} className="app-btn-primary w-full sm:w-auto">
                <Plus className="w-4 h-4" />
                Nouveau fournisseur
              </button>
            </>
          ) : undefined
        }
      />

      <RepertoireReperes
        variant="fournisseurs"
        items={[
          {
            label: "Fournisseurs enregistrés",
            value: suppliers.length,
            detail: "Toutes les fiches du répertoire",
          },
          { label: "Fournisseurs actifs", value: nbActifs, detail: "Fiches au statut actif" },
          { label: "Fournisseurs à régler", value: nbAvecSolde, detail: "Au moins un reste dû" },
        ]}
      />

      {succes && (
        <p
          role="status"
          className="rounded-xl border border-success-border bg-success-soft px-4 py-2.5 text-sm font-medium t-success"
        >
          {succes}
        </p>
      )}

      {formulaireOuvert && (
        <div className="app-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-bold text-foreground">
              {enEdition ? `Modifier ${enEdition.nom}` : "Nouveau fournisseur"}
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
                {etiquette("fo-nom", "Nom du fournisseur")}
                <input id="fo-nom" type="text" required className="app-field" {...champ("nom")} />
              </div>
              <div>
                {etiquette("fo-entreprise", "Entreprise")}
                <input
                  id="fo-entreprise"
                  type="text"
                  className="app-field"
                  {...champ("entreprise")}
                />
              </div>
              <SelecteurListe
                id="fo-type"
                label="Type de fournisseur"
                options={typesActifs.map((t) => ({ id: t.id, nom: t.nom, archive: !t.actif }))}
                valeur={formulaire.type_id || null}
                onChange={(id) => setFormulaire((f) => ({ ...f, type_id: id ?? "" }))}
                onCreer={onCreerTypeFournisseur}
                libelleVide="Sans type"
                placeholder="Grossiste, fabricant, particulier…"
              />
              <div>
                {etiquette("fo-nif", "Numéro fiscal")}
                <input id="fo-nif" type="text" className="app-field" {...champ("numero_fiscal")} />
              </div>
            </fieldset>

            <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Contact
              </legend>
              <div>
                {etiquette("fo-contact", "Personne à joindre")}
                <input
                  id="fo-contact"
                  type="text"
                  className="app-field"
                  {...champ("contact_principal")}
                />
              </div>
              <div>
                {etiquette("fo-tel", "Téléphone")}
                <input
                  id="fo-tel"
                  type="tel"
                  autoComplete="tel"
                  className="app-field"
                  {...champ("telephone")}
                />
              </div>
              <div>
                {etiquette("fo-email", "E-mail")}
                <input
                  id="fo-email"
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
                {etiquette("fo-adresse", "Adresse")}
                <input id="fo-adresse" type="text" className="app-field" {...champ("adresse")} />
              </div>
              <div>
                {etiquette("fo-ville", "Ville")}
                <input id="fo-ville" type="text" className="app-field" {...champ("ville")} />
              </div>
              <div>
                {etiquette("fo-pays", "Pays")}
                <input id="fo-pays" type="text" className="app-field" {...champ("pays")} />
              </div>
            </fieldset>

            <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Conditions
              </legend>
              <div>
                {etiquette("fo-paiement", "Conditions de paiement")}
                <input
                  id="fo-paiement"
                  type="text"
                  placeholder="Comptant, 30 jours…"
                  className="app-field"
                  {...champ("conditions_paiement")}
                />
              </div>
              <div>
                {etiquette("fo-delai", "Délai de livraison (jours)")}
                <input
                  id="fo-delai"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  className="app-field"
                  {...champ("delai_livraison_jours")}
                />
              </div>
              <div>
                {etiquette("fo-statut", "Statut")}
                <select id="fo-statut" className="app-field" {...champ("statut")}>
                  <option value="actif">Actif</option>
                  <option value="inactif">Inactif</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                {etiquette("fo-note", "Note")}
                <textarea
                  id="fo-note"
                  rows={2}
                  className="app-field resize-none"
                  {...champ("note")}
                />
              </div>
            </fieldset>

            <ChampsPersoSaisie
              definitions={champsPersonnalises}
              entite="fournisseur"
              valeurs={valeursPerso}
              onChange={setValeursPerso}
              prefixe="fo"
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
                    : "Créer le fournisseur"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* ── La liste ── */}
        <div className={`space-y-4 ${selection ? "lg:col-span-1" : "lg:col-span-3"}`}>
          <RepertoireFiltres
            search={search}
            onSearch={setSearch}
            filtre={filtre}
            onFiltre={setFiltre}
            total={suppliers.length}
            actifs={nbActifs}
            placeholder="Nom, entreprise, type, ville…"
          />
          <RepertoireListe titre="Répertoire des fournisseurs" count={listeFiltree.length}>
            {listeFiltree.length === 0 ? (
              <div className="repro-vide">
                <Truck className="mx-auto mb-3 h-10 w-10 opacity-30" />
                <p className="text-sm">
                  {suppliers.length === 0
                    ? "Aucun fournisseur enregistré pour l'instant."
                    : "Aucun fournisseur ne correspond à cette recherche."}
                </p>
                {suppliers.length === 0 && peutCreer && (
                  <button onClick={ouvrirCreation} className="app-btn-secondary mt-4">
                    <Plus className="h-4 w-4" />
                    Ajouter le premier fournisseur
                  </button>
                )}
              </div>
            ) : (
              <div
                className="repro-liste-corps app-personnes"
                role="list"
                aria-label="Fournisseurs"
              >
                {listeFiltree.map((fournisseur) => {
                  const compte = comptes[fournisseur.id] ?? compteVide;
                  const choisi = selection?.id === fournisseur.id;
                  const inactif = (fournisseur.statut ?? "actif") === "inactif";
                  const type = nomDuType(fournisseur);
                  return (
                    <LignePersonne
                      key={fournisseur.id}
                      nom={fournisseur.nom}
                      portrait={<PortraitFournisseur type={type} />}
                      contact={[type, fournisseur.telephone, fournisseur.ville]}
                      puces={[
                        inactif ? "Inactif" : "Actif",
                        compte.achats > 0
                          ? `${compte.achats} achat${compte.achats > 1 ? "s" : ""}`
                          : null,
                        compte.produits > 0
                          ? `${compte.produits} produit${compte.produits > 1 ? "s" : ""}`
                          : null,
                      ]}
                      total={formatCurrency(compte.total)}
                      legende="Total des achats"
                      dette={compte.du > 0 ? formatCurrency(compte.du) : null}
                      inactif={inactif}
                      telephone={fournisseur.telephone}
                      choisie={choisi}
                      onChoisir={() => {
                        setSelection(choisi ? null : fournisseur);
                        setSuppressionDemandee(false);
                      }}
                    />
                  );
                })}
              </div>
            )}
          </RepertoireListe>
        </div>

        {/* ── La fiche ── */}
        {selection && (
          <Fiche
            id="fiche-fournisseur"
            cle={selection.id}
            libelle={`Fiche de ${selection.nom}`}
            className="lg:col-span-2 fiche-integree"
          >
            {/* ── Identité ── */}
            <FicheSection className="space-y-4 fiche-integree-identite">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="break-words text-lg font-bold text-foreground">{selection.nom}</h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {nomDuType(selection) && (
                      <span className="app-badge app-badge-info">{nomDuType(selection)}</span>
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
                    {selection.numero_fiscal && (
                      <span className="text-[11px] text-muted-foreground">
                        NIF/STAT {selection.numero_fiscal}
                      </span>
                    )}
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
                  {peutModifier && (
                    <button
                      type="button"
                      onClick={() => ouvrirEdition(selection)}
                      className="app-btn-secondary"
                      aria-label={`Modifier ${selection.nom}`}
                    >
                      <Pencil className="h-4 w-4" /> Modifier
                    </button>
                  )}
                  {peutSupprimer && (
                    <button
                      type="button"
                      onClick={() => setSuppressionDemandee(true)}
                      className="app-btn-danger"
                      aria-label={`Supprimer ${selection.nom}`}
                    >
                      <Trash2 className="h-4 w-4" /> Supprimer
                    </button>
                  )}
                </PiedActions>
              </div>

              {suppressionDemandee && (
                <div className="rounded-xl border border-danger-border bg-danger-soft p-4">
                  <p className="text-sm font-semibold t-danger">
                    Supprimer {selection.nom} définitivement ?
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Les {compteSelection.achats} achat
                    {compteSelection.achats > 1 ? "s" : ""} déjà enregistré
                    {compteSelection.achats > 1 ? "s" : ""} restent intacts, mais ne seront plus
                    rattachés à cette fiche.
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

              {(selection.entreprise ||
                selection.contact_principal ||
                selection.telephone ||
                selection.email ||
                selection.ville) && (
                <div className="fiche-integree-coordonnees">
                  {selection.entreprise && (
                    <span className="flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {selection.entreprise}
                    </span>
                  )}
                  {selection.contact_principal && (
                    <span className="flex items-center gap-1.5">
                      <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {selection.contact_principal}
                    </span>
                  )}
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
              {(selection.conditions_paiement || selection.delai_livraison_jours !== null) && (
                <div className="fiche-integree-coordonnees">
                  {selection.conditions_paiement && (
                    <span className="flex items-center gap-1.5">
                      <ShoppingCart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Paiement : {selection.conditions_paiement}
                    </span>
                  )}
                  {selection.delai_livraison_jours !== null && (
                    <span className="flex items-center gap-1.5">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Livraison sous {selection.delai_livraison_jours} jour
                      {selection.delai_livraison_jours > 1 ? "s" : ""}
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
                  total={formatCurrency(compteSelection.total)}
                  regle={compteSelection.regle}
                  reste={compteSelection.du}
                  libelleRegle="Déjà réglé"
                  libelleReste="Reste dû"
                  format={formatCurrency}
                  compteurs={[
                    compteSelection.achats > 0 &&
                      `${compteSelection.achats} achat${compteSelection.achats > 1 ? "s" : ""}`,
                    compteSelection.produits > 0 &&
                      `${compteSelection.produits} produit${compteSelection.produits > 1 ? "s" : ""} fourni${compteSelection.produits > 1 ? "s" : ""}`,
                  ]}
                />
              </FicheSection>
            )}

            {/* Rien d'enregistré chez ce fournisseur : une phrase, pas des
                sections vides. */}
            {!aDesChiffres &&
              produitsDuFournisseur.length === 0 &&
              achatsDuFournisseur.length === 0 && <FicheVide />}

            {/* ── Produits fournis ── */}
            {produitsDuFournisseur.length > 0 && (
              <FicheSection
                titre={`Produits fournis (${produitsDuFournisseur.length})`}
                icone={<Package className="h-4 w-4 t-info" aria-hidden="true" />}
              >
                {/* Les étiquettes passent à la ligne plutôt que de
                    déborder : rien ne doit sortir de l'écran. */}
                <div className="flex flex-wrap gap-2">
                  {produitsDuFournisseur.map((nom) => (
                    <span
                      key={nom}
                      className="rounded-lg border border-border bg-muted px-2.5 py-1 text-xs text-foreground"
                    >
                      {nom}
                    </span>
                  ))}
                </div>
              </FicheSection>
            )}

            {/* ── Historique : les achats (masqués si aucun) ── */}
            {achatsDuFournisseur.length > 0 && (
              <FicheSection
                titre={`Achats (${achatsDuFournisseur.length})`}
                icone={<ShoppingCart className="h-4 w-4 t-success" aria-hidden="true" />}
                sousTitre={
                  compteSelection.dernier
                    ? `Dernier achat le ${new Date(compteSelection.dernier).toLocaleDateString("fr-FR")}.`
                    : null
                }
              >
                <div className="app-list">
                  {achatsDuFournisseur.map((achat) => (
                    <div key={achat.id} className="app-list-row flex-col items-stretch gap-2">
                      <div className="flex w-full items-center justify-between gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="app-list-primary block font-mono">{achat.numero}</span>
                          <span className="app-list-secondary block">
                            {new Date(achat.date).toLocaleDateString("fr-FR")} · {achat.designation}{" "}
                            · {achat.quantite} × {formatCurrency(achat.prixAchatUnit)}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="app-list-amount block tabular-nums">
                            {formatCurrency(achat.totalAchat)}
                          </span>
                          <span className="mt-1 block">
                            <PastilleReglement
                              statut={achat.statutPaiement}
                              reste={achat.soldeDu}
                            />
                          </span>
                        </span>
                      </div>

                      {peutModifier && achat.soldeDu > 0 && reglementPour !== achat.id && (
                        <button
                          type="button"
                          onClick={() => ouvrirReglement(achat)}
                          className="app-btn-secondary self-start px-3 py-1.5 text-xs"
                        >
                          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                          Enregistrer un règlement
                        </button>
                      )}

                      {reglementPour === achat.id && (
                        <div className="w-full rounded-xl border border-border bg-muted p-3">
                          <p className="mb-3 text-xs text-muted-foreground">
                            {formatCurrency(achat.montantPaye)} déjà réglés sur{" "}
                            {formatCurrency(achat.totalAchat)}. Reste{" "}
                            <span className="font-medium t-danger">
                              {formatCurrency(achat.soldeDu)}
                            </span>
                            .
                          </p>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={`regl-montant-${achat.id}`}
                                className="mb-1.5 block text-xs font-medium text-foreground"
                              >
                                Montant versé
                              </label>
                              <input
                                id={`regl-montant-${achat.id}`}
                                type="number"
                                step="any"
                                inputMode="decimal"
                                className="app-field font-mono"
                                value={montantReglement}
                                onChange={(e) => setMontantReglement(Number(e.target.value))}
                                aria-invalid={problemeMontant(achat) !== null}
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`regl-date-${achat.id}`}
                                className="mb-1.5 block text-xs font-medium text-foreground"
                              >
                                Date
                              </label>
                              <input
                                id={`regl-date-${achat.id}`}
                                type="date"
                                className="app-field"
                                value={dateReglement}
                                onChange={(e) => setDateReglement(e.target.value)}
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`regl-methode-${achat.id}`}
                                className="mb-1.5 block text-xs font-medium text-foreground"
                              >
                                Moyen
                              </label>
                              <select
                                id={`regl-methode-${achat.id}`}
                                className="app-field"
                                value={methodeReglement}
                                onChange={(e) => setMethodeReglement(e.target.value)}
                              >
                                <option value="especes">Espèces</option>
                                <option value="mobile_money">Mobile Money</option>
                                <option value="virement">Virement</option>
                              </select>
                            </div>
                            <div>
                              <label
                                htmlFor={`regl-ref-${achat.id}`}
                                className="mb-1.5 block text-xs font-medium text-foreground"
                              >
                                Référence (optionnel)
                              </label>
                              <input
                                id={`regl-ref-${achat.id}`}
                                type="text"
                                className="app-field"
                                placeholder="N° de transfert, reçu…"
                                value={referenceReglement}
                                onChange={(e) => setReferenceReglement(e.target.value)}
                              />
                            </div>
                          </div>

                          {erreurReglement && (
                            <p
                              role="alert"
                              className="mt-3 rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs t-danger"
                            >
                              {erreurReglement}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => enregistrerReglement(achat)}
                              disabled={reglementEnCours}
                              className="app-btn-primary px-3 py-1.5 text-xs"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {reglementEnCours ? "Enregistrement…" : "Enregistrer le règlement"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setReglementPour(null)}
                              className="app-btn-ghost px-3 py-1.5 text-xs"
                            >
                              Annuler
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </FicheSection>
            )}

            {/* ── Autres informations ── */}
            <ChampsPersoLecture
              definitions={champsPersonnalises}
              entite="fournisseur"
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
