import { carriesCurse } from "../human-cast.mjs";
import { levelReady } from "../level-tiers.mjs";
import { stagedWants } from "../want-talk.mjs";
import { rangeOf } from "../resident-home.mjs";
import { shieldlessGuardId, unclaimedShields } from "../guard-shields.mjs";
import { OFFICES } from "./office-authority.mjs";
import { grievancesForActor } from "./mythic-oaths.mjs";
import { ransomOf, vengeanceOf } from "./mythic-wrath.mjs";
import { homeAnchorOf } from "./mythic-odyssey.mjs";

// Dwell (rules 133): a resident that arrives at a place stays there a while
// before it makes another move of its own. `dwellUntil` is the first turn it
// may walk on, saved on the actor so a replay agrees. There is no clock and
// no random: the stay is DWELL_TURNS plus a stable offset from the resident's
// id and arrival turn, so a cast arriving together does not leave together.
//
// Dwell holds back the moves a resident chooses: walking for a want, roaming,
// drifting home with nothing to pursue, and the dawn and dusk steps. It never
// holds back a walk home that something forced (a lost fight, being scattered,
// bedtime), stepping off a docked ship, an accepted invitation to travel,
// an authored journey, or anything a player does to or with the resident:
// those moves never ask the planner's dwell test.

// Story and liveness suites can turn dwell off with test/helpers/no-dwell.mjs.
export const dwellRule = { on: true };

// A resident dwells at least half the 48-turn day (owner, 2026-11-11).
export const DWELL_TURNS = 24;
export const DWELL_SPREAD = 6;
export const MAX_DWELL = DWELL_TURNS + DWELL_SPREAD - 1;

// FNV-1a over the resident and the arrival turn.
function scatter(id, turn, spread = DWELL_SPREAD) {
  let h = 2166136261;
  for (const ch of `${id}@${turn}`) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % spread;
}
export function startDwell(s, id) {
  s.actors[id].dwellUntil = s.turn + DWELL_TURNS + scatter(id, s.turn);
}
export const mythicUrgent = (s, id) => Boolean(
  grievancesForActor(s, id).length ||
  vengeanceOf(s, id) ||
  ransomOf(s, id) ||
  (homeAnchorOf(s, id) && s.actors?.[id]?.place !== homeAnchorOf(s, id).place),
);
export const dwelling = (s, id) => !mythicUrgent(s, id) && (s.actors[id]?.dwellUntil ?? 0) > s.turn;
export const STAY_TURNS = 48;
export const STAY_SPREAD = 25;
export const MAX_STAY = STAY_TURNS + STAY_SPREAD - 1;
export const HOME_STAY_TURNS = 72;
export const HOME_STAY_SPREAD = 73;
const LEGACY_STAY_CAP = 385;
export function startStay(s, id, atHome = false) {
  const [turns, spread] = atHome
    ? [HOME_STAY_TURNS, HOME_STAY_SPREAD]
    : [STAY_TURNS, STAY_SPREAD];
  const a = s.actors[id];
  a.stay = { at: a.place, until: s.turn + turns + scatter(id, s.turn, spread) };
}
const stayHere = (s, id) => s.actors[id]?.stay?.at === s.actors[id]?.place;
export const staying = (s, id) =>
  stayHere(s, id) && s.actors[id].stay.until > s.turn;
const carried = (s, w) =>
  w.kind === "item" && s.actors[s.items[w.target]?.holder] &&
  rangeOf(s, s.items[w.target].holder) === null;
const pulled = (s, id, w = s.actors[id].want) =>
  carriesCurse(s, id) ||
  mythicUrgent(s, id) ||
  levelReady(s.actors[id]) ||
  (id === shieldlessGuardId && unclaimedShields(s).length > 0) ||
  (w?.kind === "item" && OFFICES().includes(w.target)) ||
  (Boolean(w) && !carried(s, w) &&
    stagedWants(s, id).some(
      (e) => e.want.kind === w.kind && e.want.target === w.target,
    ));
export const held = (s, id) => staying(s, id) && !pulled(s, id);
export function settleStay(s, id, home, goal) {
  const a = s.actors[id];
  if (a.place === home && !stayHere(s, id))
    a.stay
      ? startStay(s, id, true)
      : (a.stay = {
          at: home,
          until:
            s.turn + scatter(id, s.turn, HOME_STAY_TURNS + HOME_STAY_SPREAD),
        });
  else if (a.place !== home && !stayHere(s, id) && (a.place === goal || !a.want))
    startStay(s, id);
  else if (a.place !== home && stayHere(s, id) && !staying(s, id)) {
    delete a.stay;
    a.homeward = true;
  }
}

// Courtesy (rules 133): after a human Talks, Asks, Gives, Trades with a
// resident, or is refused an Accompany, it makes no move of its own for
// ATTEND_TURNS more turns while a human is still in the room. Many in a row
// cannot strand it: `attend = {since, until}` holds at most ATTEND_CAP turns
// from the first, and the next hold can begin once twice that has passed.
export const ATTEND_TURNS = 2;
export const ATTEND_CAP = DWELL_TURNS;
export function startAttend(s, id) {
  const a = s.actors[id],
    t = s.turn;
  if (!a.attend || t >= a.attend.since + 2 * ATTEND_CAP)
    a.attend = { since: t, until: t + ATTEND_TURNS };
  else a.attend.until = Math.min(t + ATTEND_TURNS, a.attend.since + ATTEND_CAP);
}
export const attending = (s, id) => (s.actors[id]?.attend?.until ?? 0) > s.turn;

export const validDwell = (s) =>
  Object.values(s.actors).every(
    (a) =>
      (a.dwellUntil === undefined ||
        (Number.isSafeInteger(a.dwellUntil) &&
          a.dwellUntil > 0 &&
          a.dwellUntil <= s.turn + MAX_DWELL)) &&
      (a.stay === undefined ||
        (Object.keys(a.stay).sort().join() === "at,until" &&
          typeof a.stay.at === "string" &&
          Number.isSafeInteger(a.stay.until) &&
          a.stay.until > 0 &&
          a.stay.until < s.turn + Math.max(HOME_STAY_TURNS + HOME_STAY_SPREAD, LEGACY_STAY_CAP))) &&
      (a.attend === undefined ||
        (Object.keys(a.attend).sort().join() === "since,until" &&
          Number.isSafeInteger(a.attend.since) &&
          Number.isSafeInteger(a.attend.until) &&
          a.attend.since >= 0 &&
          a.attend.since <= s.turn &&
          a.attend.until > a.attend.since &&
          a.attend.until <= a.attend.since + ATTEND_CAP)),
  );
