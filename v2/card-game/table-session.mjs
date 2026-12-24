// Resolve a page's world and save slot together before the table starts.
import { SAVE_BASE } from "./avatar-world.mjs";
import { landingPack } from "./pack-landing.mjs";
import { connectSharedWorld } from "./shared.mjs";
import { pipEntry } from "./pip-landing.mjs";
import { isEmbedPage } from "./embed.mjs";

export async function openTableSession(href, connect = connectSharedWorld) {
  if (globalThis.document?.documentElement)
    document.documentElement.dataset.tableLoaded = "true";
  const params = new URL(href).searchParams;
  const embedded = isEmbedPage(href);
  const tableName = params.get("table");
  const startingPip = pipEntry(href);
  const startingPack = landingPack(href);
  const sharedWorldId = embedded ? null : params.get("world");
  const sharedSession = sharedWorldId ? await connect(sharedWorldId) : null;
  const saveKey = sharedSession
    ? `${SAVE_BASE}.shared.${sharedWorldId}.${sharedSession.state.actor}`
    : tableName && /^[a-z0-9-]{1,40}$/i.test(tableName)
      ? `${SAVE_BASE}.${tableName}`
      : startingPack
        ? `${SAVE_BASE}.pack.${startingPack.id}`
        : startingPip
          ? `${SAVE_BASE}.entry.pip`
          : SAVE_BASE;
  return {
    embedded,
    tableName,
    startingPack,
    startingPip,
    sharedWorldId,
    sharedSession,
    saveKey,
  };
}
