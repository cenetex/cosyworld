import { expect, it } from "vitest";
import { createTalk, facing, lineFacts, talkAxis, talkCamera, talkPair, talkShot, OPEN_MS, REACT_MS, STILL_MS } from "../v2/card-game/talk-shots.mjs";
import { FEELINGS } from "../v2/card-game/feelings.mjs";
import { talkPose } from "../v2/card-game/talk-poses.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

const pair = ["ash", "birch"];
const line = (key, speaker, extra = {}) => ({ phase: "speaking", speaker, listener: pair.find(id => id !== speaker),
  silent: false, mood: "calm", line: { key, notable: null, complete: false, busy: true, ...extra } });
const shown = (perf) => ({ ...perf, phase: "hold", line: { ...perf.line, complete: true } });
const wait = { phase: "approach", speaker: null, listener: null, silent: false };
const see = ({ shot }) => [shot.kind, shot.subject];

it("opens on both, gives the speaker the frame and holds a plain line there", () => {
  const talk = createTalk();
  expect(talk.update({ perf: wait, pair, now: 0 }).shot.kind).toBe("both");
  expect(talk.update({ perf: wait, pair, now: 9000 }).shot.kind).toBe("both");
  const first = line("1", "ash");
  expect(see(talk.update({ perf: first, pair, now: 9100 }))).toEqual(["speaker", "ash"]);
  const held = talk.update({ perf: shown(first), pair, now: 11000 }).shot;
  expect(talk.update({ perf: shown(first), pair, now: 30000 }).shot).toBe(held);
  expect(talk.update({ perf: line("2", "ash"), pair, now: 31000 }).shot).toBe(held);
  expect(see(talk.update({ perf: line("3", "birch"), pair, now: 32000 }))).toEqual(["speaker", "birch"]);
});

it("skips the opening for a line that is here and finishes a short opening first", () => {
  expect(see(createTalk().update({ perf: line("1", "ash"), pair, now: 5 }))).toEqual(["speaker", "ash"]);
  const talk = createTalk();
  talk.update({ perf: wait, pair, now: 0 });
  expect(talk.update({ perf: line("1", "ash"), pair, now: 200 }).shot.kind).toBe("both");
  expect(talk.update({ perf: line("1", "ash"), pair, now: OPEN_MS }).shot.kind).toBe("speaker");
});

it("cuts to the listener only after a notable line is fully shown", () => {
  for (const notable of ["question", "refusal", "gift", "meeting"]) {
    const talk = createTalk(), perf = line("1", "ash", { notable });
    expect(talk.update({ perf, pair, now: 0 }).shot.kind).toBe("speaker");
    expect(talk.update({ perf, pair, now: 5000 }).shot.kind).toBe("speaker");
    talk.update({ perf: shown(perf), pair, now: 6000 });
    expect(see(talk.update({ perf: shown(perf), pair, now: 6000 + REACT_MS }))).toEqual(["reaction", "birch"]);
    expect(see(talk.update({ perf: { ...shown(perf), phase: "approach" }, pair, now: 60000 }))).toEqual(["reaction", "birch"]);
    expect(see(talk.update({ perf: line("2", "birch"), pair, now: 60001 }))).toEqual(["reaction", "birch"]);
    expect(see(talk.update({ perf: line("3", "ash"), pair, now: 70000 }))).toEqual(["speaker", "ash"]);
  }
});

it("keeps the shot and the poses on a silent beat", () => {
  const talk = createTalk();
  const before = talk.update({ perf: line("1", "ash"), pair, now: 0 });
  const hush = { ...line("2", "birch", { complete: true }), phase: "hold", silent: true };
  const after = talk.update({ perf: hush, pair, now: 4000 });
  expect(after.shot).toBe(before.shot);
  expect(after.poses).toEqual(before.poses);
  expect(talk.update({ perf: { ...hush, line: { ...hush.line, busy: false } }, pair, now: 4100 })).toBeNull();
});

it("does not take the last line of an old talk for the first line of a new one", () => {
  const talk = createTalk(), perf = line("1", "ash");
  talk.update({ perf, pair, now: 0 });
  expect(talk.update({ perf: { ...perf, phase: "idle" }, pair, now: 10 })).toBeNull();
  expect(talk.faced).toEqual(pair);
  expect(talk.update({ perf: { ...shown(perf), phase: "approach" }, pair, now: 900 }).shot.kind).toBe("both");
  expect(talk.update({ perf, pair, now: 950, blocked: true })).toBeNull();
});

