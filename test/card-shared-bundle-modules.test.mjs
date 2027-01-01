import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { sharedContentInput } from "../v2/scripts/shared-content-input.mjs";

// Rules replay forever; new imports change the engine.
// The narrator owns presentation. The host supplies content.json per request.
const RULES = [
  "avatar-reset.mjs",
  "adaptive-learning.mjs",
  "boardyai.mjs",
  "conversation.mjs",
  "earned-tier-art.mjs",
  "elysium-models.mjs",
  "held-item.mjs",
  "lamp-refuel.mjs",
  "lamp-state.mjs",
  "lamp-room-fuel.mjs",
  "expression.mjs",
  "faction.mjs",
  "faction-schema.mjs",
  "glimpse.mjs",
  "handover.mjs",
  "hidden-avatar.mjs",
  "homecoming.mjs",
  "human-cast.mjs",
  "item-use.mjs",
  "knowledge.mjs",
  "claims.mjs",
  "learning.mjs",
  "legacy-saves.mjs",
  "level-tiers.mjs",
  "loaded-world.mjs",
  "life.mjs",
  "memory.mjs",
  "motives.mjs",
  "offer-chance.mjs",
  "pack-choice-schema.mjs",
  "pack-items-schema.mjs",
  "pack-loot-schema.mjs",
  "book-schema.mjs",
  "pack-items.mjs",
  "pack-recital.mjs",
  "pack-registry.mjs",
  "pack-rules.mjs",
  "pack-art-schema.mjs",
  "pack-mythic-schema.mjs",
  "pack-schema.mjs",
  "pack-schema-forms.mjs",
  "pack-sections.mjs",
  "pack-specials.mjs",
  "pack-toggle.mjs",
  "pack-transport.mjs",
  "pack-transport-schema.mjs",
  "pond-lamp-loan.mjs",
  "quest-call.mjs", // rules 207: crossing completion and sourced call facts
  "quest-deck.mjs",
  "quest-ideas.mjs",
  "quest-learn.mjs",
  "quest-recall.mjs",
  "radio-item.mjs",
  "reflections.mjs",
  "gate-presence.mjs", // rules 290: physical gate presence shared by art and passage
  "guard-shields.mjs", // rules 338: physical shield custody and guard service
  "resident-guard.mjs",
  "resident-home.mjs",
  "resident-sleep.mjs",
  "roaming-routes.mjs",
  "scene-cast.mjs",
  "run-hash.mjs",
  "shared-rules.mjs",
  "speech-occasions.mjs",
  "station-exits.mjs",
  "visit-speech.mjs",
  "shared-world-entry.mjs",
  "shared-world.mjs",
  "talk-quest.mjs",
  "want-talk.mjs",
  "want.mjs",
  "weather.mjs",
  // Rules 326: Wine stock conservation and saved press goals.
  "wine-production.mjs",
  "migrations/press-goals.mjs",
  "migrations/held-quests.mjs",
  "world.mjs",
  "world/astrology.mjs",
  "world/academy-layout.mjs",
  "world/academy.mjs",
  "world/world-points.mjs",
  "world/wilderness.mjs",
  "world/wilderness-monsters.mjs",
  "world/wilderness-spread.mjs",
  "world/wild-sanctuaries.mjs",
  "world/aether.mjs",
  "world/ajax-grave.mjs",
  "world/journey-rooms.mjs",
  "world/polynices-ritual.mjs",
  "world/burial-law.mjs",
  "world/fate-news.mjs",
  "world/law-state.mjs",
  "world/mythic-oaths.mjs",
  "world/mythic-wrath.mjs",
  "world/mythic-odyssey.mjs",
  "world/mythic-labyrinth.mjs",
  "world/gems.mjs",
  "world/loot.mjs",
  "world/arcana-record.mjs",
  "world/arcana.mjs",
  "world/holder-tarot.mjs",
  "world/tarot-offers.mjs",
  "world/tarot-stories.mjs",
  "world/demos-story.mjs",
  "world/theban-story.mjs",
  "world/crossing-story.mjs",
  "world/sea-story.mjs",
  "world/wild-story.mjs",
  "world/boxes.mjs",
  "world/company.mjs",
  "world/escort.mjs",
  "world/dwell.mjs",
  "world/elysium-coordinates.mjs",
  "world/elysium-frontier.mjs",
  "world/elysium-travel.mjs",
  "world/fool-journey.mjs",
  "world/card-exchange.mjs",
  "world/catalog.mjs",
  "world/create.mjs",
  "world/install.mjs",
  "world/choice-index.mjs",
  "world/reads.mjs",
  "world/resident-life.mjs",
  "world/geography.mjs",
  "world/trail-light.mjs",
  "world/return-trail.mjs",
  "world/routing.mjs",
  "world/shared-walk.mjs",
  "world/first-loaf.mjs",
  "world/quest-plan.mjs",
  "world/desire.mjs",
  "world/drawn.mjs",
  "world/social.mjs",
  "world/social-schema.mjs",
  "world/social-prior.mjs",
  "world/social-v8.mjs",
  "world/scapegoat.mjs",
  "world/spirit-offerings.mjs",
  "world/standoffs.mjs",
  "world/validate.mjs",
  "world/legal-actions.mjs",
  "world/plan.mjs",
  "world/ranker.mjs",
  "world/desire-ranker.mjs",
  "world/live-neural.mjs",
  "world/ecosystem.mjs",
  "world/history.mjs",
  "world/pack-hooks.mjs",
  "migrations/moved-homes.mjs",
  "migrations/merged-items.mjs",
  "migrations/merged-avatars.mjs",
  "world/bow.mjs",
  "migrations/greek-roads.mjs",
  "migrations/polynices-spear.mjs",
  "migrations/read-quests.mjs",
  "migrations/theban-wine.mjs",
  "migrations/pack-records.mjs",
  "migrations/greek-paperwork.mjs",
  "migrations/greek-wars.mjs",
  "world/factions.mjs",
  "pack-wars.mjs",
  "world/home.mjs",
  "world/items.mjs",
  "world/lanes.mjs",
  "world/lock-goals.mjs",
  "world/offers.mjs",
  "world/assist-offers.mjs", // Level quests share the same offer and seal rules.
  "world/talk-cards.mjs", // Talk is an earned card: open, covered or locked.
  "world/resting-place.mjs", // A buried player's shade drops to the Underworld Landing.
  "world/grave-obols.mjs", // Obols left at a player's grave overnight pass to the shade.
  "world/help-cards.mjs",
  "world/death-scatter.mjs",
  "world/grave-obols.mjs",
  "world/resting-place.mjs",
  "world/level-quest.mjs",
  "minor-arcana.mjs",
  "world/minor-want.mjs",
  "world/minor-quests.mjs",
  "world/minor-chart.mjs",
  "world/aftermath.mjs",
  "world/arc-memory.mjs",
  "world/grievance-response.mjs",
  "world/personal-want.mjs",
  "world/quest-dependencies.mjs", // Shared rules for competing gifts and the next request.
  "world/rumours.mjs",
  "world/for-good.mjs",
  "world/burial.mjs",
  "world/fate-cards.mjs",
  "world/fates.mjs",
  "world/forms.mjs",
  "world/last-walk.mjs",
  "world/office.mjs",
  "world/office-authority.mjs", // rules 338: authority independent of guard service
  "world/heirloom.mjs",
  "world/prophecy.mjs",
  "migrations/gone-residents.mjs",
  "migrations/wilderness-journeys.mjs",
  "world/senses.mjs",
  "world/station.mjs",
  "world/stops.mjs",
  "world/story-shapes.mjs",
  "world/talk-knowledge.mjs",
  "world/want-words.mjs",
  "world/watch.mjs",
  "world/offstage.mjs",
  "world/outcome-telemetry.mjs",
];

