const grades = {
  athens: { shade: [-.02, -.05], light: [-.014, .026], tone: [.72, .08, .08] },
  piraeus: { shade: [-.04, -.04], light: [-.032, .004], tone: [.84, .06, .03] },
  attica: { shade: [-.036, .01], light: [-.03, .036], tone: [.94, .04, .03] },
  eleusis: { shade: [.034, -.056], light: [.004, .045], tone: [.86, .08, .03] },
  thebes: { shade: [.05, -.022], light: [.034, .016], tone: [.95, .12, .02] },
  argos: { shade: [-.014, .012], light: [.008, .056], tone: [.8, .18, 0] },
  corinth: { shade: [-.06, -.028], light: [.034, .014], tone: [.95, .08, .03] },
  troezen: { shade: [.02, -.036], light: [-.034, -.018], tone: [.78, .02, .05] },
  delphi: { shade: [-.055, .002], light: [-.016, .032], tone: [.8, .06, .04] },
  thessaly: { shade: [.002, -.052], light: [-.014, -.018], tone: [.72, -.02, .05] },
  trachis: { shade: [.034, .004], light: [.036, .046], tone: [.8, .2, -.03] },
  troy: { shade: [.03, -.004], light: [.01, .012], tone: [.7, .14, .01] },
  aulis: { shade: [.012, -.014], light: [-.006, .05], tone: [.6, -.02, .06] },
  caves: { shade: [-.048, -.018], light: [.03, .036], tone: [.88, .14, 0] },
  thrace: { shade: [-.016, -.05], light: [.034, -.008], tone: [.68, .08, .03] },
  egypt: { shade: [-.056, -.06], light: [0, .085], tone: [.9, .16, .03] },
  persia: { shade: [.034, -.058], light: [.042, .016], tone: [1, .12, .01] },
  scythia: { shade: [-.02, -.046], light: [-.012, -.012], tone: [.74, .12, .04] },
  heights: { shade: [-.012, -.04], light: [-.004, .036], tone: [.92, -.06, .09] },
  underworld: { shade: [-.036, .006], light: [-.034, .02], tone: [.66, .1, .03] },
  ships: { shade: [.038, -.04], light: [-.014, .014], tone: [.88, .12, 0] },
  forest: { shade: [-.012, -.01], light: [.008, .024], tone: [.96, .06, 0] },
  wilderness: { shade: [-.006, -.026], light: [.004, .022], tone: [.92, .06, 0] },
  willows: { shade: [-.026, -.008], light: [-.008, .02], tone: [.9, .06, 0] },
  drear: { shade: [-.028, .004], light: [-.016, .012], tone: [.6, .03, .012] },
  lanes: { shade: [-.01, -.022], light: [.008, .028], tone: [.9, .08, -.01] },
  ruby: { shade: [.014, -.02], light: [.02, .03], tone: [.95, .07, 0] },
  radio: { shade: [-.008, -.024], light: [.014, .034], tone: [.92, .05, 0] },
  hoppycat: { shade: [-.004, -.04], light: [.012, .012], tone: [.86, .06, -.02] },
  solar: { shade: [.012, -.046], light: [.012, .04], tone: [.96, .28, -.07] },
  elysium: { shade: [-.008, -.04], light: [-.028, -.008], tone: [1.04, .06, 0] },
};
const cities = [
  [/^greek-(road-athens-piraeus|piraeus|athens-harbor|road-athens-harbor)$/, "piraeus"],
  [/^greek-(athens|academy.*|civic-avenue|city-road-fork|north-gate|assembly|acropolis|areopagus|demos-house|thinkery|jury-house|festival|road-(potters-lane|assembly-stair|academy-walk|academy-passage))$/, "athens"],
  [/^greek-(attic-farm|acharnae.*|wine-press|olive-press|colonus|marathon|road-market-track|road-(athens|colonus)-(colonus|marathon))$/, "attica"],
  [/^greek-(eleusis.*|road-(barley-track|descent)|road-(athens|piraeus|colonus|cithaeron)-eleusis)$/, "eleusis"],
  [/^greek-(harbor|courtyard|well|palace|gate|battlefield|sanctuary|fates-terrace|cithaeron.*|road-thebes|polynices-hollow|cadmea-street|seven-gates|oedipus-court|jocasta-rooms|heracles-altar|road-theban-stair)$/, "thebes"],
  [/^greek-(argolid-road|argos-.*|argive-.*|mycenae-.*|road-argos-.*)$/, "argos"],
  [/^greek-(corinth|road-isthmian-grove)$/, "corinth"],
  [/^greek-(troezen|road-(troezen-coast|saronic))$/, "troezen"],
  [/^greek-(delphi|ion-court|road-sacred-way)$/, "delphi"],
  [/^greek-(pherae|pagasae|thetis)$/, "thessaly"],
  [/^greek-(trachis|oeta|road-oeta-pass)$/, "trachis"],
  [/^greek-(troy|greek-camp|trojan-.*|troy-beach|ajax-.*|road-ditch-path)$/, "troy"],
  [/^greek-aulis$/, "aulis"],
  [/^greek-(lemnos|sicily)$/, "caves"],
  [/^greek-thrace$/, "thrace"],
  [/^greek-egypt-tomb$/, "egypt"],
  [/^greek-(susa|road-royal)$/, "persia"],
  [/^greek-(tauris|scythian-crag|road-scythia)$/, "scythia"],
  [/^greek-(divine-heights|bird-wilderness)$/, "heights"],
  [/^greek-(underworld|aether.*)$/, "underworld"],
  [/^greek-(ship|scylla)$/, "ships"],
  [/^(forest-.*|attic)$/, "forest"],
  [/^wilderness-/, "wilderness"],
  [/^willows-/, "willows"],
  [/^(clearing|hill|train|loft|pavilion|glasshouse|belfry|theatre)$/, "lanes"],
  [/^ruby-high-/, "ruby"],
  [/^(ratiradio|boardyai)-/, "radio"],
  [/^hoppycat-/, "hoppycat"],
  [/^solar-/, "solar"],
  [/^elysium-/, "elysium"],
];

const plain = Object.freeze([0, 0, 0, 0, 1, 0, 0]);
const found = new Map();
export const cityOf = (id) => cities.find(([places]) => places.test(id))?.[1] ?? null;

function gradeFor(id, night) {
  const city = cityOf(id), mood = city === "willows" && !night ? "drear" : city;
  if (!found.has(mood)) {
    const grade = grades[mood];
    found.set(mood, grade ? [...grade.shade.map((v) => v * .4), ...grade.light, ...grade.tone] : plain);
  }
  return found.get(mood);
}

export function cityGrade(id, from = id, u = 1, night = false) {
  const to = gradeFor(id, night), start = gradeFor(from, night);
  if (to === start) return to;
  const t = Math.min(1, Math.max(0, u)), fade = t * t * (3 - 2 * t);
  return to.map((v, i) => start[i] + (v - start[i]) * fade);
}
