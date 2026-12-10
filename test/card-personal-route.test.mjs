import { afterEach, expect, it } from "vitest";
import {
  createWorld,
  encodeSave,
  exits,
  holdChoice,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { talkedDirectly } from "../v2/card-game/conversation.mjs";
import { conditionMet } from "../v2/card-game/pack-rules.mjs";
import {
  packDefinitions,
  personalRouteOpen,
  validatePackDefinition,
} from "../v2/card-game/pack-registry.mjs";
import { settleLamp } from "../v2/card-game/lamp-state.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { act, reload } from "./helpers/play.mjs";

const field = "greek-battlefield",
  hollow = "greek-polynices-hollow",
  shade = "greek-polynices-shade",
  antigone = "greek-antigone";
const pack = packDefinitions.find((p) => p.id === "greek-drama");
const route = pack.routes.find((r) => r.from === field && r.to === hollow);
afterEach(() => {
  delete route.travelerRequires;
});
function start() {
  const s = createWorld();
  s.turn = s.revision = 36;
  s.items.lamp.holder = hollow;
  settleLamp(s);
  s.actors.vale.place = s.actors[antigone].place = field;
  s.crossings["pond-greek-harbor"].discovered = true;
  s.packs[pack.id].met[shade] = 35;
  return s;
}
function carryLamp(s, actor) {
  s.items.lamp.holder = actor;
  holdChoice(s, actor, { item: "lamp", revision: s.revision });
}
const talk = (s, actor, target) => act(s, { kind: "talk", target }, actor);
it("remembers direct participants after quest history clears, log trimming and reload", () => {
  let s = talk(start(), "vale", shade);
  const record = s.conversations.find(
    (c) => c.actors.includes(shade) && c.actors.includes("vale"),
  );
  expect(record.seq).toBe(
    s.log.find((e) => e.verb === "talk" && e.actorId === "vale").seq,
  );
  expect(talkedDirectly(s, shade, "vale")).toBe(true);
  expect(talkedDirectly(s, antigone, shade)).toBe(false);
  s.actors.vale.talked = [];
  s.log = s.log.slice(-1);
  s = reload(s);
  expect(s.conversations).toContainEqual(record);
  expect(
    conditionMet(s, { kind: "talked", person: shade }, null, pack.id, "vale"),
  ).toBe(true);
  expect(
    conditionMet(s, { kind: "talked", person: shade }, null, pack.id, antigone),
  ).toBe(false);
});
it("migrates retained direct Talk events on load", () => {
  let s = start();
  s.actors.vale.talked = [shade];
  delete s.conversations;
  s = reload(s);
  expect(talkedDirectly(s, "vale", shade)).toBe(false);
  s = talk(s, "vale", shade);
  const records = s.conversations.map(({ company: _company, ...record }) => record);
  delete s.conversations;
  expect(reload(s).conversations).toEqual(records);
});
it("checks each traveller even after the shared gate opens", () => {
  route.travelerRequires = [{ kind: "talked", person: shade }];
  expect(() => validatePackDefinition(pack)).not.toThrow();
  let s = talk(start(), "vale", shade);
  expect(personalRouteOpen(s, field, hollow, "vale")).toBe(true);
  expect(s.items.lamp).toMatchObject({ holder: hollow, lit: true });
  expect(exits(s, field, "vale")).not.toContain(hollow);
  carryLamp(s, "vale");
  expect(exits(s, field, "vale")).toContain(hollow);
  carryLamp(s, antigone);
  expect(exits(s, field, antigone)).not.toContain(hollow);
  expect(personalRouteOpen(s, field, hollow, antigone)).toBe(false);
  s.actors[shade].want = {
    kind: "person",
    target: antigone,
    since: s.turn,
    refusals: 0,
  };
  s.actors[shade].lastTalk = -9;
  const wait = (world) =>
    play(
      world,
      legalActions(world).find(
        (a) => a.kind === "wait" && !a.sleep && !a.guards,
      ),
    ).state;
  s = wait(s);
  expect(
    s.log.some(
      (e) =>
        e.verb === "talk" && e.actorId === shade && e.targetId === antigone,
    ),
  ).toBe(true);
  expect(exits(s, field, antigone)).toContain(hollow);
  expect(legalActions(s, antigone)).toContainEqual(
    expect.objectContaining({ kind: "move", target: hollow }),
  );
});
it("uses an open physical alternative and preserves an ordinary crossing", () => {
  route.travelerRequires = [{ kind: "talked", person: shade }];
  const alternative = {
    from: field,
    to: hollow,
    requires: [{ kind: "flag", key: "test-path", value: true }],
  };
  pack.routes.push(alternative);
  try {
    const s = start();
    s.turn = s.revision = 48;
    settleLamp(s);
    s.packs[pack.id].flags["greek-polynices-heard"] = true;
    expect(personalRouteOpen(s, field, hollow, "vale")).toBe(false);
    expect(exits(s, field, "vale")).not.toContain(hollow);
    s.packs[pack.id].flags["test-path"] = true;
    expect(personalRouteOpen(s, field, hollow, "vale")).toBe(true);
    expect(exits(s, field, "vale")).toContain(hollow);
    s.transports["greek-ship"].dock = "pond";
    expect(personalRouteOpen(s, "pond", "greek-ship", "vale")).toBe(true);
    expect(exits(s, "pond", "vale")).toContain("greek-ship");
  } finally {
    pack.routes.pop();
  }
});
it("validates personal route conditions and saved event identity", () => {
  route.travelerRequires = [{ kind: "talked", person: "missing" }];
  expect(() => validatePackDefinition(pack)).toThrow();
  const s = talk(start(), "vale", shade);
  for (const patch of [
    { seq: s.eventSeq + 1 },
    { turn: -1 },
    { actors: ["vale", "vale"] },
    { actors: ["missing", "vale"] },
  ]) {
    const broken = structuredClone(s);
    Object.assign(broken.conversations[0], patch);
    expect(() => validateWorld(broken)).toThrow();
  }
  s.conversations.push(structuredClone(s.conversations[0]));
  expect(() => validateWorld(s)).toThrow();
});
it("replays shared direct evidence and clears a reset avatar's conversations", () => {
  const seats = { actor: "vale", claimed: ["vale"], present: ["vale"] };
  const both = (request) => dispatchShared({ ...request, ...seats });
  let s = both({ op: "create", save: encodeSave(start()) }).world;
  const action = both({ op: "view", world: s }).actions.find(
    (a) => a.kind === "talk" && a.target === shade,
  );
  const request = { op: "play", world: s, action, revision: s.revision };
  const result = both(request);
  expect(both(request)).toEqual(result);
  s = result.world;
  expect(talkedDirectly(s, "vale", shade)).toBe(true);
  const reset = both({ op: "reset", world: s }).world;
  expect(talkedDirectly(reset, "vale", shade)).toBe(false);
});