it("keeps the shared rules bundle to its reviewed modules and no content", async () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const result = await build({
    absWorkingDir: root,
    plugins: [sharedContentInput(root)],
    entryPoints: ["v2/card-game/shared-world-entry.mjs"],
    bundle: true,
    write: false,
    metafile: true,
    platform: "neutral",
    format: "iife",
    target: "es2022",
  });
  const inputs = Object.keys(result.metafile.inputs);
  // Every content import is read from the host's content revision.
  const content = JSON.parse(
    readFileSync(
      new URL(
        "../v2/orchestrator-rust/src/card_shared/content.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const injected = inputs
    .filter((path) => path.startsWith("card-content:"))
    .map((path) => path.slice("card-content:".length));
  expect(injected.length).toBeGreaterThan(0);
  expect(injected.sort()).toEqual(Object.keys(content.files));
  // So art, poses and pack text never reach the rules bundle's bytes.
  const text = result.outputFiles[0].text;
  const prose = [];
  const collect = (value) => {
    if (typeof value === "string" && value.length > 80) prose.push(value);
    else if (value && typeof value === "object")
      Object.values(value).forEach(collect);
  };
  collect(content.files);
  expect(prose.length).toBeGreaterThan(100);
  expect(prose.filter((line) => text.includes(line))).toEqual([]);
  const modules = inputs
    .filter((path) => !path.startsWith("card-content:"))
    .map((path) => path.replace(/^v2\/card-game\//u, ""))
    .sort();
  const allowed = new Set(RULES);
  expect(
    modules.filter((path) => !allowed.has(path)),
    "New shared engine imports. Keep presentation and content out of the " +
      "rules bundle, or add the module here with the engine label.",
  ).toEqual([]);
  // A module that left the bundle should leave this list too.
  expect([...allowed].filter((path) => !modules.includes(path))).toEqual([]);
});
