import { usedUp } from "../item-use.mjs";

const LINEN = "greek-story-euripides-trojan-women-object";
const HEARD = [
  {
    choice: "greek-helen-hear-two-songs",
    flag: "greek-helen-songs-heard",
    paper: "greek-helen-accounts",
    accounts: ["greek-helen-egypt", "greek-helen-troy"],
  },
  {
    choice: "greek-atreid-hear-three-roads",
    flag: "greek-atreid-roads-heard",
    paper: "greek-atreid-record",
    accounts: ["greek-atreid-aeschylus", "greek-atreid-sophocles", "greek-atreid-euripides"],
  },
];
const touched = (s, id) => Boolean(s.items?.[id]?.history?.length);

export function freeTurn(receipts, before) {
  const used = new Set(Object.values(receipts));
  for (let turn = before; turn >= 1; turn--) if (!used.has(turn)) return turn;
  return null;
}

export function settleGreekPaperwork(s) {
  const state = s.packs?.["greek-drama"];
  if (!state?.receipts || !state.flags) return;
  for (const { choice, flag, paper, accounts } of HEARD) {
    if (Object.hasOwn(state.receipts, choice)) continue;
    const chosen = accounts.find((id) => Object.hasOwn(state.receipts, id));
    if (!chosen && !touched(s, paper)) continue;
    const turn = freeTurn(state.receipts, chosen ? state.receipts[chosen] - 1 : s.turn);
    if (turn === null) continue;
    state.receipts[choice] = turn;
    state.flags[flag] = true;
  }
  const linen = s.items?.[LINEN];
  if (linen && !linen.history?.length && linen.holder === "greek-trojan-camp" && !usedUp(s, LINEN))
    linen.holder = "greek-story-euripides-rhesus-first";
}
