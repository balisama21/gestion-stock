import { telechargerBlob } from "../../lib/telechargement";
import React, { useEffect, useRef, useState } from "react";
import { Modal } from "../shared/Modal";
import { FileArchive } from "lucide-react";
import { DocumentPreview } from "../../features/documents/DocumentPreview";
import type { ReglagesDocuments } from "../../features/documents/lib/reglages";
import { capturer } from "../../lib/documentExport";
import { messageDErreurExport, reprendreApresDeploiement } from "../../lib/chunkRecovery";
import type { DocumentCommercial } from "./documents";
import { construireLaPiece, sourcesPourCopie, typeDeLaSortie, type SourcesDeLaPiece } from "./construireLaPiece";
import { lireCopieFigee, type PieceFigee } from "../../features/documents/lib/copieFigee";
import { logoDeLaCopie } from "../../features/documents/lib/logoFige";

/**
 * TÉLÉCHARGER LES PDF DE LA SÉLECTION, EN UN SEUL FICHIER.
 *
 * ── POURQUOI C'EST LENT, ET POURQUOI ON LE DIT ─────────────────────
 *
 * Un PDF de ce logiciel est une PHOTOGRAPHIE de la feuille réellement
 * mise en page : c'est ce qui garantit que le fichier est exactement ce
 * que l'aperçu montre, page par page. Il faut donc monter chaque
 * document, attendre que sa pagination soit faite, le photographier,
 * puis passer au suivant. Trente factures prennent une poignée de
 * secondes, et la barre d'avancement dit où l'on en est plutôt que de
 * laisser croire à un écran figé.
 *
 * ── UN SEUL DOCUMENT À LA FOIS ─────────────────────────────────────
 *
 * Monter les trente d'un coup tiendrait trente feuilles A4 en mémoire,
 * images comprises, et ferait tomber un téléphone d'entrée de gamme.
 * On en tient un, on le range, on passe au suivant.
 *
 * L'aperçu est monté HORS CHAMP et non caché : `display: none` ne
 * calcule aucune hauteur, et la pagination ne saurait alors rien
 * mesurer — toutes les factures sortiraient sur une seule feuille.
 */

const A4 = { largeur: 210, hauteur: 297 };

