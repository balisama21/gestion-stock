import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { DOMAINES_PAR_DEFAUT, normaliserHote } from "../../lib/marque";
import type { Fiche, PageComptes, PageConnectes, Session, SourceAnnuaire } from "./AnnuaireAdmin";

export function useAnnuaireAutorise(utilisateurId: string | null, candidatAdmin: boolean) {
  const [autorise, definirAutorise] = useState<string | null>(null);
  const tantana = typeof window !== "undefined" &&
    DOMAINES_PAR_DEFAUT.includes(normaliserHote(window.location.hostname));
  useEffect(() => {
    definirAutorise(null);
    if (!utilisateurId || !candidatAdmin || !tantana) return;
    const controle = new AbortController();
    void supabase.rpc("annuaire_admin_autorise").abortSignal(controle.signal).then(({ data, error }) => {
      if (!controle.signal.aborted && !error && data === true) definirAutorise(utilisateurId);
    }, () => {});
    return () => controle.abort();
  }, [utilisateurId, candidatAdmin, tantana]);
  return Boolean(utilisateurId && candidatAdmin && tantana && autorise === utilisateurId);
}

export const sourceAnnuaire: SourceAnnuaire = {
  async liste(q, filtre, page, signal) {
    const { data, error } = await supabase.rpc("annuaire_admin_comptes", {
      p_recherche: q, p_filtre: filtre, p_page: page,
    }).abortSignal(signal);
    if (error || !data) throw new Error("Liste indisponible");
    return data as unknown as PageComptes;
  },
  async connectes(q, page, signal) {
    const { data, error } = await supabase.rpc("annuaire_admin_selecteur", {
      p_recherche: q, p_page: page,
    }).abortSignal(signal);
    if (error || !data) throw new Error("Sélecteur indisponible");
    return data as unknown as PageConnectes;
  },
  async fiche(id, signal) {
    const { data, error } = await supabase.rpc("annuaire_admin_fiche", { p_compte_id: id }).abortSignal(signal);
    if (error) throw new Error("Fiche indisponible");
    return data as unknown as Fiche | null;
  },
  async ip(id, signal) {
    const { data, error } = await supabase.rpc("annuaire_admin_ip", { p_compte_id: id }).abortSignal(signal);
    if (error) throw new Error("Session indisponible");
    return data as unknown as Session | null;
  },
};
