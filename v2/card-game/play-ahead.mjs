const WORKER = import.meta.worker ?? "./play-worker.mjs";
const start = () => new Worker(new URL(WORKER, import.meta.url), { type: "module" });

export function createPlayAhead(open = start) {
  let worker = null, asked = null, next = null, stopped = typeof Worker !== "function" && open === start;
  const same = (a, b) => a && a.text === b.text && a.play === b.play;
  function stop() {
    stopped = true;
    worker?.terminate();
    worker = asked = next = null;
  }
  function send(question) {
    asked = question;
    worker.postMessage(question);
  }
  function answered({ data }) {
    asked.saved = data;
    asked.done = true;
    if (next) send(next);
    next = null;
  }
  function question(world, action, actor, receipts) {
    return {
      text: JSON.stringify(world), action, actor, receipts,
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
    soon(ask) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const question = ask();
        if (question) prepare(...question);
      }, 30);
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
