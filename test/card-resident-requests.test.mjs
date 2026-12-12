import { describe, expect, it } from "vitest";
import { createWorld, holdChoice, play, residentRequests } from "../v2/card-game/rules.mjs";
import { act, reload } from "./helpers/play.mjs";

function pond() {
  const s = createWorld({ opening: true, seed: 5 });
  holdChoice(s, "vale", { item: null, revision: s.revision });
  return act(act(s, { kind: "move", target: "pond" }), { kind: "talk", target: "moth" });
}

describe("answering a resident", () => {
  it("lets Pip propose the cloth without refusing on Vale's behalf or moving either item", () => {
    const s = reload(pond());
    const [request] = residentRequests(s);
    expect(request).toMatchObject({ from: "moth", item: "lamp", offer: "cloth", remaining: 2 });
    expect(s.actors.moth.want.refusals).toBe(0);
    expect(s.items.lamp.holder).toBe("vale");
    expect(s.items.cloth.holder).toBe("moth");
    const traded = act(s, { key: request.trade.key });
    expect(traded.items.lamp.holder).toBe("moth");
    expect(traded.items.cloth.holder).toBe("vale");
    expect(residentRequests(traded)).toEqual([]);
    expect(traded.actors.vale.arcana.questCount).toBe(1);
  });

  it("expires quietly after two plays and rejects stale answers", () => {
    const s = pond();
    const [{ keep }] = residentRequests(s);
    const waiting = act(s, "wait");
    expect(residentRequests(waiting)[0].remaining).toBe(1);
    const expired = act(waiting, "wait");
    expect(residentRequests(expired)).toEqual([]);
    expect(expired.actors.moth.want.refusals).toBe(0);
    expect(play(expired, keep).ok).toBe(false);
    const refused = act(s, { key: keep.key });
    expect(refused.actors.moth.want.refusals).toBe(1);
    expect(residentRequests(refused)).toEqual([]);
  });
});
