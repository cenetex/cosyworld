import { expect, it } from "vitest";
import { cardCamera, cardShot, cameraMove, followCamera } from "../v2/card-game/card-camera.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { realmCamera, realmFocus } from "../v2/card-game/black-pond/ink/realm-camera.mjs";
import { project } from "../v2/card-game/black-pond/ink/pond-camera.mjs";

const world = { actors: { vale: {place: "well"}, elder: {place: "well"} } };
const shot = (id, holder, play) => cardShot(world, "vale", id, holder, play);

it("separates a face, a held prop, a place and a committed exchange", () => {
  expect(shot("elder")).toEqual({kind: "face", subject: "elder"});
  expect(shot("lamp", "vale")).toMatchObject({kind: "hands", subject: "vale"});
  expect(shot("jar", "well")).toMatchObject({kind: "detail", item: "jar"});
  expect(shot("palace").kind).toBe("vista");
  expect(shot("elder", null, true)).toEqual({kind:"pair", subject:"elder", partner:"vale"});
  expect(shot(null)).toBeNull();
});

it.each([[390,844], [1280,800], [844,390]])("composes the well at %i x %i", (w,h) => {
  const base = [0,1.22,4,0,1];
  const floor = shoreFloor(h);
  const elder = {x:1.29,y:1.74,z:0}, vale = {x:0,y:1.78,z:0};
  for (const play of [false,true]) {
    const frame = cardCamera(base, {...shot("elder", null, play),side:1},elder,vale,w,h,floor);
    const head = projectFoot(elder,frame,w,h,floor);
    expect(head.top).toBeGreaterThan(h < 480 ? 26 : 50);
    expect(head.left/w).toBeGreaterThan(.5);
    expect(head.left/w).toBeLessThan(.76);
    if (play) expect(projectFoot(vale,frame,w,h,floor).left/w).toBeGreaterThan(.24);
  }
});

it.each([[390,844], [1152,720], [844,390]])("keeps both faces in the reaction at %i x %i", (w,h) => {
  const a = {x:-.9,y:2.49,z:0}, b = {x:.23,y:2.65,z:.31};
  const floor = shoreFloor(h);
  for (const turn of [-.23,.19]) {
    const lens = cardCamera([0,2,3,turn],{kind:"reaction"},a,b,w,h,floor);
    const subject = projectFoot(a,lens,w,h,floor);
    const listener = projectFoot(b,lens,w,h,floor);
    expect(subject.left / w).toBeGreaterThan(.25);
    expect(listener.left / w).toBeLessThan(.84);
    expect(listener.top).toBeGreaterThan(24);
  }
});

it("settles the dock floor before the face shot ends, even after a second resize", () => {
  const floor = cameraMove(260);
  floor(.585,[.585],0);
  floor(.54,[.54],25);
  const mid = floor(.54,[.54],155);
  expect(mid[0]).toBeCloseTo(.5625);
  expect(floor(.5,[.5],155)).toEqual(mid);
  for (const now of [415,510,650,900]) expect(floor(.5,[.5],now)).toEqual([.5]);
});

it("redirects smoothly from the current shot and cuts with reduced motion", () => {
  const move = cameraMove();
  move(null,[0],0);
  move("vale",[1],20);
  const midway = move("vale",[1],275);
  expect(midway).toEqual([.5]);
  expect(move("elder",[-1],275)).toEqual(midway);
  expect(move("elder",[-1],900)).toEqual([-1]);
  expect(move(null,[0],910,true)).toEqual([0]);
});

it.each([[390,844], [1280,800], [844,390]])("balances staggered speakers at %i x %i", (w,h) => {
  const floor = shoreFloor(h);
  const base = [-1,1.4,6,.28];
  const a = {x:.3, y:1.93, z:.8};
  for (const b of [{x:.2,y:1.43,z:-1.3}, {x:-1,y:1.76,z:0}, {x:2,y:1.92,z:-2}]) {
    const frame = cardCamera(base, {kind:"pair"}, a,b,w,h,floor);
    const heads = [a,b].map(p => projectFoot(p,frame,w,h,floor));
    expect(heads[0].left + heads[1].left).toBeCloseTo(w);
    for (const p of heads) {
      expect(p.top).toBeGreaterThan(h < 480 ? 28 : 58);
      expect(p.top + p.pixels * .3).toBeLessThan(h * .57);
      expect(p.left / w).toBeGreaterThan(.24);
      expect(p.left / w).toBeLessThan(.76);
    }
  }
});

it("tracks around the traveler without a sideways jump or a turn at the endpoints", () => {
  const pivot = {x:2, y:.22, z:3};
  const base = [-.4,1.4,6,.38,1];
  const position = c => projectFoot(pivot, c, 1240, 760, shoreFloor(760));
  for (const back of [true,false]) {
    for (const t of [0,1]) expect(followCamera(base,pivot,t,back)).toEqual(base);
    const half = followCamera(base,pivot,.5,back);
    expect(Math.sign(half[3] - base[3])).toBe(back ? -1 : 1);
    expect(position(half).ray[0]).toBeCloseTo(position(base).ray[0]);
    expect(position(half).pixels).toBeLessThan(position(base).pixels);
  }
});

it("pans slightly toward the voice and takes the short path around the yaw seam", () => {
  const base = [0,1.5,5,0,1];
  const frame = cardCamera(base, {kind:"line"}, {x:1,y:1.8,z:0}, null, 800,640,shoreFloor(640));
  expect(frame[0]).toBeGreaterThan(0);
  expect(frame[4]).toBeLessThan(1.1);
  const move = cameraMove();
  move("a",[0,1,0,3.1,1],0);
  const end = [0,1,0,-3.1,4];
  move("b",end,50);
  const mid = move("b",end,305);
  expect(mid[3]).toBeCloseTo(Math.PI);
  expect(mid[4]).toBe(2);
  expect(move(null,base,310,true)).toBe(base);
});

it("holds the room floor in place as the camera moves around either shoulder", () => {
  for (const aspect of [.46, 1.6, 2.16]) {
    const base = realmCamera("attic", aspect);
    for (const left of [true,false]) {
      const frame = realmFocus(base,{kind:"face",subject:"vale",left},aspect);
      const [x,y,scale] = project([0,.65,0],frame,aspect);
      expect(x).toBeCloseTo(.5);
      expect(y).toBeCloseTo(.761);
      expect(scale).toBeGreaterThan(project([0,.65,0],base,aspect)[2]);
      expect(Math.sign(frame[3]-base[3])).toBe(left ? -1 : 1);
    }
  }
});
