import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";

function load(id, edit) {
  const bytes = readFileSync(
    new URL(
      "../v2/card-game/assets/black-pond/" + id + ".glb",
      import.meta.url,
    ),
  );
  const doc = JSON.parse(
    bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
  );
  edit?.(bytes, doc);
  const uploads = [];
  const noop = () => {};
  const actor = valeModel(
    {
      createBuffer: () => ({}),
      createVertexArray: () => ({}),
      bindBuffer: noop,
      bufferData: noop,
      bindVertexArray: noop,
      enableVertexAttribArray: noop,
      vertexAttribPointer: noop,
      deleteBuffer: noop,
      deleteVertexArray: noop,
      bufferSubData: (_, offset, data) => uploads.push(data.slice()),
    },
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  return { actor, uploads, doc };
}

it("skips unchanged face and grip regions during the walk cycle", () => {
  const { actor, uploads } = load("vale");
  for (let frame = 0; frame <= 28; ++frame) actor.pose(frame / 24, "Walk");
  expect(uploads).toHaveLength(4);
  actor.pose(1, "Pond Idle");
  expect(uploads).toHaveLength(6);
  actor.pose(1, "Pond Idle");
  expect(uploads).toHaveLength(6);
  actor.dispose();
});

it("shares clips while allowing independent facial motion and prop contact", () => {
  const a = load("vale"),
    b = load("mara");
  expect(a.actor.clips).toBe(b.actor.clips);
  const lamp = a.actor.pose(0);
  const pose = a.actor.skin.slice();
  expect(
    b.actor.pose(0, "Pond Idle", null, 1, {
      blink: 1,
      gaze: -0.8,
      gesture: 0.6,
      smile: 0.9,
    }),
  ).toEqual(lamp);
  expect(b.actor.skin).not.toEqual(pose);
  expect(a.actor.skin).toEqual(pose);
  expect(b.actor.pose(0)).toEqual(lamp);
  expect(b.actor.skin.slice(0, 21 * 16)).toEqual(pose.slice(0, 21 * 16));
  const hand = point(b, "Hand.L");
  const palm = [0.432, 1.269, 0.277];
  b.actor.pose(0, "Ground Idle");
  const resting = hand(palm)[1];
  b.actor.pose(0, "Ground Idle", null, 1, { perform: 1 });
  expect(hand(palm)[1]).toBeGreaterThan(resting + 0.3);
  a.actor.dispose();
  b.actor.dispose();
});

function point({ actor, doc }, joint) {
  const bone = doc.skins[0].joints.findIndex(
    (id) => doc.nodes[id].name === joint,
  );
  expect(bone).toBeGreaterThanOrEqual(0);
  return ([x, y, z]) =>
    [0, 1, 2].map((i) => {
      const k = 16 * bone + i;
      return (
        actor.skin[k] * x +
        actor.skin[k + 4] * y +
        actor.skin[k + 8] * z +
        actor.skin[k + 12]
      );
    });
}

it("rejects changed key timing before it can reuse a cached library", () => {
  load("vale").actor.dispose();
  expect(() =>
    load("vale", (bytes, doc) => {
      const { input } = doc.animations[0].samplers.find(
        (s) => doc.accessors[s.input].count > 2,
      );
      const a = doc.accessors[input];
      const base =
        28 + bytes.readUInt32LE(12) + doc.bufferViews[a.bufferView].byteOffset;
      bytes.writeFloatLE(0, base + 4);
    }),
  ).toThrow("evenly sampled");
});

it("keeps the seated model grounded and tests all available propulsion contacts", () => {
  const rig = load("ada");
  const { actor } = rig;
  actor.pose(0);
  const root = point(rig, "Root");
  expect(root([0, 0, 0])).toEqual([0, 0, 0]);
  expect(actor.clips.has("Walk")).toBe(false);
  expect(actor.motion).toBeDefined();
  expect(actor.locomotion).toBe("Roll");
  const { push, wheelContacts } = actor.motion;
  const { duration } = actor.clips.get("Roll");
  expect(actor.stride).toBeCloseTo(10 * Math.PI * 0.34, 6);
  expect(duration).toBe(15);
  for (const [side, sign] of [
    ["L", 1],
    ["R", -1],
  ]) {
    const hand = point(rig, "Hand." + side);
    const [x, radius] = push.reach[side];
    const rear = point(rig, "Wheel.rear." + side);
    const front = point(rig, "Wheel.front." + side);
    const frames = (duration * 24) / push.cycles;
    for (let i = 0; i <= frames; i++) {
      const phase = i / frames,
        distance = (actor.stride * phase) / push.cycles;
      const lamp = actor.pose(i / 24, "Roll", null, 1, {
        perform: 1,
        gaze: 0.7,
      });
      expect(
        Math.hypot(lamp[0] - 0.22, lamp[1] - 0.407, lamp[2] - 0.27),
      ).toBeLessThan(0.001);
      expect(rear([sign * 0.3, 0.68, 0])[2]).toBeCloseTo(
        0.34 * Math.sin(distance / 0.34),
        5,
      );
      expect(front([sign * 0.22, 0.2, 0.36])[2]).toBeCloseTo(
        0.36 + 0.1 * Math.sin(distance / 0.1),
        5,
      );
      const [px, py, pz] = hand(push.palms[side]);
      if (phase <= push.end) {
        const angle = push.startAngle + distance / 0.34;
        expect(
          Math.hypot(
            px - sign * x,
            py - 0.34 - radius * Math.cos(angle),
            pz - radius * Math.sin(angle),
          ),
        ).toBeLessThan(0.0005);
      }
      if (i === 23) expect(Math.abs(px)).toBeGreaterThan(x + 0.02);
    }
  }
  expect(Array.from(actor.feet)).toEqual(
    Array.from(new Float32Array(wheelContacts)),
  );
  actor.pose(duration - 0.000001, "Roll");
  const last = actor.skin.slice();
  actor.pose(0, "Roll");
  expect(actor.skin.every((v, i) => Math.abs(v - last[i]) < 0.0001)).toBe(true);
  actor.dispose();
});

it.each(["vale", "ada"])(
  "preserves %s's contacts under tilt, facial acting and camera changes",
  (id) => {
    const { actor } = load(id);
    const clip = actor.locomotion;
    for (const t of [0, 0.27, 0.5, 0.86]) {
      const lamp = actor.pose(t, clip);
      const feet = actor.feet.slice();
      const skull = actor.skin.slice(7 * 16, 8 * 16);
      for (const angle of [-2.1, 0, 1.04]) {
        expect(
          actor.pose(t, clip, null, 1, {
            anime: true,
            angle,
            pitch: 0.28,
            wink: 1,
            accent: 1,
          }),
        ).toEqual(lamp);
        expect(actor.feet).toEqual(feet);
        expect(actor.skin.slice(7 * 16, 8 * 16)).not.toEqual(skull);
      }
    }
    actor.dispose();
  },
);

it("adjusts the free greeting for each profile without moving the feet", () => {
  const { actor } = load("vale");
  const pose = (angle) => {
    actor.pose(0.14, "Ground Idle", null, 1, {
      anime: true,
      angle,
      perform: 0.85,
      handsFree: true,
    });
    return actor.skin.slice();
  };
  const left = pose(-1.57);
  const feet = actor.feet.slice();
  expect(pose(1.57)).not.toEqual(left);
  expect(actor.feet).toEqual(feet);
  actor.dispose();
});
