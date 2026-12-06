import { useState, useEffect, useCallback, useMemo, createContext, useContext } from "react";
import { supabase } from "../lib/supabase";
import type { Database } from "../lib/database.types";
import { useAuth } from "./useAuth";
import { permissionsToVisibleModules, type PermissionsMap } from "../lib/permissions";
import { lireBoutiqueActive, retenirBoutiqueActive } from "../lib/boutiqueActive";
import { NATURE_PAR_DEFAUT, natureChoisissable, type CleNature } from "../lib/natures";
import { lirePersonnalisation } from "../lib/personnalisation";
import { adapterRubriques, adapterRubriquesAuBar } from "../lib/rubriquesBar";
import { DEPENSES_PHARMACIE, RUBRIQUES_PHARMACIE } from "../lib/pharmacie";
import {
  COLONNES_BOUTIQUE_SANS_LOGO,
  lireBoutiquesDuCompte,
  lireEspace,
  lireLogoBoutique,
  reprendreEspacePrecharge,
} from "../lib/lectureEspace";
import { boutiqueEstVerrouillee } from "../lib/verrouillage";
import type { EtatGratuite } from "../lib/periodeDeLancement";
import {
  ACCES_SANS_MARQUE,
  boutiquesDuDomaine,
  hoteVisite,
  type AccesMarque,
} from "../lib/marquesBoutiques";

type Store = Database["public"]["Tables"]["stores"]["Row"];

interface WorkspaceState {
  /** La boutique actuellement active (contexte de travail) */
  activeStore: Store | null;
  /** Toutes les boutiques accessibles (propres + collaborations) */
  accessibleStores: Store[];
  /** Est-ce que l'utilisateur est propriétaire de la boutique active ? */
  isOwner: boolean;
  /** Rôle dans la boutique active (si collaborateur) */
  memberRole: string | null;
  /**
   * Permissions accordées dans la boutique active — `null` si owner
   * (accès total, illimité), sinon la liste des clés de modules VISIBLES
   * choisies par le propriétaire (vue "à plat", rétro-compatible avec le
   * système v1). Voir src/lib/permissions.ts.
   */
  memberPermissions: string[] | null;
  /**
   * Nouvelle carte détaillée (visibilité + portée + actions + champs) —
   * `null` si owner. Utilisée progressivement module par module au fur
   * et à mesure de la mise à niveau vers le système de permissions v2.
   */
  memberPermissionsDetailed: PermissionsMap | null;
  /** Marque du domaine visité et droit d'y créer des boutiques. */
  accesMarque: AccesMarque;
  /** La gratuité de lancement, telle que la base la décrit (voir lib/periodeDeLancement.ts). */
  gratuite: EtatGratuite | null;
  loading: boolean;
  error: string | null;
}

interface WorkspaceActions {
  switchStore: (storeId: string) => void;
  refreshStores: () => Promise<void>;
  /** `nature` : bar-karaoké, pharmacie… rangée dans la personnalisation (voir `lib/natures.ts`). */
  createStore: (
    data: Partial<Store> & { nature?: CleNature },
  ) => Promise<{ store: Store | null; error: string | null }>;
  updateStore: (
    storeId: string,
    updates: Partial<Store>,
  ) => Promise<{ store: Store | null; error: string | null }>;
  /**
   * Copie une boutique possédée (config uniquement : nom donné par
   * l'utilisateur, devise, TVA, fournisseurs, adresse... jamais les
   * produits/ventes). L'activation est héritée de façon sécurisée côté
   * Supabase (RPC copy_store) : une boutique active reste active, une
   * boutique en essai ne génère jamais un nouvel essai complet.
   */
  copyStore: (
    sourceStoreId: string,
    newName: string,
  ) => Promise<{ store: Store | null; error: string | null }>;
  /** Supprime UNE boutique dont on est propriétaire — jamais le compte. */
  deleteStore: (storeId: string) => Promise<{ error: string | null }>;
}

export type WorkspaceContext = WorkspaceState & WorkspaceActions;

const workspaceContext = createContext<WorkspaceContext | null>(null);

