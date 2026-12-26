import { expect, it } from "vitest";
import { addLog, createWorld } from "../v2/card-game/world.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { lifeFacts } from "../v2/card-game/life.mjs";
import { act } from "./helpers/play.mjs";

const station = () => act(enableMotives(createWorld()), { kind: "take", item: "lamp" });
const talk = (s) => act(s, { kind: "talk", target: "keeper" });
const speaker = (context, id) => context.entities.find((entity) => entity.id === id);

it("keeps company in the world and keepsakes in Talk without asking both voices to repeat their company", () => {
  const world = talk(station());
  world.life.actors.vale.attachments.lamp = { from: "keeper", turn: 1 };
  const context = narrativeContext(world);
  for (const id of ["vale", "keeper"]) {
    expect(lifeFacts(world, id).join(" ")).toContain("I'm staying with");
    expect(speaker(context, id).facts.join(" ")).not.toContain("I'm staying with");
  }
  expect(speaker(context, "vale").facts.join(" ")).toContain("The keeper gave me this Lamp.");
});

it("gives a speaker a question about a missing person without revealing their current room", () => {
  const world = talk(station());
  world.actors.vale.want = { kind: "person", target: "moth", since: 0, refusals: 0 };
  world.actors.vale.talked.push("moth");
  world.actors.moth.place = "attic";
  const context = narrativeContext(world);
  const vale = speaker(context, "vale");
  expect(vale.goal.text).toBe("to see Pip");
  expect(vale.facts.join(" ")).toContain("where to find Pip");
  expect(speaker(context, "keeper").facts.join(" ")).not.toContain("where to find Pip");
  const covered = speaker(narrativeContext(world, null, id => id === "moth"), "vale");
  expect(covered.facts.join(" ")).not.toContain("where to find");
  world.actors.vale.rumours = [{ subject: "moth", kind: "person", at: "pond", hops: 1, teller: "keeper" }];
  const heard = speaker(narrativeContext(world), "vale").facts.join(" ");
  expect(heard).toContain("The keeper told me");
  expect(heard).not.toContain("I can ask");
  world.actors.vale.rumours[0].teller = "mara";
  expect(speaker(narrativeContext(world), "vale").facts.join(" ")).toContain("more recent news of Pip");
  world.actors.moth.place = world.actors.vale.place;
  expect(speaker(narrativeContext(world), "vale").facts.join(" ")).not.toContain("I can ask");
});

it("keeps the pair’s last exchange ahead of private lines, silent turns and unrelated room chatter", () => {
  const world = station();
  const line = (text, witnesses, silent = false) => addLog(world, "Vale", text, {
    actorId: "vale", locationId: "station", kind: "dialogue", generated: true,
    cast: ["vale", "keeper"], witnesses, silent,
  });
  line("Shared words.", ["vale", "keeper"]);
  for (let i = 0; i < 7; i++) line("Private words.", ["vale"]);
  line("…", ["vale", "keeper"], true);
  const context = narrativeContext(talk(world));
  expect(context.conversation.map(l => l.text)).toEqual(["Shared words."]);
  expect(speaker(context, "keeper").between[0].said.map(l => l.text)).toEqual(["Shared words."]);
});

it("keeps Pip's light requirement private to a revealed lamp even after a handoff", () => {
  let world = act(station(), { kind: "talk", target: "moth" });
  world = act(world, { kind: "give", item: "lamp", target: "moth" });
  world = act(world, { kind: "talk", target: "moth" });
  expect(speaker(narrativeContext(world), "moth").desire).toMatchObject({ items: ["lamp"], lit: true });
  expect(speaker(narrativeContext(world, null, id => id === "lamp"), "moth").desire).not.toHaveProperty("lit");
});

it("resumes Vale and Pip's exchange even when Pip heard Vale talk to the keeper", () => {
  const pip = (s) => act(s, { kind: "talk", target: "moth" });
  const say = (world, text) => addLog(world, "Vale", text, {
    actorId: "vale", locationId: "station", kind: "dialogue", generated: true,
    witnesses: ["vale", "keeper", "moth"],
  });
  let world = station();
  say(world, "Who else is here?");
  world = pip(world);
  say(world, "Would you carry the lamp?");
  world = talk(world);
  const keeper = speaker(narrativeContext(world), "keeper");
  expect(keeper.between[0].said.map(l => l.text)).toEqual(["Who else is here?"]);
  say(world, "Keeper, where are you headed?");
  const c = narrativeContext(pip(world));
  expect(c.conversation.map(l => l.text)).toEqual(["Who else is here?", "Would you carry the lamp?"]);
});
