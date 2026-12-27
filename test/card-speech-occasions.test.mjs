import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { describe, expect, it, vi } from "vitest";
import {
  createWorld,
  legalActions,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  SPEECH_OCCASIONS,
  createNarrator,
  speechOccasions,
  narrativeContext,
  applyGeneratedText,
  voicesNobody,
} from "../v2/card-game/narrative.mjs";
import { playedEntry } from "../v2/card-game/speech-occasions.mjs";
import { talkRewardPreview, talkRewardTier } from "../v2/card-game/rules.mjs";
import { wantRevealVoice } from "../v2/card-game/character-speech.mjs";
import { dialogueCast } from "../v2/card-game/scene-cast.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import speech from "../v2/card-game/speech.json" with { type: "json" };
import { act as actOn, reload } from "./helpers/play.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";

const act = (s, kind, target) =>
  actOn(s, (a) => a.kind === kind && !a.sleep && !a.guards && (!target || a.target === target));
const occasions = (s) => speechOccasions(s, dialogueCast(s));
const meeting = () => {
  const s = createWorld();
  // Behind the station: the station is a sanctuary, where no one attacks.
  s.actors.vale.place = s.actors.moth.place = "behind-station";
  s.actors.keeper.place = "pond";
  Object.assign(s.actors.wittgenstein, { place: "pond", want: null, metTurn: 0 });
  s.actors.baudrillard.want = null;
  s.items.lamp.holder = "keeper";
  s.actors.keeper.want = null;
  s.actors.moth.metTurn = s.actors.keeper.metTurn = 0;
  s.turn = s.revision = 3;
  return s;
};

