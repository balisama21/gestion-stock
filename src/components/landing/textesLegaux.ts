import { APP_CONTACT_EMAIL, APP_NAME } from "../../lib/appConfig";
import { ESSAI_JOURS, GRATUITE_LANCEMENT, prixAVie, prixMensuel } from "../../lib/offres";
import { DELAI_REPRISE_JOURS } from "../../lib/periodeDeLancement";

/**
 * Les deux pages légales de la vitrine : politique de confidentialité et
 * conditions générales d'utilisation.
 *
 * Écrites pour être lues : des sections courtes, des listes plutôt que
 * des paragraphes, et rien que le logiciel ne fasse vraiment. Les
 * prestataires nommés sont ceux que le code appelle (base de données et
 * comptes, hébergement du site, envoi des e-mails, connexion Google,
 * assistant IA). Un prestataire ajouté ou retiré doit l'être ici aussi.
 *
 * Vitrine seulement : sur un domaine client, les routes renvoient à
 * l'accueil (`routes/confidentialite.tsx`, `routes/cgu.tsx`).
 */

export interface SectionLegale {
  titre: string;
  texte?: string;
  points?: string[];
}

export interface TexteLegal {
  titre: string;
  /** Titre de l'onglet et des résultats de recherche. */
  titreDePage: string;
  description: string;
  miseAJour: string;
  intro: string;
  sections: SectionLegale[];
}

const MISE_A_JOUR = "2 décembre 2026";
/** Les conditions ont changé avec la gratuité de lancement. */
const MISE_A_JOUR_CONDITIONS = "6 décembre 2026";

export const CONFIDENTIALITE: TexteLegal = {
  titre: "Politique de confidentialité",
  titreDePage: `Politique de confidentialité — ${APP_NAME}`,
  description: `Quelles données ${APP_NAME} collecte, pourquoi, qui y a accès et comment exercer vos droits.`,
  miseAJour: MISE_A_JOUR,
  intro: `Vos chiffres sont à vous. Cette page dit, simplement, ce que ${APP_NAME} garde de vous et pourquoi.`,
  sections: [
    {
      titre: "Qui s'occupe de vos données",
      texte: `${APP_NAME} édite le logiciel et traite les données nécessaires à son fonctionnement. Pour toute question : ${APP_CONTACT_EMAIL}.`,
    },
    {
      titre: "Ce que nous collectons",
      points: [
        "Votre compte : nom, adresse e-mail et mot de passe (enregistré chiffré, jamais lisible).",
        "Connexion avec Google : le nom et l'adresse e-mail que Google nous transmet.",
        "Votre boutique : ce que vous et votre équipe saisissez (produits, ventes, achats, clients, fournisseurs, dépenses, membres).",
        "Données techniques : journaux de connexion et d'erreur, type d'appareil et de navigateur.",
        "Paiement : la référence de transaction Mobile Money que vous nous envoyez. Jamais votre code secret.",
      ],
    },
    {
      titre: "Pourquoi",
      points: [
        "Faire fonctionner le logiciel et garder vos données à jour.",
        "Sécuriser les comptes et détecter les abus.",
        "Vous écrire : réinitialisation du mot de passe, invitations, alertes que vous avez choisies.",
        "Répondre à vos demandes d'aide.",
      ],
      texte: "Pas de revente. Pas de publicité.",
    },
    {
      titre: "Qui y a accès",
      points: [
        "Vous, et les membres que vous invitez, selon le rôle que vous leur donnez.",
        "Chaque boutique est isolée : aucune autre boutique ne voit vos chiffres.",
        "Nos prestataires techniques, pour ce qui les concerne : Supabase (base de données et comptes), Netlify (hébergement du site), Resend (envoi des e-mails), Google (si vous vous connectez avec Google), OpenAI (seulement si vous utilisez l'assistant IA, pour la demande en cours).",
      ],
      texte:
        "Ces prestataires peuvent être situés hors de Madagascar. Ils ne reçoivent que ce qui est nécessaire à leur service.",
    },
    {
      titre: "Combien de temps",
      texte:
        "Tant que votre compte ou votre boutique existe. Vous pouvez supprimer votre compte depuis l'application. Certaines copies de sauvegarde peuvent subsister un temps limité avant leur effacement.",
    },
    {
      titre: "Sécurité",
      points: [
        "Connexion chiffrée (HTTPS) sur tout le site.",
        "Accès vérifiés sur le serveur, pas seulement à l'écran.",
        "Code PIN et verrouillage automatique de session, si vous les activez.",
      ],
    },
    {
      titre: "Cookies et stockage sur l'appareil",
      texte:
        "Aucun cookie publicitaire, aucun outil de mesure d'audience tiers. L'application garde sur votre appareil votre session, vos préférences (thème, adresse retenue) et une copie de la page d'accueil pour s'ouvrir plus vite.",
    },
    {
      titre: "Vos droits",
      points: [
        "Consulter et corriger vos informations.",
        "Exporter vos ventes, achats et dépenses dans un tableur.",
        "Supprimer votre compte.",
        `Pour toute autre demande, écrivez à ${APP_CONTACT_EMAIL}.`,
      ],
    },
    {
      titre: "Changements",
      texte:
        "Si cette politique change, la date en haut de page change aussi. Un changement important vous sera signalé dans l'application ou par e-mail.",
    },
  ],
};

