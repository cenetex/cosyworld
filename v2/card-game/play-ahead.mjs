const WORKER = import.meta.worker ?? "./play-worker.mjs";
const HOLD = 1500;
const start = () => new Worker(new URL(WORKER, import.meta.url), { type: "module" });

export function createPlayAhead(open = start, settled = () => {}) {
  let worker = null, asked = null, next = null, warm = false, stopped = typeof Worker !== "function" && open === start;
  const same = (a, b) => a && a.text === b.text && a.play === b.play;
  function stop() {
    stopped = true;
    worker?.terminate();
    worker = asked = next = null;
    settled();
  }
  function send(question) {
    asked = question;
    const { text, action, actor, receipts } = question;
    worker.postMessage({ text, action, actor, receipts });
  }
  function answered({ data }) {
    asked.saved = data;
    asked.done = warm = true;
    settled();
    if (next) send(next);
    next = null;
  }
  function question(world, action, actor, receipts) {
    return {
      text: JSON.stringify(world), action, actor, receipts, world,
      play: JSON.stringify([action, actor, receipts]),
    };
  }
  function prepare(world, action, actor, receipts) {
    if (stopped) return;
    const wanted = question(world, action, actor, receipts);
    if (same(asked, wanted)) return void (next = null);
    if (same(next, wanted)) return;
    try {
      if (!worker) {
        worker = open();
        worker.onmessage = answered;
        worker.onerror = stop;
      }
      if (asked && !asked.done) next = wanted;
      else send(wanted);
    } catch {
      stop();
    }
  }
  let timer;
  return {
    prepare,
    warm(world, action, actor, receipts) {
      if (action && !asked) prepare(world, action, actor, receipts);
    },
    soon(ask) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const question = ask();
        if (question) prepare(...question);
      }, 30);
    },
    holds(world, action) {
      const held = asked;
      if (!warm || !held || held.done || held.world !== world || held.action.key !== action.key) return false;
      if (held.late === undefined) {
        held.late = false;
        setTimeout(() => {
          held.late = true;
          settled();
        }, HOLD);
      }
      return !held.late;
    },
    take(world, action, actor, receipts) {
      try {
        if (!asked?.saved || !same(asked, question(world, action, actor, receipts))) return null;
        return { ok: true, state: JSON.parse(asked.saved), saved: asked.saved };
      } catch {
        return null;
      }
    },
  };
}
