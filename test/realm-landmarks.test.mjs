import { expect, it } from "vitest";
import { greekWorld } from "../v2/card-game/realms/greek-world.mjs";
import { voidWorld } from "../v2/card-game/realms/void-world.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";

const greek = packDefinition("greek-drama").places;
const sky = packDefinition("elysium").places;
function build(id, painting, seed = 31) {
  const faces = [];
  (sky[id] ? voidWorld : greekWorld)({
    triangle: (...args) => faces.push(args),
    stroke() {},
  }, { id, painting: painting ?? (sky[id] || greek[id]).backdrop, seed });
  return faces;
}

it("keeps the loom and changes the textiles and memorial with the palace story", () => {
  const id = "greek-jocasta-rooms";
  const cloth = key => build(id, greek[id].backdrops.find(v => v.backdrop.includes(key)).backdrop);
  const scenes = [build(id), cloth("hanging"), cloth("shrouded"), cloth("buried")];
  const count = (faces, ink, z) => faces.filter(([a,,,tone]) => tone === ink && a[2] > z).length;
  for (const faces of scenes) {
    expect(count(faces,"#ffe5b0",-3.5)).toBeGreaterThan(150);
    expect(faces.every(([a,b,c]) => [a,b,c].every(p => p.every(Number.isFinite)))).toBe(true);
  }
  expect(count(scenes[1],"#693751",-3.25)).toBeGreaterThan(count(scenes[0],"#693751",-3.25));
  expect(count(scenes[2],"#ffe5b0",-2.2)).toBeGreaterThan(count(scenes[3],"#ffe5b0",-2.2));
  expect(scenes[3].filter(([,,,,tag]) => tag === 4)).toHaveLength(36);
});

it("distinguishes civic sites, berths and the six shared Attic roads in solid geometry", () => {
  const roads = Object.keys(greek).filter(id => greek[id].backdrop.endsWith("/attic-road.webp"));
  expect(roads).toHaveLength(6);
  for (const ids of [roads, ["greek-assembly","greek-areopagus","greek-jury-house","greek-argive-jury"],
    ["greek-piraeus","greek-harbor","greek-athens-harbor","greek-pagasae","greek-aulis","greek-thrace"]]) {
    const counts = ids.map(id => {
      const geometry = build(id);
      return [-1,1].map(side => geometry.filter(([a,b,c]) =>
        a[0]*side>0 && Math.max(a[1],b[1],c[1])>1.6).length).join("/");
    });
    expect(new Set(counts).size).toBe(ids.length);
  }
  const gate = "greek-road-athens-piraeus";
  expect(build(gate).length).toBeGreaterThan(build(gate,"open.webp").length);
});

it("holds frontier structures steady under a different sky and varies each family", () => {
  const landmark = n => {
    const id = "elysium-void-" + String(n).padStart(3, "0");
    const high = seed => build(id, undefined, seed).filter(([p,,,color,tag]) =>
      p[1] > 2.4 && p[1] < 4.85 && p[2] > -8 && tag === 6 && color !== "#191629");
    const faces = high(37);
    expect(faces.length).toBeGreaterThan(10);
    expect(faces).toEqual(high(11));
    return faces;
  };
  for(const [a,b] of [[11,25],[12,26],[20,27],[10,17]]) expect(landmark(a)).not.toEqual(landmark(b));
});

it.each(["mycenae-palace", "argos-sanctuary", "troy", "eleusis-lower-precinct"])(
  "fills the doorway of %s only when the story closes it", name => {
    const id = "greek-" + name;
    const closed = greek[id].backdrop;
    const open = greek[id].backdrops.find(option => !option.backdrop.includes("closed")).backdrop;
    const center = { "argos-sanctuary": -.52, "mycenae-palace": .6 }[name] ?? 0;
    const [rear, front] = name === "mycenae-palace" ? [-7.9, -6.6] : [-5.3, -2.62];
    const leaves = painting => build(id, painting).filter(([a,b,c]) =>
      [a,b,c].every(([x,y,z]) => Math.abs(x - center) < .52 && y < 3.3 && z > rear && z < front) &&
      Math.max(a[1],b[1],c[1]) - Math.min(a[1],b[1],c[1]) > 1.9);
    expect(leaves(closed).length).toBeGreaterThan(4);
    expect(leaves(open)).toEqual([]);
  },
);

it("keeps local paint on the architecture at different seeds", () => {
  for (const [name, color] of [
    ["mycenae-palace", "#3f4a3a"], ["argos-palace", "#d68833"], ["susa", "#1494a9"],
    ["athens", "#20558b"], ["eleusis-lower-precinct", "#4e344e"], ["corinth", "#763d60"],
  ]) {
    const detail = seed => build("greek-" + name, undefined, seed)
      .filter(([a,,,tone]) => tone === color && a[1] > .7 && a[2] < -1);
    const first = detail(17);
    expect(first.length, name).toBeGreaterThan(4);
    expect(detail(121), name).toEqual(first);
  }
});
