import React, { useLayoutEffect, useRef, useState } from "react";
import { Coins, Package, Printer, ReceiptText, Truck, Upload } from "lucide-react";
import { formatCurrency } from "../../utils/formulas";
import { titreAvecLibelle, usePersonnalisation } from "../../lib/personnalisation";
import acheteur from "../../assets/achats/acheteur.webp";
import "./VitrineAchats.css";

/**
 * EN-TÊTE ILLUSTRÉ DE LA PAGE ACHATS.
 *
 * Le titre de la page, l'acheteur au centre et ses quatre boutons
 * autour de lui, puis trois cartes de chiffres. Seule la photo est une
 * image : les boutons sont de vrais boutons dessinés en CSS avec leurs
 * icônes, et les chiffres sont calculés à partir des achats.
 *
 * Les cotes de la scène viennent de la maquette, large de 940 px : elles
 * sont exprimées en pourcentage, l'ensemble garde donc ses proportions
 * sur tous les téléphones. Sur ordinateur, la scène passe à gauche et les
 * cartes à droite (voir VitrineAchats.css).
 */

interface VitrineAchatsProps {
  /** Sur les marques blanches, l'illustration et ses commandes restent inchangées. */
  habillageTantana: boolean;
  /** Ouvre les factures reçues ; absent quand cet écran n'est pas accessible. */
  onFacturesRecues?: () => void;
  /** Le bouton d'import fourni par l'application (il porte sa fenêtre). */
  importer?: React.ReactNode;
  onImprimer: () => void;
  onNouvelAchat: () => void;

  /** Absent quand la personne ne doit pas voir les prix d'achat. */
  totalAchats?: number;
  articlesRecus: number;
  /** Absent quand la personne ne doit pas voir les fournisseurs. */
  nbFournisseurs?: number;
}

const INDISPONIBLE = "Vous n'avez pas accès à cette action";

