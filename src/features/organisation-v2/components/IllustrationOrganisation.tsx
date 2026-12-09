import React from "react";
import type { OngletOrg } from "../contexte";

/** Des repères dessinés pour les quatre vues, jamais porteurs d'information. */
export function IllustrationOrganisation({ onglet }: { onglet: OngletOrg }) {
  return (
    <svg className="org-illustration" viewBox="0 0 151 100" aria-hidden="true" focusable="false">
      <path
        d="M23 79c-10-19 0-46 26-55 27-9 58-19 78 8 19 26 4 54-14 56H51c-15 0-24-3-28-9Z"
        fill="var(--org-art-wash)"
      />
      <path
        className="org-art-detail"
        d="M21 33h14m-7-7v14m99 15h13m-6.5-6.5v13M32 80h10"
        strokeWidth="2.6"
        strokeLinecap="round"
        fill="none"
      />
      {onglet === "apercu" && (
        <>
          <g transform="rotate(-8 76 48)">
            <rect x="46" y="16" width="62" height="65" rx="11" className="org-art-paper" />
            <rect x="57" y="28" width="18" height="15" rx="3" className="org-art-block" />
            <rect
              x="80"
              y="28"
              width="17"
              height="15"
              rx="3"
              className="org-art-detail"
              stroke="none"
            />
            <rect x="57" y="49" width="40" height="9" rx="3" className="org-art-block" />
            <rect x="57" y="64" width="26" height="6" rx="3" className="org-art-block" />
          </g>
          <circle cx="108" cy="72" r="15" className="org-art-stamp" />
          <path d="m101 72 5 5 8-8" className="org-art-check" />
        </>
      )}
      {onglet === "taches" && (
        <g transform="rotate(-7 81 50)">
          <rect x="49" y="18" width="62" height="66" rx="10" className="org-art-paper" />
          <rect x="65" y="12" width="30" height="15" rx="5" className="org-art-stamp" />
          <rect x="58" y="36" width="15" height="15" rx="4" className="org-art-stamp" />
          <path d="m61 43 3 3 6-7" className="org-art-check" />
          <rect x="58" y="60" width="15" height="15" rx="4" className="org-art-block" />
          <path
            d="M81 43h19M81 67h15"
            className="org-art-detail"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      )}
      {onglet === "agenda" && (
        <g transform="rotate(-7 80 50)">
          <rect x="43" y="22" width="72" height="61" rx="10" className="org-art-paper" />
          <path
            d="M53 22h52a10 10 0 0 1 10 10v9H43v-9a10 10 0 0 1 10-10Z"
            className="org-art-stamp"
          />
          <path
            d="M60 17v12m38-12v12"
            className="org-art-detail"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M58 52h5m13 0h5m13 0h5m-41 13h5m13 0h5m13 0h5"
            className="org-art-detail"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <rect x="71" y="59" width="16" height="13" rx="4" className="org-art-stamp" />
        </g>
      )}
      {onglet === "rappels" && (
        <>
          <circle cx="80" cy="50" r="34" className="org-art-paper" />
          <path
            d="M67 66h26c2.5 0 3-2.7 1.5-4.1-4-3.8-4.5-8.5-4.5-14.9a10 10 0 0 0-20 0c0 6.4-.5 11.1-4.5 14.9-1.6 1.5-1 4.1 1.5 4.1Z"
            className="org-art-stamp"
          />
          <path
            d="M75 71a5 5 0 0 0 10 0M59 40c0-6 4-11 8-14m35 14c0-6-4-11-8-14"
            className="org-art-detail"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="108" cy="25" r="8" className="org-art-detail" />
        </>
      )}
    </svg>
  );
}
