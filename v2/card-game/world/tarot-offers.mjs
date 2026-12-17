import { tarotOffer } from "./arcana.mjs";
import { tarotStories } from "./tarot-stories.mjs";

export function holderOffers(s, actor) {
  const offers = [];
  for (const { owner } of tarotStories) {
    const card = tarotOffer(s, actor, owner);
    if (card) offers.push({ holder: owner, card });
  }
  return offers;
}
