# Paramètres : inventaire et vérification locale

État initial du 9 décembre 2026 : modifications préexistantes dans `CapitalView.tsx`, `tresorerie.ts`, `tresorerie.test.ts`, ainsi que `.codex-attachments/`, deux PDF, `maquettes/` et `produit/`. Ces éléments ne font pas partie de la refonte.

## Inventaire des valeurs et des droits

Les droits ci-dessous sont ceux de l'interface existante, conservés. Le catalogue autorisé est désormais également utilisé pour résoudre la destination avant son rendu. Aucune règle de base ni authentification n'est modifiée.

| Destination / réglages | Qui voit et modifie | Enregistrement / portée |
| --- | --- | --- |
| Mon compte : nom, téléphone, photo, adresse e-mail | Compte connecté | `profiles`, avatar par le composant existant ; e-mail via Auth et profil ; compte |
| Sécurité : PIN, délai de verrouillage | Compte connecté | `profiles.pin_hash`, `session_timeout_minutes` ; compte |
| Sécurité : mot de passe actuel et nouveau | Compte connecté, réauthentification conservée | Auth ; compte |
| Notifications : stock, activité vendeurs, trésorerie | Compte connecté | `balsama-notifications` dans localStorage ; navigateur, pas boutique |
| Notifications : rappels sur cet appareil | Compte connecté | mécanisme existant de rappels appareil / permissions navigateur |
| Notifications : e-mail de préalerte | Compte connecté si préalerte active | `abonnements_alertes_stock`, utilisateur + boutique active |
| Préférences : thème | Compte connecté | `balsama-theme`, appareil |
| Préférences : format des dates | Compte connecté | état React de BalsamaApp, session courante ; pas de persistance ajoutée |
| Préférences : installation | Compte connecté | installation PWA / appareil |
| Préférences : export et suppression compte | Accès existant conservé ; suppression soumise à ses confirmations et conditions | export en lecture ; suppression de compte existante |
| Ma boutique : nom, slogan, coordonnées, NIF/STAT, logo, pied de reçu, symbole, TVA | Propriétaire | colonnes `stores`, boutique active ; seules les valeurs modifiées sont envoyées |
| Ma boutique / Avancé : fournisseurs historiques | Propriétaire | `stores.suppliers`, boutique active ; distinct des fiches fournisseurs |
| Ma boutique / Avancé : noms / visibilité déjà personnalisés | Propriétaire | `stores.personnalisation.modules` ; restauration ciblée du nom ou de la visibilité, voisins recopiés |
| Ma boutique / Avancé : définitions de champs existants | Propriétaire | `custom_field_definitions` ; modification du libellé ou de l'activité uniquement ; clés et `champs_perso` des fiches inchangés |
| Ma boutique / Avancé : suppression boutique | Propriétaire | procédure existante, confirmations conservées |
| Réglages métier : commission | Propriétaire | `parametres_boutique.commission_taux`, boutique active |
| Réglages métier : devises, devise principale, taux et historique | Propriétaire | `devises`, `devises_boutique`, `historique_taux`, procédures existantes ; catalogue partagé et configuration boutique restent distincts |
| Réglages métier : devise d'affichage / affichage complémentaire | Propriétaire | clés de `parametres_boutique` ; présentation des montants, distincte de la devise d'enregistrement |
| Factures et documents : activation, apparence, mentions, textes, numérotation, par type, ticket, contacts complémentaires, paiements, cachets, mise en page | Propriétaire | `stores.personnalisation.documents` et stockage des images existant ; boutique active |
| Listes : catégories, postes, types, ordre, taux | Propriétaire | `categories`, boutique active ; valeurs référencées conservées |
| Listes / Avancé : droit d'ajout depuis les formulaires, libellé « Effectué par » | Propriétaire | `personnalisation.listes` et `.libelles` ; boutique active |
| Prix : activation, taux, arrondi, taux rapides | Propriétaire | `personnalisation.prixAuto` ; boutique active ; calcul inchangé |
| Rappels : heure de veille, délai le jour même | Propriétaire | `personnalisation.rappels` ; boutique active, distinct des permissions appareil |
| Alertes de stock : activation, mode, écart / pourcentage, fréquence, heure, canal, cible de réapprovisionnement | Propriétaire | `reglages_alertes_stock` ; boutique active ; seuils produits distincts |
| Équipe : invitations, rôle, permissions, retrait, récupération | Propriétaire ; demandes de récupération plateforme réservées à l'admin | `store_members`, invitations et procédures existantes ; boutique choisie par le formulaire |
| Équipe : contacts hors équipe | Propriétaire | `personnes_externes` ; boutique active ; aucun compte créé |
| Équipe / Avancé : transfert | Propriétaire de la boutique visée | procédure existante, confirmation conservée |
| Abonnement : état, paiement, code | Propriétaire ; absent pour boutique de marque | licences et procédures existantes ; aucune règle modifiée |
| Génération des codes | Admin plateforme seulement, dans Abonnement comme avant | codes d'accès ; boutique explicitement choisie |
| Inspiration | Admin plateforme | `photos_inspiration` + stockage ; plateforme |
| Phrases | Admin plateforme | `phrases_tableau_de_bord`, `reglages_phrases` ; plateforme |
| Photos haut de page | Admin plateforme | `photos_haut_de_page` + stockage ; plateforme |
| Photos des sections | Admin plateforme | `photos_sections`, `reglages_photos_sections` + stockage ; plateforme |
| IA : activation, budgets, tarifs, configuration boutiques | Admin plateforme | `ia_reglages_plateforme`, `ia_tarifs`, `ia_reglages_boutique`, fonction IA ; portée explicitée par le formulaire |

