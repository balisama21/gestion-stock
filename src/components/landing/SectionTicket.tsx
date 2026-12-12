import React from "react";
import { FileText, ImageIcon, Printer } from "lucide-react";
import { TicketImprime } from "./TicketImprime";
import "./section-ticket.css";

const FORMATS = [
  { Icone: Printer, titre: "Ticket thermique", detail: "58 ou 80 mm", teinte: "ticket" },
  { Icone: FileText, titre: "Facture A4", detail: "Fichier PDF", teinte: "pdf" },
  { Icone: ImageIcon, titre: "Reçu en image", detail: "À envoyer par message", teinte: "image" },
] as const;

export const SectionTicket: React.FC = () => (
  <section className="reglure section-ticket" aria-labelledby="titre-section-ticket">
    <div className="section-ticket__grille">
      <div className="section-ticket__texte">
        <p className="section-ticket__repere">Tickets et factures</p>
        <h2 className="titre-section section-ticket__titre" id="titre-section-ticket">
          Une vente.<br />
          Un ticket prêt<span>.</span>
        </h2>
        <p className="section-ticket__intro">
          Une fois la vente enregistrée, choisissez le format qui convient à votre client.
        </p>

        <ul className="section-ticket__formats" aria-label="Formats disponibles" role="list">
          {FORMATS.map(({ Icone, titre, detail, teinte }) => (
            <li key={titre}>
              <span className={`section-ticket__icone section-ticket__icone--${teinte}`}>
                <Icone size={21} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span className="section-ticket__format-nom">{titre}</span>
              <span className="section-ticket__format-detail">{detail}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="section-ticket__presentation">
        <TicketImprime />
      </div>
    </div>
  </section>
);
