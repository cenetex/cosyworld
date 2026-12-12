import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { questThreshold } from "../v2/card-game/world/arcana-record.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { routeBetween } from "../v2/card-game/world/routing.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

function journey(place, level) {
  const s = createWorld({ opening: false, seed: 17 });
  const a = s.actors.vale;
  a.place = place;
  a.visited = [...new Set([...a.visited, place])];
  a.arcana = { proved: [], did: [], questCount: questThreshold(level - 1), readings: 0 };
  return s;
}

describe("level journeys", () => {
  it("adds a walk every three levels and keeps a way back", () => {
    const s = journey("greek-athens", 2);
    for (const [level, walks] of [[2, 1], [3, 1], [4, 2], [7, 3], [10, 4], [13, 5], [16, 6], [21, 7]]) {
      s.actors.vale.arcana.questCount = questThreshold(level - 1);
      const target = levelQuest(s).root.target;
      expect(routeBetween(s, "greek-athens", target, "vale")).toHaveLength(walks + 1);
      expect(routeBetween(s, target, "greek-athens", "vale")).toBeDefined();
      expect(s.actors.vale.place).toBe("greek-athens");
      expect(levelQuest(s).root.target).toBe(target);
    }
  });

  it("keeps the selected goal on the road and honors earlier saves with a nearby goal", () => {
    const s = journey("greek-athens", 21);
    const target = levelQuest(s).root.target;
    const [, next] = routeBetween(s, "greek-athens", target, "vale");
    const moved = reload(act(s, { kind: "move", target: next, item: null }));
    expect(levelQuest(moved).root.target).toBe(target);
    s.actors.vale.levelQuest = { level: 21, since: 0, earned: [], target: next };
    expect(levelQuest(reload(s)).root.target).toBe(next);
  });

  it("uses the farthest available ring in small regions and handles one-way or shut doors", () => {
    const small = journey("greek-sanctuary", 21);
    const target = levelQuest(small).root.target;
    expect(routeBetween(small, "greek-sanctuary", target, "vale")).toHaveLength(6);
    expect(levelQuest(journey("station", 21)).root.target).toBe("behind-station");
    expect(levelQuest(journey("pond", 21)).root.target).toBe("station");
    const closed = createWorld({ opening: true, seed: 17 });
    closed.actors.vale.arcana = small.actors.vale.arcana;
    expect(levelQuest(closed).root.target).toBe("attic");
  });
});