it("uses plain timed cuts with reduced motion", () => {
  const talk = createTalk(), perf = shown(line("1", "ash", { notable: "question" }));
  const first = talk.update({ perf, pair, now: 0, reduced: true });
  expect(first).toMatchObject({ away: null, due: STILL_MS });
  expect(first.shot.kind).toBe("speaker");
  expect(talk.update({ perf, pair, now: STILL_MS, reduced: true }).shot.kind).toBe("reaction");
});

it("glances away as a line starts and returns before it ends", () => {
  const talk = createTalk(), perf = line("1", "ash");
  expect(talk.update({ perf, pair, now: 0 }).away).toBe("ash");
  expect(talk.update({ perf, pair, now: 2000 }).away).toBeNull();
});

it("never gives a person the same pose twice in a row", () => {
  for (const tone of [...FEELINGS, "question", "refusal", "listen", "wait"]) {
    let last;
    for (let i = 0; i < 40; i++) {
      const next = talkPose("ash", `line-${i}`, tone, last);
      expect(next.name).not.toBe(last);
      expect(next.angles).toBeTruthy();
      last = next.name;
    }
  }
});

it("finds the pair from the line first and then from the played cards", () => {
  const here = ["ash", "birch", "cedar"];
  const frame = { kind: "pair", subject: "cedar", partner: "ash" };
  expect(talkPair(line("1", "birch"), frame, here)).toEqual(["birch", "ash"]);
  expect(talkPair(wait, frame, here)).toEqual(["ash", "cedar"]);
  expect(talkPair(wait, { ...frame, preview: true }, here)).toBeNull();
  expect(talkPair(wait, frame, ["ash"])).toBeNull();
  expect(talkPair({ ...line("1", "ash"), listener: "ash" }, null, here)).toBeNull();
});

it("reads the committed play before the words", () => {
  const play = (extra) => ({ log: [{ turn: 4, kind: "action", actorId: "ash", targetId: "birch", ...extra }] });
  const said = (actorId, text = "Well.") => ({ actorId, text, turn: 4 });
  expect(lineFacts(play({ verb: "ask", accepted: false }), said("birch", "Why?"))).toMatchObject({ listener: "ash", notable: "refusal", mood: "guarded", reaction: "sad" });
  expect(lineFacts(play({ verb: "ask", accepted: false }), said("ash")).notable).toBeNull();
  expect(lineFacts(play({ verb: "give", accepted: true }), said("birch")).notable).toBe("gift");
  expect(lineFacts(play({ verb: "talk" }), said("ash", "Is it so?”"))).toMatchObject({ listener: "birch", notable: "question" });
  expect(lineFacts({ ...play({ verb: "talk" }), packs: { p: { met: { birch: 4 } } } }, said("ash")).notable).toBe("meeting");
  expect(lineFacts({ ...play({ verb: "talk" }), packs: { p: { met: { birch: 3 } } } }, said("ash")).notable).toBeNull();
  expect(lineFacts({}, null)).toBeNull();
});

const views = [[1190, 1130], [375, 812], [1440, 900], [844, 390]];
const base = [0, 1.6, 5, .1];
const spots = [
  [{ x: -.7, y: 1.7, z: 0 }, { x: .7, y: 1.9, z: 0 }],
  [{ x: 1, y: 1.2, z: -.4 }, { x: -1, y: 1.8, z: .5 }],
];

