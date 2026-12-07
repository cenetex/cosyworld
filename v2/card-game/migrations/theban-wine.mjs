import { stagedWants } from "../want-talk.mjs";
import { questTerms, stagedNext } from "../want.mjs";

const GUARD = "greek-guard",
  MYRTO = "greek-shipmaster";
const RESTAGED = [GUARD, "greek-ismene", "greek-creon"];

const befriend = (a, other) => {
  a.trust ??= {};
  a.trust[other] = Math.max(2, a.trust[other] ?? 0);
};

export function settleThebanWine(s) {
  const guard = s.actors?.[GUARD],
    myrto = s.actors?.[MYRTO];
  if (guard && myrto) {
    befriend(guard, MYRTO);
    befriend(myrto, GUARD);
  }
  for (const id of RESTAGED) {
    const a = s.actors?.[id];
    if (!a?.want) continue;
    const open = stagedWants(s, id)
      .filter((entry) => entry.open)
      .map((entry) => questTerms(entry.want));
    if (!open.includes(questTerms(a.want))) a.want = stagedNext(s, id);
  }
}
