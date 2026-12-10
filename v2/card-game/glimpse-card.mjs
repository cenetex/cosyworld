// An inline tarot preview for a dream in the journal.
import { arcanaCards } from "./rules.mjs";
import { imageUrl } from "./images.mjs";
import { TAROT_LOCKED_BACK } from "./locked-box.mjs";

const CARD_BACK = "./assets/card-back.webp";
export const GLIMPSE_REVEALED = 0.5;
export const arcanumArt = (id) =>
  arcanaCards[id]?.art ? `./${arcanaCards[id].art}` : null;

export const glimpseCompanion = (glimpse) =>
  glimpse
    ? {
        kind: glimpse.kind,
        id: glimpse.locked ? "locked" : glimpse.id,
        art: glimpse.locked ? TAROT_LOCKED_BACK : (arcanumArt(glimpse.id) ?? CARD_BACK),
        revealed: GLIMPSE_REVEALED,
      }
    : null;

export function paintGlimpse(row, companion, { nameOf }) {
  let card = row.querySelector(":scope > .glimpse-card");
  if (!companion) return card?.remove();
  const key = `${companion.kind}:${companion.id}`;
  if (card?.dataset.key === key) return;
  card ??= row.appendChild(document.createElement("figure"));
  card.className = "glimpse-card";
  card.dataset.key = key;
  card.dataset.kind = companion.kind;
  card.style.setProperty("--revealed", String(companion.revealed));
  const face = document.createElement("div");
  face.className = "glimpse-face";
  const image = document.createElement("img");
  image.alt = "";
  image.decoding = "async";
  image.src = imageUrl(companion.art, "card");
  face.append(image);
  const name = document.createElement("figcaption");
  name.className = "glimpse-name";
  name.textContent = companion.id === "locked" ? "Locked card" : nameOf(companion.id);
  card.replaceChildren(face, name);
}
