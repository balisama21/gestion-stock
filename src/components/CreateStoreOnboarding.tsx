import React, { useState } from "react";
import { useMarque } from "../hooks/useMarque";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, KeyRound, LogOut, Sparkles, Trash2, UserPlus } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useWorkspace } from "../hooks/useWorkspace";
import { supabase } from "../lib/supabase";
import { MotSymbole } from "./shared/MotSymbole";
import { LogoMarque } from "./landing/LogoMarque";
import { Modal } from "./shared/Modal";
import { ESSAI_JOURS, GRATUITE_LANCEMENT } from "../lib/offres";
import { hoteVisite } from "../lib/marquesBoutiques";
import { SuppressionCompteModal } from "./settings/SuppressionCompteModal";
import { ICONE_NATURE } from "./shared/iconesNature";
import { motsDeCreation, natureParCle, type CleNature } from "../lib/natures";
import { BarreEtapes, ChoixMetier, FormulaireNouvelleBoutique } from "./shared/CreationBoutique";

/**
 * Affiché quand un utilisateur est authentifié mais ne possède/rejoint
 * encore AUCUNE boutique (nouveau compte fraîchement créé, ou dernière
 * boutique supprimée).
 *
 * La création suit l'ordre du métier — l'activité d'abord, puis le nom
 * dans une fenêtre (voir `shared/CreationBoutique.tsx`).
 *
 * À côté, sans lui disputer la place : rejoindre une boutique existante
 * avec le lien ou le code d'invitation reçu. Sur un domaine client, seuls
 * les responsables listés créent ; les autres ne voient que cela.
 */
