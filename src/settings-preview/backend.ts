// Toutes les requêtes restent en mémoire ; aucune importation du client réel.
const members = [
  {
    id: "m1",
    user_id: "u1",
    role: "manager",
    permissions: [],
    profile: { full_name: "Mina Rabe", email: "mina@example.test" },
  },
  {
    id: "m2",
    user_id: "u2",
    role: "seller",
    permissions: [],
    profile: { full_name: "Tovo Jean", email: "tovo@example.test" },
  },
];
export const supabase: any = {
  from(table: string) {
    let single = false;
    const result = () => ({
      data: single
        ? table === "ia_reglages_plateforme"
          ? {
              ia_active: false,
              fournisseur: "openai",
              modele: null,
              budget_mensuel_usd: 10,
              seuil_alerte_pct: 80,
              requetes_par_minute: 5,
              max_tokens_sortie: 1000,
              max_caracteres_entree: 5000,
              max_fichier_mo: 5,
            }
          : null
        : table === "store_members"
          ? members
          : [],
      error: null,
    });
    const chain: any = new Proxy(
      {},
      {
        get(_, key) {
          if (key === "then")
            return (resolve: (v: unknown) => void) => Promise.resolve(result()).then(resolve);
          return () => {
            if (key === "single" || key === "maybeSingle") single = true;
            return chain;
          };
        },
      },
    );
    return chain;
  },
  rpc: async (name: string) => ({ data: name === "ia_tableau_de_bord" ? null : [], error: null }),
  functions: { invoke: async () => ({ data: {}, error: null }) },
  auth: { getSession: async () => ({ data: { session: null }, error: null }) },
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
};
export const retourGoogleAndroid = null;
