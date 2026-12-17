import React from "react";
import type {
  BlocTiers,
  ColonneDocument,
  Document,
  EnTeteBoutique,
  LigneDocument,
  LigneMeta,
  Signatures,
  Tampon,
  TotauxDocument,
} from "../lib/buildDocument";
import { montant, montantOuTiret } from "../lib/format";
import { celluleDeLigne, CLASSE, COLONNE } from "./cellules";
import {
  useConversionDuDocument,
  useEquivalentsDuDocument,
  useEquivalentsDuTotal,
} from "../lib/equivalents";
import { useVisaDuDocument } from "../lib/visa";
import { deviseDeTenue } from "../../../lib/affichageDevise";
import { convertir } from "../../../lib/contexteDevises";
import { texteFiscal } from "../../../lib/nifStat";

/**
 * LES MORCEAUX DONT LES QUATRE MODÈLES SONT FAITS
 *
 * Un seul fichier plutôt que huit de vingt lignes : ces blocs se
 * lisent ensemble, ils partagent les mêmes règles, et les éparpiller
 * obligerait à ouvrir huit onglets pour comprendre une en-tête.
 *
 * AUCUN D'EUX NE DÉCIDE DE RIEN. Ils ne calculent pas, ne complètent
 * pas, n'inventent pas : ce que `buildDocument` a mis à `null` ne
 * s'affiche pas, un point c'est tout. C'est ce qui garantit qu'un
 * changement de modèle ne change jamais le contenu d'une facture.
 */

/* ── L'identité de la boutique ───────────────────────────────────── */

/**
 * LES INITIALES SUR LA FEUILLE DE TANTANA
 *
 * Une boutique sans logo portait ses initiales dans un carré gris, le
 * même pour toutes. Elles se posent maintenant sur la feuille du logo
 * Tantana Suite, dans la couleur du document, écrites comme le « TS »
 * du logo : une romane fine et contrastée, en blanc. La feuille et sa
 * tige viennent du tracé du logo ; les lettres sont du texte, donc
 * nettes à toutes les tailles et justes pour chaque boutique.
 */
export const PastilleFeuille: React.FC<{ initiales: string }> = ({ initiales }) => (
  <svg
    className="doc-pastille"
    viewBox="-32.81 -178.34 262.33 248.23"
    role="img"
    aria-label={initiales}
  >
    <path
      className="doc-pastille-fond"
      d="M0 0C-26.75 -30.01 -0.69 -86.02 66.38 -129.81C121.54 -166.17 176.68 -175.34 226.52 -164.58C209.45 -120.03 196.19 -63.43 142.35 -21.84C82.04 24.45 22.26 35.74 0 0Z"
    />
    <path
      className="doc-pastille-fond"
      d="M2.36 -10.37C-14.85 3.37 -27.22 27.19 -29.29 58.36C-29.81 66.16 -20.62 66.89 -19.51 59.91C-16.12 33.96 -6.04 15.51 11.98 1.18Z"
    />
    <text
      className="doc-pastille-lettres"
      x="112"
      y="-78"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={initiales.length > 1 ? 90 : 120}
    >
      {initiales}
    </text>
  </svg>
);

export const Marque: React.FC<{ emetteur: EnTeteBoutique; inverse?: boolean }> = ({
  emetteur,
  inverse,
}) => (
  <div className={`doc-marque${emetteur.logoSeul ? " doc-marque--logo" : ""}`}>
    {emetteur.logoUrl && (
      <img
        className={`doc-logo${emetteur.logoSeul ? " doc-logo--seul" : ""}`}
        src={emetteur.logoUrl}
        alt={emetteur.logoSeul ? emetteur.nom : ""}
      />
    )}
    {emetteur.initiales && <PastilleFeuille initiales={emetteur.initiales} />}
    <div style={{ minWidth: 0 }}>
      {!emetteur.logoSeul && <div className="doc-nom">{emetteur.nom}</div>}
      {emetteur.sousTitre && (
        <div
          className="doc-sous-titre"
          style={inverse ? { color: "rgba(255,255,255,.78)" } : undefined}
        >
          {emetteur.sousTitre}
        </div>
      )}
    </div>
  </div>
);

