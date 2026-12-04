import test from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../src/config.mjs";
import { emptyState } from "../src/channel.mjs";
import { MEMORY_MS, createRoom, createStats, record, summary } from "../src/room.mjs";
import { begin, heard, hush } from "../src/turns.mjs";

const config = readConfig({ ORCHESTRATOR_URL: "https://cosyworld.example", DISCORD_COORDINATE_INLINE_MS: "20" });
const cast = [
  { id: "rati", name: "RATi" },
  { id: "vale", name: "Vale" },
  { id: "skull", name: "Skull" },
];
const now = timers();

function timers() {
  return { setTimeout: (fn) => (fn(), 1), clearTimeout: () => {} };
}

function next(choice, p) {
  return { answers: { next: { choice, confidence: p, probabilities: { [choice]: p } } }, reason: "ok" };
}

function odds(probabilities) {
  const choice = Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0][0];
  return { answers: { next: { choice, confidence: probabilities[choice], probabilities } }, reason: "ok" };
}

function apart(people, none, residents) {
  const [choice, confidence] = Object.entries({ none, ...residents }).sort((a, b) => b[1] - a[1])[0];
  return { answers: { next: { choice, confidence, probabilities: { none, ...residents }, people } }, reason: "ok" };
}

const village = [...cast, { id: "keeper", name: "Keeper" }, { id: "moth", name: "Moth" }, { id: "oak", name: "Oak" }, { id: "whiskerwind", name: "Whiskerwind" }];
const introductions = { keeper: 0.38, oak: 0.29, rati: 0.08, vale: 0.05, whiskerwind: 0.04, none: 0.12 };

function fixture(answers, extra = {}) {
  const room = createRoom("g1", "c1");
  room.webhookId = "hook";
  const fixed = { room, sent: [], payloads: [], asks: [], logs: [], stats: createStats(), state: emptyState() };
  fixed.deps = {
    config,
    cast,
    state: fixed.state,
    stats: fixed.stats,
    log: (line) => fixed.logs.push(line),
    save: () => {},
    sleep: async () => {},
    coordinate: async (body) => {
      fixed.asks.push(body);
      const answer = answers.shift();
      return typeof answer === "function" ? answer() : answer;
    },
    lines: async (body) => {
      const id = body.addressed ?? body.continuing;
      return { lines: [{ id, text: `I am ${id}, line ${fixed.sent.length + 1}.` }] };
    },
    send: async (target, payload) => {
      fixed.payloads.push(payload);
      fixed.sent.push(payload.username.split(" ")[0]);
      return { id: `s${fixed.sent.length}`, createdTimestamp: Date.now() };
    },
    ...extra,
  };
  fixed.hear = (id, text) => {
    const entry = record(room, { id, createdTimestamp: Date.now(), content: text, author: { id: "u1", bot: false }, member: { displayName: "Ash" } }, "hook", cast, fixed.stats);
    heard(room, entry, fixed.deps, now);
    return room.turning;
  };
  return fixed;
}

test("Jev's next speaker answers, the next ask lets another follow, and none ends the turn", async () => {
  const fixed = fixture([next("vale", 0.8), next("rati", 0.7), next("none", 0.9)]);
  await fixed.hear("m1", "Vale have you met RATi?");
  assert.deepEqual(fixed.sent, ["Vale", "RATi"]);
  assert.deepEqual(fixed.payloads[0].allowedMentions, { parse: [] });
  assert.equal(fixed.asks.length, 3);
  assert.deepEqual(fixed.asks[0].residents.slice(0, 2), ["vale", "rati"]);
  assert.equal(fixed.asks[1].state.history.at(-1).resident, "vale");
  assert.ok(fixed.logs.includes("next choice=vale p=0.80 none=0.20 probs=vale:0.80 action=speak guild=g1 channel=c1"));
  assert.ok(fixed.logs.every((line) => !line.includes("met") && !line.includes("Ash")));
});

