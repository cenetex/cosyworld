import { expect, it } from "vitest";
import { ismeneOpening } from "../v2/shore/ismene.mjs";
import { conversationStart } from "../v2/card-game/shore-escort.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { decodeSave, encodeSave, play } from "../v2/card-game/world.mjs";
import { witnessedChange } from "../v2/card-game/ismene-scene.mjs";
import { backdrop, sceneStaging, visibleStageCast } from "../v2/card-game/scene.mjs";
import {
  sceneLink,
  scenes,
  shorePlace,
} from "../v2/card-game/shore-scenes.mjs";
import {
  advance,
  groupClose,
  projectFoot,
  shoreFloor,
} from "../v2/card-game/shore-route.mjs";

const maiden = "greek-ismene",
  token = "greek-household-token";
const stops = [
  "palace",
  "well",
  "courtyard",
  "gate",
  "battlefield",
  "cithaeron",
  "cithaeron-shrine",
  "seven-gates",
  "cadmea-street",
  "oedipus-court",
].map((id) => "greek-" + id);

it("leaves a street resident on their original mark through the last crossing", () => {
  const street = scenes.get("greek-cadmea-street");
  const court = scenes.get("greek-oedipus-court");
  const region = street.region;
  const rect = { left: 0, top: 0, width: 1100, height: 700 };
  const floor = shoreFloor(rect.height);
  const style = new Map();
  const guest = {
    dataset: { avatar: "greek-elder" },
    style: { setProperty: (k, v) => style.set(k, v) },
    hasAttribute: () => false,
  };
  const cast = { children: [guest], getBoundingClientRect: () => rect };
  const view = region.camera(street, rect.width, rect.height, floor);
  const state = { actors: [], site: street, region };
  advance(state, false, view, floor, 1, rect, cast);
  const before = style.get("--foot-x");
  state.site = court;
  const trip = { ...sceneLink(street.id, court.id), finish: () => {} };
  advance(state, trip, view, floor, 0, rect, cast);
  expect(style.get("--foot-x")).toBe(before);
  expect(style.get("--foot-presence")).toBe("1.000");
  advance(state, trip, view, floor, .27, rect, cast);
  expect(Number(style.get("--foot-presence"))).toBeCloseTo(.45, 1);
  advance(state, trip, view, floor, 1, rect, cast);
  expect(style.get("--foot-presence")).toBe("0.000");
});

it("cues a witnessed Talk once and ignores selection, replay and other viewers", () => {
  const before = ismeneOpening();
  const id = before.actors.vale.place;
  const prev = {
    id,
    turn: before.turn,
    seed: before.run.seed,
    traveler: "vale",
  };
  const talk = cardActions(before, [maiden]).actions[0];
  expect(conversationStart(prev, before, id, "vale", 4)).toBeUndefined();
  const after = play(before, talk).state;
  expect(conversationStart(prev, after, id, "vale", 5)).toBe(5);
  expect(
    conversationStart(
      { ...prev, turn: after.turn, talk: 5 },
      after,
      id,
      "vale",
      9,
    ),
  ).toBe(5);
  expect(conversationStart(prev, after, id, maiden, 6)).toBeUndefined();
  expect(
    conversationStart({ ...prev, seed: 23 }, after, id, "vale", 7),
  ).toBeUndefined();
});

it("takes Ismene home one accepted card play at a time, including the gate and the final change", () => {
  let world = decodeSave(encodeSave(ismeneOpening()));
  const take = (cards, expected) => {
    const action = cardActions(world, cards).actions[0];
    expect(action).toMatchObject(expected);
    const result = play(world, action);
    expect(result.ok, result.error).toBe(true);
    world = decodeSave(encodeSave(result.state));
  };
  const gateOpen = () => {
    const id = "greek-gate";
    return scenes
      .get(id)
      .region.describe(
        { id, world, painting: backdrop(id, world) },
        () => false,
      ).cityOpen;
  };
  const atGate = (covered = () => false) => {
    const cast = visibleStageCast(world, null, covered, 4);
    return sceneStaging(world, { cast, seats: 4 }).actors.map(a => a.id);
  };
  expect(world.actors.vale.place).toBe("greek-sanctuary");
  expect(world.items[token].holder).toBe(maiden);
  for (const destination of stops) {
    if (destination === "greek-battlefield") {
      const group = ["vale", "greek-antigone", maiden, "greek-guard"];
      expect(atGate()).toEqual(group);
      expect(atGate(id => id === maiden)).not.toContain(maiden);
      expect(gateOpen()).toBe(false);
      expect(
        cardActions(world, [maiden, destination]).actions.some(
          (a) => a.kind === "accompany",
        ),
      ).toBe(false);
      take(["greek-wine-skin", "greek-guard"], {
        kind: "give",
        target: "greek-guard",
      });
      expect(atGate()).toEqual(group);
      take(["greek-gate"], { kind: "wait" });
      expect(atGate()).toEqual(group);
      take(["greek-gate"], { kind: "wait" });
      expect(atGate()).toEqual(group.slice(0, 3));
      expect(gateOpen()).toBe(true);
    }
    const before = world;
    take([maiden, destination], {
      kind: "accompany",
      target: maiden,
      destination,
    });
    expect(world.actors.vale.place).toBe(destination);
    expect(
      shorePlace({ id: destination, painting: backdrop(destination, world) }),
    ).toBe(true);
    if (destination === stops.at(-1)) {
      expect(witnessedChange(before, world, () => false)).toMatchObject({
        gift: true,
        court: true,
        escort: {
          from: "greek-cadmea-street",
          to: destination,
          viewer: "vale",
          companion: maiden,
        },
      });
      expect(witnessedChange(before, world, (id) => id === maiden)).toBeNull();
    } else {
      expect(world.actors[maiden].place).toBe(destination);
      expect(world.items[token].holder).toBe(maiden);
    }
  }
  expect(world.turn).toBe(24);
  expect(world.became[maiden]).toBe("greek-tiresias");
  expect(world.items[token].holder).toBe("greek-colonus-keeper");
});

it("shares the courtyard camera and keeps both walkers framed in both directions", () => {
  let from = "greek-sanctuary";
  for (const to of stops) {
    const site = scenes.get(from),
      region = site.region;
    const { leg } = sceneLink(from, to);
    expect(sceneLink(to, from)).toEqual({ leg, reverse: true });
    for (const [w, h] of [
      [1280, 760],
      [390, 844],
      [844, 390],
    ]) {
      const floor = shoreFloor(h);
      for (const u of [0, 1]) {
        const other = scenes.get(u ? to : from);
        const rest = region.camera(other, w, h, floor);
        region
          .camera({ leg, u }, w, h, floor)
          .forEach((v, k) => expect(v).toBeCloseTo(rest[k]));
      }
      for (let k = 0; k <= 20; k++) {
        const u = k / 20,
          camera = region.camera({ leg, u }, w, h, floor);
        const pair = ["vale", maiden].map((id) => {
          const mark = region.mark(id, leg, u, groupClose(w, h, floor));
          return projectFoot(mark, camera, w, h, floor);
        });
        expect(pair[0].left / w).toBeGreaterThan(0.14);
        expect(pair[1].left / w).toBeLessThan(0.86);
        expect(pair[1].left - pair[0].left).toBeGreaterThan(46);
        for (const p of pair) expect(p.top / h).toBeLessThan(0.84);
      }
    }
    from = to;
  }
});
