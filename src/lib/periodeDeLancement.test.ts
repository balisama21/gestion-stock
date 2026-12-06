import { describe, expect, it } from "vitest";
import {
  DELAI_REPRISE_JOURS,
  echeanceEffective,
  gratuiteOuvreLesBoutiques,
  phaseGratuite,
} from "./periodeDeLancement";
import { boutiqueEstVerrouillee } from "./verrouillage";

/*
 * Les mêmes scénarios que le banc d'essai de la migration
 * (supabase/essais/gratuite_de_lancement.mjs) : l'interface et la base
 * doivent répondre pareil.
 */
const JOUR = 86_400_000;
const MAINTENANT = Date.UTC(2027, 0, 15, 12);
const il = (jours: number) => new Date(MAINTENANT - jours * JOUR).toISOString();
const dans = (jours: number) => new Date(MAINTENANT + jours * JOUR).toISOString();

const ESSAI_EXPIRE = { activation_status: "trial", trial_ends_at: il(40), abonnement_jusqu_au: null };
const MOIS_ECHU = { activation_status: "active", trial_ends_at: il(60), abonnement_jusqu_au: il(5) };
const VERROU_MANUEL = { activation_status: "locked", trial_ends_at: dans(10), abonnement_jusqu_au: null };

describe("phaseGratuite", () => {
  it("sans réglage, ou sans début : aucune gratuité", () => {
    expect(phaseGratuite(null, MAINTENANT)).toEqual({ phase: "aucune" });
    expect(phaseGratuite({ debut: null, fin: null }, MAINTENANT)).toEqual({ phase: "aucune" });
  });

  it("un début à venir n'ouvre encore rien", () => {
    expect(phaseGratuite({ debut: dans(5), fin: null }, MAINTENANT).phase).toBe("aucune");
  });

  it("sans fin : gratuité jusqu'à nouvel ordre", () => {
    expect(phaseGratuite({ debut: il(10), fin: null }, MAINTENANT)).toEqual({
      phase: "en-cours",
      fin: null,
    });
  });

  it("fin annoncée, pas encore atteinte : en cours, avec sa date", () => {
    const p = phaseGratuite({ debut: il(100), fin: dans(15) }, MAINTENANT);
    expect(p).toEqual({ phase: "en-cours", fin: new Date(dans(15)) });
  });

  it("fin passée depuis moins du délai : reprise, avec la date limite", () => {
    const p = phaseGratuite({ debut: il(100), fin: il(10) }, MAINTENANT);
    expect(p).toEqual({ phase: "reprise", abonnerAvant: new Date(dans(DELAI_REPRISE_JOURS - 10)) });
  });

  it("fin passée depuis plus du délai : plus rien", () => {
    expect(phaseGratuite({ debut: il(100), fin: il(31) }, MAINTENANT).phase).toBe("aucune");
  });
});

describe("boutiqueEstVerrouillee avec la gratuité", () => {
  const enCours = { debut: il(10), fin: null };

  it("ouvre un essai expiré et un mois échu pendant la gratuité", () => {
    expect(boutiqueEstVerrouillee(ESSAI_EXPIRE, enCours, MAINTENANT)).toBe(false);
    expect(boutiqueEstVerrouillee(MOIS_ECHU, enCours, MAINTENANT)).toBe(false);
  });

  it("laisse fermée une boutique verrouillée à la main", () => {
    expect(boutiqueEstVerrouillee(VERROU_MANUEL, enCours, MAINTENANT)).toBe(true);
  });

  it("garde tout ouvert pendant le délai de reprise, puis referme", () => {
    expect(boutiqueEstVerrouillee(ESSAI_EXPIRE, { debut: il(100), fin: il(10) }, MAINTENANT)).toBe(false);
    expect(boutiqueEstVerrouillee(ESSAI_EXPIRE, { debut: il(100), fin: il(31) }, MAINTENANT)).toBe(true);
  });

  it("sans gratuité, les règles habituelles", () => {
    expect(boutiqueEstVerrouillee(ESSAI_EXPIRE, null, MAINTENANT)).toBe(true);
    expect(gratuiteOuvreLesBoutiques(null, MAINTENANT)).toBe(false);
  });
});

describe("echeanceEffective", () => {
  const essai = new Date(il(40));

  it("rien à annoncer pendant la gratuité", () => {
    expect(echeanceEffective(essai, { debut: il(10), fin: null }, MAINTENANT)).toBeNull();
  });

  it("pendant la reprise, au plus tôt la fin du délai", () => {
    const etat = { debut: il(100), fin: il(10) };
    expect(echeanceEffective(essai, etat, MAINTENANT)).toEqual(
      new Date(dans(DELAI_REPRISE_JOURS - 10)),
    );
    // Une échéance plus lointaine que le délai reste la sienne.
    const lointaine = new Date(dans(60));
    expect(echeanceEffective(lointaine, etat, MAINTENANT)).toEqual(lointaine);
  });

  it("une activation à vie n'a jamais d'échéance", () => {
    expect(echeanceEffective(null, { debut: il(100), fin: il(10) }, MAINTENANT)).toBeNull();
  });

  it("sans gratuité, l'échéance telle quelle", () => {
    expect(echeanceEffective(essai, null, MAINTENANT)).toEqual(essai);
  });
});
