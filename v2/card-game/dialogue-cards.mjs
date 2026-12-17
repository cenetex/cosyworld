import { imageUrl } from "./images.mjs";
import { cardLevel, rarityColor } from "./rarity.mjs";

const BACK = imageUrl("./assets/card-back.webp", "card");
const LABELS = { want: "Want", boundary: "Boundary", give: "Given" };

const glyphOf = (card) =>
  card.kind === "boundary" ? "⚑" : card.dir === "give" ? "→" : "←";

function tierOf(world, id) {
  try {
    return world ? rarityColor(cardLevel(world, id)) : "";
  } catch {
    return "";
  }
}

function cardView(card, { world, displayName, cardArt, cardIsCovered, speaker }) {
  const covered = Boolean(cardIsCovered?.(card.id));
  const name = (id) => (cardIsCovered?.(id) ? "" : displayName(id));
  const spoken = (id) => name(id) || "covered";
  const owner =
    card.kind === "want" && card.owner && card.owner !== speaker ? card.owner : null;
  const target = name(card.id);
  const label = LABELS[card.kind] ?? LABELS[card.dir] ?? "Shared";
  return {
    card,
    covered,
    art: [owner, card.id].filter(Boolean).map((id) => cardIsCovered?.(id) ? BACK : cardArt(id) || BACK),
    plate: owner ? `${name(owner)} → ${target}` : target,
    aria: `${label} card: ${owner ? `${spoken(owner)} to ${spoken(card.id)}` : spoken(card.id)}`,
    glyph: glyphOf(card),
    tier: tierOf(world, card.id),
  };
}

export function renderBeatCards(host, cards, options = {}) {
  if (!host) return;
  let given = 0, received = 0;
  const list = Array.isArray(cards)
    ? cards.filter(card => card.dir === "give" ? ++given <= 3 : ++received <= 3)
    : [];
  if (!list.length) {
    delete host.dataset.key;
    host.replaceChildren();
    host.hidden = true;
    return;
  }
  const views = list.map((card) => cardView(card, options));
  const key = JSON.stringify(views);
  host.hidden = false;
  if (host.dataset.key === key) return;
  host.dataset.key = key;
  const { node, beatIcon } = options;
  host.replaceChildren(
    ...views.map(({ card, covered, art, plate, aria, glyph, tier }) => {
      const token = node("span", undefined, "exchange-card");
      Object.assign(token.dataset, {
        kind: card.kind,
        dir: card.dir || "receive",
        fresh: card.fresh ? "true" : "false",
        entity: card.id,
        covered: String(covered),
      });
      token.setAttribute("role", "img");
      token.setAttribute("aria-label", aria);
      if (tier) token.style.setProperty("--exchange-tier", tier);
      for (const source of art) {
        const thumb = node("img", undefined, "exchange-card-art");
        thumb.alt = "";
        thumb.decoding = "async";
        thumb.src = source;
        token.append(thumb);
      }
      token.append(node("span", plate, "exchange-card-name"), beatIcon(glyph));
      return token;
    }),
  );
}