test("a choice that none beats by more than the margin stays silent", async () => {
  const fixed = fixture([next("rati", 0.4)]);
  await fixed.hear("m1", "the rain is loud");
  assert.deepEqual(fixed.sent, []);
  assert.equal(fixed.stats.actions.silent, 1);
});

test("the same resident may go on, up to the run cap", async () => {
  const fixed = fixture(Array.from({ length: 9 }, () => next("rati", 0.9)));
  await fixed.hear("m1", "RATi, tell me a story");
  assert.deepEqual(fixed.sent, ["RATi", "RATi", "RATi", "RATi", "RATi", "RATi"]);
  assert.equal(fixed.stats.skips["resident-run"], 1);
});

test("a resident who has spoken yields to another who also wants to speak", async () => {
  const eager = { rati: 0.5, vale: 0.25, keeper: 0.15, oak: 0.04, none: 0.06 };
  const fixed = fixture([odds(eager), odds(eager), odds(eager), odds(eager), next("none", 0.9)], { cast: village });
  await fixed.hear("m1", "Everyone introduce yourselves, one by one.");
  assert.deepEqual(fixed.sent, ["RATi", "Vale", "RATi", "RATi"]);
  assert.ok(fixed.logs.some((line) => line.includes("action=speak turn=vale ")));
});

test("residents who split the vote stay silent when none beats each of them", async () => {
  const fixed = fixture([odds({ none: 0.43, keeper: 0.32, whiskerwind: 0.24 }), next("none", 0.9)], { cast: village });
  await fixed.hear("m1", "the fire is warm tonight");
  assert.deepEqual(fixed.sent, []);
});

test("a group question gets one decision after every message until none wins", async () => {
  const fixed = fixture([odds(introductions), odds({ oak: 0.41, rati: 0.2, none: 0.3 }), odds({ none: 0.65, rati: 0.2, vale: 0.15 }), odds({ vale: 0.9 })], { cast: village });
  await fixed.hear("m1", "Can you each introduce yourselves?");
  assert.deepEqual(fixed.sent, ["Keeper", "Oak"]);
  assert.equal(fixed.asks.length, 3);
  assert.equal(fixed.asks[1].state.history.at(-1).resident, "keeper");
  assert.equal(fixed.asks[2].state.history.at(-1).resident, "oak");
  assert.equal(fixed.stats.actions.silent, 1);
  assert.ok(fixed.logs.includes("next choice=keeper p=0.38 none=0.12 probs=keeper:0.38,oak:0.29,rati:0.08,vale:0.05,whiskerwind:0.04,none:0.12 action=speak guild=g1 channel=c1"));
});

test("the run limit stops a chain of different residents at six", async () => {
  const chain = ["keeper", "oak", "moth", "rati", "vale", "skull", "whiskerwind"].map((id) => odds({ [id]: 0.8, none: 0.1 }));
  const fixed = fixture(chain, { cast: village });
  await fixed.hear("m1", "Hello everyone, who lives here?");
  assert.deepEqual(fixed.sent, ["Keeper", "Oak", "Moth", "RATi", "Vale", "Skull"]);
  assert.equal(fixed.asks.length, 6);
  assert.equal(fixed.stats.skips["resident-run"], 1);
});

test("the run limit is configurable", async () => {
  const fixed = fixture(Array.from({ length: 4 }, () => next("rati", 0.9)), { config: { ...config, DISCORD_MAX_RESIDENT_RUN: 1 } });
  await fixed.hear("m1", "RATi, tell me a story");
  assert.deepEqual(fixed.sent, ["RATi"]);
  assert.equal(fixed.asks.length, 1);
});

