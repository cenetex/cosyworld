const LABELS = { want: "Want", lane: "Route", boundary: "Boundary", give: "Given" };

export function discoveryCue(beat, reviewing, inland = false) {
  if (beat?.pending || !beat?.line) return "";
  const learned = beat.cards?.filter(card => card.dir === "receive" && card.fresh !== false);
  const request = learned?.some(card => card.kind === "want");
  const route = learned?.some(card => card.kind === "lane");
  const short = reviewing || inland;
  let cards = "";
  if (request && route) cards = "Request + route";
  else if (request) cards = short ? "Request" : "Request revealed";
  else if (route) cards = short ? "Route" : "Route learned";
  return [cards, inland && "Head inland"].filter(Boolean).join(" · ");
}

export function describeBeatCards(cards, { displayName, cardIsCovered, speaker }) {
  const name = (id) => cardIsCovered(id) ? "covered" : displayName(id);
  return (cards ?? []).map((card) => {
    const { kind, id, owner, dir } = card;
    const label = LABELS[kind] ?? LABELS[dir] ?? "Shared";
    if (kind === "lane" && card.at) return `Route card: ${name(card.at)} to ${name(id)}`;
    const source = kind === "want" && owner && owner !== speaker ? `${name(owner)} to ` : "";
    return `${label} card: ${source}${name(id)}`;
  }).join(". ");
}
