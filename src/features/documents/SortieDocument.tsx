import React, { useCallback, useRef, useState } from "react";
import { useClicExterieur } from "../../hooks/useClicExterieur";
import {
  ChevronDown,
  Coins,
  FileText,
  Palette,
  ReceiptText,
  SlidersHorizontal,
} from "lucide-react";
import { Modal } from "../../components/shared/Modal";
import type { Document } from "./lib/buildDocument";
import { DocumentPreview, type FormatDocument } from "./DocumentPreview";
import type { ModeleDocument, ReglagesDocuments } from "./lib/reglages";
import { resoudreType } from "./lib/resolveur";
import { dispositionDuType } from "./lib/disposition";
import { ModifierMiseEnPage } from "../../components/settings/ModifierMiseEnPage";
import { useDevisesDisponibles } from "../../lib/contexteDevises";
import { deviseAffichee, deviseDeTenue, type ConversionImposee } from "../../lib/affichageDevise";

/**
 * LA FENÊTRE QUI SORT UN DOCUMENT
 *
 * Une seule, pour les cinq documents et les quatre écrans qui les
 * ouvrent. Chaque écran n'a donc qu'à dire QUEL document, pas comment
 * l'afficher — c'est ce qui évite que la facture des Ventes et celle
 * des Commandes se mettent à diverger.
 *
 * ── LE CHOIX DE MODÈLE NE S'ENREGISTRE PAS ─────────────────────────
 *
 * Le modèle de la boutique s'applique partout. Sur un document
 * précis, on peut en essayer un autre — pour ce tirage-là seulement.
 * Le réglage de la boutique n'est pas touché : il se change dans
 * Paramètres → Documents, et nulle part ailleurs.
 */

const FORMATS: { cle: FormatDocument; nom: string; court: string }[] = [
  { cle: "a4", nom: "Feuille A4", court: "A4" },
  { cle: "t80", nom: "Ticket 80 mm", court: "80 mm" },
  { cle: "t58", nom: "Ticket 58 mm", court: "58 mm" },
];

const MODELES: { cle: ModeleDocument; nom: string }[] = [
  { cle: "classique", nom: "Classique" },
  { cle: "bandeau", nom: "Bandeau" },
  { cle: "epure", nom: "Épuré" },
  { cle: "compact", nom: "Compact" },
];

interface SortieDocumentProps {
  document: Document;
  reglages: ReglagesDocuments;
  onFermer: () => void;
  /** Un devis ne s'imprime pas sur un rouleau de caisse. */
  formats?: FormatDocument[];
  titre?: string;
  /** Pièce déjà émise, affichée depuis sa copie figée. */
  pieceFigee?: boolean;
}

