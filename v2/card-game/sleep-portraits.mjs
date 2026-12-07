// Sleeping is committed state, never inferred from a Wait or the clock.
import { avatarImage, scarfPortrait } from "./scarves.mjs";
import { levelOf } from "./rules.mjs";
import { tiresiasArt, tiresiasSleepAssets } from "./tiresias-art.mjs";
import { oedipusPoseAssets, oedipusSleepArt } from "./oedipus-art.mjs";
import { fateSleepArt, fateSleepAssets } from "./fate-art.mjs";
import audited from "./assets/sleep/audited-portraits.json" with { type: "json" };
import { antigoneSleepArt, antigoneEpicAssets } from "./antigone-art.mjs";

const travelers = new Set([
  "vale",
  "mara",
  "ash",
  "nell",
  "tavi",
  "rue",
  "orin",
  "ada",
]);
// Approved resident sleep art is registered by actor id. Aliases can point
// to the same asset without changing the world-life rules or base portrait.
// Source art and character aliases are recorded in docs/design/assets/resident-sleep.
const residentSleepArt = [
  "solar-samael",
  "solar-chamuel",
  "solar-jophiel",
  "solar-flit",
  "greek-ismene",
  "greek-shieldless-guard",
  "greek-creon",
  "greek-elder",
  "greek-shipmaster",
  "greek-market-neighbor",
  "greek-temple-attendant",
  "greek-ferryman",
  "greek-helen-egypt",
  "greek-menelaus-egypt",
  "greek-electra-aeschylus",
  "greek-orestes-aeschylus",
  "greek-aethra",
  "greek-adrastus",
  "greek-argive-mother",
  "greek-iphis",
  "greek-theseus",
  "greek-quay-host",
  "greek-theban-guard",
  "greek-attic-guard",
  "greek-argive-guard",
  "greek-spartan-guard",
  "greek-oedipus-guard",
  "greek-marathon-keeper",
  "greek-household-witness",
  "greek-ajax-tecmessa",
  "greek-ajax-teucer",
  "hoppycat-tapi-lilt",
  "hoppycat-penny-vellum",
  "hoppycat-rill-current",
  "hoppycat-patch-fern",
  "hoppycat-lumen-facet",
  "hoppycat-mira-meraki",
  "hoppycat-glim-twice",
  "hoppycat-nix-fermata",
  "hoppycat-hoppy-cat",
  "hoppycat-fable",
  "hoppycat-phase-two",
  "hoppycat-arc",
  "hoppycat-staticwashere",
  "hoppycat-solwashere",
  "hoppycat-ledger-opus",
  "hoppycat-ledger-sonnet",
  "willows-swede",
  "willows-vodnik",
  "rati",
  "skull",
  "whiskerwind",
  "oak",
];
const residentSleepAliases = {
  "greek-helen-troy": "greek-helen-egypt",
  "greek-menelaus-troy": "greek-menelaus-egypt",
  "greek-electra-sophocles": "greek-electra-aeschylus",
  "greek-electra-euripides": "greek-electra-aeschylus",
  "greek-orestes-sophocles": "greek-orestes-aeschylus",
  "greek-orestes-euripides": "greek-orestes-aeschylus",
};
const residentSleepPath = (id) => `assets/sleep/residents/${id}-sleeping.webp`;
const residentSleepPortraits = {
  ...audited.portraits,
  ...Object.fromEntries(residentSleepArt.map((id) => [id, residentSleepPath(id)])),
  badger: "assets/badger-forest/badger-sleeping.png",
  "greek-antigone": "assets/sleep/residents/greek-antigone-sleeping.png",
  "greek-baker": "assets/sleep/greek-baker-sleeping.png",
  "greek-patroclus": "assets/sleep/residents/greek-patroclus-sleeping.png",
  "greek-odysseus": residentSleepPath("greek-ajax-odysseus"),
  listener: "assets/listener/listener-sleeping.webp",
  wittgenstein: "assets/wittgenstein/wittgenstein-sleeping.webp",
  baudrillard: "assets/baudrillard/baudrillard-sleeping.webp",
};
export const sleepPortraitAssets = [...new Set([
  ...antigoneEpicAssets.filter((file) => file.includes("/sleep/")),
  ...tiresiasSleepAssets,
  ...fateSleepAssets,
  ...oedipusPoseAssets.filter((file) => file.endsWith("-sleep.png")),
  ...[...travelers].flatMap((id) =>
    ["", "-scarf"].map(
      (wardrobe) => `assets/shared/characters/${id}-sleeping${wardrobe}.webp`,
    ),
  ),
  ...Object.values(residentSleepPortraits),
  residentSleepPath("willows-vodnik-empty-handed"),
  ...["moth", "keeper"].map((id) => `assets/sleep/${id}-sleeping.webp`),
])];

export function sleepingPortrait(world, id, force = false) {
  if (!force && !world?.actors?.[id]?.sleeping) return null;
  const fate = fateSleepArt(id);
  if (fate) return fate;
  const oedipus = oedipusSleepArt(world, id);
  if (oedipus) return oedipus;
  const antigone = antigoneSleepArt(world, id);
  if (antigone) return antigone;
  if (id === "greek-tiresias") return tiresiasArt(id, levelOf(world, id), "sleep");
  if (travelers.has(id)) {
    const scarf = avatarImage(world, id) === scarfPortrait(id);
    return `assets/shared/characters/${id}-sleeping${scarf ? "-scarf" : ""}.webp`;
  }
  if (id === "willows-vodnik" && world.items?.["willows-map"]?.holder !== id)
    return residentSleepPath("willows-vodnik-empty-handed");
  if (id === "greek-story-euripides-phoenician-women-first") {
    const a = world?.actors?.[id];
    if (a?.curses?.death || a?.doom || a?.fate || levelOf(world, id) >= 6)
      return residentSleepPortraits["greek-story-sophocles-oedipus-tyrannus-first"];
  }
  if (id === "greek-electra-aeschylus") {
    const a = world?.actors?.[id];
    if (a?.place === "greek-argive-jury" || levelOf(world, id) >= 15)
      return residentSleepPortraits["greek-story-euripides-orestes-first"];
  }
  if (id === "solar-flit") {
    const a = world?.actors?.[id];
    const place = a?.place;
    const cursed = Object.keys(a?.curses ?? {}).length > 0 || Boolean(a?.doom || a?.fate);
    if (place && !place.startsWith("solar-") && (cursed || levelOf(world, id) >= 6 || place === "greek-egypt-tomb" || place === "greek-troy-beach"))
      return residentSleepPortraits["greek-helen-egypt"];
  }
  const resident = residentSleepPortraits[residentSleepAliases[id] ?? id];
  if (resident) return resident;
  return ["moth", "keeper"].includes(id)
    ? `assets/sleep/${id}-sleeping.webp`
    : null;
}
