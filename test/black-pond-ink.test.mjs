import {
  greek,
  guest,
  wardrobe,
  pond,
  selection,
  member,
  count,
} from "../v2/card-game/black-pond/ink/cast.mjs";
import { point, seatedReach } from "../v2/card-game/black-pond/ink/seated.mjs";
import { readFileSync } from "node:fs";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { portraitPaths } from "../v2/card-game/black-pond/ink/portrait-paths.mjs";
import {
  lampPaths,
  gripPaths,
} from "../v2/card-game/black-pond/ink/lamp-paths.mjs";
import { fiberPaths } from "../v2/card-game/black-pond/ink/fiber-paths.mjs";
import { packContacts } from "../v2/card-game/black-pond/ink/pond-paint.mjs";
import { figureFootprint, sculpture } from "../v2/card-game/black-pond/ink/stage-figures.mjs";
import { ribbons } from "../v2/card-game/black-pond/ink/surface-ink.mjs";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";
import { actionSample } from "../v2/card-game/black-pond/ink/rig.mjs";
import { it, expect } from "vitest";
import {
  command,
  porchLine,
  shared,
  groundCue,
  pose,
  present,
  seconds,
  seek,
  shot,
  start,
  tick,
} from "../v2/card-game/black-pond/ink/pose.mjs";
import { passage, stranded } from "../v2/card-game/black-pond/route.mjs";
import { follow } from "../v2/card-game/black-pond/ink/painting.mjs";

it("opens the same Void and spirit rigs from the studio links", () => {
  expect(member(...selection("?actor=clockface")).id).toBe("keeper");
  expect(member(...selection("?actor=moth")).spirit).toBe("pip");
  expect(count("spirits")).toBe(2);
  for (const id of ["pip", "clockface"])
    expect(wardrobe(member(...selection("?actor=" + id)))).toEqual([]);
  expect(count("void")).toBe(79);
  const role = member(...selection("?actor=elysium-claude"));
  expect(role.id).toBe("elysium-claude");
  expect(role.face).toEqual(guest(role.seed).face);
});

it("replays both answers on the porch without moving the Pond Lamp", () => {
  const pond = start(),
    s = start(true);
  expect(shot(s)).toBe("vista");
  command(s, "cross");
  expect(shot(s)).toBe("talk");
  command(s, "flame");
  expect(porchLine(s)).toContain("dark");
  command(s, "carry");
  tick(s, seconds * 0.43);
  expect(shot(s)).toBe("hand");
  expect(s.world.lamp).toBe("academy");
  tick(s, seconds * 0.57);
  expect(shared(s)).toBe(false);
  expect(s.day).toBe(0);
  command(s, "flame");
  tick(s, 0.45);
  expect(s.day).toBeGreaterThan(0);
  expect(s.day).toBeLessThan(1);
  tick(s, 2);
  expect(s.day).toBe(1);
  expect(shot(s)).toBe("wide");
  expect(porchLine(s)).toContain("owns");
  command(s, "cross");
  expect(s).toEqual(start(true));
  command(s, "carry", true);
  expect(s.day).toBe(1);
  expect(pond).toEqual(start());
});

it("keeps immutable stroke IDs and valid body and prop anchors on the published rigs", async () => {
  const read = (file) =>
    readFileSync(new URL("../v2/card-game/" + file, import.meta.url));
  const load = greekModels(async (file) => new Response(read(file)));
  const gl = new Proxy({}, { get: () => () => ({}) });
  for (const actor of [...pond, ...greek]) {
    const buffer = actor.greek
      ? await load(actor.id)
      : new Uint8Array(read("assets/black-pond/" + actor.id + ".glb")).buffer;
    const paths = [];
    const model = valeModel(gl, buffer, (material, vao, mesh) => {
      const marks =
        material === 2
          ? lampPaths(mesh)
          : [
              ...portraitPaths(mesh),
              ...gripPaths(mesh),
              ...fiberPaths(mesh, actor),
            ];
      const n = mesh.positions.length / 3;
      expect(
        marks.every(
          ({ points, pressure }) =>
            points.length >= 2 &&
            points.every((i) => Number.isInteger(i) && i >= 0 && i < n) &&
            (!pressure || pressure.length === points.length),
        ),
        actor.id,
      ).toBe(true);
      paths.push(...marks);
    });
    const ids = paths.map((p) => p.id);
    expect(new Set(ids).size, actor.id).toBe(ids.length);
    expect(new Set(paths.map((p) => p.kind))).toEqual(
      new Set(["face", "hand", "hair", "cloth", "lamp"]),
    );
    expect(ids).toContain("grip-index");
    expect(ids).toContain("lamp-handle");
    const { data, order, bodyLength } = ribbons(paths);
    expect(bodyLength).toBeLessThan(order.length);
    expect(order[bodyLength - 1]).toBe(0xffffffff);
    expect(data.every(Number.isFinite)).toBe(true);
    if (actor.id === "mara" || actor.id === "greek-academy-socrates") {
      model.pose(0.2, "Pond Idle", null, 1, {
        anime: true,
        angle: 0.6,
        blink: 1,
        smile: 1,
      });
      expect(paths.map((p) => p.id)).toEqual(ids);
      const pairs = Array.from(order).filter((i) => i !== 0xffffffff);
      expect(pairs.every((i, j) => i === j)).toBe(true);
      expect(pairs.length * 11).toBe(data.length);
    }
    model.dispose();
  }
});