/**
 * Les coordonnées de la boutique, sous son nom : une information par
 * ligne, dans l'ordre réglé — l'adresse, puis le téléphone et l'e-mail,
 * puis les numéros fiscaux, seuls sur leur ligne.
 *
 * Les quatre modèles la posent au même endroit. Elles formaient avant
 * une seule ligne jointe par des points, qui se coupait au hasard de la
 * largeur — au milieu d'un numéro STAT sur une vraie facture — et que
 * le Classique et l'Épuré doublaient d'un bloc « Émetteur » répétant le
 * nom déjà écrit en gros juste au-dessus.
 */
export const CoordonneesEmetteur: React.FC<{ emetteur: EnTeteBoutique }> = ({ emetteur }) =>
  emetteur.lignes.length > 0 || emetteur.nif ? (
    <div className="doc-coordonnees">
      {emetteur.lignes.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
      {emetteur.nif && <div className="doc-fiscal">{texteFiscal(emetteur.nif)}</div>}
    </div>
  ) : null;

/* ── Un bloc d'adresse — émetteur ou destinataire ────────────────── */

export const BlocAdresse: React.FC<{ bloc: BlocTiers; titre?: string }> = ({ bloc, titre }) => {
  // Masqués dans la mise en page, l'intitulé et le nom valent la
  // chaîne vide. Une balise vide garderait sa hauteur : on ne la pose
  // donc pas du tout.
  const intitule = titre ?? bloc.titre;
  return (
    <div className="doc-bloc">
      {intitule && <h4>{intitule}</h4>}
      {bloc.nom && <b>{bloc.nom}</b>}
      {/* Le paragraphe entier disparaît quand il n'y a rien à y mettre :
        un cadre vide sous un nom se lit comme une donnée perdue. */}
      {(bloc.lignes.length > 0 || bloc.nif) && (
        <p>
          {bloc.lignes.map((l, i) => (
            <React.Fragment key={i}>
              {i > 0 && <br />}
              {l}
            </React.Fragment>
          ))}
          {bloc.nif && (
            <>
              {bloc.lignes.length > 0 && <br />}
              <span className="doc-fiscal">{texteFiscal(bloc.nif)}</span>
            </>
          )}
        </p>
      )}
    </div>
  );
};

/* ── Les repères du document ─────────────────────────────────────── */

export const Reperes: React.FC<{ meta: LigneMeta[]; pagination?: string | null }> = ({
  meta,
  pagination,
}) => (
  // Deux colonnes, libellés d'un côté et valeurs de l'autre : alignés
  // à droite comme avant, des libellés de longueurs différentes
  // faisaient partir chaque valeur d'un endroit différent.
  <div className="doc-meta">
    {meta.map((m) => (
      <div key={m.libelle} className="doc-meta-l">
        <span className="doc-muted">{m.libelle}</span>
        <span>{m.libelle === "N°" ? <b>{m.valeur}</b> : m.valeur}</span>
      </div>
    ))}
    {/*
     * La mention de page vit ICI, dans un bloc déjà mesuré, et non
     * dans une ligne à part qu'il faudrait réserver. La ligne est
     * toujours présente — vide quand le document tient sur une page —
     * pour que sa hauteur soit connue AVANT qu'on sache combien il y
     * aura de pages. Une ligne qui apparaîtrait après coup ferait
     * déborder la feuille qu'on venait de mesurer.
     */}
    <div className="doc-muted doc-meta-page" aria-hidden={pagination ? undefined : true}>
      {pagination ?? " "}
    </div>
  </div>
);

export const TamponPaiement: React.FC<{ tampon: Tampon | null }> = ({ tampon }) =>
  tampon ? (
    <span className={`doc-tampon${tampon.ton === "du" ? " doc-tampon--du" : ""}`}>
      {tampon.texte}
    </span>
  ) : null;

/* ── Le tableau des lignes ───────────────────────────────────────── */

export const TableauLignes: React.FC<{
  lignes: LigneDocument[];
  colonnes: ColonneDocument[];
  devise: string;
  largeurs?: number[];
  avantEnTete?: React.ReactNode;
}> = ({ lignes, colonnes, devise, largeurs, avantEnTete }) => {
  const avecUnite = colonnes.some((c) => c.cle === "unite");
  const equivalents = useEquivalentsDuDocument();
  const conversion = useConversionDuDocument();
  return (
    <table>
      {largeurs && <colgroup>{largeurs.map((l, i) => <col key={i} style={{ width: `${l}%` }} />)}</colgroup>}
      <thead>
        {avantEnTete}
        {/* Un en-tête qui se casse en deux se lit mal, et c'est
            exactement ce qui arrivait aux PDF produits d'un téléphone. */}
        <tr style={{ whiteSpace: "nowrap" }}>
          {colonnes.map((c) => (
            <th
              key={c.cle}
              style={{ textAlign: COLONNE[c.cle].align, width: largeurs ? undefined : COLONNE[c.cle].largeur }}
            >
              {c.libelle}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lignes.map((l) => (
          <tr key={l.id}>
            {colonnes.map((c) => (
              <td key={c.cle} className={CLASSE[c.cle] || undefined}>
                {celluleDeLigne(c.cle, l, devise, avecUnite, equivalents, conversion)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/* ── Les totaux ──────────────────────────────────────────────────── */

/** « Soit 12,40 € » sous le total, une ligne par devise choisie. */
export const EquivalentsTotal: React.FC<{ total: number | null }> = ({ total }) => {
  const equivalents = useEquivalentsDuTotal();
  const conversion = useConversionDuDocument();
  if (total === null || !equivalents.length) return null;
  const tenue = deviseDeTenue();
  return (
    <div className="doc-totaux doc-totaux-equiv">
      {equivalents.map((d) => (
        <div key={d.code} className="l">
          <span className="doc-muted">Soit en {d.code}</span>
          <span className="doc-num doc-muted">{convertir(total, d)}</span>
        </div>
      ))}
      {/* Converti, le document dit à quel taux : c'est ce qui permet au
          client de vérifier, et au comptable de rapprocher. */}
      {conversion && (
        <div className="l">
          <span className="doc-muted">Taux appliqué</span>
          <span className="doc-num doc-muted">
            1 {conversion.code} ={" "}
            {conversion.taux.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} {tenue.symbole}
          </span>
        </div>
      )}
    </div>
  );
};

/**
 * Les totaux, dans le même ordre sur tous les modèles : le détail
 * (hors taxe, commission, TVA), le total, puis ce qui est déjà payé et
 * ce qui reste.
 *
 * Le Classique et le Bandeau détachaient le total dans un encadré posé
 * APRÈS ces lignes : on lisait « Déjà payé » et « Reste à payer » avant
 * de savoir combien coûtait la facture. Chaque modèle met désormais en
 * valeur la ligne `.grand` à sa façon, sans la déplacer.
 */
export const Totaux: React.FC<{
  totaux: TotauxDocument;
  devise: string;
}> = ({ totaux, devise: symbole }) => {
  const conversion = useConversionDuDocument();
  const m = (v: number) => montant(v, symbole, conversion);
  return (
    <div className="doc-totaux">
      {/* Le hors-taxe n'apparaît QUE si la TVA est affichée : sans elle,
        il répéterait le total mot pour mot. */}
      {totaux.horsTaxe !== null && (
        <div className="l">
          <span className="doc-muted">{totaux.libelleHorsTaxe}</span>
          <span className="doc-num">{m(totaux.horsTaxe)}</span>
        </div>
      )}
      {/* La commission se lit AVANT le total : deux lignes qui
        détaillent ce que le client paie, et dont la somme est
        exactement le total annoncé dessous. */}
      {totaux.commission && (
        <>
          {totaux.commission.prestation !== null && (
            <div className="l">
              <span className="doc-muted">{totaux.commission.libellePrestation}</span>
              <span className="doc-num">{m(totaux.commission.prestation)}</span>
            </div>
          )}
          <div className="l">
            <span className="doc-muted">{totaux.commission.libelle}</span>
            <span className="doc-num">{m(totaux.commission.montant)}</span>
          </div>
        </>
      )}
      {totaux.tva && (
        <div className="l">
          <span className="doc-muted">
            {totaux.libelleTva} {totaux.tva.taux} %
          </span>
          <span className="doc-num">{m(totaux.tva.montant)}</span>
        </div>
      )}
      {/* La ligne du total porte un nom, et non un rang : les modèles
        qui la mettent en valeur visaient `:last-child`, qui est la
        ligne « Déjà payé » dès qu un règlement est connu — le filet
        de l Épuré soulignait donc l acompte au lieu du total. */}
      <div className="l grand" style={{ fontSize: "12pt", fontWeight: 700 }}>
        <span>{totaux.libelleTotal}</span>
        <span className="doc-num">{montantOuTiret(totaux.total, symbole, conversion)}</span>
      </div>
      <EquivalentsTotal total={totaux.total} />
      {totaux.paye !== null && (
        <div className="l">
          <span className="doc-muted">
            {totaux.libellePaye}
            {totaux.modePaiement ? ` (${totaux.modePaiement})` : ""}
          </span>
          <span className="doc-num">{m(totaux.paye)}</span>
        </div>
      )}
      {/* « Solde 0 Ar » ne dit rien que le tampon « PAYÉ » et la ligne
        « Déjà payé » n'aient déjà dit, et c'est un zéro de plus à
        lire sur un document qui en compte assez. La ligne n'apparaît
        que lorsqu'il reste vraiment quelque chose. */}
      {totaux.reste !== null && totaux.reste > 0 && (
        <div className="l reste">
          <span className="doc-muted">{totaux.libelleReste}</span>
          <span className="doc-num">{m(totaux.reste)}</span>
        </div>
      )}
    </div>
  );
};

/* ── Bas de page ─────────────────────────────────────────────────── */

export const introMontantEnLettres = (type: Document["type"]) => {
  // Un bon de commande ou un avoir n'est pas une facture : la phrase
  // s'accorde avec ce que la pièce est vraiment.
  if (type === "achat" || type === "commande")
    return "Arrêté le présent bon de commande à la somme de";
  if (type === "avoir") return "Arrêté le présent avoir à la somme de";
  return `Arrêtée la présente ${type === "devis" ? "offre" : type === "recu" ? "quittance" : "facture"} à la somme de`;
};

export const MontantEnLettres: React.FC<{
  texte: string | null;
  type: Document["type"];
  /** Réécrite sur la feuille en mode libre. */
  intro?: string;
}> = ({ texte, type, intro }) => {
  if (!texte) return null;
  return (
    <p className="doc-lettres">
      {intro ?? introMontantEnLettres(type)} <b>{texte}</b>.
    </p>
  );
};

export const Mentions: React.FC<{ texte: string | null }> = ({ texte }) =>
  texte ? <p className="doc-mentions">{texte}</p> : null;

/**
 * Où payer — Mobile Money, virement.
 *
 * Le titre ne vit pas sans ses lignes : rien de saisi, rien du tout,
 * pas d'intitulé orphelin au-dessus d'un vide.
 */
export const TITRE_PAIEMENT = "Coordonnées de paiement";

export const CoordonneesPaiement: React.FC<{ lignes: string[] | null; titre?: string }> = ({
  lignes,
  titre = TITRE_PAIEMENT,
}) =>
  lignes && lignes.length > 0 ? (
    <div className="doc-paiement">
      {titre && <h5>{titre}</h5>}
      {lignes.map((l) => (
        <div key={l}>{l}</div>
      ))}
    </div>
  ) : null;

export const Signature: React.FC<{ signatures: Signatures | null }> = ({ signatures }) => {
  const visa = useVisaDuDocument();
  if (!signatures) return null;
  const { cachet, signature } = visa ?? {};
  const ligneDroite = (
    <div className="ligne" style={{ textAlign: "right" }}>
      {signatures.droite}
    </div>
  );
  return (
    <div className="doc-signatures doc-insecable" style={{ marginTop: "6mm" }}>
      {/* Sans signature du client, la place reste vide, sans filet : celle
          de l'entreprise garde sa colonne, à droite. */}
      {signatures.gauche ? <div className="ligne">{signatures.gauche}</div> : <div />}
      {/* Sans image, la ligne reste exactement celle d'avant : rien ne bouge
          sur les factures des boutiques qui n'ont ni cachet ni signature. */}
      {cachet || signature ? (
        <div className="doc-signature-droite">
          <div className="doc-visa" aria-hidden="true">
            {cachet && (
              <img
                className="doc-visa-cachet"
                src={cachet.src}
                alt=""
                style={{ opacity: cachet.opacite }}
              />
            )}
            {signature && (
              <img
                className={`doc-visa-signature${cachet ? " doc-visa-signature--sur" : ""}`}
                src={signature.src}
                alt=""
                style={{ opacity: signature.opacite }}
              />
            )}
          </div>
          {ligneDroite}
        </div>
      ) : (
        ligneDroite
      )}
    </div>
  );
};
