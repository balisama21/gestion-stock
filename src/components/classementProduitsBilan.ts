/** Unités de base déjà normalisées par les lignes de ventes et d'achats. */
export type LigneQuantiteBilan = {
  productId?: string | null;
  designation: string;
  quantite: number;
};

export type ProduitClasseBilan = {
  cle: string;
  nom: string;
  unite: string | null;
  quantite: number;
};

type Fiche = { displayName: string; designation: string; unite: string | null };

/** Classe sans modifier les lignes ni convertir une seconde fois les conditionnements. */
export function classerProduitsBilan(
  lignes: readonly LigneQuantiteBilan[],
  catalogue: ReadonlyMap<string, Fiche>,
): ProduitClasseBilan[] {
  const totaux = new Map<string, ProduitClasseBilan>();
  for (const { productId, designation, quantite } of lignes) {
    if (!Number.isFinite(quantite) || quantite <= 0) continue;
    const nomLigne = designation?.trim() || "";
    if (!productId && !nomLigne) continue;
    const fiche = productId ? catalogue.get(productId) : undefined;
    const cle = productId ? `produit:${productId}` : `libelle:${nomLigne.toLocaleLowerCase("fr")}`;
    const precedent = totaux.get(cle);
    totaux.set(cle, {
      cle,
      nom:
        fiche?.displayName?.trim() || fiche?.designation?.trim() || nomLigne || "Produit archivé",
      unite: fiche?.unite?.trim() || null,
      quantite: (precedent?.quantite ?? 0) + quantite,
    });
  }
  return [...totaux.values()]
    .sort(
      (a, b) =>
        b.quantite - a.quantite || a.nom.localeCompare(b.nom, "fr") || a.cle.localeCompare(b.cle),
    )
    .slice(0, 5);
}
