import React, { useState, useEffect, lazy, Suspense } from "react";
import { useEtatCibleRecherche } from "./lib/cibleRecherche";
import { PinLockScreen } from "./components/PinLockScreen";
import { AppLoader } from "./components/shared/AppLoader";
import { LimiteChargement } from "./components/shared/LimiteChargement";
import { useAuth } from "./hooks/useAuth";
import { useSessionTimeout } from "./hooks/useSessionTimeout";
import { prechargerEspace } from "./lib/lectureEspace";
import { useCaptureDuDrapeauDocuments } from "./features/documents/drapeau";
import { useCaptureDuDrapeau } from "./features/dashboard-v2/drapeau";
import { useCaptureDuDrapeauOrganisation } from "./features/organisation-v2/drapeau";
import { Toaster } from "./components/ui/sonner";
import { oublierSessionAvantRendu } from "./lib/sessionAvantRendu";

const AuthPage = lazy(() => import("./components/AuthPage").then((m) => ({ default: m.AuthPage })));
const chargerEspaceBoutique = () => import("./EspaceBoutique");
const EspaceBoutique = lazy(chargerEspaceBoutique);

// ─── Root App ───
// Note: authContext is now provided once at the root level (see src/routes/__root.tsx),
// so this component simply consumes it via useAuth() instead of creating its own instance.
export default function App() {
  const { user, profile, loading, isPasswordRecovery } = useAuth();

  // Un lien du genre « …/?dashboard_v2=1 » allume le nouveau tableau de
  // bord sur cet appareil. Lu ici, a l ouverture de la page, pour que le
  // choix survive a l ecran de connexion.
  useCaptureDuDrapeau();
  useCaptureDuDrapeauDocuments();
  useCaptureDuDrapeauOrganisation();
  const [locked, setLocked] = useState(false);

  /**
   * La ligne qu'une notification vient de désigner, tenue ici plutôt
   * que dans `AppInner` : le rendu d'`AppInner` tient dans un seul
   * arbre de deux mille lignes, qu'une balise de plus décalerait en
   * entier. Ici, le fournisseur n'enveloppe qu'une ligne.
   */
  const cibleRecherche = useEtatCibleRecherche();
  // Empêche de re-verrouiller plusieurs fois pendant la même session déjà
  // déverrouillée : on ne veut appliquer cette règle qu'UNE SEULE fois,
  // au tout premier chargement (nouvel onglet, retour sur le site après
  // fermeture, F5...), pas à chaque re-render une fois l'app ouverte.
  const pinCheckedOnBootRef = React.useRef(false);

  /*
   * Les boutiques du compte sont demandées dès que la session est connue,
   * en même temps que le profil, et non après lui : l'espace de travail
   * n'est monté qu'une fois le profil arrivé, et reprend alors cette
   * lecture déjà en route (voir lib/lectureEspace.ts). Un effet, et non le
   * rappel de `onAuthStateChange` : un appel au client Supabase depuis ce
   * rappel attend le verrou qu'il tient.
   */
  useEffect(() => {
    if (user?.id) prechargerEspace(user.id);
  }, [user?.id]);

  // Le code métier et la lecture de l'espace avancent en parallèle pour
  // une session connue, sans charger le code métier chez un visiteur.
  useEffect(() => {
    if (user?.id && !isPasswordRecovery) void chargerEspaceBoutique().catch(() => {});
  }, [user?.id, isPasswordRecovery]);

  useEffect(() => {
    if (pinCheckedOnBootRef.current) return;
    if (loading || !user || !profile) return;

    // Un PIN est configuré : quel que soit le temps écoulé, on exige le
    // code PIN dès l'arrivée sur le site (nouvel onglet, réouverture du
    // navigateur, rechargement de page...). L'inactivité pendant que
    // l'app est déjà ouverte est gérée séparément par useSessionTimeout.
    if (profile.pin_hash) {
      setLocked(true);
    }
    pinCheckedOnBootRef.current = true;
  }, [loading, user, profile]);

  // La page ne doit pas défiler derrière la surcouche de verrouillage.
  useEffect(() => {
    if (!locked) return;
    const precedent = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = precedent;
    };
  }, [locked]);

  const timeoutMinutes = profile?.session_timeout_minutes ?? 30;
  useSessionTimeout({
    timeoutMinutes,
    enabled: !!user && !!profile?.pin_hash && timeoutMinutes > 0,
    onTimeout: () => setLocked(true),
  });

  // Session absente (jamais ouverte, expirée, déconnexion) : la page
  // d'accueil, masquée d'avance par le script du `<head>`, redevient visible.
  useEffect(() => {
    if (!loading && !user) oublierSessionAvantRendu();
  }, [loading, user]);

  // Authentification requise, mais le PAIEMENT n'est plus un prérequis pour
  // entrer dans l'app (ancien système supprimé le 18/08/2026). Un nouveau
  // compte accède directement à l'espace de travail, où il pourra créer sa
  // boutique (qui démarre automatiquement en essai gratuit de 30 jours —
  // voir stores.activation_status/trial_ends_at) ou rejoindre une boutique
  // existante via une invitation.

  /*
   * Visiteur non connecté, ou pas encore su : la page d'accueil, rendue
   * dès le serveur pour que les moteurs de recherche en lisent le texte.
   * Un navigateur qui détient une session voit à la place l'écran de
   * chargement (`data-session`, posé avant l'affichage) : jamais d'éclair
   * de la page d'accueil avant l'espace de travail.
   *
   * Même arbre pendant et après la vérification : la page d'accueil reste
   * montée, sans saut ni formulaire vidé.
   */
  if (loading || (!user && !isPasswordRecovery)) {
    return (
      <>
        <div className="accueil-public">
          <LimiteChargement>
            <Suspense fallback={<AppLoader etape="Ouverture" />}>
              <AuthPage />
            </Suspense>
          </LimiteChargement>
        </div>
        {loading && (
          <div className="ecran-session">
            <AppLoader etape="Vérification de votre session…" />
          </div>
        )}
      </>
    );
  }

  // Session de récupération de mot de passe (ouverte depuis un autre onglet,
  // ou lien de réinitialisation redirigé vers "/") → ne jamais montrer le
  // tableau de bord tant que le nouveau mot de passe n'a pas été défini.
  if (isPasswordRecovery) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="max-w-sm text-center space-y-3">
          <p className="text-foreground font-semibold">Réinitialisation de mot de passe en cours</p>
          <p className="text-sm text-muted-foreground">
            Ouvrez le lien reçu par e-mail dans un seul onglet pour terminer la définition de votre
            nouveau mot de passe.
          </p>
        </div>
      </div>
    );
  }

  // Déjà traité plus haut, avec la page d'accueil ; précise le type de `user`.
  if (!user) return null;

  /*
   * Le code PIN se pose PAR-DESSUS l'application, il ne la remplace plus.
   *
   * Auparavant, `if (locked) return <PinLockScreen />` démontait tout
   * l'arbre : au déverrouillage, l'espace de travail et l'intégralité
   * des données — produits, ventes, achats, dépenses, commandes,
   * clients — étaient rechargés depuis zéro, derrière trois écrans de
   * chargement successifs. D'où l'attente à chaque saisie du code.
   *
   * L'application reste maintenant montée derrière la surcouche. Le
   * déverrouillage est immédiat, et le chargement initial se fait pendant
   * que l'utilisateur compose son code plutôt qu'après.
   *
   * Ce n'est pas un affaiblissement : le PIN est un verrou de confort
   * local, pas une barrière d'authentification. La vraie protection est
   * posée côté Supabase par les RLS, et la session était déjà ouverte.
   * La surcouche est opaque et couvre tout l'écran : rien du contenu
   * n'est lisible derrière.
   */
  return (
    <>
      {/* `inert` neutralise tout ce qui est derrière la surcouche :
          sans lui, la tabulation continuerait de parcourir les champs de
          l'application masquée, et un lecteur d'écran les annoncerait.
          Pris en charge nativement par React 19. */}
      <div inert={locked ? true : undefined}>
        <LimiteChargement>
          <Suspense fallback={<AppLoader etape="Chargement de vos données…" />}>
            <EspaceBoutique cibleRecherche={cibleRecherche} />
          </Suspense>
        </LimiteChargement>
      </div>

      {locked && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-background">
          <PinLockScreen onUnlock={() => setLocked(false)} />
        </div>
      )}

      {/* Les messages de l'application (erreurs, avertissements) : voir
          lib/messages.ts. Hors de la zone verrouillable, pour qu'une
          erreur reste lisible même derrière l'écran de code. */}
      <Toaster position="top-center" richColors closeButton />
    </>
  );
}