## Décisions

- Bandeau mobile horizontal → catalogue vertical groupé avec recherche et retour « Tous les réglages ». Le bureau utilise le même catalogue en navigation latérale.
- « Champs personnalisés » et « Vocabulaire et modules » → retirés du catalogue, sans pages équivalentes. Anciens identifiants redirigés vers Ma boutique / Avancé pour le propriétaire, Mon compte sinon. Maintenance limitée aux choix existants, sans création de champs ni nouveaux masquages de modules.
- L'identité dans Documents est déjà en lecture seule pour les valeurs de Ma boutique ; ses contacts complémentaires sont distincts. Pas de fusion artificielle des données.
- Notifications appareil, abonnement e-mail, délais de rendez-vous et règles de stock restent séparés selon leurs droits et leur portée.
- Sections partagées aplaties, fonds unis, séparateurs fins, focus visible et contrôles tactiles. Équipe commence par les membres et leurs rôles ; invitation dépliable. Documents garde l'aperçu près des réglages, ses sous-sections reviennent à la ligne sur mobile.
- Fournisseurs historiques, affichage multidevise complémentaire, options des listes et actions sensibles repliés. Confirmations et modes de sauvegarde conservés.
- Les erreurs retournées par la sauvegarde de boutique / personnalisation sont propagées et traitées avant tout succès. Le changement de boutique remonte ParametresView pour ne pas conserver un brouillon de l'autre boutique.

## À confirmer avec l'usage

- Utilité actuelle de `stores.suppliers` face aux fiches fournisseurs : distincts dans le code, donc conservés.
- Format des dates : il est temporaire aujourd'hui. Une persistance serait une évolution séparée, pas incluse silencieusement.
- Les commandes de création de champs et de nouveau renommage / masquage de modules ne sont plus proposées, conformément à la demande de conserver seulement l'entretien des réglages utilisés.
- Génération des codes et demandes de récupération restent dans leurs emplacements existants, protégées par le rôle plateforme ; les déplacer constituerait une réorganisation supplémentaire de ces outils sensibles.

## Banc local

`node node_modules/vite/bin/vite.js --config vite.settings-preview.config.ts`

Ouvrir `http://127.0.0.1:3103/settings-preview/`. Paramètres : `section=boutique`, `role=collaborateur` ou `role=admin`, `sans-abonnement`, `sombre`, `store=demo-b`, `fiche`. Les formulaires réels sont alimentés en mémoire. Client Supabase remplacé, `.env` ignoré et connexions externes bloquées par CSP. Le bouton « Simuler un échec » refuse les écritures simulées.

