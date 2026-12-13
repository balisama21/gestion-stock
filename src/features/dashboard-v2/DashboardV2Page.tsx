import { signalerAvertissement } from "../../lib/messages";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./dashboard.css";
import "./tantana.css";
import { construirePeriode } from "./hooks/useDashboardPeriod";
import { useDashboardPermissions } from "./hooks/useDashboardPermissions";
import { useDashboardData } from "./hooks/useDashboardData";
import { montant, nombre, pluriel, pourcent, montantMasque } from "./lib/format";
import { Card, CardHeader } from "./components/Card";
import { EtatErreur } from "./components/States";
import { SectionOperations } from "./operations/SectionOperations";
import { InspirationDuMoment } from "./components/InspirationDuMoment";
import { HeroTableauDeBord } from "./components/HeroTableauDeBord";
import { CarteAgenda } from "./cards/CarteAgenda";
import { CarteTaches } from "./cards/CarteTaches";
import { CarteCommandes, type EtapeCommande } from "./cards/CarteCommandes";
import { CarteLivraisons } from "./cards/CarteLivraisons";
import {
  type FicheFournisseur,
  type FichePrestataire,
  type ReglementFournisseur,
} from "./cards/SectionPartenaires";
import { PanneauDetail, type VueDetail } from "./components/PanneauDetail";
import { Trend } from "./components/Trend";
import {
  chiffresClients,
  chiffresCommandes,
  chiffresFlux,
  chiffresFournisseurs,
  chiffresPaiements,
  chiffresResultat,
  chiffresDuJour,
  chiffresStock,
  chiffresVentes,
  pointsDAttention,
  topProduits,
  type SourcesChiffres,
} from "./lib/chiffres";
import { FILTRE_CREATION, useViserLigne } from "../../lib/cibleRecherche";
import { estDetachementAutomatique, retouchesDeCreation } from "../../lib/activite";
import { Box, ChartColumn, Trophy, Users } from "lucide-react";
import { AccueilEssentiel } from "./accueil/AccueilEssentiel";
import { CarteMaJournee } from "./accueil/CarteMaJournee";
import { CarteAFaire, type AlerteAFaire } from "./accueil/CarteAFaire";
import { FilActivite, type ActiviteAffichee } from "./accueil/FilActivite";
import { versActivite, destinationActivite, type PaiementActivite } from "./accueil/journalAccueil";
import { RaccourcisAccueil, type Raccourci } from "./accueil/RaccourcisAccueil";
import {
  argentAEteBouge,
  bilanAMontrer,
  resteAEncaisser,
  vendeurEnTete,
  moisPrecedentCourt,
} from "./accueil/regles";
import type { ActiveTab } from "../../types";
import { lireJournal } from "./lib/journal";
import { agendaDuMois } from "./lib/agenda";
import { VUE_PAR_CLE } from "./roles";
import { CARTE_PAR_CLE, type CleCarte, type CleTuile } from "./registry";
import { dateDuJour } from "../../lib/dates";
import { useAuth } from "../../hooks/useAuth";
import { REGLAGES_PAR_DEFAUT, type ReglagesAlertesStock } from "../../lib/prealerteStock";
import { Icone } from "../../components/shared/Icone";

/** Le nom de chaque feuille des opérations, dans ses onglets sur téléphone. */
const NOM_OPERATION: Record<string, string> = {
  agenda: "Agenda",
  taches: "À faire",
  commandes: "Commandes",
  livraisons: "Livraisons",
};

/** Une seule liste vide : une nouvelle à chaque rendu relancerait tous les calculs. */
const AUCUN_AVOIR: NonNullable<SourcesChiffres["avoirs"]> = [];

/**
 * LE TABLEAU DE BORD v2
 *
 * Portage de `docs/maquette/tableau-de-bord-complet.html`. Voir
 * `docs/dashboard-v2/audit.md` pour la carte des données.
 *
 * ÉTAT : phase 2. L'en-tête est complet — période et comparaison,
 * phrase de synthèse, points d'attention, vue par métier. Les chiffres
 * sont branchés sur les vraies données et se relisent tous dans la
 * table de contrôle, qui sert à les comparer à l'ancien tableau de
 * bord avant que les cartes ne les habillent aux phases suivantes.
 *
 * CETTE PAGE NE DESSINE PAS LA COQUILLE. La maquette redessinait aussi
 * la barre latérale ; celle-ci existe déjà et sert vingt-cinq écrans.
 *
 * ELLE NE FAIT AUCUNE ÉCRITURE. Ni au chargement, ni au rafraîchissement.
 */

/**
 * L'interrupteur de la table de contrôle.
 *
 * Elle liste en clair tous les chiffres des cartes, pour les
 * confronter à l'ancien tableau de bord et aux pages Ventes, Stock,
 * Bilan et Paiements. C'est un outil de recette, pas un élément du
 * tableau de bord : il n'a rien à faire sous les yeux d'un
 * commerçant, et la maquette n'en contient pas.
 *
 * Il reste néanmoins à portée, parce que la comparaison des chiffres
 * ne peut se faire que sur une vraie boutique — pas sur un banc
 * d'essai. Dans la console du navigateur :
 *
 *   localStorage.setItem('tantana.dash.controle', '1')
 */
const CLE_CONTROLE = "tantana.dash.controle";

/**
 * Les mêmes props que l'ancien tableau de bord, à quelques près.
 *
 * Tout vient de `useStoreData`, déjà chargé par la coquille : le
 * tableau de bord ne redemande RIEN de ce que l'application a en main.
 * Les deux seules lectures propres à cet écran sont dans
 * `useDashboardData`, et elles portent sur des tables que personne ne
 * lisait.
 */