export const SortieDocument: React.FC<SortieDocumentProps> = ({
  document: doc,
  reglages,
  onFermer,
  formats = ["a4", "t80", "t58"],
  titre,
  pieceFigee,
}) => {
  const [edition, setEdition] = useState(false);
  const [format, setFormat] = useState<FormatDocument>(formats[0] ?? "a4");
  // Le modèle de départ est celui du TYPE, qui suit la boutique à
  // défaut du sien. Le changer ici ne vaut que pour ce tirage.
  // « libre:<id> » pour une disposition libre, sinon le nom du modèle.
  const [modele, setModele] = useState<string>(() => {
    if (doc.type === "facture" && (doc.factureCadree?.optiqueBoutiqueId || reglages.types.facture?.factureCadree)) return "cadree";
    const libre = dispositionDuType(reglages.libre, doc.type);
    return libre ? `libre:${libre.id}` : resoudreType(reglages, doc.type).modele;
  });
  const dispositions = Object.values(reglages.libre.dispositions).filter(
    (d) => d.type === doc.type,
  );
  const cadree = modele === "cadree" && doc.type === "facture";
  const dispositionId = modele.startsWith("libre:") ? modele.slice(6) : null;
  const choix = FORMATS.filter((f) => formats.includes(f.cle));
  // La devise de ce tirage. Par défaut, celle de l'écran ; une proforma
  // pour un client de l'étranger peut sortir en euros sans rien changer
  // à la boutique.
  const devises = useDevisesDisponibles();
  const codeEcran = deviseAffichee().code;
  const [codeDevise, setCodeDevise] = useState(codeEcran);
  const conversion: ConversionImposee = (() => {
    if (codeDevise === codeEcran) return undefined;
    if (codeDevise === deviseDeTenue().code) return null;
    return devises.find((d) => d.code === codeDevise) ?? undefined;
  })();

  // Le pied de la fenêtre, où le document pose Imprimer, PDF et Image.
  const [pied, setPied] = useState<HTMLDivElement | null>(null);
  // Le menu des options, sur téléphone.
  const [optionsOuvertes, setOptionsOuvertes] = useState(false);
  const zoneOptions = useRef<HTMLDivElement>(null);
  const fermerOptions = useCallback(() => setOptionsOuvertes(false), []);
  useClicExterieur(zoneOptions, optionsOuvertes, fermerOptions);

  return (
    <Modal
      open
      onClose={onFermer}
      size="3xl"
      icon={<FileText className="h-4 w-4" />}
      title={titre ?? doc.titre.charAt(0) + doc.titre.slice(1).toLowerCase()}
      description={doc.numero}
      bodyClassName="app-doc-corps"
      dismissible={!edition}
      enTeteEnLigne
      headerAside={
        <>
          {/* Le format d'abord : c'est LE choix, celui qui change tout. */}
          {choix.length > 1 && (
            <ChoixPuce
              icone={
                format === "a4" ? (
                  <FileText className="h-3.5 w-3.5" />
                ) : (
                  <ReceiptText className="h-3.5 w-3.5" />
                )
              }
              libelle="Format du papier"
              titre="Feuille A4 ou ticket de caisse"
              valeur={format}
              onChange={(v) => setFormat(v as FormatDocument)}
              options={choix.map((f) => ({ valeur: f.cle, nom: f.nom, court: f.court }))}
            />
          )}

          {/* Puis ce qui ne vaut que pour ce tirage : en ligne sur un
              grand écran, rangé derrière un bouton sur un téléphone, pour
              que l'en-tête tienne sur une ligne et laisse la place à la
              facture. Toujours monté, même fermé : l'éditeur de mise en
              page ouvert depuis ce menu ne doit pas disparaître avec lui. */}
          <div ref={zoneOptions} className="relative">
            <button
              type="button"
              onClick={() => setOptionsOuvertes((o) => !o)}
              aria-expanded={optionsOuvertes}
              aria-label="Options du document"
              className="app-doc-puce-bouton sm:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            <div className="app-doc-options" data-ouvert={optionsOuvertes}>
              {devises.length > 1 && (
                <ChoixPuce
                  icone={<Coins className="h-3.5 w-3.5" />}
                  etiquette="Devise"
                  libelle="Devise du document"
                  titre="Imprime ce document dans une autre devise, au taux du jour. Les montants enregistrés ne changent pas."
                  valeur={codeDevise}
                  onChange={setCodeDevise}
                  options={devises.map((d) => ({
                    valeur: d.code,
                    nom: `${d.code} · ${d.nom}`,
                    court: d.code,
                  }))}
                />
              )}
              {/* Le modèle ne se choisit que pour les feuilles : un ticket
                  de caisse n'en a qu'un. */}
              {format === "a4" && (
                <ChoixPuce
                  icone={<Palette className="h-3.5 w-3.5" />}
                  etiquette="Modèle"
                  libelle="Modèle, pour ce document seulement"
                  titre="Change le modèle pour ce document seulement. Le réglage de la boutique n'est pas modifié."
                  valeur={modele}
                  onChange={setModele}
                  options={[
                    ...(doc.type === "facture" ? [{ valeur: "cadree", nom: doc.factureCadree?.optiqueBoutiqueId ? "Facture optique" : "Facture encadrée" }] : []),
                    ...MODELES.map((m) => ({ valeur: m.cle, nom: m.nom })),
                    ...dispositions.map((d) => ({ valeur: `libre:${d.id}`, nom: d.nom })),
                  ]}
                />
              )}
              <ModifierMiseEnPage
                document={doc}
                format={format}
                dispositionId={dispositionId}
                modele={
                  dispositionId
                    ? resoudreType(reglages, doc.type).modele
                    : cadree ? "classique" : (modele as ModeleDocument)
                }
                pieceFigee={pieceFigee}
                onDisposition={(id) => setModele(`libre:${id}`)}
                onOuverture={(o) => {
                  setEdition(o);
                  if (o) setOptionsOuvertes(false);
                }}
                discret
              />
            </div>
          </div>
        </>
      }
      footer={<div ref={setPied} className="contents" />}
    >
      {pieceFigee && (
        <p className="app-doc-note">
          Pièce déjà émise : elle garde la présentation qu&apos;elle avait en partant. Une
          modification de la mise en page vaudra pour les pièces suivantes.
        </p>
      )}
      {/* La feuille posée sur un fond : on voit où elle commence et où
          elle finit, comme une page sur un bureau. */}
      <div className="app-doc-bureau">
        <DocumentPreview
          document={doc}
          reglages={reglages}
          format={format}
          cadreFacture={cadree}
          modele={dispositionId || cadree ? undefined : (modele as ModeleDocument)}
          dispositionId={dispositionId}
          conversion={conversion}
          piedActions={pied}
        />
      </div>
      {conversion !== undefined && conversion !== null && (
        <p className="app-doc-note">
          Montants convertis au taux du jour : 1 {conversion.code} ={" "}
          {conversion.taux.toLocaleString("fr-FR", { maximumFractionDigits: 4 })}{" "}
          {deviseDeTenue().symbole}. Ils restent enregistrés en {deviseDeTenue().code}.
        </p>
      )}
    </Modal>
  );
};

/**
 * Un petit menu en forme de pastille : une icône, la valeur en bref
 * (« MGA » et non « MGA · Ariary malgache »), un chevron. Un vrai
 * `<select>`, transparent, couvre toute la pastille : le clavier, le
 * lecteur d'écran et la roue de choix du téléphone marchent comme
 * partout, et la liste ouverte garde les noms complets.
 */
const ChoixPuce: React.FC<{
  icone: React.ReactNode;
  /** Le nom du choix, affiché seulement dans le menu du téléphone. */
  etiquette?: string;
  libelle: string;
  titre: string;
  valeur: string;
  onChange: (v: string) => void;
  options: { valeur: string; nom: string; court?: string }[];
}> = ({ icone, etiquette, libelle, titre, valeur, onChange, options }) => {
  const choisie = options.find((o) => o.valeur === valeur);
  return (
    <label className="app-doc-puce" title={titre}>
      <span className="app-doc-puce-icone" aria-hidden="true">
        {icone}
      </span>
      {etiquette && (
        <span className="app-doc-puce-etiquette" aria-hidden="true">
          {etiquette}
        </span>
      )}
      <span className="app-doc-puce-valeur" aria-hidden="true">
        {choisie?.court ?? choisie?.nom ?? valeur}
      </span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <select aria-label={libelle} value={valeur} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.valeur} value={o.valeur}>
            {o.nom}
          </option>
        ))}
      </select>
    </label>
  );
};
