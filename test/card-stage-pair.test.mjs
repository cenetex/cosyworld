import { expect, it, vi } from "vitest";
import { bindStageCards } from "../v2/card-game/stage-pick.mjs";
import { transitionHandTap } from "../v2/card-game/hand-state.mjs";
import { cardActions, pairVerb, settledChoice } from "../v2/card-game/cards.mjs";
import { createWorld, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";

function tapFixture({ choose, preview, card, expanded = true }) {
  const events = {}, pip = {
    dataset: { resident: "moth" }, closest: () => null,
    getBoundingClientRect: () => ({ left: 100, top: 100, width: 40, height: 80 }),
  };
  const stage = {
    dataset: { presentedRevision: "1" }, style: { getPropertyValue: () => "" },
    ownerDocument: { body: { dataset: { handExpanded: String(expanded) } }, querySelector: () => null },
    matches: () => false,
    querySelectorAll: selector => selector.includes("data-resident") ? [pip] : [],
    addEventListener: (name, fn) => { events[name] = fn; },
  };
  bindStageCards(stage, () => null, () => true, preview, {
    handCard: id => id === "moth" ? card : null, choose,
  });
  const tap = { clientX: 120, clientY: 140, isPrimary: true, button: 0,
    target: { closest: () => null }, stopPropagation: vi.fn() };
  return (between = () => {}) => {
    events.pointerdown(tap);
    between();
    events.click(tap);
  };
}

it("previews the same Give pair for Pip in the scene as for Pip in the hand", () => {
  let world = createWorld({ opening: true, seed: 17 });
  const hold = item => holdChoice(world, "vale", { item, revision: world.revision });
  const step = (kind, target) => {
    world = play(world, legalActions(world).find(a => a.kind === kind && a.target === target && !a.item)).state;
  };
  hold(null);
  step("move", "pond");
  hold("lamp");
  step("talk", "moth");
  const selected = ["lamp"], turn = world.turn;
  const pair = pairVerb(world, selected, "moth", () => true);
  expect(pair).toBe("Give");
  const pick = id => transitionHandTap({ selected, expandedHolders: new Set() }, {
    id, actor: "vale", placeHere: "pond", settledChoice: (ids, id) => settledChoice(world, ids, id),
  }).selection;
  const choose = vi.fn(pick), preview = vi.fn();
  tapFixture({ choose, preview, card: { dataset: { pair } } })();
  expect(preview).not.toHaveBeenCalled();
  expect(choose).toHaveBeenCalledExactlyOnceWith("moth");
  const result = choose.mock.results[0].value;
  expect(result).toEqual(pick("moth"));
  expect(cardActions(world, result).actions).toMatchObject([{ kind: "give", item: "lamp", target: "moth" }]);
  expect(world.items.lamp.holder).toBe("vale");
  expect(world.turn).toBe(turn);
});

it("previews a single card for a folded hand or missing pair and ignores a stale gesture", () => {
  const choose = vi.fn(), preview = vi.fn(), card = { dataset: { pair: "Give" } };
  tapFixture({ choose, preview, card, expanded: false })();
  const tap = tapFixture({ choose, preview, card });
  tap(() => { delete card.dataset.pair; });
  expect(preview).toHaveBeenCalledTimes(1);
  tap();
  expect(preview).toHaveBeenCalledTimes(2);
  expect(choose).not.toHaveBeenCalled();
});
