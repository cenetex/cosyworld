// Native directions in the painted files. Stage positions supply the intended
// gaze; the browser combines that gaze with this art metadata for its transform.
// Keep this module in the presentation layer so saved rule bundles stay stable.
import { rarityForms, rarityPortraitAssets } from "./rarity-portraits.mjs";
import { castCombatFacings, spearGuards } from "./cast-combat-art.mjs";
import { sleepPortraitAssets } from "./sleep-portraits.mjs";
import { tiresiasPortraitAssets, tiresiasCombatAssets, tiresiasRoadPortrait } from "./tiresias-art.mjs";
import { playerShadeAssets, underworldShadeAssets } from "./player-fate-art.mjs";
import { oedipusPoseAssets } from "./oedipus-art.mjs";
import audited from "./assets/sleep/audited-portraits.json" with { type: "json" };
import { antigoneEpicAssets } from "./antigone-art.mjs";
import { bowPortraitAssets } from "./bow-art.mjs";
const auditedFacing = (facing) => Object.entries(audited.facings ?? {})
  .filter(([, value]) => value === facing).map(([file]) => file);
const groups = {
  right: [
    "assets/elysium/coordinate-021.webp",
    "assets/elysium/coordinate-008.webp",
    ...auditedFacing("right"),
    ...playerShadeAssets,
    ...underworldShadeAssets,
    ...[
      "greek-story-aeschylus-prometheus-bound-first.png",
      "greek-story-aeschylus-prometheus-bound-second.png",
      "greek-story-aristophanes-assemblywomen-second.webp",
      "greek-story-aristophanes-frogs-first.webp",
      "greek-story-aristophanes-frogs-second.webp",
      "greek-story-aristophanes-knights-first.webp",
      "greek-story-euripides-bacchae-second.png",
      "greek-story-euripides-cyclops-first.png",
      "greek-story-euripides-cyclops-second.png",
      "greek-story-euripides-orestes-second.png",
      "greek-story-euripides-rhesus-first.png",
      "greek-story-euripides-rhesus-second.png",
      "greek-story-sophocles-philoctetes-first.png",
    ].map((file) => `assets/greek-drama/repertoire-${file}`),
    ...sleepPortraitAssets.filter((file) => file.includes("/shared/")),
    ...castCombatFacings("right"),
    ...rarityPortraitAssets.filter((file) => file.startsWith("assets/combat/")),
    "assets/greek-drama/ajax-mad.webp",
    "assets/greek-drama/academy-socrates.webp",
    "assets/greek-drama/academy-plato.webp",
    "assets/greek-drama/academy-aristotle.webp",
    "assets/boardyai/boardyai.png",
    "assets/wittgenstein/wittgenstein.webp",
    "assets/wittgenstein/wittgenstein-sleeping.webp",
    "assets/baudrillard/baudrillard.webp",
    "assets/baudrillard/baudrillard-sleeping.webp",
    ...["rati", "skull", "whiskerwind"].map(
      (name) => `assets/lonely-forest/${name}.png`,
    ),
    "assets/vale.png",
    "assets/keeper-right.png",
    ...["", "-sleeping", "-offering"].map(
      (pose) => `assets/listener/listener${pose}.webp`,
    ),
    ...["vale", "mara", "ash", "nell", "tavi", "rue", "orin", "ada"].flatMap(
      (id) => [
        `assets/shared/characters/${id}.png`,
        `assets/shared/characters/${id}-scarf.png`,
        ...["guard", "attack", "hit"].flatMap((pose) => [
          `assets/combat/${id}-${pose}.webp`,
          `assets/combat/${id}-scarf-${pose}.webp`,
        ]),
      ],
    ),
  ],
  left: [
    ...bowPortraitAssets,
    ...["briar-boar", "brook-serpent", "scree-harpy", "frost-stalker", "moss-guardian"].map(
      (name) => `assets/wilderness/monster-${name}.webp`,
    ),
    "assets/elysium/coordinate-013.webp",
    ...auditedFacing("left"),
    ...antigoneEpicAssets,
    ...oedipusPoseAssets,
    ...["theban", "attic", "argive", "spartan", "oedipus"].map(
      (role) => `assets/sleep/residents/greek-${role}-guard-sleeping.webp`,
    ),
    "assets/greek-drama/guard-shieldless.webp",
    "assets/sleep/residents/greek-shieldless-guard-sleeping.webp",
    ...["samael", "chamuel", "jophiel", "flit"].flatMap((name) =>
      ["", "-happy", "-sad"].map((pose) => `assets/solar-temple/${name}${pose}.webp`),
    ),
    ...tiresiasPortraitAssets,
    tiresiasRoadPortrait,
    "assets/greek-drama/oedipus-blind.webp",
    "assets/greek-drama/creon.svg",
    "assets/greek-drama/oedipus-exile.webp",
    ...spearGuards.map((g) => g.reference),
    ...["theban", "attic", "argive", "spartan", "oedipus", "royal"].map(
      (name) => `assets/greek-drama/guard-${name}.webp`,
    ),
    ...[
      "greek-colonus-theseus.png",
      "greek-marathon-alcmene.png",
      "greek-pagasae-pilot.webp",
      "greek-piraeus-pilot.webp",
      "greek-story-aeschylus-agamemnon-first.png",
      "greek-story-aeschylus-agamemnon-second.png",
      "greek-story-aeschylus-eumenides-first.png",
      "greek-story-aeschylus-eumenides-second.png",
      "greek-story-aeschylus-persians-first.png",
      "greek-story-aeschylus-persians-second.png",
      "greek-story-aeschylus-seven-thebes-first.png",
      "greek-story-aeschylus-seven-thebes-second.png",
      "greek-story-aeschylus-suppliant-women-first.png",
      "greek-story-aeschylus-suppliant-women-second.png",
      "greek-story-aristophanes-acharnians-first.webp",
      "greek-story-aristophanes-acharnians-second.webp",
      "greek-story-aristophanes-assemblywomen-first.webp",
      "greek-story-aristophanes-birds-first.webp",
      "greek-story-aristophanes-clouds-first.webp",
      "greek-story-aristophanes-clouds-second.webp",
      "greek-story-aristophanes-knights-second.webp",
      "greek-story-aristophanes-lysistrata-first.webp",
      "greek-story-aristophanes-lysistrata-second.webp",
      "greek-story-aristophanes-peace-first.webp",
      "greek-story-aristophanes-peace-second.webp",
      "greek-story-aristophanes-thesmophoria-first.webp",
      "greek-story-aristophanes-thesmophoria-second.webp",
      "greek-story-aristophanes-wasps-first.webp",
      "greek-story-aristophanes-wasps-second.webp",
      "greek-story-aristophanes-wealth-first.webp",
      "greek-story-aristophanes-wealth-second.webp",
      "greek-story-euripides-alcestis-first.png",
      "greek-story-euripides-alcestis-second.png",
      "greek-story-euripides-andromache-first.png",
      "greek-story-euripides-andromache-second.png",
      "greek-story-euripides-bacchae-first.png",
      "greek-story-euripides-hecuba-first.png",
      "greek-story-euripides-hecuba-second.png",
      "greek-story-euripides-heracles-first.png",
      "greek-story-euripides-heracles-second.png",
      "greek-story-euripides-hippolytus-first.png",
      "greek-story-euripides-hippolytus-second.png",
      "greek-story-euripides-ion-first.png",
      "greek-story-euripides-ion-second.png",
      "greek-story-euripides-iphigenia-at-aulis-first.png",
      "greek-story-euripides-iphigenia-at-aulis-second.png",
      "greek-story-euripides-medea-first.png",
      "greek-story-euripides-medea-second.png",
      "greek-story-euripides-orestes-first.png",
      "greek-story-euripides-phoenician-women-first.png",
      "greek-story-euripides-phoenician-women-second.png",
      "greek-story-euripides-tauris-first.png",
      "greek-story-euripides-tauris-second.png",
      "greek-story-euripides-trojan-women-first.png",
      "greek-story-euripides-trojan-women-second.png",
      "greek-story-sophocles-oedipus-tyrannus-first.png",
      "greek-story-sophocles-oedipus-tyrannus-second.png",
      "greek-story-sophocles-women-of-trachis-first.png",
      "greek-story-sophocles-women-of-trachis-second.png",
    ].map((file) => `assets/greek-drama/repertoire-${file}`),
    "assets/sleep/moth-sleeping.webp",
    "assets/sleep/keeper-sleeping.webp",
    ...castCombatFacings("left"),
    ...Object.values(rarityForms)
      .filter((form) => form.facing === "left")
      .map((form) => form.portrait),
    ...[
      "swede", "swede-listening", "swede-worried", "swede-seated", "swede-pipe",
      "vodnik", "vodnik-listening", "vodnik-worried", "vodnik-seated",
      "vodnik-empty-handed", "vodnik-pipe", "vodnik-pipe-and-map",
    ].map(
      (name) => `assets/willows/${name}.webp`,
    ),
    "assets/moth.png",
    "assets/keeper.png",
    ...["moth", "keeper"].flatMap((id) =>
      ["guard", "attack", "hit"].map(
        (pose) => `assets/combat/${id}-${pose}.webp`,
      ),
    ),
    "assets/greek-drama/myrine.webp",
    "assets/greek-drama/repertoire-greek-electra-aeschylus.png",
    "assets/greek-drama/repertoire-greek-electra-euripides.png",
    "assets/greek-drama/repertoire-greek-electra-sophocles.png",
    "assets/greek-drama/repertoire-greek-helen-egypt.png",
    "assets/greek-drama/repertoire-greek-helen-troy.png",
    "assets/greek-drama/repertoire-greek-menelaus-egypt.png",
    "assets/greek-drama/repertoire-greek-menelaus-troy.png",
    "assets/greek-drama/repertoire-greek-orestes-aeschylus.png",
    "assets/greek-drama/repertoire-greek-orestes-euripides.png",
    "assets/greek-drama/repertoire-greek-orestes-sophocles.png",
    "assets/greek-drama/cilissa.webp",
    "assets/greek-drama/hoopoe.webp",
    "assets/greek-drama/polynices-shade.webp",
    "assets/sleep/greek-baker-sleeping.png",
    "assets/sleep/residents/greek-antigone-sleeping.png",
    ...["tecmessa", "teucer", "odysseus"].map(
      (name) => `assets/greek-drama/ajax-${name}.png`,
    ),
    ...[
      "antigone",
      "ismene",
      "creon",
      "guard",
      "baker",
      "elder",
      "shipmaster",
      "singer",
      "neighbor",
      "attendant",
      "ferryman",
      "helen",
      "menelaus",
      "electra",
      "orestes",
    ].map((name) => `assets/greek-drama/chthonic-${name}.png`),
    ...[
      "aethra",
      "adrastus",
      "mother",
      "iphis",
      "theseus",
      "quay-host",
      "grove-keeper",
      "altar-keeper",
    ].map((name) => `assets/greek-drama/open-door-${name}.webp`),
  ],
  front: [
    "assets/elysium/coordinate-019.webp",
    ...auditedFacing("front"),
    ...castCombatFacings("front"),
    "assets/fates/avatars/blind.webp",
    "assets/fates/avatars/death.webp",
    "assets/fates/avatars/mute.webp",
    "assets/fates/avatars/exile.webp",
    "assets/fates/avatars/raving.webp",
    "assets/fates/avatars/mad.webp",
    "assets/ratiradio/rati.webp",
    "assets/ratiradio/raven.webp",
    ...["lyra", "sami", "ravi", "indra", "mika", "noor", "ruby", "sally-science", "professor-edward"].map(
      (name) => `assets/ruby-high/${name}.webp`,
    ),
    "assets/elysium/resident.png",
    "assets/elysium/resident-002.webp",
    "assets/elysium/resident-003.webp",
    "assets/elysium/resident-004.webp",
    "assets/elysium/resident-005.webp",
    "assets/elysium/resident-006.webp",
    "assets/elysium/resident-007.webp",
    "assets/greek-drama/patroclus.png",
    "assets/greek-drama/patroclus-bread.png",
    "assets/sleep/residents/greek-patroclus-sleeping.png",
    ...Object.values(rarityForms)
      .filter((form) => form.facing === "front")
      .map((form) => form.portrait),
    "assets/hoppycat-archive/hoppycat-tapi-lilt-cutout.png",
    "assets/hoppycat-archive/hoppycat-penny-vellum-cutout.png",
    "assets/hoppycat-archive/hoppycat-rill-current-cutout.png",
    "assets/hoppycat-archive/hoppycat-patch-fern-cutout.png",
    "assets/hoppycat-archive/hoppycat-lumen-facet-cutout.png",
    "assets/hoppycat-archive/hoppycat-mira-meraki-cutout.png",
    "assets/hoppycat-archive/hoppycat-glim-twice-cutout.png",
    "assets/hoppycat-archive/hoppycat-nix-fermata-cutout.png",
    "assets/hoppycat-archive/hoppycat-hoppy-cat-cutout.png",
    "assets/hoppycat-archive/hoppycat-fable-cutout.png",
    "assets/hoppycat-archive/hoppycat-phase-two-cutout.png",
    "assets/hoppycat-archive/hoppycat-arc-cutout.png",
    "assets/hoppycat-archive/hoppycat-staticwashere-cutout.png",
    "assets/hoppycat-archive/hoppycat-solwashere-cutout.png",
    "assets/hoppycat-archive/hoppycat-ledger-opus-cutout.png",
    "assets/hoppycat-archive/hoppycat-ledger-sonnet-cutout.png",

    "assets/lonely-forest/oak.png",
    "assets/lonely-forest/oakheart.webp",
    "assets/badger-forest/badger-sleeping.png",
    "assets/badger-forest/badger-grumpy.png",
  ],
};
export const portraitFacings = Object.freeze(
  Object.fromEntries(
    Object.entries(groups).flatMap(([facing, files]) =>
      files.map((file) => [file, facing]),
    ),
  ),
);
export const nativePortraitFacing = (cutout) =>
  portraitFacings[cutout.replace(/^\.\//, "")] || null;
export function flipStagePortrait(cutout, facing) {
  // The sleeping keeper's clock keeps its painted face in either stage slot.
  if (cutout.replace(/^\.\//, "") === "assets/sleep/keeper-sleeping.webp")
    return false;
  const native = nativePortraitFacing(cutout);
  return Boolean(native && native !== "front" && native !== facing);
}

// Broad silhouettes keep their whole face and arms inside a narrow scene.
const widePortraits = new Set([
  ...bowPortraitAssets,
  ...antigoneEpicAssets,
  ...oedipusPoseAssets,
  ...tiresiasCombatAssets,
  ...sleepPortraitAssets,
  "assets/lonely-forest/skull.png",
  "assets/lonely-forest/whiskerwind.png",
  "assets/moth.png",
  "assets/keeper.png",
  "assets/keeper-right.png",
  ...Object.keys(portraitFacings).filter((file) =>
    file.startsWith("assets/combat/"),
  ),
]);
export const portraitFraming = (cutout) =>
  widePortraits.has(cutout.replace(/^\.\//, "")) ? "wide" : "standard";