const AUCUNE_COMMANDE: SourcesChiffres["sales"] = [];

export interface DashboardV2PageProps {
  /** La boutique active. `null` : rien à lire. */
  storeId: string | null;
  sales: SourcesChiffres["sales"];
  /**
   * Les commandes livrées, en lignes de vente datées de la livraison
   * (`lignesDesCommandesLivrees`). Elles entrent dans le chiffre
   * d'affaires, la marge, la courbe et les meilleurs produits ; le fil des
   * ventes, lui, ne montre que les ventes.
   */
  commandesLivrees?: SourcesChiffres["sales"];
  /** Les factures dont l'avoir a remis les articles en stock. */
  facturesRemisesEnStock?: SourcesChiffres["facturesRemisesEnStock"];
  /** Les lignes des avoirs, pour retrancher chaque produit. */
  lignesAvoir?: SourcesChiffres["lignesAvoir"];
  purchases: SourcesChiffres["purchases"];
  expenses: SourcesChiffres["expenses"];
  products: SourcesChiffres["products"];
  payments: (SourcesChiffres["payments"][number] & PaiementActivite)[];
  sellers: SourcesChiffres["sellers"];
  capital: SourcesChiffres["capital"];
  /** Avec leur identifiant et leur numéro, pour nommer les livraisons. */
  orders: (SourcesChiffres["orders"][number] & { id?: string; numero?: string | null })[];
  clients: SourcesChiffres["clients"];
  quotes: SourcesChiffres["quotes"];
  /** Les avoirs sur ces ventes : ils retranchent du chiffre d'affaires. */
  avoirs?: SourcesChiffres["avoirs"];
  /** Les livraisons, avec de quoi dresser la tournee. */
  deliveries: {
    id: string;
    destinataire: string;
    adresse?: string | null;
    statut: string;
    date_prevue?: string | null;
    montant_a_encaisser?: number;
    numero?: string | null;
    order_id?: string | null;
  }[];
  /** Les tâches, avec de quoi les nommer, les cocher et dire leur statut. */
  taches: {
    id: string;
    titre: string;
    statut: string;
    echeance: string | null;
    priorite?: string | null;
    termine_le?: string | null;
  }[];
  /** Les photos de produits, pour le fil des ventes. */
  productImages: { product_id: string | null; chemin: string; ordre: number }[];
  /** L'agenda de la boutique. */
  evenements: {
    id: string;
    titre: string;
    debut: string;
    journee_entiere: boolean;
  }[];
  rappels: {
    id: string;
    titre: string;
    actif: boolean;
    recurrence: string;
    heure: string | null;
    jour_mois: number | null;
    jour_semaine: number | null;
    evenement_id: string | null;
    tache_id: string | null;
  }[];
  /** Le nom de la boutique, en tête du ticket des sorties. */
  nomBoutique: string;
  /** Les règlements versés aux fournisseurs, pour la carte du même nom. */
  supplierPayments: ReglementFournisseur[];
  /** Les deux annuaires, pour la section Fournisseurs & Prestataires. */
  suppliers?: FicheFournisseur[];
  providers?: FichePrestataire[];
  /** Le thème sombre de l'application : le ciel du bonjour passe en nuit. */
  sombre?: boolean;
  /**
   * Termine une tâche, par la fonction de l'application.
   *
   * Absente quand la personne n'en a pas le droit : la case est alors
   * désactivée plutôt que d'échouer en silence.
   */
  onTerminerTache?: (id: string) => unknown;
  /** Relance les lectures de `useStoreData`. */
  onRafraichir?: () => void;
  /**
   * Ouvrir un autre ecran de l'application.
   *
   * Le panneau de detail et les fleches des tuiles menent vers la page
   * qui sait vraiment faire le geste, plutot que de reecrire un
   * formulaire de creation : voir l'ecart n. 3 de l'audit.
   */
  onNavigateTab?: (onglet: string) => void;
  onDetailTresorerie?: () => void;
  /**
   * Ouvre le bon de commande — la liste à réapprovisionner, prête à
   * imprimer ou à télécharger.
   *
   * Il vit à la racine de l'application parce que la cloche l'ouvre
   * aussi : le tableau de bord ne fait que tirer sur la corde.
   */
  onTelechargerLaListe?: () => void;
  /**
   * Les réglages de préalerte de la boutique.
   *
   * Absents, l'étagère de stock n'a qu'un niveau — exactement ce
   * qu'elle montrait avant que la préalerte existe.
   */
  reglagesAlertes?: ReglagesAlertesStock;
  /** Faux quand la personne n'a pas le droit d'enregistrer une vente. */
  peutVendre?: boolean;
  /** Le droit d'enregistrer un achat, puis une dépense : le bouton « Nouvelle sortie ». */
  peutAcheter?: boolean;
  peutDepenser?: boolean;
  /**
   * Les membres de la boutique, pour dire qui a fait chaque geste du fil
   * d'activité. Absents, le fil reste juste sans nom.
   */
  membres?: { user_id: string; full_name?: string | null; email?: string | null }[];
}

/** Une seule liste vide, pour ne pas relancer les calculs à chaque rendu. */
const AUCUN_MEMBRE: NonNullable<DashboardV2PageProps["membres"]> = [];

