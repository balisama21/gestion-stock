import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BanknoteArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Sun,
  Truck,
  Wallet,
} from "lucide-react";
import { useClicExterieur } from "../../../hooks/useClicExterieur";
import { formatCurrency } from "../../../utils/formulas";
import { dateLocale } from "../lib/format";
import { decalerJours } from "../hooks/useDashboardPeriod";
import photoEntrees from "./accueil-journee-entrees.webp";
import photoSorties from "./accueil-journee-sorties.webp";

/**
 * MA JOURNÉE
 *
 * L'argent d'un jour, en deux colonnes : les ENTRÉES (ce qui est vendu)
 * et les SORTIES (achats payés et dépenses). Aujourd'hui d'abord ; le
 * sélecteur de l'en-tête remonte à hier ou à n'importe quel jour passé,
 * sans quitter l'Accueil.
 *
 * Une vente entièrement payée ne dit que son montant. S'il reste quelque
 * chose à payer, deux petites lignes s'ajoutent : ce qui est encaissé, et
 * le reste, avec le lien pour l'encaisser. Rien de plus, pour que le bloc
 * reste léger. Dessous, les deux gestes du moment, puis le chemin vers
 * la circulation de l'argent sur la période de son choix (l'Historique).
 *
 * Les deux gestes : « Nouvelle vente » pour l'argent qui entre,
 * « Nouvelle sortie » pour celui qui sort — un petit menu propose alors
 * Dépense ou Achat. Avec un seul des deux droits, le bouton y mène tout
 * droit (« Nouvelle dépense », « Nouvel achat »). Sans aucun droit, il
 * n'apparaît pas.
 */

export interface CarteMaJourneeProps {
  /** Le jour affiché, « 2026-11-29 ». */
  jour: string;
  /** Aujourd'hui : on ne va pas au-delà. */
  aujourdhui: string;
  onChoisirJour: (jour: string) => void;
  vendu: number;
  nbVentes: number;
  /** Ce qui reste à payer sur les ventes du jour affiché. */
  resteDu: number;
  /**
   * Les sorties du jour : achats payés et dépenses. Absentes quand la
   * personne n'a pas le droit de les voir : la colonne disparaît.
   */
  sorties?: { achats: number; depenses: number };
  /** Faux quand la personne ne doit pas voir les montants des ventes. */
  montantsVisibles: boolean;
  onNouvelleVente?: () => void;
  /** Le lien « Encaisser » du reste à payer. */
  onEncaisser?: () => void;
  /** Les deux sorties possibles ; absentes sans le droit correspondant. */
  onNouvelleDepense?: () => void;
  onNouvelAchat?: () => void;
  /** Ouvre l'Historique : entrées et sorties d'argent, période au choix. */
  onFluxArgent?: () => void;
}

const masque = "••••";

const MOIS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];
const JOURS = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];

/** « 18 nov. », « 1er nov. », avec l'année si ce n'est pas celle d'aujourd'hui. */
function dateCourte(jour: string, aujourdhui: string): string {
  const d = dateLocale(jour);
  const quantieme = d.getDate() === 1 ? "1er" : String(d.getDate());
  const annee = jour.slice(0, 4) !== aujourdhui.slice(0, 4) ? ` ${d.getFullYear()}` : "";
  return `${quantieme} ${MOIS[d.getMonth()]}${annee}`;
}

/** Le nom du jour dans le sélecteur : « Aujourd'hui », « Hier », « Mer. 18 nov. ». */
function nomDuJour(jour: string, aujourdhui: string): string {
  if (jour === aujourdhui) return "Aujourd'hui";
  if (jour === decalerJours(aujourdhui, -1)) return "Hier";
  return `${JOURS[dateLocale(jour).getDay()]} ${dateCourte(jour, aujourdhui)}`;
}

