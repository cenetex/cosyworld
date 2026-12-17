import assert from "node:assert/strict";
import { createWorld, legalActions, play, holdChoice, encodeSave, decodeSave } from "../card-game/world.mjs";
import { tarotStories } from "../card-game/world/tarot-stories.mjs";
let s, history;
const actions = () => legalActions(s);
const here = () => s.actors.vale.place;
const match = (kind, target) =>
  actions().find((a) => a.kind === kind && (!target || a.target === target || a.item === target) && !a.sleep);
function act(kind, target) {
  const a = match(kind, target);
  assert(a, `${s.turn} ${here()} missing ${kind} ${target}`);
  const r = play(s, a, s.revision, "vale");
  assert(r.ok, r.error);
  s = r.state;
  history.push(a.key);
}
function hold(item) {
  holdChoice(s, "vale", { item, revision: s.revision });
  history.push("hold " + item);
}
function waitFor(f, n = 54) {
  while (!f() && n-- > 0) act("wait");
  assert(f(), `timed out at ${here()}`);
}
function move(...path) {
  for (const to of path) {
    waitFor(() => match("move", to));
    act("move", to);
    check();
  }
}
const go = (...path) => move(...path.map((x) => "greek-" + x));
const take = (item) => act("take", item),
  talk = (id) => act("talk", id);