test("a reply posted in beats is one of the two replies a message sets off", async () => {
  const said = {
    rati: "The kettle has been singing since the rain began, and every cup on the shelf is warm. Sit by the fire, Ash, and tell me where the road took you.",
    vale: "I came in from the pond with the lamp still lit, and the reflection showed this cottage first. The path behind me is quiet now, and the rain is easing.",
  };
  const asked = [];
  const fixed = fixture([next("rati", 0.9), next("vale", 0.9), next("skull", 0.9)], {
    lines: async (body) => {
      asked.push(body);
      const run = body.messages.length - 1 - body.messages.findLastIndex((m) => !m.resident);
      if (run >= 2) return { lines: [], reason: "enough" };
      return { lines: [{ id: body.addressed, text: said[body.addressed] }] };
    },
  });
  await fixed.hear("m1", "Is anyone home?");
  assert.deepEqual(fixed.sent, ["RATi", "RATi", "Vale", "Vale"]);
  assert.deepEqual(asked[1].messages.at(-1), { resident: "rati", text: said.rati });
  assert.equal(asked[2].messages.length, 3);
  assert.equal(fixed.stats.skips.enough, 1);
  assert.equal(fixed.stats.failures.enough, undefined);
  assert.ok(fixed.logs.includes("lines skipped reason=enough guild=g1 channel=c1"));
});

test("six resident messages at the end of the request stop the turn before anyone is asked", async () => {
  const typed = [];
  const fixed = fixture([next("vale", 0.9)], { typing: async () => typed.push(1) });
  for (let index = 0; index < 6; index += 1) {
    fixed.room.messages.push({ id: `scene:${index}:vale`, at: Date.now(), text: `The lamp is lit, ${index}.`, resident: "vale", scene: true });
  }
  begin(fixed.room, fixed.deps, now);
  await fixed.room.turning;
  assert.deepEqual([fixed.asks.length, typed.length, fixed.sent.length], [0, 0, 0]);
  assert.equal(fixed.stats.skips["resident-run"], 1);
  assert.deepEqual(fixed.stats.failures, {});
  const short = fixture([next("vale", 0.9), next("none", 0.9)]);
  for (let index = 0; index < 5; index += 1) {
    short.room.messages.push({ id: `scene:${index}:vale`, at: Date.now(), text: `The lamp is lit, ${index}.`, resident: "vale", scene: true });
  }
  begin(short.room, short.deps, now);
  await short.room.turning;
  assert.deepEqual(short.sent, ["Vale"]);
  assert.equal(short.stats.skips["resident-run"], 1);
});

test("human messages close together lead to one decision for the latest state", async () => {
  const queued = [];
  const slow = { setTimeout: (fn) => queued.push(fn), clearTimeout: () => queued.shift() };
  const fixed = fixture([next("vale", 0.9), next("none", 0.9)]);
  for (const [id, text] of [["m1", "Vale?"], ["m2", "are you there?"]]) {
    const entry = record(fixed.room, { id, createdTimestamp: Date.now(), content: text, author: { id: "u1", bot: false }, member: { displayName: "Ash" } }, "hook", cast, fixed.stats);
    heard(fixed.room, entry, fixed.deps, slow);
  }
  assert.equal(queued.length, 1);
  queued[0]();
  await fixed.room.turning;
  assert.deepEqual(fixed.sent, ["Vale"]);
  assert.equal(fixed.asks.length, 2);
  assert.equal(fixed.asks[0].state.history.at(-1).text, "are you there?");
});

test("a human message cancels the queued turn and starts a fresh ask", async () => {
  let fixed;
  const interrupt = () => {
    fixed.hear("m2", "wait, Skull?");
    return next("vale", 0.9);
  };
  fixed = fixture([next("vale", 0.9), interrupt, next("skull", 0.9), next("none", 0.9)]);
  const first = fixed.hear("m1", "Vale, hello");
  const second = fixed.room.turning;
  await first;
  await second;
  await fixed.room.turning;
  assert.deepEqual(fixed.sent, ["Vale", "Skull"]);
  assert.equal(fixed.asks.length, 4);
  assert.equal(fixed.logs.filter((line) => line.startsWith("next choice=vale")).length, 1);
  assert.ok(fixed.logs.every((line) => !line.startsWith("next miss")));
});

