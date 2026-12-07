import React, { useMemo, useState } from "react";
import { resteDuCommande } from "../lib/commandes";
import { Banknote, Check, CreditCard, History, ReceiptText, ShoppingBag } from "lucide-react";
import { formatCurrency, getSaleLabel } from "../utils/formulas";
import { PageHeader } from "./shared/PageHeader";
import { Modal } from "./shared/Modal";
import { ParcoursFiltres, ParcoursReperes, ParcoursSelect } from "./shared/ParcoursLecture";
import { Sale, Payment, Product } from "../types";
import type { Database } from "../lib/database.types";
import { useRechercheInitiale } from "../lib/cibleRecherche";
import { DateJour, Deux, Texte } from "./shared/Cellules";
import { useEcranTableau } from "../hooks/useEcranTableau";

type Order = Database["public"]["Tables"]["orders"]["Row"] & {
  client?: Database["public"]["Tables"]["clients"]["Row"] | null;
};

interface PaiementsARecevoirViewProps {
  sales: Sale[];
  orders: Order[];
  payments: Payment[];
  products: Product[];
  onAddPaymentToSale: (
    saleId: string,
    data: { montant: number; methode: string; reference: string | null; note: string | null },
  ) => Promise<{ error: string | null }>;
  onAddPaymentToOrder: (
    orderId: string,
    data: { montant: number; methode: string; reference: string | null; note: string | null },
  ) => Promise<{ error: string | null }>;
}

// Élément unifié : soit une vente, soit une commande, avec un reste à payer > 0.
interface Receivable {
  key: string;
  type: "vente" | "commande";
  id: string;
  label: string;
  clientLabel: string;
  date: string;
  total: number;
  paye: number;
  reste: number;
}

