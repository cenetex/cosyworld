export function afterPaint(step, {
  frame = globalThis.requestAnimationFrame?.bind(globalThis),
  schedule = setTimeout,
  limit = 200,
} = {}) {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    step();
  };
  frame?.(() => schedule(run, 0));
  schedule(run, limit);
}

export function whenIdle(step, {
  idle = globalThis.requestIdleCallback?.bind(globalThis),
  schedule = setTimeout,
  limit = 2000,
} = {}) {
  if (idle) idle(step, { timeout: limit });
  else schedule(step, 80);
}

export function onceSet(element, attribute, step, { Observer = globalThis.MutationObserver } = {}) {
  if (element.hasAttribute(attribute)) return step();
  const watch = new Observer(() => {
    if (!element.hasAttribute(attribute)) return;
    watch.disconnect();
    step();
  });
  watch.observe(element, { attributeFilter: [attribute] });
}