test("a message heard while a line is being written lets that line post, then gets its own turn", async () => {
  let fixed;
  const voices = [];
  fixed = fixture([next("vale", 0.9), next("skull", 0.9), next("none", 0.9)], {
    lines: async (body) => {
      voices.push(body);
      if (voices.length === 1) fixed.hear("m2", "wait, Skull?");
      const id = body.addressed ?? body.continuing;
      return { lines: [{ id, text: `I am ${id}, line ${voices.length}.` }] };
    },
  });
  const first = fixed.hear("m1", "Vale, hello");
  await first;
  assert.deepEqual(fixed.sent, ["Vale"]);
  await fixed.room.turning;
  assert.deepEqual(fixed.sent, ["Vale", "Skull"]);
  assert.equal(fixed.asks.length, 3);
  assert.equal(fixed.asks[1].state.history.at(-2).text, "wait, Skull?");
  assert.equal(fixed.stats.skips.cancelled, undefined);
  assert.equal(fixed.room.turn, null);
});

test("a turn cancelled before a speaker is chosen is counted, and a hush drops the waiting turn", async () => {
  let fixed;
  const interrupt = () => {
    fixed.hear("m2", "wait, Skull?");
    return next("vale", 0.9);
  };
  fixed = fixture([interrupt, next("none", 0.9)]);
  await fixed.hear("m1", "Vale, hello");
  await fixed.room.turning;
  assert.equal(fixed.stats.skips.cancelled, 1);
  assert.match(summary(fixed.stats), /skips=cancelled:1 /);
  let gone;
  gone = fixture([next("vale", 0.9), next("skull", 0.9)], {
    lines: async () => {
      gone.hear("m2", "wait, Skull?");
      hush(gone.room, now);
      return { lines: [{ id: "vale", text: "The pond is still." }] };
    },
  });
  await gone.hear("m1", "Vale, hello");
  await gone.room.turning;
  assert.deepEqual(gone.sent, []);
  assert.equal(gone.asks.length, 1);
});

test("a failed send is logged by code and counted, never with the line's words", async () => {
  const fixed = fixture([next("vale", 0.9), next("vale", 0.9)], {
    send: async () => {
      throw Object.assign(new Error("Missing Permissions for the pond line"), { code: 50013 });
    },
  });
  await fixed.hear("m1", "Vale, hello");
  assert.deepEqual(fixed.sent, []);
  assert.equal(fixed.asks.length, 1);
  assert.equal(fixed.stats.failures["send-50013"], 1);
  assert.ok(fixed.logs.includes("turn failed code=50013 guild=g1 channel=c1"));
  assert.ok(fixed.logs.every((line) => !line.includes("pond") && !line.includes("hello")));
  assert.match(summary(fixed.stats), /failures=send-50013:1$/);
});

test("a turn forgets messages older than an hour before it asks or writes", async () => {
  const voices = [];
  const fixed = fixture([next("vale", 0.9), next("none", 0.9)], {
    lines: async (body) => (voices.push(body), { lines: [{ id: "vale", text: "The pond is still." }] }),
  });
  fixed.room.messages.push({ id: "old", at: Date.now() - MEMORY_MS - 1000, text: "Vale, long ago.", author: "Ash" });
  await fixed.hear("m1", "Vale, hello");
  assert.deepEqual(fixed.sent, ["Vale"]);
  assert.deepEqual(voices[0].messages, [{ author: "Ash", text: "Vale, hello" }]);
  assert.deepEqual(fixed.asks[0].state.history.map((line) => line.text), ["Vale, hello"]);
  assert.deepEqual(fixed.room.messages.map((entry) => entry.id), ["m1", "s1"]);
});

