import { expect, it, vi } from "vitest";
import { createLateShore, loadedShore, loadShore } from "../v2/card-game/shore-late.mjs";

vi.mock("../v2/card-game/depth-parallax-view.mjs", () => ({ renderDepth: vi.fn() }));

it("draws the flat place until the 3D code arrives, retries a lost load, then hands over once", async () => {
  const links = [{ rel: "cosy-later" }];
  vi.stubGlobal("document", { querySelectorAll: () => links });
  const view = {
    active: () => true, pickFrame: () => "frame", owns: () => true, wide: () => true,
    handoff: () => true, setPerformance: vi.fn(), render: vi.fn(),
  };
  const createShoreView = vi.fn(() => view), renderScene = vi.fn();
  const shore = createLateShore({ renderScene });
  const performance = { cast: [] };
  shore.setPerformance(performance);
  expect([shore.active(), shore.pickFrame(), shore.owns(), shore.wide(), shore.handoff()])
    .toEqual([false, null, false, false, false]);

  await expect(loadShore(() => Promise.reject(new Error("lost")))).rejects.toThrow("lost");
  expect(loadedShore()).toBe(null);
  expect(links[0].rel).toBe("modulepreload");

  const load = vi.fn(async () => ({ createShoreView }));
  await Promise.all([loadShore(load), loadShore(load)]);
  expect(load).toHaveBeenCalledOnce();
  expect(createShoreView).toHaveBeenCalledOnce();
  expect(view.setPerformance).toHaveBeenCalledWith(performance);
  expect(renderScene).not.toHaveBeenCalled();
  expect([shore.active(), shore.pickFrame(), shore.owns(), shore.wide(), shore.handoff()])
    .toEqual([true, "frame", true, true, true]);
  shore.render({ blocked: true });
  expect(view.render).toHaveBeenCalledOnce();
  vi.unstubAllGlobals();
});
