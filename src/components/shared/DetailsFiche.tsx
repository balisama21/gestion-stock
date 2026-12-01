import React from "react";
import type { DetailField } from "./DataList";
import "./details-fiche.css";

/** Values and permissions remain owned by the calling screen. */
export function DetailsFiche({
  fields,
  children,
}: {
  fields: DetailField[];
  children?: React.ReactNode;
}) {
  const principal = fields.find((f) => f.prominent);
  const groupes = new Map<string, DetailField[]>();
  for (const field of fields) {
    if (field === principal) continue;
    const groupe = field.group ?? "Informations";
    groupes.set(groupe, [...(groupes.get(groupe) ?? []), field]);
  }
  return (
    <div className="detail-fiche">
      {principal && (
        <div className="detail-fiche-montant">
          <p>{principal.label}</p>
          <div>{principal.value}</div>
        </div>
      )}
      {children && <div className="detail-fiche-contenu">{children}</div>}
      {Array.from(groupes, ([titre, champs]) => (
        <section className="detail-fiche-section" key={titre}>
          <h3>{titre}</h3>
          <dl className="detail-fiche-grille">
            {champs.map((f, i) => (
              <div key={`${f.label}-${i}`}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