export const DashboardV2Page: React.FC<DashboardV2PageProps> = ({
  storeId,
  sales,
  commandesLivrees = AUCUNE_COMMANDE,
  facturesRemisesEnStock,
  lignesAvoir,
  purchases,
  expenses,
  products,
  payments,
  sellers,
  capital,
  orders,
  clients,
  quotes,
  avoirs = AUCUN_AVOIR,
  deliveries,
  taches,
  productImages,
  evenements,
  rappels,
  nomBoutique,
  supplierPayments,
  suppliers = [],
  providers = [],
  sombre = false,
  onTerminerTache,
  onRafraichir,
  onNavigateTab,
  onDetailTresorerie,
  onTelechargerLaListe,
  reglagesAlertes = REGLAGES_PAR_DEFAUT,
  peutVendre = true,
  peutAcheter = false,
  peutDepenser = false,
  membres = AUCUN_MEMBRE,
}) => {
  /**
   * Le prénom, pour dire bonjour à quelqu'un plutôt qu'à un écran.
   *
   * Le premier mot du nom complet, et rien d'autre : « Bonjour, Mamy »
   * se dit, « Bonjour, Maminirina Rakotoarisoa » se lit comme une
   * convocation. Un compte sans nom — le champ est facultatif à
   * l'inscription — garde un accueil qui fonctionne, sans virgule
   * orpheline. Même lecture que dans l'ancien tableau de bord.
   */
  const { profile, user } = useAuth();
  const prenom = (profile?.full_name ?? "").trim().split(/\s+/)[0] || "";

  const aujourdhui = dateDuJour();

  /**
   * La date du jour, pour les photos de l'inspiration du moment. Elle n'est lue
   * qu'après le premier rendu : le serveur et le navigateur doivent
   * d'abord dessiner la même chose.
   */
  const [jourPhotos, setJourPhotos] = useState<Date | null>(null);
  useEffect(() => setJourPhotos(new Date()), []);
  /**
   * LE MOIS EN COURS, TOUJOURS.
   *
   * L'Accueil n'a plus de sélecteur de période : le bilan sur la période
   * de son choix vit dans la page Bilan, les entrées et sorties d'argent
   * dans l'Historique. Les tuiles et les panneaux de détail parlent donc
   * tous du mois en cours, comparé au même moment du mois précédent.
   */
  const periode = useMemo(
    () => construirePeriode("month", { debut: aujourdhui, fin: aujourdhui }, aujourdhui),
    [aujourdhui],
  );
  const droits = useDashboardPermissions();

  // Les deux lectures que l'application ne fait pas encore, et
  // seulement si une carte autorisée en a besoin.
  const donnees = useDashboardData(storeId, periode.intervalle, droits.besoins);

  /** Ventes et commandes livrées : la base des chiffres, pas du fil. */
  const ventesChiffrees = useMemo(
    () => (commandesLivrees.length > 0 ? [...sales, ...commandesLivrees] : sales),
    [sales, commandesLivrees],
  );

  const toutes: SourcesChiffres = useMemo(
    () => ({
      sales: ventesChiffrees,
      purchases,
      // Ce qui est réellement sorti de la caisse pour les achats.
      reglementsAchats: supplierPayments,
      facturesRemisesEnStock,
      lignesAvoir,
      expenses,
      products,
      payments,
      sellers,
      capital,
      orders,
      clients,
      quotes,
      avoirs,
      deliveries,
      taches,
      mouvements: donnees.mouvements,
    }),
    [
      ventesChiffrees,
      facturesRemisesEnStock,
      lignesAvoir,
      supplierPayments,
      avoirs,
      purchases,
      expenses,
      products,
      payments,
      sellers,
      capital,
      orders,
      clients,
      quotes,
      deliveries,
      taches,
      donnees.mouvements,
    ],
  );

  const chiffres = useMemo(() => {
    const ventes = chiffresVentes(toutes, periode);
    const flux = chiffresFlux(toutes, periode, ventes);
    const stock = chiffresStock(toutes, periode, aujourdhui, reglagesAlertes);
    return {
      ventes,
      flux,
      stock,
      resultat: chiffresResultat(toutes, periode),
      paiements: chiffresPaiements(toutes, periode, flux, aujourdhui),
      clients: chiffresClients(toutes, periode, aujourdhui),
      commandes: chiffresCommandes(toutes),
      fournisseurs: chiffresFournisseurs(toutes, periode, supplierPayments, aujourdhui),
      duJour: chiffresDuJour(toutes, aujourdhui),
      top: topProduits(toutes, periode),
      attention: pointsDAttention(toutes, stock, aujourdhui),
    };
  }, [toutes, periode, aujourdhui, supplierPayments, reglagesAlertes]);

  /**
   * Le jour montré par « Ma journée » : aujourd'hui, ou un jour passé
   * choisi dans son en-tête. Mêmes calculs qu'aujourd'hui, à ce jour-là.
   */
  const [jourJournee, setJourJournee] = useState(aujourdhui);
  const journee = useMemo(
    () => (jourJournee === aujourdhui ? chiffres.duJour : chiffresDuJour(toutes, jourJournee)),
    [jourJournee, aujourdhui, chiffres.duJour, toutes],
  );

  /** Qui a fait le geste : « Vous », un prénom, ou rien. */
  const moiId = user?.id ?? null;
  const activites = useMemo<ActiviteAffichee[]>(() => {
    const nomDe = (id: string | null): string | null => {
      if (!id) return null;
      if (id === moiId) return "Vous";
      const m = membres.find((x) => x.user_id === id);
      return m ? m.full_name?.trim() || m.email || null : null;
    };
    // Une création et la retouche qui la suit ne font qu'un geste.
    const aTaire = retouchesDeCreation(donnees.journal);
    return (
      donnees.journal
        // Ni la retouche d'une création, ni le lien qu'une suppression vide.
        .filter((l) => !aTaire.has(l.id) && !estDetachementAutomatique(l))
        .map((l) => versActivite(l, nomDe))
        .filter((a): a is ActiviteAffichee => a !== null)
    );
  }, [donnees.journal, membres, moiId]);

  /** Tout le journal, dit en francais. */
  const lignesJournal = useMemo(() => lireJournal(donnees.journal), [donnees.journal]);

  /** Les lignes du journal d'aujourd'hui, dites en francais. */
  const journalDuJour = useMemo(
    () => lignesJournal.filter((e) => e.jour === aujourdhui),
    [lignesJournal, aujourdhui],
  );

  /**
   * Ou mene la fleche de chaque tuile.
   *
   * Vers l'ecran qui sait vraiment faire le geste. Le panneau de detail
   * arrive en phase 5 ; d'ici la, la fleche conduit deja quelque part
   * plutot que de ne rien faire.
   */
  const DETAIL_TUILE: Record<CleTuile, VueDetail> = {
    ventes: { cle: "ventes" },
    entrees: { cle: "encaisse" },
    sorties: { cle: "sorties" },
    stock: { cle: "recommander" },
    activite: { cle: "ventes" },
  };

  /**
   * L'heure du dernier chargement.
   *
   * Posée après le premier rendu, jamais pendant : le serveur et le
   * navigateur n'ont pas la même horloge, et deux heures différentes
   * pour le même écran feraient diverger l'hydratation.
   */
  const [chargeA, setChargeA] = useState<Date | null>(null);
  useEffect(() => setChargeA(new Date()), []);
  useEffect(() => {
    if (donnees.luA) setChargeA(donnees.luA);
  }, [donnees.luA]);

  const [controle, setControle] = useState(false);
  useEffect(() => {
    try {
      setControle(window.localStorage.getItem(CLE_CONTROLE) === "1");
    } catch {
      /* Navigation privée : le réglage repart à zéro. */
    }
  }, []);

  const boutonRafraichir = useRef<HTMLButtonElement>(null);
  const rafraichir = useCallback(() => {
    const b = boutonRafraichir.current;
    if (b) {
      b.classList.remove("spin");
      void b.offsetWidth;
      b.classList.add("spin");
    }
    setChargeA(new Date());
    donnees.recharger();
    onRafraichir?.();
  }, [donnees, onRafraichir]);

  const [panneau, setPanneau] = useState<VueDetail | null>(null);

  /**
   * Ce qui est prevu ce mois-ci, pour le panneau de l'agenda.
   *
   * Calcule ici plutot que dans la carte : le panneau doit pouvoir
   * l'ouvrir meme quand la carte Agenda n'est pas dans la vue.
   */
  const agendaDuMoisCourant = useMemo(() => {
    const d = new Date();
    const table = agendaDuMois(
      { evenements, taches, deliveries, rappels },
      d.getFullYear(),
      d.getMonth(),
      aujourdhui,
    );
    return [...table.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([, items]) => items);
  }, [evenements, taches, deliveries, rappels, aujourdhui]);

  const vueCourante = VUE_PAR_CLE.get(droits.vue);

  /** Un montant que cette personne n'a pas le droit de voir. */
  const sous = (module: string, champ: string, valeur: number) =>
    droits.champVisible(module, champ) ? montant(valeur) : montantMasque();

  /**
   * Chaque carte construite, rangée par sa clé.
   *
   * La VUE décide de l'ordre et de la présence ; ce tableau ne fait que
   * fournir le contenu. Une clé absente d'ici garde son squelette : la
   * grille n'a pas à savoir où en est le chantier.
   *
   * La navigation remplace le panneau de détail tant qu'il n'est pas
   * construit — chaque lien conduit déjà quelque part.
   */
  const voit = (cle: CleCarte) => droits.cartes.includes(cle);

  const aller = onNavigateTab;
  const vers = (onglet: string) => (aller ? () => aller(onglet) : undefined);
  /**
   * Aller sur un écran EN VISANT quelque chose : la fiche d'une ligne
   * (`id`), ou un geste comme le formulaire de création (`filtre`).
   * Même mécanisme que la cloche — voir lib/cibleRecherche.ts.
   */
  const viser = useViserLigne();
  const versFiche = (onglet: ActiveTab) =>
    aller
      ? (id: string) => {
          aller(onglet);
          viser(onglet, "", undefined, id);
        }
      : undefined;
  const versCreation = (onglet: ActiveTab) =>
    aller
      ? () => {
          aller(onglet);
          viser(onglet, "", FILTRE_CREATION);
        }
      : undefined;

  /**
   * Une étape du suivi des commandes ouvre les commandes concernées :
   * la page Commandes filtrée sur le statut, la page Livraisons pour les
   * courses en route, les paiements à recevoir pour ce qui reste dû.
   */
  const versEtape = aller
    ? (etape: EtapeCommande) => {
        if (etape === "enLivraison") return aller("livraisons");
        if (etape === "aEncaisser") return aller("paiements");
        aller("commandes");
        viser("commandes", "", etape === "recues" ? "en_attente" : "en_cours");
      }
    : undefined;

  /** « C021 » par identifiant de commande, pour nommer les livraisons. */
  const numerosCommandes = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of orders) if (o.id && o.numero) m.set(o.id, o.numero);
    return m;
  }, [orders]);

  /* ── Les sections ── */

  const operations = (["agenda", "taches", "commandes", "livraisons"] as CleCarte[]).filter(voit);
  const carteOperation: Record<string, React.ReactNode> = {
    agenda: (
      <CarteAgenda
        sources={{ evenements, taches, deliveries, rappels }}
        onOuvrir={() => setPanneau({ cle: "agenda" })}
      />
    ),
    taches: (
      <CarteTaches
        taches={taches}
        devis={quotes}
        onTerminer={onTerminerTache}
        onVoirTaches={vers("taches")}
        onVoirDevis={vers("devis")}
      />
    ),
    commandes: (
      <CarteCommandes
        commandes={chiffres.commandes}
        onOuvrir={vers("commandes")}
        onEtape={versEtape}
      />
    ),
    livraisons: (
      <CarteLivraisons
        livraisons={deliveries}
        visible={droits.champVisible("livraisons", "montant")}
        numerosCommandes={numerosCommandes}
        onOuvrir={vers("livraisons")}
        onLivraison={versFiche("livraisons")}
      />
    ),
  };

  /* ── Le milieu de l'Accueil ── */

  const montantsVentes = droits.champVisible("ventes", "montant");

  /**
   * Les sorties du jour choisi : les achats payés et les dépenses. Pour
   * qui voit les sorties ; les achats seulement pour qui voit leur prix.
   */
  const depensesDuJour = expenses
    .filter((d) => d.date === jourJournee)
    .reduce((acc, d) => acc + d.montant, 0);
  const sortiesDuJour = droits.tuileVisible("sorties")
    ? {
        achats: droits.champVisible("achats", "prix_achat")
          ? Math.max(0, journee.sorties - depensesDuJour)
          : 0,
        depenses: depensesDuJour,
      }
    : undefined;

  /** Ma journée : ce qui est vendu et encaissé aujourd'hui. */
  const avecJournee = droits.tuileVisible("ventes") || droits.tuileVisible("entrees");
  const resteDuDuJour = sales
    .filter((v) => v.date === jourJournee)
    .reduce((acc, v) => acc + Math.max(0, v.soldeDu), 0);

  /**
   * À faire maintenant : seulement ce qui a un nombre ET un geste, et
   * que la personne a le droit de voir. Le plus urgent passe devant.
   */
  const alertes: AlerteAFaire[] = [];
  const enRetard = chiffres.clients.aRelancer.filter((c) => c.depuis > 30);
  if (voit("clients") && enRetard.length > 0) {
    const du = enRetard.reduce((acc, c) => acc + c.du, 0);
    alertes.push({
      cle: "retard",
      ton: "danger",
      titre: `${pluriel(enRetard.length, "client")} en retard${
        droits.champVisible("clients", "montant") ? ` · ${montant(du)}` : ""
      }`,
      detail: "plus de 30 jours",
      action: "Relancer",
      onAction: () => setPanneau({ cle: "relancer" }),
    });
  }
  if (voit("ruptures") && chiffres.stock.enRupture.length > 0) {
    alertes.push({
      cle: "rupture",
      ton: "danger",
      titre: `${pluriel(chiffres.stock.enRupture.length, "produit")} en rupture`,
      action: "Voir",
      onAction: () => setPanneau({ cle: "ruptures" }),
    });
  }
  if (voit("stock") && chiffres.stock.aRecommander.length > 0) {
    const sousLeSeuil = chiffres.stock.sousLeSeuil.length;
    alertes.push({
      cle: "recommander",
      ton: "attention",
      titre: `${pluriel(chiffres.stock.aRecommander.length, "produit")} à recommander`,
      detail: sousLeSeuil > 0 ? `dont ${nombre(sousLeSeuil)} sous le seuil` : undefined,
      action: "Commander",
      onAction: () => setPanneau({ cle: "recommander" }),
    });
  }
  if (voit("fournisseurs") && chiffres.fournisseurs.echeancesDepassees > 0) {
    alertes.push({
      cle: "fournisseurs",
      ton: "danger",
      titre: `${pluriel(chiffres.fournisseurs.echeancesDepassees, "échéance fournisseur", "échéances fournisseur")} dépassée${
        chiffres.fournisseurs.echeancesDepassees > 1 ? "s" : ""
      }`,
      detail: droits.champVisible("achats", "prix_achat")
        ? `${montant(chiffres.fournisseurs.totalDu)} dus aux fournisseurs`
        : undefined,
      action: "Régler",
      onAction: () => setPanneau({ cle: "fournisseurs" }),
    });
  }
  if (voit("taches") && chiffres.attention.tachesEnRetard > 0) {
    alertes.push({
      cle: "taches",
      ton: "danger",
      titre: `${pluriel(chiffres.attention.tachesEnRetard, "tâche")} en retard`,
      action: "Voir",
      onAction: () => aller?.("taches"),
    });
  }
  const aPreparer = chiffres.commandes.recues + chiffres.commandes.enPreparation;
  if (voit("commandes") && aPreparer > 0) {
    alertes.push({
      cle: "commandes",
      ton: "attention",
      titre: `${pluriel(aPreparer, "commande")} à préparer`,
      action: "Préparer",
      onAction: () => aller?.("commandes"),
    });
  }
  if (voit("taches") && chiffres.attention.devisSansReponse > 0) {
    alertes.push({
      cle: "devis",
      ton: "attention",
      titre: `${pluriel(chiffres.attention.devisSansReponse, "devis", "devis")} sans réponse`,
      action: "Relancer",
      onAction: () => aller?.("devis"),
    });
  }
  // Un geste sans écran où aller n'est pas proposé.
  const alertesUtiles = alertes.filter(
    (a) => aller || !["taches", "commandes", "devis"].includes(a.cle),
  );

  /** Aller plus loin : un chiffre par page dédiée. */
  const raccourcis: Raccourci[] = [];
  if (voit("resultat") && aller && bilanAMontrer(chiffres.resultat)) {
    const { benefice, beneficePrecedent } = chiffres.resultat;
    const visible = droits.champVisible("ventes", "marge");
    const ecart =
      beneficePrecedent > 0
        ? Math.round(((benefice - beneficePrecedent) / beneficePrecedent) * 100)
        : null;
    raccourcis.push({
      cle: "bilan",
      icone: <ChartColumn />,
      titre: "Bilan du mois",
      valeur: visible ? montant(benefice) : montantMasque(),
      detail:
        visible && ecart !== null
          ? `bénéfice : ${ecart > 0 ? "+" : ecart < 0 ? "−" : ""}${Math.abs(ecart)} % vs ${moisPrecedentCourt(aujourdhui)}`
          : "bénéfice du mois",
      ton:
        visible && ecart !== null
          ? ecart < 0
            ? "baisse"
            : ecart > 0
              ? "hausse"
              : undefined
          : undefined,
      onOuvrir: () => aller("rapports"),
    });
  }
  if (voit("stock") && aller && products.length > 0) {
    const entrees = chiffres.stock.parJour.reduce((acc, j) => acc + j.entrees, 0);
    const sorties = chiffres.stock.parJour.reduce((acc, j) => acc + j.sorties, 0);
    raccourcis.push({
      cle: "stock",
      icone: <Box />,
      titre: "Stock",
      valeur: sous("produits", "valeur_stock", chiffres.stock.valeur),
      detail:
        entrees + sorties > 0
          ? `+${nombre(entrees)} / −${nombre(sorties)} u. ce mois`
          : "aucun mouvement ce mois",
      onOuvrir: () => aller("produits"),
    });
  }
  const meilleur = chiffres.top[0];
  if (voit("top") && aller && meilleur && meilleur.montant > 0) {
    raccourcis.push({
      cle: "top",
      icone: <Trophy />,
      titre: "Plus vendu",
      valeur: meilleur.nom,
      detail: `${pourcent(meilleur.part)} des ventes du mois`,
      onOuvrir: () => aller("ventes"),
    });
  }
  // L'équipe n'a de tuile que si la boutique a invité une équipe, et
  // qu'elle a vendu.
  const enTete = vendeurEnTete(sellers);
  if (voit("vendeurs") && aller && enTete) {
    raccourcis.push({
      cle: "equipe",
      icone: <Users />,
      titre: "Équipe",
      valeur: enTete.nom,
      detail: `en tête · ${pourcent(enTete.part)} des ventes`,
      onOuvrir: () => aller("vendeurs"),
    });
  }

  /** Encaisser : seulement si un client doit encore quelque chose. */
  const avecEncaisser = voit("paiements") && resteAEncaisser(chiffres.paiements);
  /** Les entrées et sorties d'argent : seulement si de l'argent a bougé. */
  const avecFluxArgent =
    droits.tuileVisible("activite") &&
    argentAEteBouge({
      ventes: sales.length,
      achats: purchases.length,
      depenses: expenses.length,
      reglements: payments.length,
    });
  /** L'activité : seulement une fois le journal lu, et s'il a des lignes. */
  const avecActivite = droits.tuileVisible("activite") && activites.length > 0;

  return (
    <div className="tn">
      <HeroTableauDeBord
        prenom={prenom}
        sombre={sombre}
        chargeA={chargeA}
        onRafraichir={rafraichir}
        boutonRafraichir={boutonRafraichir}
        tuiles={[]}
        jour={chiffres.duJour}
        stock={chiffres.stock}
        journal={journalDuJour}
        journalPret={donnees.luA !== null}
        erreurJournal={donnees.erreurs.journal}
        onReessayerJournal={donnees.recharger}
        valeurStockVisible={droits.champVisible("produits", "valeur_stock")}
        montantsAchatVisibles={droits.champVisible("achats", "prix_achat")}
        montantsVentesVisibles={droits.champVisible("ventes", "montant")}
        onOuvrir={(cle) => {
          if (cle === "activite") {
            onNavigateTab?.("historique");
            return;
          }
          setPanneau(DETAIL_TUILE[cle]);
        }}
        onNaviguer={onNavigateTab}
      />

      {droits.vue !== "dirigeant" && vueCourante && (
        <p className="rolenote">
          <Icone nom="eye" />
          Vue <b>{vueCourante.nom}</b> · {droits.cartes.length} cartes selon les permissions
        </p>
      )}

      {/* Le milieu de l'Accueil : la journée, ce qui attend un geste,
          tout ce qui se passe, et un chiffre par page dédiée. Le détail
          vit dans les pages Bilan, Historique, Stock, Ventes. */}
      <AccueilEssentiel
        journee={
          avecJournee ? (
            <CarteMaJournee
              key={storeId}
              tresorerie={
                voit("tresorerie") && droits.champVisible("capital", "montant")
                  ? capital.tresorerieGlobaleActuelle
                  : undefined
              }
              onDetailTresorerie={onDetailTresorerie ?? vers("capital")}
              jour={jourJournee}
              aujourdhui={aujourdhui}
              onChoisirJour={setJourJournee}
              vendu={journee.ventes}
              nbVentes={journee.tickets}
              resteDu={resteDuDuJour}
              sorties={sortiesDuJour}
              montantsVisibles={montantsVentes}
              onNouvelleVente={peutVendre ? versCreation("ventes") : undefined}
              onEncaisser={avecEncaisser ? vers("paiements") : undefined}
              onNouvelleDepense={peutDepenser ? versCreation("depenses") : undefined}
              onNouvelAchat={peutAcheter ? versCreation("achats") : undefined}
              onFluxArgent={avecFluxArgent ? vers("historique") : undefined}
            />
          ) : null
        }
        aFaire={alertesUtiles.length > 0 ? <CarteAFaire alertes={alertesUtiles} /> : undefined}
        activite={
          avecActivite ? (
            <FilActivite
              activites={activites}
              montantsVisibles={montantsVentes}
              onToutVoir={vers("historique")}
              peutOuvrir={(a) => !!aller && !!a.cible && droits.moduleAutorise(a.cible.module)}
              onOuvrir={(a) => {
                if (!aller || !a.cible || !droits.moduleAutorise(a.cible.module)) return;
                const cible = destinationActivite(a, payments);
                if (!cible) {
                  signalerAvertissement(
                    a.action === "suppression"
                      ? "Cet élément a été supprimé. Sa fiche n’est plus disponible."
                      : "Impossible de retrouver cet élément dans les données accessibles.",
                  );
                  return;
                }
                if (!droits.moduleAutorise(cible.onglet)) {
                  signalerAvertissement("Vous n’avez pas accès à cet élément.");
                  return;
                }
                viser(cible.onglet, cible.texte, cible.filtre, cible.id);
                aller(cible.onglet);
              }}
            />
          ) : null
        }
        raccourcis={
          raccourcis.length > 0 ? <RaccourcisAccueil raccourcis={raccourcis} /> : undefined
        }
      />

      {/* L'inspiration du moment ouvre la fin de la page, juste avant les
          opérations du jour. */}
      <InspirationDuMoment maintenant={jourPhotos} />

      {operations.length > 0 && (
        <SectionOperations
          feuilles={operations.map((cle) => ({
            cle,
            nom: NOM_OPERATION[cle] ?? cle,
            carte: carteOperation[cle],
          }))}
        />
      )}

      {controle && (
        <section className="dash2 controle-zone grid" aria-label="Outils">
          {/* ── Table de contrôle ──
            Outil de recette, pas element du tableau de bord : la
            maquette n en contient pas, et un commercant n a rien a en
            faire. Il reste a portee derriere son interrupteur, parce
            que la comparaison des chiffres ne peut se faire que sur
            une vraie boutique. Voir CLE_CONTROLE. */}
          <Card span={12} id="carte-controle">
            <CardHeader
              title="Table de contrôle"
              action={<span className="tag neutre">provisoire</span>}
            />
            <p style={{ margin: 0, color: "var(--ink-2)" }}>
              Les chiffres ci-dessous sont ceux que les cartes afficheront. Comparez-les à
              l&apos;ancien tableau de bord et aux pages Ventes, Stock, Bilan et Paiements sur la
              même période&nbsp;: ils doivent coïncider.
            </p>

            {(donnees.erreurs.mouvements || donnees.erreurs.journal) && (
              <EtatErreur
                message={
                  donnees.erreurs.mouvements
                    ? `Mouvements de stock : ${donnees.erreurs.mouvements}`
                    : `Journal : ${donnees.erreurs.journal}`
                }
                onReessayer={donnees.recharger}
              />
            )}

            <div className="controle">
              <Bloc titre="Ventes">
                <L
                  nom="Total de la période"
                  valeur={sous("ventes", "montant", chiffres.ventes.total)}
                />
                <L
                  nom="Période précédente"
                  valeur={sous("ventes", "montant", chiffres.ventes.totalPrecedent)}
                />
                <L nom="Tickets" valeur={nombre(chiffres.ventes.tickets)} />
                <L nom="Lignes de vente" valeur={nombre(chiffres.ventes.lignes)} />
                <L
                  nom="Panier moyen"
                  valeur={sous("ventes", "montant", chiffres.ventes.panierMoyen)}
                />
                <L nom="Marge brute" valeur={sous("ventes", "marge", chiffres.ventes.marge)} />
                <L
                  nom="Évolution"
                  valeur={
                    <Trend
                      data={{
                        valeur: chiffres.ventes.total,
                        reference: chiffres.ventes.totalPrecedent,
                      }}
                    />
                  }
                />
              </Bloc>

              <Bloc titre="Trésorerie et flux">
                <L
                  nom="Trésorerie (calcul existant)"
                  valeur={sous("capital", "montant", capital.tresorerieGlobaleActuelle)}
                />
                <L nom="Encaissé sur la période" valeur={montant(chiffres.flux.encaisse)} />
                <L nom="Achats" valeur={sous("achats", "prix_achat", chiffres.flux.achats)} />
                <L nom="Dépenses" valeur={montant(chiffres.flux.depenses)} />
                <L nom="Sorties totales" valeur={montant(chiffres.flux.sorties)} />
                <L nom="Sorties par jour" valeur={montant(chiffres.flux.sortiesParJour)} />
                <L nom="Part des ventes" valeur={pourcent(chiffres.flux.partDesVentes)} />
              </Bloc>

              <Bloc titre="Résultat (nouveau)">
                <L nom="Marge brute" valeur={montant(chiffres.resultat.marge)} />
                <L nom="− Dépenses" valeur={montant(chiffres.resultat.depenses)} />
                <L nom="= Bénéfice" valeur={montant(chiffres.resultat.benefice)} />
                <L nom="Période précédente" valeur={montant(chiffres.resultat.beneficePrecedent)} />
                <L
                  nom="Achats non déduits"
                  valeur={montant(chiffres.resultat.achatsNonDeduits)}
                  note="Ils deviennent un coût quand les produits se vendent"
                />
              </Bloc>

              <Bloc titre="Stock">
                <L
                  nom="Valeur du stock"
                  valeur={sous("produits", "valeur_stock", chiffres.stock.valeur)}
                />
                <L nom="À recommander" valeur={nombre(chiffres.stock.aRecommander.length)} />
                <L nom="En rupture" valeur={nombre(chiffres.stock.enRupture.length)} />
                <L nom="Entrées du jour" valeur={`${nombre(chiffres.stock.entreesDuJour)} u.`} />
                <L nom="Sorties du jour" valeur={`${nombre(chiffres.stock.sortiesDuJour)} u.`} />
                <L
                  nom="Source des mouvements"
                  valeur={chiffres.stock.mouvementsEnRepli ? "achats et ventes" : "stock_movements"}
                  note={
                    chiffres.stock.mouvementsEnRepli
                      ? "La table n'a rien rendu : repli sur les quantités"
                      : `${donnees.mouvements.length} lignes lues`
                  }
                />
              </Bloc>

              <Bloc titre="Paiements">
                <L nom="Encaissé" valeur={montant(chiffres.paiements.encaisse)} />
                <L
                  nom="À recevoir (moins de 30 j)"
                  valeur={montant(chiffres.paiements.aRecevoir)}
                  note={pluriel(chiffres.paiements.aRecevoirClients, "client")}
                />
                <L
                  nom="En retard (plus de 30 j)"
                  valeur={montant(chiffres.paiements.enRetard)}
                  note={pluriel(chiffres.paiements.enRetardClients, "client")}
                />
              </Bloc>

              <Bloc titre="Clients, commandes, fournisseurs">
                <L nom="Nouveaux clients" valeur={nombre(chiffres.clients.nouveaux)} />
                <L nom="Clients actifs" valeur={nombre(chiffres.clients.actifs)} />
                <L nom="À relancer" valeur={nombre(chiffres.clients.aRelancer.length)} />
                <L nom="Commandes reçues" valeur={nombre(chiffres.commandes.recues)} />
                <L nom="En préparation" valeur={nombre(chiffres.commandes.enPreparation)} />
                <L nom="En livraison" valeur={nombre(chiffres.commandes.enLivraison)} />
                <L nom="À encaisser" valeur={nombre(chiffres.commandes.aEncaisser)} />
                <L nom="Dû aux fournisseurs" valeur={montant(chiffres.fournisseurs.totalDu)} />
                <L
                  nom="Échéances dépassées"
                  valeur={nombre(chiffres.fournisseurs.echeancesDepassees)}
                />
                <L
                  nom="Payé sur la période"
                  valeur={montant(chiffres.fournisseurs.payeSurLaPeriode)}
                />
              </Bloc>

              <Bloc titre="Produits les plus vendus">
                {chiffres.top.length === 0 ? (
                  <L nom="Aucune vente sur la période" valeur="—" />
                ) : (
                  chiffres.top.map((p) => (
                    <L
                      key={p.id}
                      nom={p.nom}
                      valeur={montant(p.montant)}
                      note={`${pourcent(p.part)} · ${nombre(p.quantite)} ${p.unite ?? "unité"}`}
                    />
                  ))
                )}
              </Bloc>

              <Bloc titre="Lectures et permissions">
                <L nom="Vue" valeur={vueCourante?.nom ?? "—"} />
                <L
                  nom="Cartes retenues"
                  valeur={nombre(droits.cartes.length)}
                  note={droits.cartes.map((c) => CARTE_PAR_CLE.get(c)?.titre ?? c).join(" · ")}
                />
                <L nom="Tuiles retenues" valeur={nombre(droits.tuiles.length)} />
                <L
                  nom="Sources demandées"
                  valeur={nombre(droits.besoins.size)}
                  note={[...droits.besoins].sort().join(", ")}
                />
                <L
                  nom="Lignes de journal"
                  valeur={nombre(donnees.journal.length)}
                  note="Créations comprises, contrairement à la cloche"
                />
                <L nom="Lecture en cours" valeur={donnees.chargement ? "oui" : "non"} />
              </Bloc>
            </div>

            <div>
              <button
                type="button"
                className="btn ghost"
                onClick={() => setPanneau({ cle: "resultat" })}
              >
                Voir le détail du calcul du résultat
              </button>
            </div>
          </Card>
        </section>
      )}

      <PanneauDetail
        vue={panneau}
        onFermer={() => setPanneau(null)}
        onNaviguer={onNavigateTab}
        onBonDeCommande={onTelechargerLaListe}
        donnees={{
          periode,
          ventes: chiffres.ventes,
          flux: chiffres.flux,
          stock: chiffres.stock,
          paiements: chiffres.paiements,
          clients: chiffres.clients,
          fournisseurs: chiffres.fournisseurs,
          resultat: chiffres.resultat,
          agenda: agendaDuMoisCourant,
          nomBoutique,
        }}
      />
    </div>
  );
};

/* ─── deux petites briques, propres à la table de contrôle ─── */

const Bloc: React.FC<{ titre: string; children: React.ReactNode }> = ({ titre, children }) => (
  <div className="controle-bloc">
    <div className="controle-titre">{titre}</div>
    {children}
  </div>
);

const L: React.FC<{ nom: string; valeur: React.ReactNode; note?: string }> = ({
  nom,
  valeur,
  note,
}) => (
  <div className="controle-ligne">
    <span>
      {nom}
      {note && <small>{note}</small>}
    </span>
    <b className="num">{valeur}</b>
  </div>
);

export default DashboardV2Page;