it("selects one identity for all cameras and keeps role names separate from appearances", () => {
  expect(pond.map((a) => a.name)).toEqual([
    "Vale",
    "Mara",
    "Ash",
    "Iris",
    "Tavi",
    "Rue",
    "Cass",
    "Sage",
  ]);
  expect(member(...selection("?actor=ada"))).toMatchObject({
    name: "Sage",
    cut: "seated",
  });
  expect(wardrobe(guest(655))).toContainEqual(
    expect.objectContaining({ id: "astrolabe", rarity: "legendary" }),
  );
  expect(guest(242)).toMatchObject({
    id: "guest-242",
    headFamily: "round",
    hair: "queue",
    eyeSpacing: -0.08,
    face: [1.071, 0.922, 1.06, 1.096, 0.039],
  });
  expect(member(...selection("?actor=guest-9999"))).toMatchObject({
    id: "guest-9999",
    jawShape: "strong",
    hairVariant: 3,
  });
  expect(selection("?resident=0")).toEqual(["shore", 0]);
  expect(selection("?resident=10000")).toEqual(["pond", 0]);
  expect(() => guest(-1)).toThrow(RangeError);
  expect(() => guest(10000)).toThrow(RangeError);
  expect(() => guest(1.2)).toThrow(RangeError);
  expect(greek).toHaveLength(110);
  expect(new Set(greek.map((a) => a.model)).size).toEqual(106);
  const kings = greek.filter((a) => a.name === "Theseus");
  expect(new Set(kings.map((a) => a.id)).size).toEqual(3);
  expect(new Set(kings.map((a) => a.face)).size).toEqual(1);
  expect(greek.find((a) => a.name === "Polyphemus").details).toContain(
    "cyclops",
  );
  expect(member(...selection("?actor=greek-tiresias")).details).toContain(
    "clouded",
  );
});

it("decodes all version 4 residents with complete drawing recipes", () => {
  expect(count("shore")).toBe(10000);
  const bad = [];
  for (let i = 0; i < count("shore"); i++) {
    const r = guest(i);
    if (
      r.version !== 4 ||
      wardrobe(r).length < 4 ||
      !r.palette ||
      !r.locks ||
      r.face.length !== 5 ||
      !r.face.every(Number.isFinite) ||
      !r.build ||
      !r.hair ||
      !r.eyeShape ||
      !r.mouthShape ||
      !r.cut ||
      !Array.isArray(r.details) ||
      ![
        r.skin,
        r.hairColor,
        r.eyes,
        r.cloth,
        r.lining,
        r.shirt,
        r.trousers,
      ].every((c) => /^[0-9a-f]{6}$/i.test(c))
    )
      bad.push(i);
  }
  expect(bad).toEqual([]);
});

it("maps the same grip cue onto the actual animation timeline in either direction", () => {
  const clip = { duration: 2.5, cue: 29 / 24 };
  expect(actionSample(0, clip)).toBe(0);
  expect(actionSample(groundCue, clip)).toBeCloseTo(clip.cue);
  expect(actionSample(1, clip)).toBeCloseTo(clip.duration);
  const values = Array.from({ length: 101 }, (_, i) =>
    actionSample(i / 100, clip),
  );
  expect(values.every((v, i) => i === 0 || v > values[i - 1])).toBe(true);
});
it("keeps the chair fixed while the wrist carries the lamp and leaves it grounded on release", () => {
  const rest = new Float32Array(25 * 16);
  for (let j = 0; j < 25; j++)
    rest.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -0.4, 0, 1], j * 16);
  const lamp = [0.416, 0.582, 0.332],
    wrist = [0.365, 1.23, 0.243];
  const start = point(rest, 10, wrist);
  for (let i = 0; i <= 100; i++) {
    const skin = rest.slice();
    const { lower, release } = pose(i / 100);
    const at = seatedReach(skin, lamp, lower, release);
    if (release > 0) expect(at).toEqual([0.598, 0, 0.332]);
    else
      point(skin, 10, wrist).forEach((value, k) =>
        expect(value - at[k]).toBeCloseTo(start[k] - lamp[k], 4),
      );
    expect(skin.every(Number.isFinite)).toBe(true);
    expect(skin.slice(15 * 16)).toEqual(rest.slice(15 * 16));
  }
});

it("directs the camera from one reversible pose clock", () => {
  const state = start();
  for (const [time, angle, pivot] of [
    [0, "wide", "hand"],
    [0.19, "hand", "hand"],
    [0.419, "hand", "hand"],
    [groundCue, "hand", "pond"],
    [0.65, "face", "pond"],
    [1, "wide", "pond"],
    [0.37, "hand", "hand"],
    [0, "wide", "hand"],
  ]) {
    seek(state, time);
    expect([shot(state), state.world.lamp]).toEqual([angle, pivot]);
  }
  expect(pose(groundCue)).toMatchObject({ lower: 1, release: 0 });
  expect(pose(0.55).release).toBeCloseTo(0.5);
  expect(pose(1)).toEqual({ lower: 1, release: 1, look: 1 });
});

