const LABELS = { want: "Want", boundary: "Boundary", give: "Given" };

export function describeBeatCards(cards, { displayName, cardIsCovered, speaker }) {
  const name = (id) => cardIsCovered(id) ? "covered" : displayName(id);
  return (cards ?? []).map(({ kind, id, owner, dir }) => {
    const label = LABELS[kind] ?? LABELS[dir] ?? "Shared";
    const source = kind === "want" && owner && owner !== speaker ? `${name(owner)} to ` : "";
    return `${label} card: ${source}${name(id)}`;
  }).join(". ");
}
