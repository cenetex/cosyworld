import { expect, it } from "vitest";
import { cardCamera, cardShot, cameraMove } from "../v2/card-game/card-camera.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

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
