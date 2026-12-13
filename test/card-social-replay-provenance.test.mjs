import { expect, it } from "vitest";
import { buildRules, rulesVersion } from "../v2/scripts/build-card-shared-engine.mjs";
import { evaluate, report } from "../v2/scripts/evaluate-social-v7.mjs";
import { FEATURES,HORIZONS } from "../v2/card-game/world/social-v7.mjs";
import { train } from "../v2/scripts/train-social-v7.mjs";
import { versions } from "../v2/scripts/v7-archive.mjs";
import v5 from "../v2/card-game/world/social-prior-weights.json" with {type:"json"};
import v6 from "../v2/card-game/world/social-curriculum-weights.json" with {type:"json"};

const stale = {...versions,rules:"full-card-world/0000000000000000"};
const group = (split,seed) => ({versions,split,seed});

it("uses the executing engine fingerprint alongside both frozen opponents", async () => {
  expect(versions).toEqual({
    rules:rulesVersion(await buildRules()), v5:v5.neural.checksum, v6:v6.neural.checksum,
  });
});

it("rejects stale headers, mixed opponent versions and holdout leakage before fitting", () => {
  const data = {versions,train:[group("train",1)],selection:[group("selection",2)]};
  expect(() => train({...data,versions:stale},"linear")).toThrow(/stale rules/);
  expect(() => train({...data,holdout:[]},"linear")).toThrow(/only train/);
  const mixed = {...group("train",3),versions:{...versions,v6:"other"}};
  expect(() => train({...data,train:[...data.train,mixed]},"neural")).toThrow(/archive mismatch/);
  expect(() => train({...data,selection:[group("holdout",3)]},"neural")).toThrow(/Wrong replay split/);
});

it("checks holdout provenance even when a current header hides an old group", () => {
  const valid = group("holdout",3);
  const data = {versions,holdout:[valid]};
  expect(() => evaluate({...data,versions:stale})).toThrow(/stale rules/);
  expect(() => evaluate({...data,holdout:[valid,{...valid,versions:stale}]})).toThrow(/stale rules/);
  expect(() => evaluate({...data,train:[valid]})).toThrow(/only holdout/);
  expect(() => report([{...valid,versions:undefined}])).toThrow(/archive mismatch/);
  expect(() => report([valid],{linear:{meta:{versions:stale}}})).toThrow(/linear model/);
});

it("can evaluate a fresh fit without changing the archived weights", () => {
  const rows = ["ask","talk"].map((key,tie) => ({
    key,tie,task:"request",baseScore:0,prior:0,local:0,x:FEATURES.map(name => name===key ? 64 : 0),
    measurements:HORIZONS.map(() => ({value:1-tie,goals:[1-tie],refusals:0,usefulDeals:0,
      reversals:0,delay:0,relationship:0})),
  }));
  const decision = (split,seed) => ({...group(split,seed),baseline:"ask",rows});
  const data = {versions,train:[decision("train",1)],selection:[decision("selection",2)]};
  const models = {linear:train(data,"linear"),neural:train(data,"neural")};
  const holdout = [decision("holdout",3)];
  const results = report(holdout,JSON.parse(JSON.stringify(models)));
  expect(results.worlds).toBe(1);
  expect(results.neural.count).toBe(1);
  const other = train({...data,train:[decision("train",4)]},"linear");
  expect(() => report(holdout,{...models,linear:other})).toThrow(/different replay data/);
  expect(() => report(holdout,{...models,linear:models.neural})).toThrow(/variant/);
});
