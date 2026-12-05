import portraits from "./assets/fates/avatars/neutral.json" with { type: "json" };

const avatars = new Set(Object.keys(portraits.avatars));
export const fatePortraitScale = (id) => avatars.has(id) ? portraits.scale : 1;
export const fateSleepArt = (id) => avatars.has(id)
  ? `assets/fates/avatars/${id.slice("fate-".length)}-sleeping.webp`
  : null;
export const fateSleepAssets = [...avatars].map(fateSleepArt);