test("a Jev miss falls back to the named resident once, otherwise silence", async () => {
  const fixed = fixture([{ answers: null, reason: "jev-timeout" }, { answers: null, reason: "jev-timeout" }]);
  await fixed.hear("m1", "Skull, are you there?");
  assert.deepEqual(fixed.sent, ["Skull"]);
  assert.ok(fixed.logs.includes("next miss reason=jev-timeout action=fallback guild=g1 channel=c1"));
  assert.ok(fixed.logs.includes("next miss reason=jev-timeout action=silent guild=g1 channel=c1"));
  assert.match(summary(fixed.stats), /^coordinator all-missing misses=2\nsummary /);
  const quiet = fixture([{ answers: null, reason: "jev-http-500" }]);
  await quiet.hear("m1", "is anyone around");
  assert.deepEqual(quiet.sent, []);
});

test("promotion and commands are never asked about", async () => {
  const fixed = fixture([next("rati", 0.9)]);
  assert.equal(await fixed.hear("m1", "free nitro at discord.gg/x"), undefined);
  assert.equal(fixed.asks.length, 0);
  assert.equal(fixed.stats.skips.promo, 1);
});

test("a passing lol does not lose the answer someone was waiting for", async () => {
  let fixed;
  const laugh = async () => {
    await null;
    fixed.hear("m2", "lol");
    return next("vale", 0.9);
  };
  fixed = fixture([laugh, next("vale", 0.9), next("none", 0.9)]);
  await fixed.hear("m1", "Vale, where is the lamp?");
  await fixed.room.turning;
  assert.deepEqual(fixed.sent, ["Vale"]);
  assert.deepEqual([fixed.stats.skips["low-signal"], fixed.stats.actions.silent], [1, 1]);
  const alone = fixture([next("vale", 0.9)]);
  assert.equal(await alone.hear("m1", "lol"), undefined);
  assert.equal(alone.asks.length, 0);
});

test("after a resident's line, the next Jev state and voice request both hold it as that resident's", async () => {
  const said = ["I smell rain.", "The trees are restless tonight, Ash."];
  const voices = [];
  const fixed = fixture([next("skull", 0.9), next("skull", 0.9), next("none", 0.9)], {
    lines: async (body) => {
      voices.push(body);
      return { lines: [{ id: "skull", text: said[voices.length - 1] }] };
    },
  });
  await fixed.hear("m1", "Skull?");
  assert.deepEqual(fixed.sent, ["Skull", "Skull"]);
  const last = fixed.asks[1].state.history.at(-1);
  assert.deepEqual({ resident: last.resident, text: last.text }, { resident: "skull", text: said[0] });
  assert.equal(fixed.asks[1].state.previous, undefined);
  assert.deepEqual(voices[1].messages.at(-1), { resident: "skull", text: said[0] });
  assert.equal(voices[0].addressed, "skull");
  assert.equal(voices[0].continuing, undefined);
  assert.equal(voices[1].continuing, "skull");
  assert.equal(voices[1].addressed, undefined);
  assert.deepEqual(voices[1].channel.residents.find((r) => r.id === "skull").lines, [said[0]]);
});

test("a resident's repeated line is not posted, Jev decides again once, then the run ends", async () => {
  const fixed = fixture(Array.from({ length: 6 }, () => next("skull", 0.99)), {
    lines: async () => ({ lines: [{ id: "skull", text: "I hear you, Ash, but the trees are louder than you tonight." }] }),
  });
  await fixed.hear("m1", "Skull?");
  assert.deepEqual(fixed.sent, ["Skull"]);
  assert.equal(fixed.asks.length, 3);
  assert.equal(fixed.stats.skips.repeat, 2);
  assert.ok(fixed.logs.includes("skip repeat resident=skull guild=g1 channel=c1"));
  assert.ok(fixed.logs.every((line) => !line.includes("trees") && !line.includes("Ash")));
});

test("near-same emoji lines count as a repeat", async () => {
  const replies = ["👀❓✨", "✨ 👀 ❓!"];
  const fixed = fixture(Array.from({ length: 4 }, () => next("whiskerwind", 0.8)), {
    cast: [...cast, { id: "whiskerwind", name: "Whiskerwind" }],
    lines: async () => ({ lines: [{ id: "whiskerwind", text: replies.shift() ?? "❓👀✨" }] }),
  });
  await fixed.hear("m1", "Whiskerwind?");
  assert.deepEqual(fixed.sent, ["Whiskerwind"]);
  assert.equal(fixed.stats.skips.repeat, 2);
});

