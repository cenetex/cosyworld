import { createWorld } from "../card-game/world.mjs";
import { newWant } from "../card-game/want.mjs";
import { learnTold } from "../card-game/quest-learn.mjs";

const buyers = ["greek-academy-socrates", "greek-ismene", "greek-elder"];
const locket = "wilderness-moss-locket";
const grape = "greek-grapes", wheat = "greek-wheat", figs = "greek-figs";
const cheese = "greek-agora-cheese", olives = "greek-agora-olives", wine = "greek-wine-skin";
const goods = (item, price, other, trust = 0, share = 2) =>
  ({ item, price, other, claim: item, trust, share });
const payment = (item, price, other, trust = 0) =>
  ({ item, price, other, claim: price, trust, share: 0 });

const markets = {
  train: {
    seed: 22000, place: "greek-well", target: "greek-shipmaster", rival: "greek-market-neighbor",
    scenes: [
      goods(locket, grape, wheat),
      goods(locket, wheat, figs, 0, 0),
      payment(locket, figs, grape),
      goods(locket, figs, grape, 1),
      payment(grape, wheat, locket, 1),
      payment(wheat, grape, figs, 2),
    ],
  },
  selection: {
    seed: 23000, place: "greek-sanctuary", target: "greek-market-neighbor", rival: "greek-temple-attendant",
    scenes: [goods(locket, wine, wheat), payment(figs, grape, locket, 2)],
  },
  holdout: {
    seed: 24000, place: "greek-courtyard", target: "greek-temple-attendant", rival: "greek-quay-host",
    scenes: [
      goods(locket, cheese, olives),
      goods(locket, olives, wine, 0, 0),
      payment(locket, wine, cheese),
      payment(cheese, olives, wine, 1),
    ],
  },
};

function allocation(market, scene, actor, seed) {
  const { target, rival, place } = market;
  const { item, price, other, claim, trust, share } = scene;
  const s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
  const participants = [actor, target, rival];
  const goals = [item, price, claim];
  s.actors.vale.place = place;
  participants.forEach((id, i) => {
    s.packs["greek-drama"].met[id] = 0;
    s.actors[id].place = place;
    s.actors[id].want = newWant("item", goals[i], 0);
    if (id !== actor) learnTold(s, id, actor);
  });
  s.items[item].holder = target;
  s.items[price].holder = s.items[other].holder = actor;
  s.actors[target].trust[actor] = trust;
  s.actors[actor].trust[rival] = share;
  const outcomes = w => participants.map((id, i) => Number(w.log.some(e =>
    e.verb === "want_met" && e.actorId === id && e.wantMet?.kind === "item" &&
    e.wantMet.target === goals[i] && e.turn > s.turn)));
  return {
    id: "allocation-" + seed, seed, family: "allocation", s, actor, target, item, participants,
    outcomes, progress: w => outcomes(w).reduce((sum, n) => sum + n, 0) / participants.length,
  };
}

export function crowdCases(split) {
  if (!Object.hasOwn(markets, split)) throw Error("Unknown allocation split " + split);
  const market = markets[split];
  return market.scenes.flatMap((scene, i) => buyers.map((actor, j) =>
    allocation(market, scene, actor, market.seed + i * buyers.length + j)));
}
