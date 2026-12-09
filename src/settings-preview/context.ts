const params = new URLSearchParams(location.search);
export const role = params.get("role") || "owner";
export const store = {
  id: params.get("store") || "demo-a",
  name: "Atelier Ravinala",
  owner_id: "demo-user",
  activation_status: "active",
  marque_id: params.has("sans-abonnement") ? "demo-marque" : null,
};
const user = { id: "demo-user", email: "lea@example.test" };
const profile = {
  ...user,
  full_name: "Léa Rabe",
  phone: "034 00 000 00",
  is_platform_admin: role === "admin",
  session_timeout_minutes: 30,
};
const success = async () => ({ error: null });
const auth = {
  user,
  profile,
  refreshProfile: success,
  reauthenticate: success,
  updatePassword: success,
};
const workspace = {
  isOwner: role !== "collaborateur",
  activeStore: store,
  accessibleStores: [store],
  refreshStores: success,
  deleteStore: success,
  gratuite: null,
};
export const useAuth = () => auth;
export const useWorkspace = () => workspace;