export function useWorkspace(): WorkspaceContext {
  const ctx = useContext(workspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}

export { workspaceContext };

export function useWorkspaceState(): WorkspaceContext {
  const { user, profile } = useAuth();
  const adminPlateforme = profile?.is_platform_admin === true;
  const [accesMarque, setAccesMarque] = useState<AccesMarque>(ACCES_SANS_MARQUE);
  const [etatLancement, setEtatLancement] = useState<EtatGratuite | null>(null);
  // ÉTAPE 6 (18/08/2026) : un compte peut désormais posséder PLUSIEURS
  // boutiques. `ownedStores` est un TABLEAU (auparavant un seul objet
  // récupéré via .maybeSingle(), qui plantait dès qu'un utilisateur avait
  // 2 boutiques ou plus — c'était la cause du blocage multi-boutiques).
  const [ownedStores, setOwnedStores] = useState<Store[]>([]);
  const [memberStores, setMemberStores] = useState<Store[]>([]);
  const [activeStoreId, setActiveStoreIdState] = useState<string | null>(null);
  const [memberRoles, setMemberRoles] = useState<Record<string, string>>({});
  const [memberPermissionsDetailedByStore, setMemberPermissionsDetailedByStore] = useState<
    Record<string, PermissionsMap>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasInitializedActiveStore, setHasInitializedActiveStore] = useState(false);
  /**
   * Logo des boutiques, lu à part et après l'ouverture : la liste des
   * boutiques arrive sans lui (voir lectureEspace.ts). `undefined` = pas
   * encore lu, `null` = pas de logo.
   */
  const [logos, setLogos] = useState<Record<string, string | null>>({});

  const fetchAllStores = useCallback(async () => {
    if (!user)
      return {
        owned: [] as Store[],
        memberStoreList: [] as Store[],
        roles: {} as Record<string, string>,
        permissionsDetailed: {} as Record<string, PermissionsMap>,
      };
    return lireBoutiquesDuCompte(user.id);
  }, [user]);

  const loadStores = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      // La lecture lancée dès l'ouverture de la session (voir
      // lectureEspace.ts), sinon une nouvelle.
      const [
        { owned, memberStoreList, roles, permissionsDetailed },
        boutiqueDuDomaine,
        acces,
        etatGratuite,
      ] = await (reprendreEspacePrecharge(user.id) ?? lireEspace(user.id));
      setAccesMarque(acces);
      setEtatLancement(etatGratuite);
      setOwnedStores(owned);
      setMemberStores(memberStoreList);
      setMemberRoles(roles);
      setMemberPermissionsDetailedByStore(permissionsDetailed);

      if (!hasInitializedActiveStore) {
        // Priorité : boutique du domaine visité (marque blanche), puis
        // dernière boutique active mémorisée (localStorage) si
        // elle est toujours accessible, sinon la première boutique
        // possédée, sinon la première boutique où l'utilisateur est
        // collaborateur.
        // Seulement parmi les boutiques de la marque du domaine.
        const ownedVisibles = boutiquesDuDomaine(owned, acces.marqueId, adminPlateforme);
        const memberVisibles = boutiquesDuDomaine(memberStoreList, acces.marqueId, adminPlateforme);
        const allIds = new Set([
          ...ownedVisibles.map((s) => s.id),
          ...memberVisibles.map((s) => s.id),
        ]);
        const stored = lireBoutiqueActive(user.id);
        const defaultId =
          boutiqueDuDomaine && allIds.has(boutiqueDuDomaine)
            ? boutiqueDuDomaine
            : stored && allIds.has(stored)
              ? stored
              : (ownedVisibles[0]?.id ?? memberVisibles[0]?.id ?? null);

        setActiveStoreIdState(defaultId);
        setHasInitializedActiveStore(true);
      }
    } catch (err: any) {
      setError(err.message ?? "Erreur lors du chargement des boutiques.");
    } finally {
      setLoading(false);
    }
  }, [user, hasInitializedActiveStore, adminPlateforme]);

  useEffect(() => {
    setHasInitializedActiveStore(false);
    setActiveStoreIdState(null);
    loadStores();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Fusionne propriétés + collaborations, sans doublons (un cas limite
  // improbable mais possible : owner ET membre de sa propre boutique).
  const allStores = boutiquesDuDomaine(
    [...ownedStores, ...memberStores.filter((s) => !ownedStores.some((o) => o.id === s.id))],
    accesMarque.marqueId,
    adminPlateforme,
  );

  const boutiqueActiveSansLogo = allStores.find((s) => s.id === activeStoreId) ?? null;
  const logoActif = activeStoreId ? logos[activeStoreId] : undefined;
  const activeStore = useMemo(
    () =>
      boutiqueActiveSansLogo && logoActif !== undefined
        ? { ...boutiqueActiveSansLogo, logo_url: logoActif }
        : boutiqueActiveSansLogo,
    [boutiqueActiveSansLogo, logoActif],
  );

  // Le logo de la boutique ouverte, sans retenir l'ouverture : l'en-tête
  // et les documents l'affichent dès qu'il arrive.
  useEffect(() => {
    if (!activeStoreId || activeStoreId in logos) return;
    let abandonne = false;
    lireLogoBoutique(activeStoreId)
      .then((logo) => {
        if (!abandonne) setLogos((prev) => ({ ...prev, [activeStoreId]: logo }));
      })
      .catch(() => {});
    return () => {
      abandonne = true;
    };
  }, [activeStoreId, logos]);
  const isOwner = activeStore?.owner_id === user?.id;
  const memberRole = activeStore ? (memberRoles[activeStore.id] ?? null) : null;
  // Owner = accès total (null = illimité). Collaborateur = uniquement les
  // permissions choisies par le propriétaire à l'invitation.
  const memberPermissionsDetailed =
    activeStore && !isOwner ? (memberPermissionsDetailedByStore[activeStore.id] ?? {}) : null;
  // Vue "à plat" dérivée automatiquement — garde tout le code déjà écrit
  // (Header.tsx, BalsamaApp.tsx, VentesView.tsx...) fonctionnel sans
  // modification tant qu'il n'a pas été mis à niveau vers la granularité
  // fine (scope/actions/fields), module par module.
  const memberPermissions = memberPermissionsDetailed
    ? permissionsToVisibleModules(memberPermissionsDetailed)
    : null;

  const switchStore = useCallback(
    (storeId: string) => {
      setActiveStoreIdState(storeId);
      if (user) retenirBoutiqueActive(user.id, storeId);
      // Best-effort, ne bloque jamais l'UI : sert uniquement de "dernière
      // boutique ouverte" pour d'éventuels usages futurs (ex: e-mails).
      // La donnée d'autorité reste toujours `stores`/`store_members`.
      if (user) {
        supabase.from("profiles").update({ store_id: storeId }).eq("id", user.id);
      }
    },
    [user],
  );

  /*
   * Un rafraîchissement, pas un chargement : `loading` remplace toute
   * l'application par l'écran d'attente, et l'écran ouvert (Paramètres,
   * la fenêtre « rejoindre une boutique ») était démonté au passage —
   * onglet, saisie et message de réussite perdus. Les boutiques déjà
   * affichées le restent pendant la lecture.
   */
  const refreshStores = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const { owned, memberStoreList, roles, permissionsDetailed } = await fetchAllStores();
      setOwnedStores(owned);
      setMemberStores(memberStoreList);
      setMemberRoles(roles);
      setMemberPermissionsDetailedByStore(permissionsDetailed);
    } catch (err: any) {
      setError(err.message ?? "Erreur lors du rafraîchissement des boutiques.");
    }
  }, [user, fetchAllStores]);

  const createStore = useCallback(
    async (
      data: Partial<Store> & { nature?: CleNature },
    ): Promise<{ store: Store | null; error: string | null }> => {
      if (!user) return { store: null, error: "Non authentifié." };
      const nature = natureChoisissable(data.nature);

      // Domaine client : la base étiquette la boutique et vérifie la liste.
      if (accesMarque.marqueId) {
        if (!accesMarque.proprietaire) {
          return { store: null, error: "La création de boutique est réservée aux responsables." };
        }
        const { data: ouverte, error } = await supabase.rpc("ouvrir_boutique_de_marque", {
          p_hote: hoteVisite(),
          p_nom: data.name ?? "",
        });
        if (error) return { store: null, error: error.message };
        let boutique = ouverte as Store;
        // La fonction de la base ne connaît que le nom : la nature, le
        // téléphone et l'adresse se posent ensuite. Un échec ici laisse
        // une boutique standard sans coordonnées, pas d'erreur.
        const complements: Partial<Store> = {};
        if (data.phone) complements.phone = data.phone;
        if (data.address) complements.address = data.address;
        if (nature !== NATURE_PAR_DEFAUT) {
          complements.personnalisation = {
            ...lirePersonnalisation(boutique.personnalisation),
            nature,
          } as unknown as Store["personnalisation"];
        }
        if (Object.keys(complements).length > 0) {
          const { data: posee } = await supabase
            .from("stores")
            .update(complements as any)
            .eq("id", boutique.id)
            .select("*")
            .single();
          if (posee) boutique = posee as Store;
        }
        if (nature === "karaoke") await adapterRubriquesAuBar(boutique.id, user.id);
        if (nature === "pharmacie")
          await adapterRubriques(boutique.id, user.id, RUBRIQUES_PHARMACIE, DEPENSES_PHARMACIE);
        setOwnedStores((prev) => [...prev, boutique]);
        setActiveStoreIdState(boutique.id);
        retenirBoutiqueActive(user.id, boutique.id);
        setHasInitializedActiveStore(true);
        return { store: boutique, error: null };
      }

      const payload = {
        name: data.name ?? "Ma Boutique",
        subtitle: data.subtitle ?? null,
        // Repris tels quels sur les factures et les tickets.
        phone: data.phone ?? null,
        address: data.address ?? null,
        owner_id: user.id,
        currency_symbol: data.currency_symbol ?? "Ar",
        tva_rate: data.tva_rate ?? 0,
        suppliers: data.suppliers ?? [],
        enable_pin_security: data.enable_pin_security ?? true,
        capital_initial: (data as any).capital_initial ?? 0,
        seuil_alerte_tresorerie: (data as any).seuil_alerte_tresorerie ?? 50000,
        personnalisation: { nature },
        // activation_status / trial_ends_at ne sont volontairement PAS
        // envoyés ici : la colonne a un DEFAULT ('trial', now()+30 jours)
        // côté base (voir Étape 1), donc chaque nouvelle boutique démarre
        // automatiquement son propre essai gratuit indépendant.
      };

      const { data: created, error } = await supabase
        .from("stores")
        .insert(payload as any)
        .select("*")
        .single();

      if (error) return { store: null, error: error.message };

      // "Dernière boutique ouverte" — best effort, non bloquant.
      supabase.from("profiles").update({ store_id: created.id }).eq("id", user.id);

      // Un bar-karaoké range sa carte en Bières, Softs, Alcools… dès le départ.
      if (nature === "karaoke") await adapterRubriquesAuBar(created.id, user.id);
      if (nature === "pharmacie")
        await adapterRubriques(created.id, user.id, RUBRIQUES_PHARMACIE, DEPENSES_PHARMACIE);

      setOwnedStores((prev) => [...prev, created]);
      setActiveStoreIdState(created.id);
      retenirBoutiqueActive(user.id, created.id);
      setHasInitializedActiveStore(true);

      return { store: created, error: null };
    },
    [user, accesMarque],
  );

  const updateStore = useCallback(
    async (
      storeId: string,
      updates: Partial<Store>,
    ): Promise<{ store: Store | null; error: string | null }> => {
      /*
       * Une boutique verrouillée refuse déjà la modification en base
       * (policy « La boutique ouverte se modifie »). Mais un refus de RLS
       * sur un UPDATE est SILENCIEUX : la ligne devient simplement
       * invisible, et PostgREST répond « aucune ligne trouvée » plutôt
       * qu'une raison. On dit donc la raison ici, avant de partir pour
       * rien — les Réglages restent joignables quand la boutique est
       * fermée, et on peut donc y arriver de bonne foi.
       *
       * Ce n'est pas la barrière : elle reste en base, et cette ligne
       * ne fait que traduire son refus.
       */
      const cible = [...ownedStores, ...memberStores].find((s) => s.id === storeId);
      if (cible && boutiqueEstVerrouillee(cible, etatLancement)) {
        return {
          store: null,
          error: "Cette boutique est verrouillée : activez-la pour modifier ses réglages.",
        };
      }

      /*
       * Le logo ne revient que s'il vient d'être changé. `select("*")` le
       * renvoyait à chaque enregistrement — un numéro de téléphone corrigé
       * faisait redescendre toute l'image. Les listes de boutiques restent
       * sans logo, comme au démarrage (voir lectureEspace.ts) ; le logo vit
       * à part, dans `logos`.
       */
      const logoModifie = "logo_url" in updates;
      const { data, error } = await supabase
        .from("stores")
        .update(updates as any)
        .eq("id", storeId)
        .select(
          logoModifie ? `${COLONNES_BOUTIQUE_SANS_LOGO},logo_url` : COLONNES_BOUTIQUE_SANS_LOGO,
        )
        .single();

      if (error) return { store: null, error: error.message };

      const { logo_url: logoRenvoye, ...sansLogo } = data as unknown as Store;
      const boutique = sansLogo as Store;

      setOwnedStores((prev) => prev.map((s) => (s.id === storeId ? boutique : s)));
      setMemberStores((prev) => prev.map((s) => (s.id === storeId ? boutique : s)));
      if (logoModifie) setLogos((prev) => ({ ...prev, [storeId]: logoRenvoye ?? null }));

      const logo = logoModifie ? (logoRenvoye ?? null) : logos[storeId];
      return {
        store: logo === undefined ? boutique : { ...boutique, logo_url: logo },
        error: null,
      };
    },
    [ownedStores, memberStores, logos, etatLancement],
  );

  const copyStore = useCallback(
    async (
      sourceStoreId: string,
      newName: string,
    ): Promise<{ store: Store | null; error: string | null }> => {
      if (!user) return { store: null, error: "Non authentifié." };

      const { data, error } = await supabase.rpc("copy_store", {
        p_source_store_id: sourceStoreId,
        p_new_name: newName,
      });

      if (error) return { store: null, error: error.message };

      const created = data as Store;

      setOwnedStores((prev) => [...prev, created]);
      setActiveStoreIdState(created.id);
      retenirBoutiqueActive(user.id, created.id);

      return { store: created, error: null };
    },
    [user],
  );

  /*
   * SUPPRIMER UNE SEULE BOUTIQUE.
   *
   * Jusqu'ici, le seul bouton « Supprimer » des Paramètres était celui du
   * compte, qui emporte le profil et, par cascade, TOUTES les boutiques
   * qu'il possède. Celui-ci ne touche qu'à la ligne de `stores` : ses
   * données (produits, ventes, achats, équipe…) partent avec elle par les
   * clés étrangères, et le compte comme les autres boutiques restent.
   *
   * La barrière est en base (policy « Le proprietaire supprime sa
   * boutique ») ; le filtre sur owner_id ici ne fait que rendre le refus
   * lisible. Un refus de RLS sur un DELETE est silencieux — zéro ligne —,
   * d'où le `select` pour s'assurer que la boutique a bien disparu.
   */
  const deleteStore = useCallback(
    async (storeId: string): Promise<{ error: string | null }> => {
      if (!user) return { error: "Non authentifié." };

      const { data, error } = await supabase
        .from("stores")
        .delete()
        .eq("id", storeId)
        .eq("owner_id", user.id)
        .select("id");

      if (error) return { error: error.message };
      if (!data || data.length === 0) {
        return { error: "Seul le propriétaire de cette boutique peut la supprimer." };
      }

      setOwnedStores((prev) => prev.filter((s) => s.id !== storeId));
      setMemberStores((prev) => prev.filter((s) => s.id !== storeId));

      // On rouvre une autre boutique plutôt que de laisser l'écran pointer
      // sur une boutique qui n'existe plus.
      if (activeStoreId === storeId) {
        const suivante = allStores.find((s) => s.id !== storeId);
        if (suivante) switchStore(suivante.id);
        else setActiveStoreIdState(null);
      }

      return { error: null };
    },
    [user, activeStoreId, allStores, switchStore],
  );

  return {
    activeStore,
    accessibleStores: allStores,
    isOwner,
    memberRole,
    memberPermissions,
    memberPermissionsDetailed,
    accesMarque,
    gratuite: etatLancement,
    loading,
    error,
    switchStore,
    refreshStores,
    createStore,
    updateStore,
    copyStore,
    deleteStore,
  };
}
