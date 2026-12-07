import { usedUp } from "../item-use.mjs";
import { freeTurn } from "./greek-paperwork.mjs";
import { rootHolder } from "../world/items.mjs";
import { mergeItems } from "./merged-items.mjs";

const made = (s, id) =>
  Boolean(s.items?.[id]) && (!usedUp(s, id) || s.items[id].history?.length > 0);
const OLD_BOUGH = "greek-story-euripides-phoenician-women-object";
const OLD_KEEPER = "greek-ismene";
const NEW_BOUGH = "greek-war-thebes-argos-bough";
const JOCASTA = "greek-story-euripides-phoenician-women-first";
const ENDED = [
  {
    peace: "greek-war-thebes-argos-peace",
    stem: "greek-story-euripides-phoenician-women",
    also: (s) => made(s, "greek-ash-urn"),
  },
  {
    peace: "greek-war-athens-sparta-peace",
    stem: "greek-story-aristophanes-acharnians",
    also: () => false,
  },
];

function carryOldBough(s) {
  const old = s.items?.[OLD_BOUGH];
  const holder = old && !usedUp(s, OLD_BOUGH) && rootHolder(s, OLD_BOUGH);
  if (!s.actors?.[holder] || holder === OLD_KEEPER || s.items[NEW_BOUGH]) return;
  s.items[NEW_BOUGH] = { holder: JOCASTA, history: [] };
  if (s.memories?.[OLD_BOUGH]) s.memories[NEW_BOUGH] = structuredClone(s.memories[OLD_BOUGH]);
  mergeItems(s, { [OLD_BOUGH]: NEW_BOUGH });
}

export function settleGreekWars(s) {
  carryOldBough(s);
  const state = s.packs?.["greek-drama"];
  if (!state?.receipts || !state.choices) return;
  for (const { peace, stem, also } of ENDED) {
    if (Object.hasOwn(state.receipts, peace)) continue;
    if (!Object.hasOwn(state.choices, `${stem}-outcome`) && !also(s)) continue;
    const answered = [`${stem}-first-answer`, `${stem}-second-answer`]
      .map((id) => state.receipts[id])
      .filter(Number.isSafeInteger);
    const turn =
      freeTurn(state.receipts, answered.length ? Math.min(...answered) - 1 : s.turn) ??
      freeTurn(state.receipts, s.turn);
    if (turn !== null) state.receipts[peace] = turn;
  }
}
