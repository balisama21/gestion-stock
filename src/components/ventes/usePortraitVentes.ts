import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import type { PortraitVentesActif } from "./portraitVentes";

const TAILLE_MAX = 256 * 1024;
const CHEMIN = /^[0-9a-f-]{36}\/habillage\/ventes\/portrait-v5\.webp$/i;

/**
 * Télécharge avec la session Supabase du membre, jamais via une URL
 * publique ou partagée. L'adresse locale et l'ancienne requête sont
 * invalidées dès que la boutique ou le compte change.
 */
export function usePortraitVentes(portrait?: PortraitVentesActif): string | undefined {
  const chemin = portrait?.chemin;
  const identite = portrait?.utilisateurId;
  const [image, definirImage] = useState<{ identite: string; chemin: string; url: string }>();

  useEffect(() => {
    if (!identite || !chemin || !CHEMIN.test(chemin)) return;
    const controle = new AbortController();
    let url: string | undefined;
    void (async () => {
      try {
        const { data, error } = await supabase.storage
          .from("documents")
          .download(chemin, {}, { signal: controle.signal, cache: "no-store" });
        if (controle.signal.aborted || error || !data || data.type !== "image/webp" ||
            data.size === 0 || data.size > TAILLE_MAX) return;
        url = URL.createObjectURL(data);
        const illustration = new Image();
        illustration.src = url;
        await illustration.decode();
        if (!controle.signal.aborted) definirImage({ identite, chemin, url });
      } catch {
        // Rien ne bloque Ventes : l'illustration standard reste affichée.
        if (url) {
          URL.revokeObjectURL(url);
          url = undefined;
        }
      }
    })();
    return () => {
      controle.abort();
      if (url) URL.revokeObjectURL(url);
      url = undefined;
      definirImage((courante) =>
        courante?.identite === identite && courante.chemin === chemin ? undefined : courante);
    };
  }, [identite, chemin]);

  return image && image.identite === identite && image.chemin === chemin ? image.url : undefined;
}
