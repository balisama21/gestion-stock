import React, { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Search, Wallet } from "lucide-react";
import type { CapitalSummary } from "../types";
import { mouvementsTresorerie, type PiecesTresorerie } from "../lib/mouvementsTresorerie";
import { formatCurrency } from "../utils/formulas";
import { Modal } from "./shared/Modal";
import { dateLocale } from "../features/dashboard-v2/lib/format";

const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const taille = 40;

export default function ReleveTresorerie({
  capital,
  pieces,
  fermer,
}: {
  capital: CapitalSummary;
  pieces: PiecesTresorerie;
  fermer: () => void;
}) {
  const [texte, chercher] = useState("");
  const [sens, choisir] = useState("Tout");
  const [limite, afficher] = useState(taille);
  const lignes = useMemo(() => mouvementsTresorerie(pieces), [pieces]);
  const filtre = normaliser(texte);
  const visibles = useMemo(
    () =>
      lignes.filter((m) => {
        if ((sens === "Entrées" && m.montant < 0) || (sens === "Sorties" && m.montant > 0))
          return false;
        return (
          !filtre ||
          normaliser([m.poste, m.reference, m.detail, m.date, m.montant].join(" ")).includes(filtre)
        );
      }),
    [lignes, filtre, sens],
  );
  const actif = !!filtre || sens !== "Tout";
  const entrees = capital.apportsTotal + capital.ventesTotalEncaisse;
  const sorties =
    capital.achatsTotal +
    capital.depensesVendeursTotal +
    capital.remboursementsTotal +
    capital.salairesTotal;
  const solde = capital.tresorerieGlobaleActuelle;
  return (
    <Modal
      open
      onClose={fermer}
      size="3xl"
      title="Détail de la trésorerie"
      icon={<Wallet size={18} />}
      enTeteEnLigne
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-muted p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>Solde actuel</strong>
            <strong className={"text-xl tabular-nums " + (solde < 0 ? "t-danger" : "t-success")}>
              {formatCurrency(solde)}
            </strong>
          </div>
          <dl className="mt-3 grid gap-2 border-t border-border pt-3 text-sm sm:grid-cols-3">
            {(
              [
                ["Capital initial", capital.capitalInitial],
                ["Entrées", entrees],
                ["Sorties", sorties],
              ] as const
            ).map(([titre, montant]) => (
              <div className="flex flex-wrap justify-between gap-1 sm:block" key={titre}>
                <dt className="text-muted-foreground">{titre}</dt>
                <dd className="font-medium tabular-nums">{formatCurrency(montant)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="relative min-w-0 flex-[1_1_16rem]">
            <Search
              size={16}
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              className="app-field"
              style={{ paddingLeft: 38 }}
              aria-label="Rechercher un mouvement"
              placeholder="Référence, libellé, montant…"
              value={texte}
              onChange={(e) => {
                chercher(e.target.value);
                afficher(taille);
              }}
            />
          </label>
          <div role="group" aria-label="Sens du mouvement" className="flex flex-wrap gap-1">
            {["Tout", "Entrées", "Sorties"].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={sens === t}
                className={
                  "min-h-11 rounded-xl px-3 text-sm font-medium " +
                  (sens === t
                    ? "bg-success-soft t-success"
                    : "text-muted-foreground hover:bg-muted")
                }
                onClick={() => {
                  choisir(t);
                  afficher(taille);
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {visibles.length} mouvement{visibles.length > 1 ? "s" : ""}{" "}
          {actif
            ? "· Total filtré " + formatCurrency(visibles.reduce((a, m) => a + m.montant, 0))
            : "· Depuis l’ouverture de la boutique"}
        </p>
        {!visibles.length && (
          <p className="py-5 text-center text-sm">
            {actif
              ? "Aucun mouvement ne correspond."
              : "Aucun mouvement en plus du capital initial."}
          </p>
        )}
        <ul className="divide-y divide-border">
          {visibles.slice(0, limite).map((m, i) => {
            const entree = m.montant > 0,
              Icon = entree ? ArrowDownLeft : ArrowUpRight;
            return (
              <li key={m.id}>
                {(i === 0 || visibles[i - 1].date !== m.date) && (
                  <h3 className="pt-3 text-xs font-semibold text-muted-foreground">
                    {m.date
                      ? dateLocale(m.date).toLocaleDateString("fr-FR", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })
                      : "Date du mouvement non renseignée"}
                  </h3>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span
                    className={
                      "grid h-8 w-8 shrink-0 place-items-center rounded-xl " +
                      (entree ? "bg-success-soft t-success" : "bg-danger-soft t-danger")
                    }
                  >
                    <Icon aria-hidden="true" size={17} />
                  </span>
                  <div className="min-w-0 flex-[1_1_8rem] break-words text-sm">
                    <span className="font-medium">
                      {m.poste}
                      {m.reference && " · " + m.reference}
                    </span>
                    {m.detail && <p className="mt-0.5 text-xs text-muted-foreground">{m.detail}</p>}
                  </div>
                  <span
                    className={
                      "ml-auto text-sm font-medium tabular-nums " + (entree ? "t-success" : "")
                    }
                  >
                    {entree ? "+" : "−"} {formatCurrency(Math.abs(m.montant))}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
        {limite < visibles.length && (
          <button
            type="button"
            className="app-btn-secondary w-full"
            onClick={() => afficher(limite + taille)}
          >
            Voir plus de mouvements
          </button>
        )}
      </div>
    </Modal>
  );
}