Le banc n'est pas importé par l'application et n'est pas une route de production. Les captures et le relevé navigateur sont dans `artifacts/settings-preview/`.

## Vérifications

- Avant modification : TypeScript sans erreur ; 15 fichiers / 145 tests Paramètres réussis.
- Après navigation, maintenance et sauvegardes : 16 fichiers / 154 tests réussis.
- Après le dernier ajustement des raccourcis : 28 tests navigation/maintenance repassés ; TypeScript final terminé avec code de sortie 0.
- Navigateur Edge local : 108 rendus (18 destinations × 320/390/1440 px × clair/sombre), aucun débordement horizontal du document et aucune erreur JavaScript dans la passe finale. Captures inspectées pour navigation, boutique, documents et équipe ; clair et sombre.
- Parcours navigateur réussis : modification/enregistrement/réouverture, refus simulé et retour à la valeur enregistrée, raccourci non autorisé, boutique sans abonnement, module réaffiché, champ de fiche conservé. Un second parcours vérifie le changement de boutique, le brouillon abandonné, la valeur voisine inchangée et la recherche/retour au clavier avec restitution du focus.
- Les premiers essais du banc ont rencontré des délais de chargement liés à la configuration réseau du navigateur et une réponse fictive IA mal formée. Ils ont été corrigés dans le banc, puis la matrice a été relancée intégralement. Aucun échec de test préexistant n'a été observé. `git diff --check` sur les fichiers de la refonte passe ; le contrôle global signale une ligne vide finale préexistante dans `CapitalView.tsx`, laissée intacte.
- Les journaux finaux et la matrice des tailles/thèmes sont conservés dans `artifacts/settings-preview/`. Les tests ne prouvent pas les droits serveur en production ; aucune connexion de production n'a été utilisée.

## Intégration avant PR

Les points d'intégration de BalsamaApp suivent leur déplacement dans EspaceBoutique.tsx sur main. Les changements locaux de Capital et de trésorerie sont exclus. Le premier lancement isolé des tests a rencontré six erreurs de chargement dues aux variables Supabase absentes ; la validation est relancée avec une URL localhost et une clé fictive, sans connexion à la production.

Validation du checkout d'intégration : 17 fichiers / 157 tests réussis (Paramètres et démarrage), avec VITE_SUPABASE_URL=http://127.0.0.1:9 et une clé fictive. La branche inclut également main d8633eb.
TypeScript terminé avec code de sortie 0 sur ce checkout.

## Correctifs mobile : espacement et clavier (9 décembre 2026)

- Les formulaires libres utilisent `SettingsSection layout="content"` : marges intérieures et espace entre les blocs. Les sections en lignes gardent leurs séparateurs. Listes affiche les actions sous les noms sur téléphone, avec libellés complets et cibles de 44 px.
- `inputFocus.ts` interdit le focus automatique des champs sur écran étroit ou tactile. Les `autoFocus` des écrans et les ouvertures/réinitialisations de recherche utilisent cette règle. Le retour aux réglages vise le titre sur mobile. Les fenêtres partagées visent leur panneau accessible, et conservent le parcours au clavier.
- Les touchers directs, la saisie native, Ctrl/Cmd+K, les déplacements au clavier et les confirmations restent disponibles. Aucun changement de stockage, permissions ou authentification.
- Validation : 259 tests dans 26 fichiers (Paramètres, Organisation, sélecteurs, focus, Header, équipe, notes de frais, verrouillage boutique et pharmacie). Les 108 contrôles de mise en page précédents restent consignés dans `artifacts/settings-preview/spacing-checks.json`.
- `scripts/check-settings-focus.cjs` vérifie le retour aux réglages sans sélection de champ, puis le toucher et la saisie à 320 et 390 px, ainsi que la saisie à 1440 px. Résultats dans `artifacts/settings-preview/focus-checks.json`. Ces tests vérifient le focus dans un navigateur mobile simulé ; ils ne visualisent pas le clavier système d'un téléphone physique.
- Les deux correctifs sont regroupés sur la même branche, sans publication à ce stade.