export const CreateStoreOnboarding: React.FC = () => {
  const marque = useMarque();
  const { profile, signOut } = useAuth();
  const { createStore, refreshStores, switchStore, accesMarque } = useWorkspace();
  const creationOuverte = marque.parDefaut || accesMarque.proprietaire;

  // La nature choisie ouvre la fenêtre de la seconde étape.
  const [nature, setNature] = useState<CleNature | null>(null);
  const [storeName, setStoreName] = useState("");
  const [telephone, setTelephone] = useState("");
  const [adresse, setAdresse] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [joinCode, setJoinCode] = useState("");
  const [joiningWithCode, setJoiningWithCode] = useState(false);
  const [joinCodeError, setJoinCodeError] = useState<string | null>(null);
  // On arrive ici aussi après avoir supprimé sa dernière boutique : c'est
  // alors le seul endroit d'où supprimer son compte.
  const [suppressionCompte, setSuppressionCompte] = useState(false);

  const choisir = (cle: CleNature) => {
    setError(null);
    setNature(cle);
  };

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creationOuverte || !nature || !storeName.trim() || creating) return;

    setCreating(true);
    setError(null);
    const { error: createError } = await createStore({
      name: storeName.trim(),
      nature,
      phone: telephone.trim() || null,
      address: adresse.trim() || null,
    });
    setCreating(false);

    if (createError) setError(createError);
    // Pas besoin de rediriger : dès que le workspace a une boutique
    // active, BalsamaApp.tsx bascule vers l'application complète.
  };

  const handleJoinWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim() || joiningWithCode) return;

    setJoiningWithCode(true);
    setJoinCodeError(null);
    // Le code n'ouvre qu'une boutique de la marque du domaine visité.
    const { data, error: rpcError } = await supabase.rpc("rejoindre_par_code_sur_marque", {
      p_code: joinCode.trim(),
      p_hote: hoteVisite(),
    });
    setJoiningWithCode(false);

    if (rpcError) {
      setJoinCodeError(rpcError.message || "Code invalide.");
      return;
    }

    await refreshStores();
    if (data?.store_id) switchStore(data.store_id);
  };

  const rejoindre = (
    <div className={creationOuverte ? "grid gap-3 sm:grid-cols-2" : "space-y-5"}>
      <Link
        to="/accept-invite"
        search={{ token: undefined }}
        className="app-btn-secondary w-full self-end"
      >
        <UserPlus className="h-4 w-4" />
        J'ai un lien d'invitation
      </Link>

      <form onSubmit={handleJoinWithCode} className="space-y-2">
        <label
          htmlFor="code-invitation"
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          <KeyRound className="h-3.5 w-3.5" />
          J'ai un code d'invitation
        </label>
        <div className="flex gap-2">
          <input
            id="code-invitation"
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="INV-XXXX-XXXX"
            className="app-field min-w-0 flex-1 text-center font-mono tracking-widest"
          />
          <button
            type="submit"
            disabled={joiningWithCode || !joinCode.trim()}
            className="app-btn-secondary shrink-0"
          >
            {joiningWithCode ? "..." : "Rejoindre"}
          </button>
        </div>
        {joinCodeError && (
          <p className="text-center text-sm font-medium t-danger">{joinCodeError}</p>
        )}
      </form>
    </div>
  );

  const mots = motsDeCreation(nature);
  const IconeChoisie = nature ? ICONE_NATURE[nature] : null;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background p-4 sm:p-6">
      <div className="pointer-events-none absolute left-1/2 top-0 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-success-soft blur-3xl" />

      <div className={`relative z-10 w-full ${creationOuverte ? "max-w-2xl" : "max-w-md"}`}>
        <div className="mb-7 text-center">
          {/* Le logo lui-même : c'est la marque que l'on doit reconnaître ici. */}
          {marque.logoUrl ? (
            <img
              src={marque.logoUrl}
              alt=""
              width={71}
              height={52}
              className="mx-auto mb-4 h-13 w-auto"
            />
          ) : (
            <LogoMarque marque={marque} taille={52} className="mx-auto mb-4" />
          )}
          <MotSymbole hauteur={34} className="mb-3 text-foreground" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Bienvenue{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""} !
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {creationOuverte
              ? "Votre espace est prêt en moins d'une minute."
              : "Rejoignez votre boutique avec le lien ou le code d'invitation reçu de son responsable."}
          </p>
        </div>

        {creationOuverte ? (
          <>
            <section
              aria-labelledby="titre-creation"
              className="app-card p-5 sm:p-7"
              style={{ boxShadow: "var(--elev-3)" }}
            >
              <BarreEtapes etape={1} />
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Créer ma boutique · étape 1 sur 2
              </p>
              <h2 id="titre-creation" className="mt-1 text-xl font-bold text-foreground">
                Quelle est votre activité ?
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                L'application s'adapte à votre métier : ses écrans, ses mots, ses outils.
              </p>

              <div className="mt-5">
                <ChoixMetier onChoisir={choisir} />
              </div>
            </section>

            <section aria-labelledby="titre-rejoindre" className="mt-6">
              <div className="mb-3 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <h2 id="titre-rejoindre" className="text-xs font-medium text-muted-foreground">
                  Vous rejoignez une équipe ?
                </h2>
                <div className="h-px flex-1 bg-border" />
              </div>
              <div className="app-card p-4 sm:p-5">{rejoindre}</div>
            </section>
          </>
        ) : (
          <div className="app-card p-6 sm:p-8" style={{ boxShadow: "var(--elev-3)" }}>
            {rejoindre}
          </div>
        )}

        <button
          type="button"
          onClick={signOut}
          className="mt-2 flex w-full items-center justify-center gap-1.5 py-4 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <LogOut className="h-3.5 w-3.5" />
          Me déconnecter
        </button>
        <button
          type="button"
          onClick={() => setSuppressionCompte(true)}
          className="flex w-full items-center justify-center gap-1.5 pb-4 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Supprimer mon compte
        </button>
        <SuppressionCompteModal
          open={suppressionCompte}
          onClose={() => setSuppressionCompte(false)}
          boutiques={[]}
        />
      </div>

      {/* Étape 2 : montée en permanence, pour que la fermeture s'anime. */}
      <Modal
        open={creationOuverte && nature !== null}
        onClose={() => setNature(null)}
        size="md"
        icon={IconeChoisie ? <IconeChoisie className="h-4 w-4" /> : undefined}
        title={mots.titre}
        description={nature ? `${natureParCle(nature).nom} · étape 2 sur 2` : "Étape 2 sur 2"}
        dismissible={!creating}
        footer={
          <>
            <button
              type="button"
              onClick={() => setNature(null)}
              disabled={creating}
              className="app-btn-secondary"
            >
              <ArrowLeft className="h-4 w-4" />
              Changer d'activité
            </button>
            <button
              type="submit"
              form="form-nouvelle-boutique"
              disabled={creating || !storeName.trim()}
              className="app-btn-primary"
            >
              {creating ? "Création..." : mots.bouton}
            </button>
          </>
        }
      >
        {nature && (
          <FormulaireNouvelleBoutique
            id="form-nouvelle-boutique"
            nature={nature}
            nom={storeName}
            onNom={setStoreName}
            telephone={telephone}
            onTelephone={setTelephone}
            adresse={adresse}
            onAdresse={setAdresse}
            onSubmit={handleCreateStore}
            erreur={error}
            note={
              marque.parDefaut && (
                <div className="flex items-center gap-2 rounded-xl border border-success-border bg-success-soft px-3.5 py-2.5 text-xs t-success">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {GRATUITE_LANCEMENT
                      ? "Gratuit pour le moment : toutes les fonctions, sans paiement."
                      : `${ESSAI_JOURS} jours d'essai gratuit inclus, sans paiement à l'inscription.`}
                  </span>
                </div>
              )
            }
          />
        )}
      </Modal>
    </div>
  );
};
