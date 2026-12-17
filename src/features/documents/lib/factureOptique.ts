import { DOMAINES_PAR_DEFAUT, normaliserHote } from "../../../lib/marque";
import { lireValeurs } from "../../../lib/champsPersonnalises";
import type { Database } from "../../../lib/database.types";

type Client = Database["public"]["Tables"]["clients"]["Row"];
export type FactureOptique = { boutiqueId: string; version: "v1" };
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function lireFactureOptique(v: unknown): FactureOptique | undefined {
  if (
    !v ||
    typeof v !== "object" ||
    !("boutiqueId" in v) ||
    !("version" in v) ||
    typeof v.boutiqueId !== "string" ||
    !UUID.test(v.boutiqueId) ||
    v.version !== "v1"
  )
    return;
  return { boutiqueId: v.boutiqueId, version: v.version };
}

export function boutiqueFactureOptique(
  boutique: { id: string; marque_id?: string | null } | null,
  hote: string,
): string | undefined {
  if (
    !boutique ||
    boutique.marque_id !== null ||
    !DOMAINES_PAR_DEFAUT.includes(normaliserHote(hote))
  )
    return;
  return boutique.id;
}

const propre = (v: string | null | undefined) => v?.trim() || "";
export function clientPourFactureCadree(
  client: Client | null | undefined,
  nomLibre?: string | null,
) {
  const societe = propre(client?.entreprise);
  const entreprise =
    client?.type_client === "entreprise" ||
    Boolean(societe && (!client?.type_client || client.type_client === "revendeur"));
  const matricule = entreprise && client ? lireValeurs(client.champs_perso).numero_matricule : null;
  return {
    nom:
      propre([client?.prenom, client?.nom].filter(Boolean).join(" ")) ||
      propre(nomLibre) ||
      societe ||
      "Client comptoir",
    entreprise,
    societe: entreprise ? societe : "",
    matricule: typeof matricule === "string" ? propre(matricule) : "",
  };
}
