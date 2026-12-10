import { arcanaCards, lastCollectedCards, levelTier, runHash, shuffleJourney, tarotCardLevel, tarotFinalReflection, tarotTierHistory } from "./rules.mjs";
import { arcanumArt } from "./glimpse-card.mjs";
import { createListenerReadingTable } from "./listener-reading-table.mjs";

const lines = [
  ["See how far that foot has gone. The lamp is still in his hand.", "What would you take across the threshold?"],
  ["One small stitch keeps the scarf together.", "What is worth mending?"],
  ["A face looks out from the other side of the glass.", "Whose answer would you wait to hear?"],
  ["There is fruit on the table and room at the fire.", "Who would you pull a chair out for?"],
  ["Look at the little house the roots are holding.", "What have you made room for?"],
  ["Two people have come to listen. The old hand is open.", "What could you pass on?"],
  ["Two hands pull at him. He has yet to take a step.", "Which hand would you reach for?"],
  ["The driver leans out. The train is already moving.", "Where would you step off?"],
  ["A key in one pan. A letter in the other.", "Which would you lift first?"],
  ["The lantern lights just enough ground for one more step.", "What would you look for in that circle of light?"],
  ["The wheel turns under the bell.", "What would you do when it comes round again?"],
  ["She has put her hand beside the wolf’s sore paw.", "What would let you come that close?"],
  ["Look below the hanging man. A little figure stands in the water.", "What looks different from down there?"],
  ["The blade passes through the red scarf. The boat waits behind him.", "What could you set down before you board?"],
  ["One flask. Two cups.", "Who gets the other cup?"],
  ["Follow each cord back to the box.", "Which knot would you try first?"],
  ["Look again. Beside the ones falling, someone is climbing out.", "Where can you find a foothold?"],
  ["Both jars are tipped. The star is still there in the water.", "What would you pour back?"],
  ["The doorway stands in the water. The lantern waits on the bank.", "Which side would you light?"],
  ["Two figures share the narrow end of the jetty.", "Who would you stand beside?"],
  ["The crowd faces the tower. The raven circles above it.", "Which sound would make you look up?"],
  ["There is a house just beyond the ring of branches.", "Where would you go when the dance is over?"],
];

const blade = "arcanum-13", rope = "arcanum-12";

function readCards(world, actor, cards) {
  const cut = cards.some(({ id, reversed }, i) => id === rope && reversed && cards[i - 1]?.id === blade);
  const history = cards.map(({ id, reversed }, i) => {
    const { name, number } = arcanaCards[id];
    let [line] = lines[number];
    if (id === blade && cards[i - 1]?.id === "arcanum-0")
      line = "There’s the Fool’s red scarf again. Watch where the blade meets it.";
    if (id === rope && reversed) line = "From here, he could almost be standing. Look at his ankle.";
    const tier = levelTier(tarotCardLevel(world, actor, id)).id;
    return { id, tier, name: reversed ? name + ", reversed" : name, art: arcanumArt(id), line, reversed };
  });
  const last = cards.at(-1);
  return { history, question: cut ? "What still holds?" : last ? lines[arcanaCards[last.id].number][1] : "" };
}

function legacyCards(world, actor) {
  let ids = lastCollectedCards(world, actor);
  const cut = ids.includes(blade) && ids.includes(rope);
  if (cut) ids = [...ids.filter((id) => id !== blade && id !== rope), blade, rope];
  else if (ids.length === 3 && ids.includes(blade)) {
    const [left, right] = ids.filter((id) => id !== blade);
    ids = [left, blade, right];
  }
  return ids.map(id => ({ id, reversed: id === rope && cut }));
}

export function readingFor(world, actor, milestones = tarotTierHistory(world, actor)) {
  if (milestones === null) return readCards(world, actor, legacyCards(world, actor));
  const reflect = milestones.some(({ level }) => level >= 15);
  const cards = milestones
    .filter(({ level }) => (level >= 15) === reflect)
    .map(({ card }) => ({ id: card, reversed: reflect }));
  return readCards(world, actor, cards);
}

export function dreamHandChoices(world, actor, tarots) {
  const choices = tarots.filter(card => card.choice && card.dream);
  const record = world.actors[actor].arcana;
  if (choices.length && record?.spread?.[choices[0].index]?.tierLevel) return choices;
  const reading = record?.readings || 0;
  return shuffleJourney(choices, key => runHash(world, `dream-hand:${actor}:${reading}:${key}`));
}

export function watchListenerTable(mount, sound, renderScene) {
  let table;
  let active = null;
  return (world, actor, scope, choices) => {
    const record = world.actors[actor].arcana;
    const final = !choices.length && tarotFinalReflection(world, actor);
    const key = choices.length || final ? JSON.stringify([scope, world.run?.seed, actor,
      final ? ["reflection", record.tarotReflected] : [record?.readings, choices.map(q => [q.index, q.face, q.target])]]) : null;
    if (key === active) return;
    if (active !== null) {
      table.clear();
      sound.end();
    }
    active = key;
    if (key) {
      table ??= createListenerReadingTable({
        mount, onPrepare: sound.prepare, onScore: sound.spread, onChime: sound.chime,
        onShuffle: sound.shuffle, onSkip: sound.end,
        onDismiss() {
          sound.end();
          queueMicrotask(renderScene);
        },
      });
      table.show({ key, choices: !final, ...readingFor(world, actor) });
    }
  };
}
