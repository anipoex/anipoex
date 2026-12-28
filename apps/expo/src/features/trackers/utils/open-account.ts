import { router } from "expo-router";

/** Settings › Account, where a tracker is signed in to, over Settings. */
export const openAccount = () =>
  router.push("/(tabs)/(settings)/settings/account", { withAnchor: true });