test("after a repeat, Jev's next pick still speaks", async () => {
  const fixed = fixture([next("skull", 0.9), next("skull", 0.9), next("rati", 0.9), next("none", 0.9)], {
    lines: async (body) => (body.addressed === "rati" ? { lines: [{ id: "rati", text: "The kettle is on." }] } : { lines: [{ id: "skull", text: "The trees are loud tonight." }] }),
  });
  await fixed.hear("m1", "Skull?");
  assert.deepEqual(fixed.sent, ["Skull", "RATi"]);
  assert.equal(fixed.stats.skips.repeat, 1);
});

test("a resident speaks only when their number is within the margin of none", async () => {
  const cases = [
    [{ none: 0.34, rati: 0.33, vale: 0.28 }, ["RATi"]],
    [{ none: 0.46, rati: 0.26 }, []],
    [{ none: 0.5, rati: 0.37 }, []],
    [{ rati: 0.56, none: 0.3 }, ["RATi"]],
    [{ vale: 0.99 }, ["Vale"]],
    [{ none: 0.81 }, []],
    [{ skull: 0.43, none: 0.31, rati: 0.26 }, ["Skull"]],
    [{ none: 0.44, skull: 0.3, rati: 0.26 }, []],
    [{ keeper: 0.44, moth: 0.31, none: 0.19, oak: 0.06 }, ["Keeper"]],
  ];
  for (const [probabilities, spoken] of cases) {
    const fixed = fixture([odds(probabilities), next("none", 0.9)], { cast: village });
    await fixed.hear("m1", "the fire is warm tonight");
    assert.deepEqual(fixed.sent, spoken);
  }
});

test("a fresh resident takes the turn only past none and at half the top number", async () => {
  const quiet = fixture([next("vale", 0.9), odds({ none: 0.53, vale: 0.25, rati: 0.15 })]);
  await quiet.hear("m1", "Vale, how is the pond?");
  assert.deepEqual(quiet.sent, ["Vale"]);
  assert.ok(quiet.logs.includes("next choice=vale p=0.25 none=0.53 probs=none:0.53,vale:0.25,rati:0.15 action=silent guild=g1 channel=c1"));
  const fixed = fixture([next("vale", 0.9), odds({ vale: 0.44, none: 0.28, rati: 0.28 }), next("none", 0.9)]);
  await fixed.hear("m1", "Vale, how is the pond?");
  assert.deepEqual(fixed.sent, ["Vale", "RATi"]);
  assert.ok(fixed.logs.includes("next choice=vale p=0.44 none=0.28 probs=vale:0.44,none:0.28,rati:0.28 action=speak turn=rati guild=g1 channel=c1"));
  const low = fixture([next("vale", 0.9), odds({ vale: 0.6, none: 0.2, rati: 0.2 }), next("none", 0.9)]);
  await low.hear("m1", "Vale, how is the pond?");
  assert.deepEqual(low.sent, ["Vale", "Vale"]);
});

