import { expect,it } from "vitest";
import { opening } from "../v2/scripts/v7-replays.mjs";
import { pick,train } from "../v2/scripts/train-social-v7.mjs";
import { advance } from "../v2/scripts/social-forks.mjs";
import { crowdCases } from "../v2/scripts/social-crowds.mjs";
import { travelCases } from "../v2/scripts/social-travel.mjs";
import { policies } from "../v2/scripts/v7-policies.mjs";
import { archives,versions } from "../v2/scripts/v7-archive.mjs";
import { seal } from "../v2/scripts/fit-social-prior.mjs";
import models from "../v2/card-game/world/social-v7-weights.json" with {type:"json"};
import { advantages,correction,encodeV7,FEATURES,HORIZONS,makeV7,TASKS } from "../v2/card-game/world/social-v7.mjs";

it("requires the right baseline, checksum, dimensions and signed weights", () => {
  const load = (m,base=versions.v5) => makeV7(m,archives.v5,base);
  for (const model of Object.values(models)) {
    expect(load(model)).toBeTypeOf("function");
    expect(() => load(model,versions.v6)).toThrow();
    expect(() => load({...model,checksum:"bad"})).toThrow();
    const {checksum,...copy} = structuredClone(model);
    expect(checksum).toBe(seal(copy).checksum);
    copy.heads.travel[0][0] = 128;
    expect(() => load(seal(copy))).toThrow();
    copy.heads.travel[0].pop();
    copy.heads.travel[0][0] = 0;
    expect(() => load(seal(copy))).toThrow();
  }
});

it("bounds quantized predictions and preserves the incumbent on disabled tasks", () => {
  for (const task of TASKS) for (const model of Object.values(models)) {
    const row = {task,x:FEATURES.map((_,i) => i%2 ? 64 : -64)};
    const values = advantages(model,row);
    expect(values).toHaveLength(HORIZONS.length);
    expect(values.every(v => Number.isInteger(v) && Math.abs(v)<=24)).toBe(true);
    expect(Math.abs(correction(model,row))).toBeLessThanOrEqual(2);
    expect(correction({...model,thresholds:{[task]:24}},row)).toBe(0);
  }
});

it("uses disclosed claims and ignores other residents' private trials", () => {
  const f = crowdCases("train")[0];
  const {s,actor,item,target,participants} = f;
  const rival = participants[2];
  const input = {world:s, actor, goal:{kind:"ask",item,target},action:{kind:"ask",item,target},
    estimate:{samples:0,local:0,value:null}};
  const known = encodeV7(input);
  expect(known.task).toBe("allocation");
  expect(known.x[FEATURES.indexOf("claimants")]).toBeGreaterThan(0);
  s.memories[rival].learning = [{version:2,reward:100}];
  expect(encodeV7(input)).toEqual(known);
  s.actors[rival].want.target = "greek-grapes";
  const hidden = encodeV7(input);
  expect(hidden.task).not.toBe("allocation");
  s.actors[rival].want.target = "greek-wheat";
  expect(encodeV7(input)).toEqual(hidden);
});

it("matches the real planner on first choices, including exact ties", () => {
  const cases = [...crowdCases("selection"),...travelCases("selection")];
  let changed = 0;
  for (const f of cases) {
    const {rows} = opening(f);
    for (const name of ["v5Travel","linear","neural"]) {
      let key;
      advance(f.s,{...policies[name],filter:(_,id) => id === f.actor,onSocialChoice:d => { key = d.action.key; }});
      expect(pick(rows,models[name]).key,f.id).toBe(key);
      if (key !== rows[0].key && name === "neural") changed++;
    }
  }
  expect(changed).toBeGreaterThan(0);
},30000);

it("rejects overlapping development data and incompatible archive versions", () => {
  const groups = [{seed:111}];
  expect(() => train({train:groups,selection:groups,versions},"linear")).toThrow(/Overlapping/);
  expect(() => train({train:groups,selection:groups,versions:{}},"neural")).toThrow(/archive/);
});