it("lets a locked camera and pause keep the exact grip", () => {
  const state = start();
  state.camera = "face";
  command(state, "carry");
  tick(state, seconds * 0.36);
  expect(shot(state)).toBe("face");
  command(state, "play");
  const paused = state.p;
  command(state, "cross");
  tick(state, seconds);
  expect(state.p).toBe(paused);
  expect(state.world.room).toBe("pond");
  command(state, "play");
  tick(state, seconds);
  expect(state.world.lamp).toBe("pond");
  expect(state.playing).toBe(false);
  command(state, "carry");
  tick(state, seconds);
  expect(state.world).toEqual(start().world);
});

it("cuts rooms once under the veil, leaving the lit Lamp on its bank", () => {
  const s = start();
  command(s, "carry", true);
  command(s, "cross");
  tick(s, 0.55);
  expect(s.world.room).toBe("pond");
  tick(s, 0.1);
  expect(s.world.room).toBe("attic");
  expect(present(s)).toBe(false);
  tick(s, 1);
  seek(s, 0);
  command(s, "flame");
  command(s, "play");
  expect(s.world).toEqual({ room: "attic", lamp: "pond", lit: true });
  expect(s.p).toBe(1);
  expect(s.glow).toBe(0);
  command(s, "cross", true);
  expect(s.world.lamp).toBe("pond");
  expect(s.glow).toBe(1);
  command(s, "carry", true);
  expect(s.world).toEqual(start().world);
});

it("honors the attic light rule and recovers a stranded traveller", () => {
  const s = start();
  command(s, "cross", true);
  expect(passage(s.world)).toBeNull();
  command(s, "flame");
  tick(s, 0.1);
  expect(s.glow).toBeGreaterThan(0);
  expect(s.glow).toBeLessThan(1);
  command(s, "carry", true);
  command(s, "cross", true);
  expect(stranded(s.world)).toBe(true);
  command(s, "cross", true);
  expect(s).toEqual(start());
});

it("traces both ways along a brightness edge and stops at a material change", () => {
  const width = 32,
    height = 20,
    light = new Float32Array(width * height);
  for (let i = 0; i < light.length; i++)
    light[i] = Math.floor(i / width) * 3 + (i % width >= 22 ? 120 : 0);
  const path = follow(light, width, height, 15, 10, 15, 1, 3);
  expect(path.length).toBeGreaterThan(8);
  expect(path.some(([x]) => x < 15)).toBe(true);
  expect(path.some(([x]) => x > 15)).toBe(true);
  expect(path.every(([x, y]) => x < 22 && y === 10)).toBe(true);
  expect(path).toEqual(follow(light, width, height, 15, 10, 15, 1, 3));
  expect(follow(light.fill(10), width, height, 15, 10, 15, 1, 3)).toHaveLength(
    1,
  );
});

it("starts explicit playback after a still frame in reduced motion", () => {
  const s = start();
  command(s, "play", true);
  tick(s, 0);
  tick(s, 0.13);
  expect(s.p).toBeGreaterThan(0);
  command(s, "play", true);
  expect(s.playing).toBe(false);
});

it("projects contact shade from the supporting vertices at either camera width", () => {
  const footprint = figureFootprint(new Float32Array([
    -.3, .01, -.2, 0, 0, 0, 6,
    .3, .02, .2, 0, 0, 0, 6,
    1.2, 1.1, .4, 0, 0, 0, 6,
  ]));
  const camera = [0, 1, 4, 0, 2, .4, .5];
  const wide = footprint(camera, 1440 / 900);
  const narrow = footprint(camera, 390 / 844);
  expect(wide[0]).toBeCloseTo(.5);
  expect(wide[1]).toBeCloseTo(.1);
  expect(wide[2] * 1440 / 900).toBeCloseTo(.21);
  expect(narrow[2] * 390 / 844).toBeCloseTo(.21);
  expect(narrow[3]).toBeCloseTo(wide[3]);
  for (const id of ["listener", "badger", "oak", "ratiradio-raven"]) {
    const support = figureFootprint(sculpture(id, false).vertices)(camera, 2 / 3);
    expect(support.every(Number.isFinite), id).toBe(true);
    expect(support[2]).toBeGreaterThan(support[3]);
    expect(support[3]).toBeGreaterThan(0);
  }
});

it("skips empty cast slots and bounds the six shader contacts", () => {
  const source = new Float32Array(36);
  source.set([1, 2, 3, .5], 4);
  source.set([4, 5, 6, .25], 20);
  const target = new Float32Array(24);
  expect(packContacts(source, target)).toBe(2);
  expect(Array.from(target.slice(0, 8))).toEqual([1, 2, 3, .5, 4, 5, 6, .25]);
  expect(packContacts(source.fill(0), target)).toBe(0);
  expect(packContacts(source.fill(1), target)).toBe(6);
});