it.each(views)("keeps each face in frame, on its own side, and inside one line at %ix%i", (w, h) => {
  const floor = shoreFloor(h);
  for (const [a, b] of spots) {
    const axis = talkAxis(base, a, b);
    const across = Math.sign((b.x - a.x) * Math.cos(axis) + (b.z - a.z) * Math.sin(axis));
    for (const kind of ["speaker", "reaction"]) {
      const shots = [[a, b, across], [b, a, -across]].map(([lead, other, side]) => {
        const camera = talkCamera(base, { kind }, lead, other, w, h, floor);
        const head = projectFoot(lead, camera, w, h, floor), chin = projectFoot({ ...lead, y: lead.y - .27 }, camera, w, h, floor);
        expect(head.top).toBeGreaterThan(20);
        expect(chin.top).toBeLessThan(h * .62);
        expect(head.left).toBeGreaterThan(w * .25);
        expect(head.left).toBeLessThan(w * .75);
        const look = facing(lead, other, axis), seen = look.body + look.head + camera[3];
        expect(Math.sign(seen)).toBe(side);
        expect(Math.abs(seen)).toBeGreaterThan(.2);
        expect(Math.abs(seen)).toBeLessThan(.6);
        return Math.sign((camera[0] - a.x) * (b.z - a.z) - (camera[2] - a.z) * (b.x - a.x));
      });
      expect(shots[0]).toBe(shots[1]);
    }
  }
});

it("chooses a shot from plain facts alone", () => {
  expect(talkShot({ now: 0, opened: 0, first: "ash", second: "birch" })).toEqual({ kind: "both", subject: "birch", partner: "ash" });
});

it("gives a plain line a reaction shot only when the feeling is strong", () => {
  for (const strength of ["slight", "clear", "strong"]) {
    const talk = createTalk(), perf = line("1", "ash", { strength, reaction: "afraid" });
    talk.update({ perf, pair, now: 0 });
    talk.update({ perf: shown(perf), pair, now: 5000 });
    const { shot } = talk.update({ perf: shown(perf), pair, now: 5000 + REACT_MS });
    expect(shot.kind).toBe(strength === "strong" ? "reaction" : "speaker");
    expect(talk.mood("birch")).toBe("afraid");
  }
});

it("moves once from the facts to a later pick inside the same shot", () => {
  const talk = createTalk(), first = line("1", "ash", { strength: "clear", reaction: "calm" });
  const before = talk.update({ perf: first, pair, now: 0 });
  const perf = { ...first, mood: "sad", line: { ...first.line, strength: "strong", reaction: "shocked" } };
  const after = talk.update({ perf, pair, now: 250 });
  expect(talk.mood("ash")).toBe("sad");
  expect(talk.mood("birch")).toBe("calm");
  expect(after.poses.ash.name).not.toBe(before.poses.ash.name);
  expect(after.poses.birch).toBe(before.poses.birch);
  expect(after.shot).toMatchObject({ kind: "speaker", subject: "ash", strength: "strong", eased: true });
  const again = talk.update({ perf, pair, now: 300 });
  expect(again.shot).toBe(after.shot);
  expect(again.poses).toBe(after.poses);
});

it("takes a pick from the line, or from the shared scene, over the facts", () => {
  const world = { log: [{ turn: 4, kind: "action", actorId: "ash", targetId: "birch", verb: "ask", accepted: false }] };
  const said = { seq: 9, actorId: "birch", text: "No.", turn: 4 };
  const feeling = { feeling: "amused", strength: "strong" };
  expect(lineFacts(world, { ...said, feeling })).toMatchObject({ notable: "refusal", mood: "amused", reaction: "sad", strength: "strong" });
  expect(lineFacts(world, said, { history: [{ lines: [{ ...said, feeling }] }] }).mood).toBe("amused");
  const threat = { log: [{ ...world.log[0], verb: "threaten", accepted: undefined }] };
  expect(lineFacts(threat, { ...said, actorId: "ash" })).toMatchObject({ mood: "angry", reaction: "afraid", strength: "strong" });
  expect(lineFacts(threat, said)).toMatchObject({ mood: "guarded", reaction: "angry" });
});

it("films whoever is awake when the other has dozed off", () => {
  const present = pair, asleep = ["birch"];
  const said = speaker => ({ speaker, listener: pair.find(id => id !== speaker), line: {} });
  expect(talkPair(said("ash"), null, present, asleep)).toEqual(["ash", "birch"]);
  expect(talkPair(said("ash"), null, present, pair)).toBeNull();
  const shot = extra => talkShot({ now: 5000, opened: 0, first: "ash", second: "birch", began: 1000, asleep, ...extra });
  expect(shot({ speaker: "ash", listener: "birch", notable: "question", shown: 2000 })).toMatchObject({ kind: "speaker", subject: "ash" });
  expect(shot({ speaker: "birch", listener: "ash" })).toMatchObject({ kind: "speaker", subject: "ash", partner: "birch" });
});