export const CGU: TexteLegal = {
  titre: "Conditions générales d'utilisation",
  titreDePage: `Conditions générales d'utilisation — ${APP_NAME}`,
  description: `Les règles d'utilisation de ${APP_NAME} : compte, équipe, essai, paiement, données et responsabilités.`,
  miseAJour: MISE_A_JOUR_CONDITIONS,
  intro: `En créant un compte, vous acceptez ces conditions. Elles tiennent en quelques règles simples.`,
  sections: [
    {
      titre: "Le service",
      texte: `${APP_NAME} est un logiciel en ligne de gestion de stock, de caisse et de facturation. Il s'utilise dans un navigateur ou dans l'application, avec une connexion Internet.`,
    },
    {
      titre: "Votre compte",
      points: [
        "Donnez des informations exactes.",
        "Gardez votre mot de passe secret.",
        "Ce qui est fait avec votre compte est fait en votre nom.",
      ],
    },
    {
      titre: "Votre boutique et votre équipe",
      points: [
        "Le propriétaire crée la boutique et choisit son activité.",
        "Il invite les membres et leur donne un rôle.",
        "Il reste responsable des accès qu'il accorde.",
      ],
    },
    GRATUITE_LANCEMENT
      ? {
          titre: "Gratuité et paiement",
          points: [
            "Pendant la période de lancement, le service est gratuit pour toutes les boutiques, sans durée fixée à l'avance.",
            `Quand l'abonnement reviendra, il sera annoncé sur le site et dans l'application. Chaque boutique disposera alors de ${DELAI_REPRISE_JOURS} jours pour choisir une formule.`,
            `Formules prévues, par boutique : ${prixMensuel()} par mois, ou ${prixAVie()} une seule fois.`,
            "Paiement par Mobile Money, activation par code. Rien n'est prélevé automatiquement.",
            "Sans paiement après ce délai, la boutique passe en lecture seule. Vos données restent.",
          ],
          texte: "Les prix en vigueur sont ceux affichés sur le site et dans l'application.",
        }
      : {
          titre: "Essai et paiement",
          points: [
            `${ESSAI_JOURS} jours d'essai gratuit, sans paiement à l'inscription.`,
            `Ensuite, par boutique : ${prixMensuel()} par mois, ou ${prixAVie()} une seule fois.`,
            "Paiement par Mobile Money, activation par code. Rien n'est prélevé automatiquement.",
            "Sans paiement, la boutique passe en lecture seule. Vos données restent.",
          ],
          texte: "Les prix en vigueur sont ceux affichés sur le site et dans l'application.",
        },
    {
      titre: "Ce qui est interdit",
      points: [
        "Utiliser le logiciel pour une activité illégale.",
        "Tenter d'accéder aux données d'une autre boutique.",
        "Surcharger, contourner ou perturber le service.",
        "Revendre l'accès sans notre accord.",
      ],
    },
    {
      titre: "Vos données",
      texte:
        "Elles restent à vous. Vous pouvez les exporter à tout moment. Leur traitement est décrit dans la politique de confidentialité.",
    },
    {
      titre: "Disponibilité",
      texte:
        "Nous faisons de notre mieux pour que le service reste disponible et juste. Des interruptions restent possibles (maintenance, panne, réseau). Relisez vos documents avant de les remettre.",
    },
    {
      titre: "Responsabilité",
      texte:
        "Le logiciel est un outil d'aide à la gestion. Vous restez responsable de vos saisies et de vos obligations comptables et fiscales.",
    },
    {
      titre: "Arrêt du service",
      points: [
        "Vous pouvez arrêter quand vous voulez et supprimer votre compte.",
        "Nous pouvons suspendre un compte en cas d'abus ou de non-respect de ces conditions.",
      ],
    },
    {
      titre: "Changements et contact",
      texte: `Si ces conditions changent, la date en haut de page change aussi. Une question ? ${APP_CONTACT_EMAIL}.`,
    },
  ],
};