function check() {
  const owners = actions()
    .filter((a) => a.kind === "talk" && tarotStories.some((x) => x.owner === a.target))
    .map((a) => a.target);
  for (const owner of owners) {
    if (!found.has(owner)) console.log(s.turn, here(), owner);
    found.add(owner);
  }
}
function pond() {
  hold(null);
  move("pond");
}
function borrow() {
  pond();
  talk("moth");
  hold("lamp");
  act("give", "lamp");
  act("ask", "cloth");
  talk("moth");
  act("ask", "lamp");
  hold("lamp");
}
function board() {
  borrow();
  hold("cloth");
  act("drop", "lamp");
  take("lamp");
  go("ship");
}
function sail(to) {
  act("course", "greek-" + to);
  act("wait");
}
function gate() {
  board();
  sail("harbor");
  go("harbor");
  talk("greek-shipmaster");
  go("road-thebes", "courtyard");
  take("greek-wine-skin");
  go("gate");
  act("give", "greek-guard");
  go("battlefield");
}
function pass() {
  gate();
  go("cithaeron", "cithaeron-shrine", "seven-gates", "road-oeta-pass", "trachis");
}
function scylla(n = 1) {
  pass();
  go("pherae", "pagasae");
  waitFor(() => match("talk", "greek-pagasae-pilot"));
  while (n-- > 0) talk("greek-pagasae-pilot");
  go("scylla");
}
function present(item, target) {
  const a = actions().find((a) => a.kind === "give" && a.target === target && a.item === item);
  assert(a, `${here()} can't give ${item} to ${target}`);
  const result = play(s, a, s.revision, "vale");
  assert(result.ok, result.error);
  history.push(a.key);
  s = result.state;
}
function palace() {
  borrow();
  hold("cloth");
  act("drop", "lamp");
  go("ship");
  sail("harbor");
  go("harbor");
  talk("greek-shipmaster");
  go("road-thebes", "courtyard", "well");
  take("greek-water-jar");
  go("courtyard");
  present("greek-water-jar", "greek-baker");
  act("ask", "greek-household-token");
  take("greek-wine-skin");
  go("gate");
  present("greek-wine-skin", "greek-guard");
  go("battlefield", "cithaeron", "cithaeron-shrine", "seven-gates");
  take("greek-heralds-wand");
  go("cadmea-street", "oedipus-court");
  present("greek-household-token", "greek-colonus-keeper");
  go("jocasta-rooms");
  present("greek-heralds-wand", "greek-story-euripides-phoenician-women-first");
}
const found = new Set();
const routes = {
  raven() {
    borrow();
    move("attic", "forest-cottage");
    take("ratiradio-thermos");
    move("attic");
    hold(null);
    move("pond");
    hold("cloth");
    act("drop", "lamp");
    act("drop", "cloth");
    take("lamp");
    move("station");
    act("drop", "ratiradio-thermos");
    waitFor(() => match("take", "oil"));
    take("oil");
    take("bell");
    hold("lamp");
    move("pond", "clearing");
    take("ratiradio-red-beanie");
    move("pond");
    act("drop", "bell");
    move("station");
    act("drop", "ratiradio-red-beanie");
    move("behind-station");
    take("elysium-wayfinder");
    move("station");
    hold("lamp");
    move("pond");
    take("cloth");
    hold("cloth");
    act("drop", "lamp");
    act("drop", "cloth");
    go("ship");
    sail("harbor");
    go("harbor");
    take("ratiradio-glass");
    go("ship");
    waitFor(() => {
      const r = play(s, match("course", "pond"), s.revision, "vale");
      return r.ok && legalActions(r.state).some((a) => a.target === "willows-landing");
    }, 100);
    act("course", "pond");
    act("move", "willows-landing");
    take("ratiradio-station-key");
    hold("elysium-wayfinder");
    move("elysium-void-001");
    act("drop", "elysium-wayfinder");
    take("ratiradio-raven-figurine");
    move("elysium-void-002", "station");
    const pair = ["ratiradio-glass", "ratiradio-raven-figurine"];
    for (const item of pair) act("drop", item);
    take("ratiradio-red-beanie");
    take("ratiradio-thermos");
    const path = [
      "behind-station",
      "ratiradio-staff-kitchen",
      "ratiradio-dispatch-window",
      "ratiradio-listening-room",
    ];
    move(...path.slice(0, -1));
    act("drop", "ratiradio-thermos");
    move(path[3]);
    act("drop", "ratiradio-red-beanie");
    move(...path.slice(0, -1).reverse(), "station");
    for (const item of pair) take(item);
    move(...path);
    for (const item of pair) act("drop", item);
    act("wait");
    check();
    talk("ratiradio-raven");
  },
  court() {
    palace();
    go(
      "oedipus-court",
      "cadmea-street",
      "seven-gates",
      "cithaeron-shrine",
      "cithaeron",
      "battlefield",
      "gate",
    );
  },
  demos() {
    palace();
    go(
      "oedipus-court",
      "cadmea-street",
      "seven-gates",
      "cithaeron-shrine",
      "road-cithaeron-eleusis",
      "eleusis",
      "road-athens-eleusis",
      "athens",
      "civic-avenue",
      "city-road-fork",
      "north-gate",
    );
    talk("greek-theban-guard");
    go("assembly", "demos-house");
  },
  elder() {
    board();
    sail("harbor");
    go("harbor", "road-thebes", "courtyard", "well");
  },
  forest() {
    borrow();
    move("attic", "forest-cottage");
    talk("rati");
    move("forest-garden");
    act("wait");
    move("forest-trail", "forest-oak");
  },
  school() {
    borrow();
    move("attic", "forest-cottage");
    take("ruby-high-hall-pass");
    move("attic");
    hold(null);
    move(
      "pond",
      "station",
      "behind-station",
      "ruby-high-courtyard",
      "ruby-high-cafeteria",
      "ruby-high-homeroom",
      "ruby-high-library",
    );
  },
  void() {
    pond();
    move("station", "behind-station");
    take("elysium-wayfinder");
    waitFor(() => s.turn >= 24);
    hold("elysium-wayfinder");
    move("elysium-void-001", "elysium-void-002");
  },
  river() {
    board();
    waitFor(() => s.turn === 23);
    act("course", "greek-harbor");
    move("willows-landing");
    hold("lamp");
    move("willows-camp", "willows-thicket");
  },
  hollow() {
    gate();
    waitFor(() => s.turn >= 36);
    hold("lamp");
    talk("greek-polynices-shade");
    go("polynices-hollow");
  },
  delphi() {
    pass();
    go("oeta", "delphi");
  },
  flit() {
    gate();
    go(
      "cithaeron",
      "cithaeron-shrine",
      "road-cithaeron-eleusis",
      "eleusis",
      "eleusis-lower-precinct",
      "attic-farm",
      "wine-press",
      "acharnae",
      "bird-wilderness",
      "divine-heights",
    );
  },
  egypt() {
    scylla(3);
    sail("egypt-tomb");
    go("egypt-tomb");
  },
  troy() {
    scylla();
    sail("lemnos");
    sail("ajax-landing");
    go(
      "ajax-landing",
      "greek-camp",
      "trojan-camp-lane",
      "ajax-household",
      "trojan-camp-lane",
      "ajax-grave",
      "trojan-camp-lane",
      "greek-camp",
      "troy",
    );
  },
};
for (const [name, run] of Object.entries(routes)) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue;
  const seed = name === "raven" ? 0 : name === "school" ? 1 : 17;
  s = createWorld({ seed, opening: true });
  history = [];
  console.log("Journey", name, "seed", seed);
  try {
    run();
    decodeSave(encodeSave(s));
    console.log("PASS", s.turn, here());
  } catch (e) {
    console.log(history.join(" "));
    console.error("FAIL", e.message);
    process.exitCode = 1;
  }
}

if (process.argv.length === 2) {
  console.log(
    found.size,
    "reachable holders",
    tarotStories.filter((x) => !found.has(x.owner)),
  );
  assert(found.size === 22);
}
