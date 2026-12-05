import { it } from "vitest";
import assert from "node:assert/strict";
import { createHandMotions, receivedGift, TRAVEL_EASE, TRAVEL_MS, travelFrames } from "../v2/card-game/card-travel.mjs";

const frames = travelFrames({ left: 200, top: 30 }, { left: 50, top: 50 });
function card(holder = "vale") {
  return {
    dataset: { holder }, parentElement: {}, isConnected: true, hidden: false, animations: [],
    animate(keyframes, options) {
      let resolve, reject;
      const motion = {
        keyframes, options, playState: "running", currentTime: 120, cancelled: 0,
        finished: new Promise((yes, no) => { resolve = yes; reject = no; }),
        cancel() { this.playState = "idle"; this.cancelled++; reject(new Error("Cancelled")); },
        finish() { this.playState = "finished"; resolve(); },
      };
      this.animations.push(motion);
      return motion;
    },
  };
}
const fly = (motions, element) =>
  motions.move("frame:lamp", element, frames, TRAVEL_MS, 0, TRAVEL_EASE, true);

it("keeps the same handover through cosmetic redraws and later layout requests", () => {
  const motions = createHandMotions(), element = card(), flight = fly(motions, element);
  motions.redraw(true);
  motions.reconcile();
  const layout = motions.move("frame:lamp", element, { translate: ["10px 0", "0 0"] });
  assert.equal(layout, flight);
  assert.equal(element.animations.length, 1);
  assert.equal(flight.playState, "running");
  assert.equal(flight.cancelled, 0);
  assert.equal(flight.currentTime, 120);
  assert.equal(flight.options.duration, TRAVEL_MS);
});

for (const [reason, change] of [
  ["new holder", (frame) => { frame.dataset.holder = "moth"; }],
  ["removed frame", (frame) => { frame.isConnected = false; }],
  ["different parent", (frame) => { frame.parentElement = {}; }],
  ["folded frame", (frame) => { frame.hidden = true; }],
]) it(`cancels a flight after reconciliation reveals a ${reason}`, () => {
  const motions = createHandMotions(), element = card(), flight = fly(motions, element);
  motions.redraw(true);
  change(element);
  motions.reconcile();
  assert.equal(flight.playState, "idle");
  assert.deepEqual(motions.values(), []);
});

it("starts a real second handover and keeps it when the cancelled promise settles", async () => {
  const motions = createHandMotions(), oldFrame = card(), first = fly(motions, oldFrame);
  motions.redraw(true);
  oldFrame.isConnected = false;
  motions.reconcile();
  const nextFrame = card("moth"), second = fly(motions, nextFrame);
  await Promise.resolve();
  assert.equal(first.cancelled, 1);
  assert.notEqual(first, second);
  assert.equal(second.playState, "running");
  assert.deepEqual(motions.values(), [second]);
  second.finish();
  await Promise.resolve();
  assert.deepEqual(motions.values(), []);
});

it("cleans up a finished reference without changing it to cancelled", () => {
  const motions = createHandMotions(), element = card(), flight = fly(motions, element);
  for (const motion of motions.values()) motion.finish();
  motions.redraw(false);
  assert.equal(flight.playState, "finished");
  assert.equal(flight.cancelled, 0);
  assert.deepEqual(motions.values(), []);
});

it("cancels ordinary layout on redraw and flights when the scene no longer keeps them", () => {
  const motions = createHandMotions(), element = card();
  const layout = motions.move("frame:lamp", element, { translate: ["10px 0", "0 0"] });
  motions.redraw(true);
  assert.equal(layout.cancelled, 1);
  const flight = fly(motions, element);
  motions.redraw(false);
  assert.equal(flight.cancelled, 1);
  assert.deepEqual(motions.values(), []);
});

it("marks a newly accepted gift only while the recipient still owns it", () => {
  const gift = { seq: 12, kind: "action", verb: "give", accepted: true, actorId: "vale", itemId: "lamp", targetId: "keeper" };
  const world = { eventSeq: 12, log: [gift], items: { lamp: { holder: "keeper" } } };
  assert.equal(receivedGift(world, 11, "vale"), gift);
  assert.equal(receivedGift(world, 11, "keeper"), gift);
  assert.equal(receivedGift(world, 11, "moth"), null);
  assert.equal(receivedGift(world, null, "vale"), null);
  assert.equal(receivedGift(world, 12, "vale"), null);
  assert.equal(receivedGift({ ...world, log: [{ ...gift, accepted: false }] }, 11, "vale"), null);
  assert.equal(receivedGift({ ...world, items: { lamp: { holder: "vale" } } }, 11, "vale"), null);
});

it("holds a static reduced-motion rim across redraws until the item moves again", async () => {
  const motions = createHandMotions(), recipient = card();
  const reduced = { reduced: true, reset: false };
  const gift = { itemId: "lamp", targetId: "keeper" };
  const world = { items: { lamp: { holder: "keeper" } } };
  motions.showRecipient(world, gift, recipient, reduced);
  const [rim] = recipient.animations;
  assert.deepEqual(rim.keyframes[0], rim.keyframes[1]);
  motions.showRecipient(world, null, null, reduced);
  assert.equal(rim.cancelled, 0);
  world.items.lamp.holder = "vale";
  motions.showRecipient(world, null, null, reduced);
  await Promise.resolve();
  assert.equal(rim.cancelled, 1);
  assert.deepEqual(motions.values(), []);
});