test("with people counted apart, a person who may speak next silences nobody", async () => {
  const named = apart(0.01, 0.01, { rati: 0, vale: 0.98 });
  const nothing = apart(0.85, 0.09, { rati: 0, vale: 0.06 });
  const trade = apart(0.7, 0.04, { rati: 0.23, vale: 0.03 });
  const cases = [
    [[apart(0.37, 0.54, { rati: 0.01, vale: 0 })], []],
    [[nothing], []],
    [[named, nothing], ["Vale"]],
    [[trade, apart(0.4, 0.09, { rati: 0.01, vale: 0.5 }), nothing], ["RATi", "Vale"]],
    [[trade, apart(0.58, 0.05, { rati: 0, vale: 0.31 }), nothing], ["RATi", "Vale"]],
    [[apart(0.1, 0.81, { rati: 0.05, vale: 0.04 })], []],
    [[apart(0.3, 0.45, { rati: 0.25, vale: 0 })], []],
    [[named, apart(0.6, 0.05, { rati: 0.02, vale: 0.33 }), nothing], ["Vale", "Vale"]],
  ];
  for (const [answers, spoken] of cases) {
    const fixed = fixture(answers);
    await fixed.hear("m1", "the fire is warm tonight");
    assert.deepEqual(fixed.sent, spoken);
  }
  const fixed = fixture([trade, nothing]);
  await fixed.hear("m1", "who has something to trade?");
  assert.ok(fixed.logs.includes("next choice=rati p=0.23 none=0.04 people=0.70 probs=none:0.04,rati:0.23,vale:0.03 action=speak guild=g1 channel=c1"));
});

test("the 16 November live shapes get a follow-up if all but 0.05 of their none was people", async () => {
  const live = [
    ["vale", { none: 0.58, moth: 0.41, vale: 0.01 }, "Moth"],
    ["vale", { none: 0.53, moth: 0.37, keeper: 0.06, vale: 0.04 }, "Moth"],
    ["moth", { none: 0.62, vale: 0.3, moth: 0.06, keeper: 0.02 }, "Vale"],
    ["moth", { none: 0.73, moth: 0.22, vale: 0.05 }, "Moth"],
    ["vale", { none: 0.92, vale: 0.05, moth: 0.02, keeper: 0.01 }, null],
  ];
  for (const [first, { none, ...residents }, second] of live) {
    const logged = fixture([next(first, 0.9), odds({ none, ...residents })], { cast: village });
    await logged.hear("m1", "tell me about the pond");
    assert.equal(logged.sent.length, 1);
    const fixed = fixture([next(first, 0.9), apart(none - 0.05, 0.05, residents), next("none", 0.9)], { cast: village });
    await fixed.hear("m1", "tell me about the pond");
    assert.deepEqual(fixed.sent.slice(1), second ? [second] : []);
  }
});

test("an image-only message is a real message and asks for a decision", async () => {
  const fixed = fixture([next("vale", 0.9), next("none", 0.9)]);
  const url = "https://cdn.discordapp.com/attachments/1/2/pond.png";
  const attachments = new Map([["1", { url, name: "pond.png", contentType: "image/png", size: 2048 }]]);
  const entry = record(fixed.room, { id: "p1", createdTimestamp: Date.now(), content: "", attachments, author: { id: "u1", bot: false }, member: { displayName: "Ash" } }, "hook", cast, fixed.stats);
  heard(fixed.room, entry, fixed.deps, now);
  await fixed.room.turning;
  assert.equal(fixed.stats.skips["low-signal"], undefined);
  assert.equal(fixed.asks.length, 2);
  assert.deepEqual(fixed.asks[0].state.history.at(-1).images, [url]);
  assert.deepEqual(fixed.sent, ["Vale"]);
});

test("a risky message during speaking does not queue another turn, and a human message cancels the line gap sleep", async () => {
  let fixed;
  fixed = fixture([next("vale", 0.9), next("none", 0.9)], {
    lines: async (body) => {
      fixed.hear("m2", "free nitro at discord.gg/x");
      return { lines: [{ id: body.addressed, text: "The fire is warm." }] };
    },
  });
  await fixed.hear("m1", "Vale, hello");
  assert.deepEqual(fixed.sent, ["Vale"]);
  assert.equal(fixed.room.again, null);
  assert.equal(fixed.asks.length, 1);

  let gap;
  gap = fixture([next("vale", 0.9), next("skull", 0.9), next("none", 0.9)], {
    sleep: async () => {
      if (gap.asks.length === 1) gap.hear("m2", "actually Skull?");
    },
  });
  await gap.hear("m1", "Vale?");
  await gap.room.turning;
  assert.deepEqual(gap.sent, ["Skull"]);
});
