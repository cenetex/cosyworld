import { expect, it } from "vitest";
import { ismeneOpening } from "../v2/shore/ismene.mjs";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { conversationTarget, sites, paths, roadDepth, roadHeight } from "../v2/card-game/shore-escort.mjs";
import { advanceCompany, companyCast, meeting } from "../v2/card-game/shore-company.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { visibleGift, visibleTrade } from "../v2/card-game/stage-gestures.mjs";
import { decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { witnessedChange } from "../v2/card-game/ismene-scene.mjs";
import { backdrop, sceneStaging, visibleStageCast } from "../v2/card-game/scene.mjs";
import {
  sceneLink,
  scenes,
  shorePlace,
} from "../v2/card-game/shore-scenes.mjs";
import {
  placement,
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

function castAt(id, ids, width = 1100, height = 700) {
  const site = scenes.get(id), region = site.region;
  const rect = { left: 0, top: 0, width, height };
  const floor = shoreFloor(rect.height);
  const cast = { getBoundingClientRect: () => rect };
  const actors = ids.map(id => ({
    id, figure: { dataset: { shoreModel: id }, style: { setProperty() {} },
      hasAttribute: name => name === "data-shore-leaving" },
  }));
  const state = { company: true, site, region, traveler: "vale",
    actors: companyCast(null, actors, site, "vale", false, false) };
  const frame = (now, trip = false, t = 1) => {
    const shot = trip ? { leg: trip.leg, u: t } : state.site;
    const eye = region.camera(shot, rect.width, rect.height, floor);
    if (trip) trip.step = { s: t, u: trip.reverse ? 1 - t : t, gait: 1, done: t >= 1 };
    advanceCompany(state, trip, eye, floor, t, rect, cast, now);
    return actors.map(a => placement.get(a.figure));
  };
  return { state, frame };
}

it.each([[1672, 941], [390, 844]])("separates Myrto, the lantern and the rear wings at %i × %i", (width, height) => {
  const { state, frame } = castAt("greek-harbor", [
    "vale", "greek-rhapsode", "greek-shipmaster", "fate-blind", "fate-death",
  ], width, height);
  const { site, region } = state;
  const floor = shoreFloor(height);
  const camera = region.camera(site, width, height, floor);
  const { quayLamp: [x, y, z] } = region.describe({ id: site.id, world: {}, night: true }, () => false);
  const project = p => projectFoot(p, camera, width, height, floor).left;
  const [standing] = frame(0);
  state.actors[2].rest = "Sleep";
  const [vale, bard, sleeper, blind, death] = frame(0);
  expect(vale.nod).toBeGreaterThan(standing.nod);
  expect(bard.nod).toBeGreaterThan(0);
  expect(sleeper.nod).toBe(0);
  const marks = [vale.point, death.point, { x, y, z }, sleeper.point, bard.point, blind.point].map(project);
  expect(marks).toEqual([...marks].sort((a,b) => a-b));
  expect(marks[3] - marks[2]).toBeGreaterThan(width * .05);
  expect(death.point.z).toBeLessThan(sleeper.point.z - 1);
  state.frame = { kind: "pair" };
  expect(frame(1)[0].nod).toBe(0);
});

it("keeps a resident on their mark and visible until the camera reaches the near plane", () => {
  const { state, frame } = castAt("greek-cadmea-street", ["vale", maiden, "greek-elder"]);
  const before = frame(0)[2];
  const court = scenes.get("greek-oedipus-court");
  const trip = { ...sceneLink(state.site.id, court.id), companion: maiden };
  state.actors = companyCast(state, state.actors.slice(0,2), court, "vale", trip, false);
  state.site = court;
  for (const t of [0,.17,.5,.9,1]) {
    const [vale, partner, resident] = frame(5200*t, trip, t);
    expect(resident.point).toEqual(before.point);
    const depth = 1 / resident.ray[2];
    if (t === 1) expect(depth).toBeCloseTo(.43);
    else expect(depth).toBeGreaterThan(.45);
    expect(resident.offscreen).toBe(t === 1);
    expect(resident.presence).toBe(t === 1 ? 0 : 1);
    expect(resident.walking).toBe(false);
    expect(vale.walking).toBe(t < 1);
    expect(partner.walking).toBe(t < 1);
  }
});

it("brings a revealed resident into view even when the mesh falls back to a portrait", () => {
  const { state, frame } = castAt("greek-gate", ["vale", "greek-antigone"]);
  const resident = state.actors[1];
  const home = frame(0)[1].point;
  resident.arrival = {};
  delete resident.figure.dataset.shoreModel;
  resident.figure.dataset.shorePending = "";
  const edge = frame(1)[1].point;
  expect(edge.x).toBeGreaterThan(home.x);
  expect(frame(3300)[1].point).toEqual(edge);
  delete resident.figure.dataset.shorePending;
  frame(3400);
  expect(frame(6500)[1].point.x).toBeCloseTo(home.x);
  expect(resident.arrival).toBeNull();
});

it.each([
  ["give", .94, "vale", "greek-guard"], ["trade", .76, "vale", "greek-guard"], ["give", .94, "greek-guard", "vale"],
  ["give", .94, "vale", "greek-guard", 390, 844], ["trade", .76, "vale", "greek-guard", 390, 844],
])("walks only the one who starts a %s over, around everyone else, and back", (kind, gap, first, second, ...size) => {
  const ids = ["vale", maiden, "greek-antigone", "greek-guard"];
  const { state, frame } = castAt("greek-gate", ids, ...size);
  const initial = frame(0).map(a => a.point);
  const mover = ids.indexOf(first), host = ids.indexOf(second);
  expect(meeting(state.actors, first, "absent", kind, 0)).toBeUndefined();
  const cue = state.meeting = { ...meeting(state.actors, first, second, kind, 0), itemId: "greek-wine-skin",
    to: state.actors[host].figure, receiveId: "greek-guards-spear", fromFigure: state.actors[mover].figure };
  const apart = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  const end = cue.back + cue.duration;
  for (let now = 0; now < end; now += end / 200) {
    const poses = frame(now);
    for (const [i, pose] of poses.entries()) if (i !== mover) {
      expect(pose.point).toEqual(initial[i]);
      expect(pose.walking).toBe(false);
      expect(apart(pose.point, poses[mover].point)).toBeGreaterThan(.6);
    }
  }
  expect(frame(cue.duration / 2)[mover]).toMatchObject({ walking: true });
  const close = frame(cue.duration + 100);
  expect(close[mover].walking).toBe(false);
  expect(apart(close[mover].point, close[host].point)).toBeCloseTo(gap);
  expect(frame(end).map(a => a.point)).toEqual(initial);
});

it("hands the Wine over at contact, then releases the grip before walking back", () => {
  const guard = "greek-guard";
  const { state, frame } = castAt("greek-gate", ["vale", "greek-antigone", maiden, guard]);
  const home = frame(0);
  const cue = state.meeting = {
    ...meeting(state.actors, "vale", guard, "give", 0),
    itemId: "greek-wine-skin", to: state.actors[3].figure,
  };
  const approaching = frame(cue.duration / 2);
  expect(approaching[0].transfer).toMatchObject({ giver: true, item: cue.itemId, to: cue.to });
  expect(approaching[3].transfer.giver).toBe(false);
  expect([0,3].map(i => approaching[i].walking)).toEqual([true, false]);
  for (const time of [1050, 1250]) {
    const pose = frame(cue.duration + time);
    const { x,y,z } = pose[0].reach;
    for (const i of [0,3]) {
      expect(pose[i].walking).toBe(false);
      expect(pose[i].reach).toMatchObject({ x,y,z, weight: 1 });
      expect(Boolean(pose[i].transfer)).toBe(time < 1150);
    }
    expect(pose.every(a => a.presence === 1)).toBe(true);
  }
  const back = frame(cue.back + cue.duration / 2);
  for (const i of [0,3]) {
    expect(back[i].walking).toBe(i === 0);
    expect(back[i].reach).toBeUndefined();
    expect(back[i].transfer).toBeUndefined();
  }
  expect(frame(cue.back + cue.duration).map(a => a.point)).toEqual(home.map(a => a.point));
});

it("plays a single witnessed Give at the gate, excluding a refusal and a trade for the same Wine", () => {
  const before = ismeneOpening(true), wine = "greek-wine-skin", guard = "greek-guard";
  const previous = { place: "greek-gate", viewer: "vale", turn: before.turn,
    seed: before.run.seed, seq: before.eventSeq };
  const give = to => play(before, cardActions(before, [wine, to]).actions[0]).state;
  const cue = (world, prev = previous) => visibleGift(world, prev, previous.place, "vale", () => false);
  const gift = give(guard);
  expect(cue(gift)).toMatchObject({ actorId: "vale", targetId: guard, itemId: wine });
  expect(cue(gift, { ...previous, turn: gift.turn })).toBeUndefined();
  const refused = give("greek-antigone"), traded = give("greek-guards-spear");
  expect(refused.items[wine].holder).toBe("vale");
  expect(traded.items[wine].holder).toBe(guard);
  expect(cue(refused)).toBeUndefined();
  expect(cue(traded)).toBeUndefined();
});

it("only exchanges both visible cards on a new accepted Trade", () => {
  const before = ismeneOpening(true), wine = "greek-wine-skin", item = "greek-guards-spear";
  const previous = { place: "greek-gate", viewer: "vale", turn: before.turn,
    seed: before.run.seed, seq: before.eventSeq };
  const trade = id => play(before, cardActions(before, [wine, id]).actions[0]).state;
  const after = trade(item);
  const cue = (world, hide, prev = previous) =>
    visibleTrade(world, prev, previous.place, "vale", id => id === hide);
  expect(cue(after)).toMatchObject({
    actorId: "vale", targetId: "greek-guard", itemId: wine, receiveId: item,
  });
  for (const id of [item, wine, "vale", "greek-guard"]) expect(cue(after, id)).toBeUndefined();
  for (const id of [item, wine])
    expect(cue({ ...after, items: { ...after.items, [id]: before.items[id] } })).toBeUndefined();
  expect(cue(after, null, { ...previous, turn: after.turn })).toBeUndefined();
  expect(cue(trade("greek-household-token"))).toBeUndefined();
  expect(cue(trade("greek-guard"))).toBeUndefined();
});

it("recognizes Dione's Water exchange before she bakes with it on the same turn", () => {
  let world = createLandingWorld(packDefinition("greek-drama"), 17);
  const take = (...cards) => play(world, cardActions(world, cards.map(id => "greek-"+id)).actions[0]).state;
  for (const id of ["road-thebes", "courtyard", "wine-skin", "well", "water-jar", "courtyard"])
    world = take(id);
  const previous = { place: world.actors.vale.place, viewer: "vale", seed: world.run.seed,
    turn: world.turn, seq: world.eventSeq };
  const cue = next => visibleTrade(next, previous, previous.place, "vale", () => false);
  const after = take("water-jar", "household-token");
  expect(cue(after)).toMatchObject({ itemId: "greek-water-jar", receiveId: "greek-household-token" });
  expect(cue({ ...after, log: after.log.filter(e => e.verb !== "craft") })).toBeUndefined();
  expect(cue(take("water-jar", "wheat"))).toMatchObject({ receiveId: "greek-wheat" });
});

it("keeps the two Trade items in separate hands and switches carriers only at contact", () => {
  const guard = "greek-guard";
  const { state, frame } = castAt("greek-gate", ["vale", "greek-antigone", maiden, guard]);
  const original = frame(0);
  const cue = state.meeting = {
    ...meeting(state.actors, "vale", guard, "trade", 0),
    itemId: "greek-wine-skin", to: state.actors[3].figure,
    receiveId: "greek-guards-spear", fromFigure: state.actors[0].figure,
  };
  const moving = frame(cue.duration/2);
  expect(moving[0].transfer).toMatchObject({ item: cue.itemId, to: cue.to });
  expect(moving[3].transfer).toMatchObject({ item: cue.receiveId, to: cue.fromFigure });
  for (const t of [1150, 1250]) {
    const pose = frame(cue.duration + t);
    for (const i of [0,3]) {
      const { x, y, z } = pose[i].reach;
      expect(pose[i].walking).toBe(false);
      expect(pose[3-i].reach.receive).toMatchObject({ x, y, z, weight: 1 });
      expect(pose[i].reach.inRight).toBe(t > 1210);
      expect(Boolean(pose[i].transfer)).toBe(t < 1210);
    }
    expect(pose[3].reach.y - pose[0].reach.y).toBeGreaterThan(.25);
  }
  for (const t of [2330, 2430]) {
    const [a,,,b] = frame(cue.duration + t);
    for (const { reach } of [a,b]) {
      expect(reach.receive).toMatchObject({ x: reach.x, y: reach.y, z: reach.z, weight: 1 });
      expect(reach.inRight).toBe(t < 2380);
    }
  }
  const back = frame(cue.back + cue.duration / 2);
  for (const i of [0,3]) expect(back[i]).toMatchObject({ walking: i === 0, transfer: undefined });
  expect(frame(cue.back + cue.duration).map(a => a.point)).toEqual(original.map(a => a.point));
});

it("cues only a newly committed, witnessed Talk with its actual target", () => {
  for (const partner of [maiden, "greek-creon"]) {
    const before = ismeneOpening();
    const id = before.actors.vale.place;
    const prev = { id, turn: before.turn, seed: before.run.seed, traveler: "vale" };
    expect(cardActions(before, [partner]).actions.some((a) => a.kind === "talk")).toBe(false);
    const talk = legalActions(before).find((a) => a.kind === "talk" && a.target === partner);
    const after = play(before, talk).state;
    expect(conversationTarget(prev, before, id, "vale")).toBeUndefined();
    expect(conversationTarget(prev, after, id, "vale")).toBe(partner);
    expect(conversationTarget({ ...prev, turn: after.turn }, after, id, "vale")).toBeUndefined();
    expect(conversationTarget(prev, after, id, maiden)).toBeUndefined();
    expect(conversationTarget({ ...prev, seed: 23 }, after, id, "vale")).toBeUndefined();
  }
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

it("releases the former lead's slot on a player change in Thebes", () => {
  const { state } = castAt("greek-cadmea-street", ["vale", "ada", maiden]);
  const next = companyCast(state, state.actors, state.site, "ada", false, false);
  expect(next[1].slot).toBe(0);
  expect(new Set(next.map(actor => actor.slot)).size).toBe(3);
  expect(next[2].slot).toBe(state.actors[2].slot);
});

it("walks down through the market and up the mountain on one curved road", () => {
  const [sanctuary, palace, market, courtyard, gate, plain, road, shrine] = sites;
  expect([sanctuary, palace, market, courtyard].map(s => s.y)).toEqual(
    [sanctuary, palace, market, courtyard].map(s => s.y).sort((a,b) => b-a),
  );
  expect(palace.y - market.y).toBeGreaterThan(1.5);
  expect(gate.y - plain.y).toBeGreaterThan(.75);
  expect(road.y - plain.y).toBeGreaterThan(1.5);
  expect(shrine.y - plain.y).toBeGreaterThan(4);
  expect(plain.z - shrine.z).toBeGreaterThan(7);
  const spans = new Set();
  for (const { points } of paths) {
    spans.add(points.at(-1)[0] - points[0][0]);
    for (const [i,[x,y,z]] of points.entries()) {
      expect(roadHeight(x)).toBeCloseTo(y, 8);
      expect(roadDepth(x)).toBeCloseTo(z, 8);
      if (!i) continue;
      const [u,h] = points[i-1];
      expect(x).toBeGreaterThan(u);
      expect(Math.abs(y-h)/(x-u)).toBeLessThan(.5);
    }
  }
  expect(spans.size).toBeGreaterThan(3);
  const { region } = scenes.get(plain.id);
  const input = { id: plain.id, world: {} };
  expect(region.describe(input, () => false).lights).toEqual([]);
  const lamps = region.describe({ ...input, night: true }, () => false).lights;
  for (const s of [sanctuary, palace, gate, sites[8], sites.at(-1)])
    expect(lamps.some(([x,y,z]) => Math.hypot(x-s.x,z-s.z) < 3 && y > s.y+1)).toBe(true);
});
