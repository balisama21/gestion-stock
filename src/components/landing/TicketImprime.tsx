import React from "react";

const ARTICLES = [
  { nom: "Huile 5 L", quantite: 2, prixUnitaire: 25_000 },
  { nom: "Savon 200 g", quantite: 3, prixUnitaire: 4_000 },
  { nom: "Riz local 1 kg", quantite: 1, prixUnitaire: 3_000 },
] as const;

const REFERENCE = "000184";
const ESPECES_RECUES = 70_000;
const TOTAL = ARTICLES.reduce((somme, a) => somme + a.quantite * a.prixUnitaire, 0);
const QUANTITE = ARTICLES.reduce((somme, a) => somme + a.quantite, 0);
const montant = new Intl.NumberFormat("fr-FR");
const ariary = (n: number) => `${montant.format(n)} Ar`;

// Code 39 du numéro d'exemple, uniquement dans l'illustration publique.
const MOTIFS_CODE_39: Record<string, number> = {
  "0": 0x034, "1": 0x121, "4": 0x031, "8": 0x124, "*": 0x094,
};
const BARRES = (() => {
  let x = 10;
  const traits: { x: number; width: number }[] = [];
  for (const caractere of `*${REFERENCE}*`) {
    for (let i = 0; i < 9; i++) {
      const width = MOTIFS_CODE_39[caractere] & (1 << (8 - i)) ? 3 : 1;
      if (i % 2 === 0) traits.push({ x, width });
      x += width;
    }
    x += 1;
  }
  return { traits, largeur: x + 9 };
})();

/** Ticket fictif propre à la landing page ; n'est pas utilisé à l'impression. */
export const TicketImprime: React.FC = () => (
  <div className="ticket-demo">
    <article className="ticket-demo__papier" aria-label="Ticket de caisse fictif de l’Épicerie du Centre">
      <header className="ticket-demo__entete">
        <p className="ticket-demo__enseigne">Épicerie du Centre</p>
        <p>Antananarivo · Madagascar</p>
      </header>

      <div className="ticket-demo__identite">
        <p>Ticket de caisse <strong>N° {REFERENCE}</strong></p>
        <p><time dateTime="2026-12-06T14:37:00+03:00">06/12/2026 · 14:37</time><span>Caisse 01</span></p>
      </div>

      <table className="ticket-demo__articles" aria-label="Articles du ticket">
        <thead>
          <tr><th scope="col">Article</th><th scope="col">Montant</th></tr>
        </thead>
        <tbody>
          {ARTICLES.map(({ nom, quantite, prixUnitaire }) => (
            <tr key={nom}>
              <th scope="row">{nom}<small>{quantite} × {ariary(prixUnitaire)}</small></th>
              <td>{ariary(quantite * prixUnitaire)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ticket-demo__totaux">
        <div className="ticket-demo__total-principal"><dt>Total</dt><dd>{ariary(TOTAL)}</dd></div>
        <div><dt>Espèces reçues</dt><dd>{ariary(ESPECES_RECUES)}</dd></div>
        <div><dt>Monnaie rendue</dt><dd>{ariary(ESPECES_RECUES - TOTAL)}</dd></div>
      </dl>

      <footer className="ticket-demo__pied">
        <p>{QUANTITE} articles · Merci pour votre visite</p>
        <svg width="148" height="30" viewBox={`0 0 ${BARRES.largeur} 30`} aria-hidden="true" focusable="false" shapeRendering="crispEdges">
          {BARRES.traits.map(({ x, width }) => <rect key={x} x={x} width={width} height="30" fill="currentColor" />)}
        </svg>
      </footer>
    </article>
    <svg aria-hidden="true" viewBox="0 0 300 7" width="100%" height="7" preserveAspectRatio="none" className="ticket-demo__bord">
      <path
        d="M0 0h300l-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7-7.5-7-7.5 7Z"
        fill="var(--ticket-demo-papier)"
      />
    </svg>
  </div>
);
