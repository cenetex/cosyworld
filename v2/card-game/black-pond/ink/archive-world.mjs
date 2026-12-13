import { samples } from "../../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";

const tau = 2 * Math.PI, sides = [-1, 1];
const sun = "#ffeaae", gold = "#e8a247", brass = "#8f4f2f", ink = "#29213b";
const oak = "#714033", wood = "#a76342", linen = "#fae3ae", jade = "#2c7671";
const peach = "#f5bb8e", sandstone = "#e8a477", grape = "#745396", violet = "#553870";
const leaf = ["#42694b", "#6b873e", "#a1a753", "#527349", "#295148", "#203d41"];
const chain = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));

export function archiveWorld(g, { id, seed, night, painting = "" }) {
  const { block, stroke, tree, turn, roll, quad, stone, triangle } =
    atelier(g, samples(seed, id)("archive"));
  const solar = id.startsWith("solar-");
  const name = id.replace(/^(solar|hoppycat)-/, "");
  const timber = (x, y, z, w, h, d) => block(x, y, z, w, h, d, oak, wood, "#52313b");
  function hoop(x, y, z, r, color, width, tilt = 0) {
    stroke(chain(64, t => [x + r * Math.cos(tau * t), y + r * Math.sin(tau * t) * Math.cos(tilt),
      z + r * Math.sin(tau * t) * Math.sin(tilt)]), color, width);
  }
  function arch(x, y, z, r, h, material) {
    const dark = solar ? "#ad6f69" : "#402638";
    for (const s of sides) {
      const p = x + s * (r + .16);
      block(p, y, z, .34, h, .54, material, material, dark);
      for (const a of [y, y + h - .1])
        block(p, a, z, .48, .14, .71, material, sun, dark);
    }
    const arc = (i, radius, depth) => [x + radius * Math.cos(i * Math.PI / 22),
      y + h + radius * Math.sin(i * Math.PI / 22), z + depth];
    for (let i = 0; i < 22; i++) {
      const a = arc(i, r, .28), b = arc(i + 1, r, .28);
      quad(a, b, arc(i + 1, r + .34, .28), arc(i, r + .34, .28), material);
      quad(a, b, arc(i + 1, r, -.28), arc(i, r, -.28), dark);
      stroke([a, arc(i, r + .34, .28)], dark, .85);
    }
    stroke(chain(22, (_, i) => arc(i, r + .27, .29)), solar ? linen : gold, 2.2);
  }
  function bell(x, y, z, s) {
    turn(x, y, z, [[0,.63],[.13,.6,gold],[.19,.53],[.25,.51,brass],[.38,.42],
      [.87,.33],[.93,.31,gold],[1.03,.2],[1.1,.075],[1.42,.061,ink]].map(
      ([h,r,k]) => [s*h,s*r,k]), [brass,"#bc7533",gold,"#cb8739","#b6793c",brass], 24);
    for (const [h,r] of [[0,.632],[.25,.52],[.83,.35]])
      hoop(x, y + s*h, z, s*r, sun, 1.46, Math.PI / 2);
    stroke([[x-.12*s,y+.24*s,z+.47*s],[x-.072*s,y+.71*s,z+.34*s],[x-.04*s,y+.99*s,z+.28*s]],sun,3.2);
  }
  function desk(x, z, w, h = .79) {
    for (const a of sides) for (const b of sides)
      timber(x + a*(w/2-.12), .65, z + b*.32, .123, h, .12);
    timber(x, .65+h, z, w, .095, .91);
    block(x, .745+h, z, .77, .066, .54, wood, linen);
    for (let j = 0; j < 6; j++)
      stroke([[x-.29, .812+h, z+j*.064-.19],[x+.22+roll()*.095,.812+h,z+j*.064-.19]],ink,1.14);
  }
  function bed(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const a = x+(roll()-.5)*1.14, b = z+.46*(roll()-.5), t = y+.32+roll()*.4;
      stroke([[a-.1,y,b],[a,t,b]],jade,2.1);
      stone(a, t-.28, b, .26, .39, .23, leaf, 2);
      stone(a, t, b+.115, .1, .18, .084, [gold, "#ec6756", "#ff9a79"], 6);
    }
  }
  if (solar) {
    for (let j = 0; j < 10; j++) for (let i = -6; i <= 6; i++)
      block((i + .5*(j%2))*1.2, .45, 3-j*.8, 1.196, .2, .795, sandstone,
        [peach,"#ffd3a1","#ffdbb5","#efb18e"][Math.floor(roll()*4)], "#a96562");
    for (let i = -14; i <= 14; i++) {
      if (Math.abs(i) < 3 && name === "sun-gate") continue;
      block(i*.53,.65,-3.85,.16,.62,.21,sandstone);
      block(i*.53,1.27,-3.85,.53,.124,.34,peach,linen);
    }
    if (name === "bell-court") {
      for (const s of sides) {
        const x = 1.89*s;
        arch(x,.65,-3.12,1.46,2.58,peach);
        timber(x,3.65,-3.12,2.9,.12,.125);
        if (s < 0 || painting.includes("returned")) bell(x,s < 0 ? 2.28 : 2.68,-3.12,s < 0 ? 1 : .7);
        else stroke([[x,3.73,-3.04],[x+.06,3.4,-3.07],[x,3.13,-3.01]],violet,5.3);
      }
      desk(-2.13,-1.87,1.87,.38);
      block(-2.13,.85,-1.43,.76,.32,.09,grape);
    }
  }
}