export const ExportPdfGroupe: React.FC<{
  documents: DocumentCommercial[];
  sources: SourcesDeLaPiece;
  reglages: ReglagesDocuments;
  lireCopie?: (d: DocumentCommercial, type: string) => Promise<unknown | null>;
  nomDeFichier: string;
  onFermer: () => void;
}> = ({ documents, sources, reglages, lireCopie, nomDeFichier, onFermer }) => {
  const [rang, setRang] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fini, setFini] = useState(false);
  const fichiers = useRef<{ nom: string; blob: Blob }[]>([]);
  const enTraitement = useRef(false);
  /*
   * Les pièces déjà photographiées.
   *
   * `onPret` est une fonction neuve à chaque rendu : l'effet qui
   * l'appelle se rejoue donc plus d'une fois pour un même document. Le
   * verrou `enTraitement` couvre le temps de la photo, celui-ci couvre
   * l'après — sans lui, une facture entrerait deux fois dans le ZIP.
   */
  const dejaFaites = useRef(new Set<string>());

  const aFaire = documents.filter((d) => d.entite !== "devis" || d.devis);
  const courant = aFaire[rang] ?? null;
  const [copie, setCopie] = useState<{ cle: string; figee: PieceFigee | null } | null>(null);
  const lire = Boolean(lireCopie && courant?.entite === "vente" &&
    typeDeLaSortie(courant, "facture") === "facture");
  const attendCopie = lire && copie?.cle !== courant?.cle;
  const figee = lire && !attendCopie ? copie?.figee ?? null : null;
  const piece = courant && !attendCopie
    ? construireLaPiece(courant, sourcesPourCopie(sources, figee), "facture", figee)
    : null;

  useEffect(() => {
    if (!lire || !lireCopie || !courant) return;
    let actif = true;
    const d = courant;
    void (async () => {
      const brut = await lireCopie(d, "facture").catch(() => null);
      const relue = brut ? lireCopieFigee(brut, reglages, "facture") : null;
      const logoUrl = relue ? await logoDeLaCopie(relue.logo).catch(() => undefined) : undefined;
      const figee = relue && logoUrl !== undefined
        ? { ...relue, boutique: { ...relue.boutique, logoUrl } }
        : relue;
      if (actif) setCopie({ cle: d.cle, figee });
    })();
    return () => { actif = false; };
  }, [lire, lireCopie, courant, reglages]);

  /* Une pièce qu'on ne sait pas construire est SAUTÉE, pas fatale :
     un export de trente factures ne doit pas échouer entièrement
     parce que l'une d'elles a perdu ses lignes. */
  useEffect(() => {
    if (courant && !attendCopie && !piece) setRang((r) => r + 1);
  }, [courant, attendCopie, piece]);

  useEffect(() => {
    if (rang < aFaire.length || fini) return;
    setFini(true);
    void (async () => {
      try {
        if (fichiers.current.length === 0) {
          setErreur("Aucun document n'a pu être produit.");
          return;
        }
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        for (const f of fichiers.current) zip.file(f.nom, f.blob);
        const blob = await zip.generateAsync({ type: "blob" });
        await telechargerBlob(blob, `${nomDeFichier}.zip`);
        onFermer();
      } catch (err) {
        if (reprendreApresDeploiement(err)) return;
        setErreur(messageDErreurExport(err));
      }
    })();
  }, [rang, aFaire.length, fini, nomDeFichier, onFermer]);

  const photographier = async (feuilles: HTMLElement[]) => {
    if (enTraitement.current || !piece || !courant) return;
    if (dejaFaites.current.has(courant.cle)) return;
    dejaFaites.current.add(courant.cle);
    enTraitement.current = true;
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({
        unit: "mm",
        format: [A4.largeur, A4.hauteur],
        orientation: "portrait",
      });
      for (let i = 0; i < feuilles.length; i++) {
        const canvas = await capturer(feuilles[i]);
        if (i > 0) doc.addPage();
        const hauteur = A4.largeur * (canvas.height / canvas.width);
        doc.addImage(
          canvas.toDataURL("image/jpeg", 0.95),
          "JPEG",
          0,
          0,
          A4.largeur,
          Math.min(hauteur, A4.hauteur),
        );
      }
      fichiers.current.push({ nom: `${piece.nomDeFichier}.pdf`, blob: doc.output("blob") });
    } catch (err) {
      if (reprendreApresDeploiement(err)) return;
      setErreur(messageDErreurExport(err));
    } finally {
      enTraitement.current = false;
      setRang((r) => r + 1);
    }
  };

  const avancement = aFaire.length > 0 ? Math.round((rang / aFaire.length) * 100) : 100;

  return (
    <Modal
      open
      onClose={onFermer}
      size="md"
      dismissible={false}
      icon={<FileArchive className="h-4 w-4" />}
      title="Téléchargement des PDF"
      description={`${aFaire.length} document${aFaire.length > 1 ? "s" : ""}`}
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {erreur
            ? erreur
            : rang < aFaire.length
              ? `Document ${rang + 1} sur ${aFaire.length}…`
              : "Assemblage du fichier…"}
        </p>

        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200"
            style={{ width: `${avancement}%` }}
          />
        </div>

        {erreur && (
          <button type="button" onClick={onFermer} className="app-btn-secondary w-full">
            Fermer
          </button>
        )}
      </div>

      {/* Hors champ, mais mis en page : la pagination a besoin de
          hauteurs réelles, et `display: none` n'en calcule aucune. */}
      {piece && !erreur && (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: -10_000,
            top: 0,
            width: 794,
            pointerEvents: "none",
          }}
        >
          <DocumentPreview
            key={courant?.cle}
            document={piece}
            reglages={figee?.reglages ?? reglages}
            format="a4"
            sansActions
            onPret={(feuilles) => void photographier(feuilles)}
          />
        </div>
      )}
    </Modal>
  );
};
