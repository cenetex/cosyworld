// What happened reads in a fading strip at the top; the dialogue box keeps only words.
const SHOWN_MS = 4500;
const FADE_MS = 400;

export function splitTold(beats) {
  const read = [], told = [];
  for (const beat of beats) (beat.line || beat.pending || beat.silent ? read : told).push(beat);
  return { read, told };
}

export const toldItems = (beats) =>
  beats.flatMap((beat) => (beat?.actions || []).map((action, index) => ({
    key: `${beat.key}:${index}:${action.text}`,
    text: action.text,
  })));

export function createEventStrip(find = () => document.getElementById("event-strip")) {
  const seen = new Set();
  let run, shown = 0, gone = 0;
  return {
    show(runKey, items) {
      const strip = find();
      if (!strip) return;
      if (run !== runKey) {
        run = runKey;
        seen.clear();
        for (const item of items) seen.add(item.key);
        return;
      }
      const fresh = items.filter((item) => !seen.has(item.key));
      if (!fresh.length) return;
      for (const item of fresh) seen.add(item.key);
      clearTimeout(shown);
      clearTimeout(gone);
      strip.textContent = fresh.map((item) => item.text).join(" ");
      strip.hidden = false;
      strip.dataset.shown = "true";
      shown = setTimeout(() => {
        strip.dataset.shown = "false";
        gone = setTimeout(() => (strip.hidden = true), FADE_MS);
      }, SHOWN_MS);
    },
  };
}
