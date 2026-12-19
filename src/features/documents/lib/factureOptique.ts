import { DOMAINES_PAR_DEFAUT, normaliserHote } from "../../../lib/marque";
import { lireValeurs } from "../../../lib/champsPersonnalises";
import type { Database } from "../../../lib/database.types";

type Client = Database["public"]["Tables"]["clients"]["Row"];
export type EnteteFactureOptique = {
  activite: string;
  lignes: string[];
  nif: string;
  stat: string;
};
export type FactureOptique = {
  boutiqueId: string;
  version: "v1";
  entete?: EnteteFactureOptique;
};

function lireEntete(v: unknown): EnteteFactureOptique | undefined {
  if (!v || typeof v !== "object") return;
  const r = v as Record<string, unknown>;
  const ligne = (texte: unknown, max: number) =>
    typeof texte === "string" ? texte.trim().replace(/\s+/g, " ").slice(0, max) : "";
  const activite = ligne(r.activite, 80);
  const lignes = Array.isArray(r.lignes) ? r.lignes.slice(0, 4).map((l) => ligne(l, 90)).filter(Boolean) : [];
  const nif = ligne(r.nif, 40);
  const stat = ligne(r.stat, 50);
  return activite || lignes.length || nif || stat ? { activite, lignes, nif, stat } : undefined;
}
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
  const entete = "entete" in v ? lireEntete(v.entete) : undefined;
  return { boutiqueId: v.boutiqueId, version: v.version, ...(entete ? { entete } : {}) };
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

export type ClientFactureCadree = ReturnType<typeof clientPourFactureCadree>;

/** Seuls les champs imprimés du bloc encadré sont conservés, pas la fiche client. */
export function lireClientFactureCadree(v: unknown): ClientFactureCadree | undefined {
  if (!v || typeof v !== "object") return;
  const { nom, entreprise, societe, matricule } = v as Record<string, unknown>;
  if (typeof nom !== "string" || typeof entreprise !== "boolean" ||
      typeof societe !== "string" || typeof matricule !== "string") return;
  return { nom, entreprise, societe: entreprise ? societe : "", matricule: entreprise ? matricule : "" };
}
