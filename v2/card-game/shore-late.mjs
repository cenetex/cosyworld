import { renderDepth } from "./depth-parallax-view.mjs";

const waiting = [];
let shore = null, loading = null;

export const loadedShore = () => shore;

export function whenShore(use) {
  if (shore) use(shore);
  else waiting.push(use);
}

export function loadShore(fetchEntry = () => import("./shore-entry.mjs")) {
  if (loading) return loading;
  for (const link of globalThis.document?.querySelectorAll?.('link[rel="cosy-later"]') ?? []) link.rel = "modulepreload";
  return (loading = fetchEntry().then(
    (module) => {
      shore = module;
      for (const use of waiting.splice(0)) use(module);
    },
    (error) => {
      loading = null;
      throw error;
    },
  ));
}

const fetchShore = () =>
  loadShore().catch((error) => console.warn("Could not load 3D travel", error));

export function createLateShore(options) {
  let view = null, input = null, performance = null;
  whenShore(({ createShoreView }) => {
    view = createShoreView(options);
    view.setPerformance(performance);
    if (input) options.renderScene();
  });
  return {
    active: () => view?.active() ?? false,
    pickFrame: () => view?.pickFrame() ?? null,
    owns: (id, place) => view?.owns(id, place) ?? false,
    wide: (id, painting, overlay) => view?.wide(id, painting, overlay) ?? false,
    handoff: (event, tradePreview) => view?.handoff(event, tradePreview) ?? false,
    setPerformance(perf) {
      performance = perf;
      view?.setPerformance(perf);
    },
    render(next) {
      input = next;
      if (view) return view.render(next);
      renderDepth(options.stage, options.backdrop, next.depth, next.painting);
      if (next.blocked) requestAnimationFrame(() => setTimeout(fetchShore));
      else fetchShore();
    },
  };
}
