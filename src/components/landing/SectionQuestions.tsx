import React, { useState } from "react";
import { ChevronDown, Mail } from "lucide-react";
import { Revele } from "./Revele";
import { ESSAI_JOURS, GRATUITE_LANCEMENT, prixAVie, prixMensuel } from "../../lib/offres";
import { DELAI_REPRISE_JOURS } from "../../lib/periodeDeLancement";
import { APP_CONTACT_EMAIL, APP_NAME, APP_SHORT_NAME } from "../../lib/appConfig";

/**
 * Les questions qu'on se pose avant de s'inscrire.
 *
 * Chaque réponse dit ce que le logiciel fait vraiment, y compris quand
 * ce n'est pas à son avantage : il faut Internet, il n'y a pas de
 * version hors ligne, et le paiement passe par un administrateur. Une
 * page d'accueil qui promet ce que le produit ne tient pas se paie au
 * premier jour d'utilisation.
 *
 * Un dépliant natif — `<details>` — plutôt qu'un accordéon écrit à la
 * main : il s'ouvre au clavier, il se cherche avec Ctrl+F même fermé sur
 * les navigateurs récents, et il fonctionne avant que le JavaScript
 * n'arrive.
 */
const QUESTIONS: { q: string; r: string }[] = [
  {
    q: `Que peut-on gérer avec ${APP_NAME} ?`,
    r: "Stock, achats, ventes, devis, factures, paiements clients et trésorerie. Le tableau de bord résume tout.",
  },
  {
    q: "Est-ce fait pour les commerces de Madagascar ?",
    r: "Oui : prix en ariary, paiement par MVola ou espèces, heure de Madagascar. À Antananarivo comme en province, il suffit d'Internet.",
  },
  {
    q: "Comment suivre les ventes à crédit ?",
    r: "Une vente payée en partie garde son reste dû. Chaque client a son solde et l'historique de ses paiements.",
  },
  {
    q: "Faut-il Internet pour s'en servir ?",
    r: "Oui, il n'y a pas de mode hors ligne : vous voyez toujours les vrais chiffres. Une connexion mobile ordinaire suffit.",
  },
  {
    q: "Est-ce que je peux l'installer sur mon téléphone ?",
    r: `Sur Android, avec l'APK ${APP_SHORT_NAME} du site. Sur iPhone, ajoutez le site à l'écran d'accueil depuis Safari. Sur ordinateur, le navigateur suffit.`,
  },
  {
    q: "Plusieurs personnes peuvent-elles travailler dessus ?",
    r: "Oui. Vous invitez votre équipe par e-mail et chaque rôle a ses accès : un vendeur ne voit pas vos prix d'achat, un livreur ne voit que ses courses.",
  },
  {
    q: "Est-ce adapté à mon métier ?",
    r: "Vous choisissez votre activité à la création : boutique, pharmacie (lots, péremptions, ordonnancier) ou bar-karaoké (tables, notes ouvertes). D'autres métiers arrivent.",
  },
  ...(GRATUITE_LANCEMENT
    ? [
        {
          q: "C'est vraiment gratuit ?",
          r: "Oui, pendant le lancement : toutes les fonctions, pour toutes les boutiques, sans paiement ni essai à surveiller. Aucune date de fin n'est fixée pour l'instant.",
        },
        {
          q: "Et quand l'abonnement reviendra ?",
          r: `Il sera annoncé à l'avance, et chaque boutique aura ${DELAI_REPRISE_JOURS} jours pour choisir : ${prixMensuel()} par mois, ou ${prixAVie()} une seule fois. Rien n'est effacé, rien n'est prélevé automatiquement.`,
        },
      ]
    : [
        {
          q: `Que se passe-t-il au bout des ${ESSAI_JOURS} jours d'essai ?`,
          r: "La boutique passe en lecture seule. Rien n'est effacé : tout reprend dès l'activation.",
        },
        {
          q: "Faut-il s'abonner, ou payer une fois ?",
          r: `Au choix : ${prixMensuel()} par mois, ou ${prixAVie()} une seule fois. Même logiciel, par boutique. Rien n'est prélevé automatiquement.`,
        },
      ]),
  {
    q: "Puis-je imprimer des reçus sans code-barres ?",
    r: "Oui. Ticket 58 ou 80 mm, facture A4, PDF ou image. Le code-barres est un raccourci, pas une obligation.",
  },
  {
    q: "Mes données m'appartiennent-elles ?",
    r: "Oui. Vous les exportez à tout moment dans un tableur, et chaque boutique est isolée des autres.",
  },
];

export const SectionQuestions: React.FC = () => {
  const [ouverte, setOuverte] = useState<number | null>(0);

  return (
    <section id="questions" className="px-4 py-16 sm:py-24">
      <div className="mx-auto max-w-3xl">
        <Revele>
          <p className="text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Questions
          </p>
          <h2 className="mt-3 text-center text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Ce qu&apos;on nous demande avant de commencer.
          </h2>
        </Revele>

        <Revele delai={120}>
          <div className="mt-8 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {QUESTIONS.map((item, i) => (
              <details
                key={item.q}
                open={ouverte === i}
                onToggle={(e) => {
                  if ((e.currentTarget as HTMLDetailsElement).open) setOuverte(i);
                  else if (ouverte === i) setOuverte(null);
                }}
                className="group"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-medium text-foreground hover:bg-muted">
                  <span className="min-w-0">{item.q}</span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">{item.r}</p>
              </details>
            ))}
          </div>
        </Revele>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Une autre question ?{" "}
          <a
            href={`mailto:${APP_CONTACT_EMAIL}`}
            className="inline-flex items-center gap-1 font-semibold t-success hover:underline"
          >
            <Mail className="h-3.5 w-3.5" aria-hidden />
            {APP_CONTACT_EMAIL}
          </a>
        </p>
      </div>
    </section>
  );
};
