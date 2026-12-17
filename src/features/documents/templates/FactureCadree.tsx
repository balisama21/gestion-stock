import React from "react";
import {
  CoordonneesPaiement,
  Mentions,
  Signature,
  TableauLignes,
  Totaux,
} from "../parts/blocs";
import { Ressort, TeteSuite, type ProprietesModele } from "../parts/squelette";
import type { ColonneDocument } from "../lib/buildDocument";

export type ImagesOptique = { photo?: string; logo?: string };
const intitulés = {
  quantite: "Nombre\nIsany",
  designation: "Désignation\nKarazany",
  prixUnitaire: "Prix unitaire\nVidin’ny iray",
  total: "Montant\nVidiny",
} as const;

export const FactureCadree: React.FC<ProprietesModele & { optique?: ImagesOptique }> = ({
  document: d,
  lignes,
  premiere,
  derniere,
  pagination,
  optique,
}) => {
  const c = d.factureCadree;
  const e = d.emetteur;
  const logo = optique?.logo || e.logoUrl;
  const pied = !optique && d.piedDePage;
  const colonnes: ColonneDocument[] = optique
    ? (["quantite", "designation", "prixUnitaire", "total"] as const).map((cle) => ({
        cle,
        libelle: intitulés[cle],
        personnalise: true,
      }))
    : [...d.colonnes].sort((a, b) => (a.cle === "quantite" ? -1 : b.cle === "quantite" ? 1 : 0));

  // Les mêmes axes pilotent les articles, les repères et le total.
  // La règle de largeur du tableau commun reste inchangée pour les autres modèles.
  const poids = colonnes.map((colonne) =>
    colonne.cle === "designation" ? 42 : colonne.cle === "quantite" ? 14 : 22,
  );
  const somme = poids.reduce((a, b) => a + b, 0);
  const largeurs = poids.map((p) => p * 100 / somme);
  const totalColonnes = Math.min(2, largeurs.length);
  const debutTotaux = Math.max(1, largeurs.length - totalColonnes + 1);
  const rapportTotaux = totalColonnes === 2
    ? largeurs[debutTotaux - 1] / largeurs.slice(-2).reduce((a, b) => a + b) * 100
    : 50;
  const grille = {
    "--cadre-colonnes": largeurs.map((l) => `${l}%`).join(" ") || "100%",
    "--cadre-debut-totaux": debutTotaux,
    "--cadre-largeur-libelle": `${rapportTotaux}%`,
  } as React.CSSProperties;

  return (
    <div className={`doc-pad doc-grow cadre-facture${optique ? " cadre-facture--optique" : ""}`} style={grille}>
      {premiere ? (
        <div data-doc="tete" className="cadre-entete">
          {optique?.photo && (
            <img className="cadre-devanture" src={optique.photo} alt="Devanture de la boutique" />
          )}
          <div className="cadre-emetteur">
            {logo && <img className="cadre-logo" src={logo} alt="" />}
            {!optique?.logo && (!e.logoSeul || !logo) && (
              <div className="cadre-nom">{e.nom || e.initiales}</div>
            )}
            {e.sousTitre && <p className="cadre-activite">{e.sousTitre}</p>}
            {e.lignes.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
            {e.nif && <div className="cadre-fiscal">{e.nif}</div>}
          </div>
          <div className="cadre-client">
            <div>
              Date : <strong>{c?.date}</strong>
            </div>
            <div>
              Client : <strong>{c?.client.nom ?? d.destinataire.nom}</strong>
            </div>
            {c?.client.entreprise && (
              <div data-entreprise>
                {(optique || c.client.matricule) && (
                  <div>
                    Numéro matricule : <strong>{c.client.matricule || "……………………"}</strong>
                  </div>
                )}
                <div>
                  Société : <strong>{c.client.societe || "……………………"}</strong>
                </div>
              </div>
            )}
            {!optique &&
              d.destinataire.champs
                ?.filter((x) => x.cle !== "tiers.contact")
                .map((x) => <div key={x.cle}>{x.valeur}</div>)}
          </div>
          <div className="cadre-reference">
            {optique ? "Facture" : d.titre} N° <strong>{d.numero}</strong>
            {!optique &&
              d.meta
                .filter((m) => !["Date", "N°"].includes(m.libelle))
                .map((m, i) => (
                  <small key={i}>
                    {m.libelle} : {m.valeur}
                  </small>
                ))}
          </div>

        </div>
      ) : (
        <TeteSuite document={d} pagination={pagination} />
      )}

      <div className="cadre-table" data-doc="tableau">
        <TableauLignes
          lignes={lignes}
          colonnes={colonnes}
          devise={d.devise}
          largeurs={largeurs}
          avantEnTete={optique && premiere && d.mentions && colonnes.length === 4 ? (
            <tr className="cadre-conditions-optique">
              <td className="cadre-angle-vide" />
              <td>Ny entana efa lafo dia tsy azo averina na soloina intsony.</td>
              <td colSpan={2}>Nos marchandises vendues ne sont ni reprises ni échangées.</td>
            </tr>
          ) : null}
        />
      </div>

      {derniere ? (
        <div data-doc="cloture" className={`doc-cloture cadre-cloture${pied ? " cadre-cloture--avec-pied" : ""}`}>
          <div className="cadre-bas-tableau">
            {optique && colonnes.length === 4 && (
              <>
                <div className="cadre-quantite-vide" aria-hidden="true" />
                <div className="cadre-reperes-optiques">
                  <span>Monture</span>
                  <span>Verre de loin</span>
                  <span>Verre de près</span>
                  <span className="cadre-indente">Blanc organiques</span>
                  <span className="cadre-indente">Antireflets</span>
                  <span className="cadre-indente">Photochromiques avec anti-reflet</span>
                  <span className="cadre-indente">Teinté</span>
                  <span className="cadre-indente">Polycarbonates</span>
                  <span className="cadre-indente">Anti-blue</span>
                  <span className="cadre-indente">Antireflet blue</span>
                  <span className="cadre-a-droite">Progressif</span>
                  <span className="cadre-a-droite">Double foyer</span>
                </div>
                {[0, 1].map((i) => (
                  <div className="cadre-colonne-pointillee" aria-hidden="true" key={i}>
                    {Array.from({ length: 15 }, (_, j) => <span key={j} />)}
                  </div>
                ))}
                <div className="cadre-mesures-etiquettes" aria-label="Mesures optiques à compléter">
                  {["Types", "OD", "OG"].map((v) => <span key={v}>{v}</span>)}
                </div>
                <div className="cadre-optique">
                  {["SP", "CL", "AXE", "ADD", "", "", "", "", "", "", "", ""].map(
                    (v, i) => <span key={i}>{v}</span>,
                  )}
                </div>
              </>
            )}
            <div className="cadre-totaux">
              {optique && c?.client.entreprise && (
                <div className="cadre-jusqua" data-entreprise>
                  <span>Jusqu’à 10%</span><span aria-hidden="true" />
                </div>
              )}
              <Totaux totaux={d.totaux} devise={d.devise} />
            </div>
          </div>
          {!optique && <Mentions texte={d.mentions} />}
          <CoordonneesPaiement lignes={d.coordonneesPaiement} />
          {d.montantEnLettres && (
            <div className="cadre-lettres">
              <div className="cadre-lettres-premiere">
                <span>La présente facture est arrêtée à la somme de :</span>
                <div className="cadre-pointilles"><strong>{d.montantEnLettres}.</strong></div>
              </div>
              <div className="cadre-pointilles" aria-hidden="true">&nbsp;</div>
            </div>
          )}
          <Signature
            signatures={
              d.signatures ? {
                gauche: optique ? "Signature du client" : d.signatures.gauche || "Signature du client",
                droite: optique ? "Signature du commerçant(e)" : d.signatures.droite,
              } : null
            }
          />
          {pied && (
            <>
              <Ressort />
              <footer>{pied}</footer>
            </>
          )}
          {pagination && <small className="cadre-pagination">{pagination}</small>}
        </div>
      ) : (
        pagination && <small className="cadre-pagination">{pagination}</small>
      )}
    </div>
  );
};