export const CarteMaJournee: React.FC<CarteMaJourneeProps> = ({
  jour,
  aujourdhui,
  onChoisirJour,
  vendu,
  nbVentes,
  resteDu,
  sorties,
  montantsVisibles,
  onNouvelleVente,
  onEncaisser,
  onNouvelleDepense,
  onNouvelAchat,
  onFluxArgent,
}) => {
  const calendrier = useRef<HTMLInputElement>(null);
  const somme = (n: number) => (montantsVisibles ? formatCurrency(n) : masque);
  const avecSortie = Boolean(onNouvelleDepense || onNouvelAchat);
  const avecGestes = Boolean(onNouvelleVente) || avecSortie;
  /** Le petit menu « Dépense / Achat », quand les deux sont permis. */
  const [menuSortie, setMenuSortie] = useState(false);
  const zoneSortie = useRef<HTMLDivElement>(null);
  useClicExterieur(zoneSortie, menuSortie, () => setMenuSortie(false));
  const estAujourdhui = jour === aujourdhui;
  // Ce qui est encaissé sur les ventes du jour : le vendu moins le reste.
  const encaisse = Math.max(0, vendu - resteDu);
  const totalSorties = sorties ? sorties.achats + sorties.depenses : 0;
  /** « achats 27 000 Ar · dépenses 5 000 Ar », sans les parts nulles. */
  const detailSorties = sorties
    ? [
        sorties.achats > 0 ? `achats ${somme(sorties.achats)}` : null,
        sorties.depenses > 0 ? `dépenses ${somme(sorties.depenses)}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  /** Le calendrier du téléphone ou de l'ordinateur, pour sauter à un jour. */
  const ouvrirCalendrier = () => {
    const champ = calendrier.current;
    if (!champ) return;
    try {
      champ.showPicker();
    } catch {
      // Navigateur ancien : le champ reçoit le clic à la place.
      champ.click();
    }
  };

  return (
    <section className="acc-carte acc-journee" aria-labelledby="acc-journee-titre">
      <header className="acc-tete">
        <span className="acc-pastille" aria-hidden="true">
          <Sun />
        </span>
        <h2 id="acc-journee-titre" className="acc-titre">
          Ma journée
        </h2>

        <div className="acc-jour-choix" role="group" aria-label="Jour affiché">
          <button
            type="button"
            className="acc-jour-fleche"
            aria-label="Jour précédent"
            onClick={() => onChoisirJour(decalerJours(jour, -1))}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="acc-jour-date"
            aria-label={`${nomDuJour(jour, aujourdhui)} : choisir un autre jour`}
            onClick={ouvrirCalendrier}
          >
            {nomDuJour(jour, aujourdhui)}
          </button>
          {/* Pas de jour suivant au-delà d'aujourd'hui : la flèche s'efface. */}
          {!estAujourdhui && (
            <button
              type="button"
              className="acc-jour-fleche"
              aria-label="Jour suivant"
              onClick={() => onChoisirJour(decalerJours(jour, 1))}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          )}
          <input
            ref={calendrier}
            type="date"
            className="acc-jour-calendrier"
            tabIndex={-1}
            aria-hidden="true"
            value={jour}
            max={aujourdhui}
            onChange={(e) => {
              const choisi = e.target.value;
              if (choisi) onChoisirJour(choisi > aujourdhui ? aujourdhui : choisi);
            }}
          />
        </div>
      </header>

      <div className={`acc-journee-chiffres${sorties ? "" : " seul"}`}>
        <div className="acc-montant-repere acc-montant-repere--entree">
          <div className="acc-repere-texte">
            <p className="acc-colonne acc-colonne--entree">
              <ArrowDownLeft aria-hidden="true" />
              Entrées
            </p>
            <p className="acc-grand acc-vert">{somme(vendu)}</p>
            <p className="acc-libelle">
              {nbVentes} vente{nbVentes > 1 ? "s" : ""}
              {resteDu > 0 && <> · encaissé {somme(encaisse)}</>}
            </p>
            {/* Un reste à payer : le montant en petit, et le geste pour l'encaisser. */}
            {resteDu > 0 &&
              (onEncaisser ? (
                <button type="button" className="acc-reste" onClick={onEncaisser}>
                  <ArrowDown aria-hidden="true" />
                  reste {somme(resteDu)}
                  <span className="acc-reste-lien">
                    Encaisser
                    <ChevronRight aria-hidden="true" />
                  </span>
                </button>
              ) : (
                <p className="acc-reste">
                  <ArrowDown aria-hidden="true" />
                  reste {somme(resteDu)}
                </p>
              ))}
          </div>
          <img src={photoEntrees} alt="" width="480" height="340" decoding="async" />
        </div>
        {sorties && (
          <div className="acc-montant-repere acc-montant-repere--sortie">
            <div className="acc-repere-texte">
              <p className="acc-colonne acc-colonne--sortie">
                <ArrowUpRight aria-hidden="true" />
                Sorties
              </p>
              <p className="acc-grand">{somme(totalSorties)}</p>
              {detailSorties && <p className="acc-libelle">{detailSorties}</p>}
            </div>
            <img src={photoSorties} alt="" width="480" height="340" decoding="async" />
          </div>
        )}
      </div>

      {avecGestes && (
        <div className={`acc-gestes${onNouvelleVente && avecSortie ? "" : " seul"}`}>
          {onNouvelleVente && (
            <button type="button" className="acc-geste" onClick={onNouvelleVente}>
              <ShoppingBag aria-hidden="true" />
              Nouvelle vente
            </button>
          )}
          {avecSortie && (
            <div className="acc-sortie" ref={zoneSortie}>
              {onNouvelleDepense && onNouvelAchat ? (
                <button
                  type="button"
                  className="acc-geste"
                  aria-haspopup="menu"
                  aria-expanded={menuSortie}
                  onClick={() => setMenuSortie((o) => !o)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setMenuSortie(false);
                  }}
                >
                  <BanknoteArrowUp aria-hidden="true" />
                  Nouvelle sortie
                  <ChevronDown className="acc-geste-chevron" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="acc-geste"
                  onClick={onNouvelleDepense ?? onNouvelAchat}
                >
                  <BanknoteArrowUp aria-hidden="true" />
                  {onNouvelleDepense ? "Nouvelle dépense" : "Nouvel achat"}
                </button>
              )}
              {menuSortie && onNouvelleDepense && onNouvelAchat && (
                <div className="acc-sortie-menu" role="menu" aria-label="Nouvelle sortie">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuSortie(false);
                      onNouvelleDepense();
                    }}
                  >
                    <Wallet aria-hidden="true" />
                    <span>
                      Dépense
                      <span className="acc-libelle">loyer, transport, fournitures…</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuSortie(false);
                      onNouvelAchat();
                    }}
                  >
                    <Truck aria-hidden="true" />
                    <span>
                      Achat
                      <span className="acc-libelle">marchandise qui entre en stock</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {onFluxArgent && (
        <button type="button" className="acc-lien-ligne" onClick={onFluxArgent}>
          <ArrowLeftRight className="acc-lien-icone" aria-hidden="true" />
          <span>
            <span className="acc-lien-titre">Entrées et sorties d&apos;argent</span>
            <span className="acc-libelle">jour, semaine, mois ou dates au choix</span>
          </span>
          <span className="acc-ouvrir">
            Ouvrir
            <ChevronRight aria-hidden="true" />
          </span>
        </button>
      )}
    </section>
  );
};