describe("speech occasions", () => {
  it("names who speaks for every occasion in the speech table", () => {
    expect(Object.keys(speech).sort()).toEqual([...SPEECH_OCCASIONS].sort());
  });

  it("voices Talk, a threat's target and a Wait in battle, and nothing else", () => {
    const s = meeting();
    expect(talkRewardPreview(s, "vale", "moth")).toBe("text");
    expect(talkRewardTier(s, "vale", "moth").id).toBe("uncommon");
    const talked = act(s, "talk", "moth");
    expect(occasions(talked)).toMatchObject({
      occasion: "talk",
      speakers: ["vale", "moth"],
      scenery: false,
    });
    expect(talkRewardPreview(talked, "vale", "moth")).toBeNull();
    earnTalk(talked, "moth", "vale");
    expect(occasions(act(talked, "talk", "moth"))).toMatchObject({
      occasion: null,
      speakers: [],
    });
    const sameLevel = meeting();
    sameLevel.actors.vale.upgrades = ["arcanum-0"];
    sameLevel.actors.vale.arcana = { proved: ["arcanum-0"], did: [], level: 1, cards: { "arcanum-0": 1 } };
    expect(talkRewardPreview(sameLevel, "vale", "moth")).toBeNull();
    const sameTalk = act(sameLevel, "talk", "moth");
    expect(playedEntry(sameTalk).exchanged).toContainEqual({
      from: "moth", to: "vale", cards: [expect.objectContaining({ kind: "want", id: "lamp", fresh: true })],
    });
    expect(occasions(sameTalk)).toMatchObject({ occasion: "talk", speakers: ["vale", "moth"] });
    earnTalk(sameTalk, "moth", "vale");
    expect(occasions(act(sameTalk, "talk", "moth"))).toMatchObject({ occasion: null, speakers: [] });
    const higher = meeting();
    higher.actors.moth.xp = 15;
    higher.actors.moth.level = 5;
    expect(talkRewardPreview(higher, "vale", "moth")).toBe("voice");
    expect(talkRewardTier(higher, "vale", "moth").id).toBe("rare");
    const voicedTalk = act(higher, "talk", "moth");
    expect(occasions(voicedTalk)).toMatchObject({
      occasion: "talk",
      speakers: ["vale", "moth"],
    });
    expect(
      wantRevealVoice(voicedTalk, {
        actorId: "moth",
        turn: voicedTalk.turn,
        text: "Bring the lamp.",
      }),
    ).toBe(true);
    const threatened = act(s, "threaten", "moth");
    expect(occasions(threatened)).toMatchObject({
      occasion: "threatened",
      speakers: ["moth"],
    });
    // A round with no strike ends the battle; the Wait still speaks.
    const waited = act(threatened, "wait");
    expect(waited.standoffs).toEqual([]);
    expect(occasions(waited)).toMatchObject({
      occasion: "battle_wait",
      speakers: ["vale", "moth"],
    });
    expect(occasions(act(threatened, "attack", "moth")).speakers).toEqual([]);
  });

  it("captions only the opening and a first arrival", () => {
    let s = createWorld();
    expect(occasions(s)).toMatchObject({ occasion: "opening", scenery: true });
    s = act(s, "move", "behind-station");
    expect(occasions(s)).toMatchObject({
      occasion: "new_place",
      speakers: [],
      scenery: true,
    });
    expect(occasions(act(s, "move", "station"))).toMatchObject({
      occasion: null,
      speakers: [],
      scenery: false,
    });
  });

  it("continues a legal return Talk when the two speakers heard the earlier reply here", () => {
    const first = act(meeting(), "talk", "moth");
    const spoken = applyGeneratedText(first, narrativeContext(first), {
      revision: first.revision,
      model: "fixture-model",
      entries: [
        { id: "vale", text: "What do you need?" },
        { id: "moth", text: "Have you seen the lamp?" },
      ],
    });
    earnTalk(spoken, "moth", "vale");
    const again = act(spoken, "talk", "moth");
    expect(occasions(again)).toMatchObject({ occasion: "talk", speakers: ["vale", "moth"] });
    const context = narrativeContext(again);
    expect(context.conversation.at(-1)?.text).toBe("Have you seen the lamp?");
    const vale = context.entities.find(e => e.id === "vale");
    expect(vale.between.find(e => e.with === "moth").said).toContainEqual(
      expect.objectContaining({ actorId: "moth", text: "Have you seen the lamp?" }),
    );
    for (const change of [
      { silent: true }, { witnesses: ["keeper"] }, { actorId: "keeper" },
      { locationId: "pond" }, { turn: first.turn - 1 },
    ]) {
      const other = structuredClone(again);
      const reply = other.log.findLast(e => e.generated && e.actorId === "moth");
      Object.assign(reply, change);
      expect(occasions(other).speakers, JSON.stringify(change)).toEqual([]);
    }
    const earlier = again.log.find(e => e.turn === first.turn && e.verb === "talk" && e.actorId === "vale");
    earlier.targetId = "keeper";
    expect(occasions(again).speakers).toEqual([]);
  });

  it("speaks once per visit through other actions, reload and a short log", () => {
    let s = act(createWorld({ opening: true }), "wait");
    expect(occasions(s).speakers).toEqual(["vale"]);
    delete s.actors.vale.waitSpeech;
    s = reload(s);
    expect(occasions(act(s, "wait")).speakers).toEqual([]);
    s = selectLamp(selectLamp(s), "lamp");
    for (let i = 0; i < 110; i++) s = act(s, "wait");
    s.log = s.log.slice(-10);
    s = act(reload(s), "wait");
    expect(occasions(s).speakers).toEqual([]);
    s = act(createWorld(), "wait");
    s = act(act(s, "move", "behind-station"), "move", "station");
    expect(occasions(act(s, "wait")).speakers).toEqual(["vale"]);
  });

  it("shares the same Wait and lamp voices with the authority", () => {
    let world = dispatchShared({ op: "create" }).world;
    for (const [kind, speakers] of [
      ["wait", ["vale"]],
      ["drop", []],
      ["wait", []],
      ["take", []],
    ]) {
      const action = legalActions(world).find(
        (a) => a.kind === kind && !a.sleep && (kind === "wait" || a.item === "lamp"),
      );
      const result = dispatchShared({
        op: "play",
        world,
        actor: "vale",
        claimed: ["vale"],
        present: ["vale"],
        action,
      });
      expect(result.ok).toBe(true);
      world = result.world;
      const focus = kind === "take" ? "lamp" : null;
      expect(world.speechVoices.vale).toEqual(focus ? [...speakers, focus] : speakers);
      expect(narrativeContext(world).focus).toBe(focus);
      expect(narrativeContext(world, action, id => id === "lamp").focus).toBeNull();
      expect(occasions(world).speakers).toEqual(speakers);
    }
  });

  it("identifies a resident who starts Talk with a blind traveler", () => {
    const s = createWorld({ seed: 23 });
    s.actors.vale.curses = { blind: { by: "keeper", turn: 0 } };
    s.actors.moth.place = s.actors.vale.place = "station";
    s.actors.keeper.place = "attic";
    s.actors.moth.want = newWant("person", "vale", 0);
    const greeted = act(s, "wait");
    expect(narrativeContext(greeted).outcome).toMatchObject({
      card: { kind: "wait" }, talkFrom: "moth",
    });
    expect(narrativeContext(act(greeted, "wait")).outcome).not.toHaveProperty("talkFrom");
  });

  it("keeps the avatar quiet on a solo Wait when it spoke last", () => {
    const speak = (s) => {
      const context = narrativeContext(s);
      return applyGeneratedText(s, context, {
        revision: s.revision,
        model: "fixture-model",
        entries: context.entities.map(({ id }) => ({ id, text: `${id} says a line.` })),
      });
    };
    const lastVoice = (s) => s.log.findLast((e) => e.generated && e.kind === "dialogue").actorId;
    const met = speak(act(meeting(), "talk", "moth"));
    expect(lastVoice(met)).toBe("moth");
    expect(narrativeContext(act(met, "wait")).speakers).toEqual(["vale"]);
    const lone = meeting();
    lone.actors.moth.place = "pond";
    lone.actors.moth.want = null;
    const spoke = speak(act(lone, "wait"));
    expect(lastVoice(spoke)).toBe("vale");
    const home = spoke.actors.vale.place;
    const away = act(spoke, "move");
    const back = act(away, "move", home);
    const again = act(back, "wait");
    expect(occasions(again)).toMatchObject({ speakers: ["vale"], scenery: false });
    expect(narrativeContext(again).speakers).toEqual([]);
  });

  it("asks for a private reflection after a quiet Wait", async () => {
    const world = act(act(createWorld({ opening: true }), "wait"), "wait");
    const request = vi.fn();
    const reflect = vi.fn(async () => ({ reflections: [] }));
    createNarrator({
      getWorld: () => world,
      request,
      reflect,
      apply: vi.fn(),
      status: () => {},
    }).changed();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(request).not.toHaveBeenCalled();
    expect(reflect).toHaveBeenCalledTimes(1);
    expect(reflect.mock.calls[0][0].resting).toBe("vale");
    world.opening.crossed = true;
    world.opening.met.moth = world.turn;
    world.actors.moth.place = "attic";
    expect(narrativeContext(world).resting).toBeNull();
  });

  it("sends no request for a silent scene and leaves the hand ready", async () => {
    const world = createWorld();
    world.turn = world.revision = 1;
    const request = vi.fn();
    const status = vi.fn();
    const started = vi.fn();
    const apply = vi.fn();
    const quiet = vi.fn();
    const silent = (context) => ({
      ...context,
      speakers: [],
      scenery: false,
      focus: null,
    });
    createNarrator({
      getWorld: () => world,
      apply,
      status,
      started,
      silent: quiet,
      request,
      limit: silent,
    }).changed();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(voicesNobody(started.mock.lastCall[0])).toBe(true);
    expect(request).not.toHaveBeenCalled();
    expect(status.mock.calls).toEqual([["ready"]]);
    expect(apply).not.toHaveBeenCalled();
    expect(quiet).toHaveBeenCalledTimes(1);
  });
});