export const VitrineAchats: React.FC<VitrineAchatsProps> = ({
  habillageTantana,
  onFacturesRecues,
  importer,
  onImprimer,
  onNouvelAchat,
  totalAchats,
  articlesRecus,
  nbFournisseurs,
}) => {
  const perso = usePersonnalisation();
  const titre = titreAvecLibelle(perso, "achats", "Achats");

  /* Le bouton d'import reste celui de l'application, avec sa fenêtre et
     ses règles (boutique choisie, droits) : on le garde caché et le
     bouton « Importer » le déclenche. La fenêtre s'ouvre dans un
     portail, elle s'affiche donc normalement. */
  const importRef = useRef<HTMLDivElement>(null);
  const [importDispo, setImportDispo] = useState(false);
  useLayoutEffect(() => {
    const bouton = importRef.current?.querySelector("button");
    setImportDispo(!!bouton && !bouton.disabled);
    // Le bouton est recréé par l'application à chaque rendu : `importer`
    // change alors, et l'on relit s'il est utilisable.
  }, [importer]);
  const ouvrirImport = () => {
    importRef.current?.querySelector("button")?.click();
  };

  /* Les quatre boutons, dans l'ordre de lecture : Nouvel achat en haut
     à gauche, Importer en haut à droite, Imprimer en bas à gauche,
     Factures reçues en bas à droite. */
  const boutons: {
    place: "haut-gauche" | "haut-droite" | "bas-gauche" | "bas-droite";
    libelle: React.ReactNode;
    nom: string;
    icone: React.ReactNode;
    titre: string;
    onClick?: () => void;
  }[] = [
    {
      place: "haut-gauche",
      nom: "Nouvel achat",
      libelle: (
        <>
          Nouvel
          <br />
          achat
        </>
      ),
      icone: <Package />,
      titre: "Enregistrer un nouvel achat",
      onClick: onNouvelAchat,
    },
    {
      place: "haut-droite",
      nom: "Importer",
      libelle: "Importer",
      icone: <Upload />,
      titre: "Importer un fichier (Excel, CSV, Word, PDF…)",
      onClick: importDispo ? ouvrirImport : undefined,
    },
    {
      place: "bas-gauche",
      nom: "Imprimer",
      libelle: "Imprimer",
      icone: <Printer />,
      titre: "Imprimer le rapport des achats",
      onClick: onImprimer,
    },
    {
      place: "bas-droite",
      nom: "Factures reçues",
      libelle: (
        <>
          Factures
          <br />
          reçues
        </>
      ),
      icone: <ReceiptText />,
      titre: "Voir les factures reçues de vos fournisseurs",
      onClick: onFacturesRecues,
    },
  ];

  const pluriel = (nombre?: number) => (nombre !== undefined && nombre > 1 ? "s" : "");
  const nbCartes = 1 + (totalAchats !== undefined ? 1 : 0) + (nbFournisseurs !== undefined ? 1 : 0);

  return (
    <section className={`vitrine-achats${habillageTantana ? " vitrine-achats--tantana" : ""}`} aria-labelledby="va-titre">
      <div className="va-panneau">
        {/* Le titre reste lu par les lecteurs d'écran ; à l'écran, la
            phrase seule suffit sous les onglets. */}
        <h2 id="va-titre" className="sr-only">
          {titre}
        </h2>
        <p className="va-sous-titre">
          Enregistrez vos entrées en stock et ce qu&apos;elles vous ont coûté.
        </p>

        <div className="va-corps">
          <div className="va-scene">
            <div className="va-personnage" aria-hidden="true">
              <span className="va-disque" />
              <img src={acheteur} alt="" width={640} height={821} draggable={false} />
            </div>

            {!habillageTantana && (
              <svg className="va-eclats" viewBox="0 0 940 621" aria-hidden="true">
                <line x1="92" y1="49" x2="108" y2="58" />
                <line x1="106" y1="32" x2="114" y2="50" />
                <line x1="122" y1="28" x2="122" y2="46" />
                <line x1="853" y1="327" x2="859" y2="344" />
                <line x1="868" y1="331" x2="866" y2="350" />
                <line x1="880" y1="344" x2="870" y2="356" />
              </svg>
            )}

            {boutons.map((b) => (
              <button
                key={b.place}
                type="button"
                className={`va-bouton va-bouton--${b.place}`}
                aria-label={b.nom}
                title={b.onClick ? b.titre : INDISPONIBLE}
                disabled={!b.onClick}
                onClick={b.onClick}
              >
                <span className="va-bouton-icone" aria-hidden="true">
                  {b.icone}
                </span>
                <span className="va-bouton-libelle" aria-hidden="true">
                  {b.libelle}
                </span>
              </button>
            ))}
          </div>

          <div className="va-cartes" style={{ "--va-colonnes": nbCartes } as React.CSSProperties}>
            {totalAchats !== undefined && (
              <div className="va-carte">
                <span className="va-carte-icone" aria-hidden="true">
                  <Coins />
                </span>
                <p className="va-carte-titre">Total des achats</p>
                <p className="va-carte-valeur">{formatCurrency(totalAchats)}</p>
                <p className="va-carte-detail">tous les achats enregistrés</p>
              </div>
            )}

            <div className="va-carte">
              <span className="va-carte-icone" aria-hidden="true">
                <Package />
              </span>
              <p className="va-carte-titre">Articles reçus</p>
              <p className="va-carte-valeur">{articlesRecus}</p>
              <p className="va-carte-detail">
                unité{pluriel(articlesRecus)} entrée{pluriel(articlesRecus)} en stock
              </p>
            </div>

            {nbFournisseurs !== undefined && (
              <div className="va-carte">
                <span className="va-carte-icone" aria-hidden="true">
                  <Truck />
                </span>
                <p className="va-carte-titre">Fournisseurs</p>
                <p className="va-carte-valeur">{nbFournisseurs}</p>
                <p className="va-carte-detail">
                  partenaire{pluriel(nbFournisseurs)} actif{pluriel(nbFournisseurs)}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {importer && (
        <div ref={importRef} hidden>
          {importer}
        </div>
      )}
    </section>
  );
};