export const PaiementsARecevoirView: React.FC<PaiementsARecevoirViewProps> = ({
  sales,
  orders,
  payments,
  products,
  onAddPaymentToSale,
  onAddPaymentToOrder,
}) => {
  const [search, setSearch] = useState("");
  const [typeFiltre, setTypeFiltre] = useState<"tous" | Receivable["type"]>("tous");
  /** Sur PC, la liste devient un tableau ; sur téléphone, elle ne change pas. */
  const ecranTableau = useEcranTableau();
  // Une notification peut viser une ligne précise : la recherche
  // s'ouvre alors remplie dessus. Voir `src/lib/cibleRecherche.ts`.
  useRechercheInitiale("paiements", (texte) => {
    setSearch(texte);
    setTypeFiltre("tous");
  });
  const [selected, setSelected] = useState<Receivable | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("especes");
  const [paymentNote, setPaymentNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const receivables: Receivable[] = useMemo(() => {
    const fromSales: Receivable[] = sales
      .filter((s) => s.soldeDu > 0)
      .map((s) => ({
        key: `vente-${s.id}`,
        type: "vente",
        id: s.id,
        label: getSaleLabel(s, products),
        clientLabel: s.clientCredit || "Client comptoir",
        date: s.date,
        total: s.totalVente,
        paye: s.montantPaye,
        reste: s.soldeDu,
      }));

    const fromOrders: Receivable[] = orders
      .filter((o) => resteDuCommande(o) > 0)
      .map((o) => ({
        key: `commande-${o.id}`,
        type: "commande",
        id: o.id,
        label: o.numero,
        clientLabel: o.client?.nom || "Client non spécifié",
        date: o.created_at,
        total: o.montant_total,
        paye: o.montant_paye,
        reste: o.reste_a_payer ?? 0,
      }));

    return [...fromSales, ...fromOrders]
      .filter((r) => typeFiltre === "tous" || r.type === typeFiltre)
      .filter(
        (r) =>
          !search ||
          r.label.toLowerCase().includes(search.toLowerCase()) ||
          r.clientLabel.toLowerCase().includes(search.toLowerCase()),
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [sales, orders, products, search, typeFiltre]);

  const { totalARecevoir, ventesAEncaisser, commandesAEncaisser } = useMemo(
    () =>
      receivables.reduce(
        (acc, r) => {
          acc.totalARecevoir += r.reste;
          if (r.type === "vente") acc.ventesAEncaisser += r.reste;
          else acc.commandesAEncaisser += r.reste;
          return acc;
        },
        { totalARecevoir: 0, ventesAEncaisser: 0, commandesAEncaisser: 0 },
      ),
    [receivables],
  );
  const filtresActifs = Boolean(search) || typeFiltre !== "tous";

  const historyFor = (r: Receivable) =>
    payments
      .filter((p) => (r.type === "vente" ? p.saleId === r.id : p.orderId === r.id))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const openPaymentModal = (r: Receivable) => {
    setSelected(r);
    setPaymentAmount("");
    setPaymentMethod("especes");
    setPaymentNote("");
    setError(null);
    setShowPaymentModal(true);
  };

  const openHistoryModal = (r: Receivable) => {
    setSelected(r);
    setShowHistoryModal(true);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || saving) return; // anti double-clic
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      setError("Montant invalide.");
      return;
    }
    if (amount > selected.reste) {
      setError(`Montant trop élevé. Reste à payer : ${formatCurrency(selected.reste)}`);
      return;
    }
    setSaving(true);
    setError(null);
    const data = {
      montant: amount,
      methode: paymentMethod,
      reference: null,
      note: paymentNote || null,
    };
    const res =
      selected.type === "vente"
        ? await onAddPaymentToSale(selected.id, data)
        : await onAddPaymentToOrder(selected.id, data);
    setSaving(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setShowPaymentModal(false);
    setSelected(null);
  };

  return (
    <div className="parcours-page space-y-4">
      <PageHeader
        icon={<CreditCard className="w-5 h-5 t-danger" />}
        module="paiements"
        title="Paiements à recevoir"
        subtitle="Ventes et commandes qu'il vous reste à encaisser."
      />

      <ParcoursReperes
        page="paiements"
        items={[
          {
            label: "Total à recevoir",
            value: formatCurrency(totalARecevoir),
            detail: filtresActifs ? "Selon les filtres affichés" : "Toutes les créances ouvertes",
          },
          { label: "Sur les ventes", value: formatCurrency(ventesAEncaisser) },
          { label: "Sur les commandes", value: formatCurrency(commandesAEncaisser) },
        ]}
      />
      <ParcoursFiltres
        search={search}
        onSearch={setSearch}
        placeholder="Client, vente ou commande…"
        onReset={
          filtresActifs
            ? () => {
                setSearch("");
                setTypeFiltre("tous");
              }
            : undefined
        }
      >
        <ParcoursSelect
          label="Origine"
          value={typeFiltre}
          onChange={(valeur) => setTypeFiltre(valeur as "tous" | Receivable["type"])}
        >
          <option value="tous">Toutes les créances</option>
          <option value="vente">Ventes</option>
          <option value="commande">Commandes</option>
        </ParcoursSelect>
      </ParcoursFiltres>

      <section className="parcours-liste" aria-labelledby="paiements-creances">
        <header className="parcours-liste-entete flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-3 py-2.5">
          <h2 id="paiements-creances" className="text-sm font-semibold text-foreground">
            Créances à encaisser
          </h2>
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {receivables.length} {receivables.length === 1 ? "résultat" : "résultats"}
          </p>
        </header>
        {receivables.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <CreditCard className="mx-auto mb-3 h-10 w-10 text-muted-foreground opacity-30" />
            <p className="text-sm text-muted-foreground">
              {filtresActifs
                ? "Aucune créance ne correspond à ces filtres."
                : "Aucun paiement en attente. Tout est à jour."}
            </p>
          </div>
        ) : ecranTableau ? (
          /* ── Sur PC : un tableau ──
             Le reste dû en avant, et une barre qui dit d'un regard la
             part déjà réglée. « Recevoir » reste au bout de la ligne. */
          <div className="app-grille-cadre">
            <table className="app-grille">
              <thead>
                <tr>
                  <th scope="col">Créance</th>
                  <th scope="col">Client</th>
                  <th scope="col" style={{ width: "8.5rem" }}>
                    Date
                  </th>
                  <th scope="col" className="a-droite app-grille-large">
                    Total
                  </th>
                  <th scope="col" style={{ width: "10rem" }}>
                    Déjà réglé
                  </th>
                  <th scope="col" className="a-droite">
                    Reste dû
                  </th>
                  <th scope="col" aria-label="Actions" style={{ width: "10.5rem" }} />
                </tr>
              </thead>
              <tbody>
                {receivables.map((r) => {
                  const part = r.total > 0 ? Math.min(1, r.paye / r.total) : 0;
                  return (
                    <tr key={r.key}>
                      <td className="app-grille-principal">
                        <span className="app-grille-titre">{r.label}</span>
                        <div className="app-grille-sous">
                          {r.type === "vente" ? "Vente" : "Commande"}
                        </div>
                      </td>
                      <td>
                        <Texte valeur={r.clientLabel || null} />
                      </td>
                      <td>{r.date ? <DateJour iso={r.date.slice(0, 10)} locale="FR" /> : null}</td>
                      <td className="a-droite app-grille-large">
                        <Deux haut={formatCurrency(r.total)} />
                      </td>
                      <td>
                        <Deux
                          haut={formatCurrency(r.paye)}
                          bas={`${Math.round(part * 100)} % réglé`}
                        />
                        <span className="app-jauge" style={{ marginLeft: 0, width: "100%" }}>
                          <i
                            style={{
                              width: `${Math.round(part * 100)}%`,
                              background: "var(--success)",
                            }}
                          />
                        </span>
                      </td>
                      <td className="a-droite">
                        <Deux haut={formatCurrency(r.reste)} tonHaut="danger" />
                      </td>
                      <td className="a-droite">
                        <span className="inline-flex items-center gap-2">
                          <button
                            onClick={() => openHistoryModal(r)}
                            className="app-btn-icon h-9 w-9 shrink-0"
                            title="Historique des paiements"
                            aria-label="Historique des paiements"
                          >
                            <History className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => openPaymentModal(r)}
                            className="app-btn-primary shrink-0 text-xs"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            Recevoir
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="app-list" role="list" aria-label="Créances à encaisser">
            {receivables.map((r) => (
              <div
                key={r.key}
                role="listitem"
                className="app-list-row flex-wrap justify-between gap-x-3 gap-y-2 px-3 py-2.5"
              >
                <span className="flex min-w-0 flex-[1_1_11rem] items-center gap-2.5">
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"
                    aria-hidden="true"
                  >
                    {r.type === "vente" ? (
                      <ReceiptText className="size-4" />
                    ) : (
                      <ShoppingBag className="size-4" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="app-list-primary block">{r.label}</span>
                    <span className="app-list-secondary block">
                      {[r.type === "vente" ? "Vente" : "Commande", r.clientLabel]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {r.date && (
                      <span className="app-list-secondary block">
                        <DateJour iso={r.date.slice(0, 10)} locale="FR" />
                      </span>
                    )}
                  </span>
                </span>

                <span className="ml-auto flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1.5">
                  <span className="text-right">
                    <span className="app-list-amount block t-danger">
                      {formatCurrency(r.reste)}
                    </span>
                    <span className="app-list-secondary block">sur {formatCurrency(r.total)}</span>
                  </span>
                  <button
                    onClick={() => openHistoryModal(r)}
                    className="app-btn-icon h-9 w-9 shrink-0"
                    title="Historique des paiements"
                    aria-label="Historique des paiements"
                  >
                    <History className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => openPaymentModal(r)}
                    className="app-btn-primary shrink-0 text-xs"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    Recevoir
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Encaissement */}
      {showPaymentModal && selected && (
        <Modal
          open
          onClose={() => {
            setShowPaymentModal(false);
            setError(null);
          }}
          size="md"
          icon={<CreditCard className="h-4 w-4" />}
          title="Recevoir un paiement"
          description={`${selected.type === "vente" ? "Vente" : "Commande"} ${selected.label} — reste à payer ${formatCurrency(selected.reste)}`}
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  setError(null);
                }}
                className="app-btn-secondary"
              >
                Annuler
              </button>
              <button
                type="submit"
                form="receivable-payment-form"
                disabled={saving}
                className="app-btn-primary"
              >
                <Check className="h-4 w-4" />
                {saving ? "Enregistrement…" : "Confirmer le paiement"}
              </button>
            </>
          }
        >
          {error && (
            <div className="mb-4 rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-sm t-danger">
              {error}
            </div>
          )}

          <form id="receivable-payment-form" onSubmit={handleSubmitPayment} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Montant reçu
              </label>
              <input
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                max={selected.reste}
                className="app-field font-mono"
                placeholder="0"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Mode de paiement
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="app-field"
              >
                <option value="especes">Espèces</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="virement">Virement</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Note (optionnel)
              </label>
              <input
                type="text"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                className="app-field"
                placeholder="Référence, note..."
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Historique des encaissements */}
      {showHistoryModal && selected && (
        <Modal
          open
          onClose={() => setShowHistoryModal(false)}
          size="md"
          icon={<History className="h-4 w-4" />}
          title="Historique des paiements"
          description={`${selected.type === "vente" ? "Vente" : "Commande"} ${selected.label}`}
        >
          {historyFor(selected).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aucun paiement enregistré pour l'instant.
            </p>
          ) : (
            <div className="app-list">
              {historyFor(selected).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="app-list-primary block">{p.methode}</span>
                    <span className="app-list-secondary block">
                      {[new Date(p.createdAt).toLocaleString("fr-FR"), p.note]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="app-list-amount">{formatCurrency(p.montant)}</span>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};
