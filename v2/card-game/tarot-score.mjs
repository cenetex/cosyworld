// Times are in seconds. Keep the voices at their recorded speed and match the
// two local pulses inside the instrumental ends of each pair of verses.
function pulses(grid, from, to, offbeat) {
  if (!grid || to <= from) return [];
  const origin = grid.beat + (offbeat ? grid.period / 2 : 0);
  const result = [];
  for (let n = Math.ceil((from - origin) / grid.period); origin + n * grid.period < to; n++)
    result.push(origin + n * grid.period - from);
  return result;
}

function join(left, right, grids) {
  const tail = left.tailMusic, lead = right.leadMusic;
  const end = left.origin + left.duration, start = right.origin;
  const out = grids.get(left.songEnd), into = grids.get(right.songStart);
  for (const offbeat of [false, true]) {
    let best = null;
    for (const a of pulses(out, end - tail, end, offbeat)) {
      for (const b of pulses(into, start, start + lead, offbeat)) {
        const before = Math.min(a, b, 0.5), after = Math.min(tail - a, lead - b, 0.5);
        const quality = before + after + Math.min(before, after);
        if (!best || quality > best.quality) best = { before, after, a, b, quality };
      }
    }
    if (best && best.before + best.after > 0.06) return {
      out: left.duration - tail + best.a, into: best.b, before: best.before, after: best.after,
    };
  }
  // Some adjacent words leave less than a subdivision of room.
  const fade = Math.min(tail, lead, 0.5);
  return { out: left.duration - fade / 2, into: fade / 2, before: fade / 2, after: fade / 2 };
}

export function readingScore(cards, durations, beats = []) {
  const grids = new Map(beats.map(beat => [beat.cut, beat]));
  const parts = cards.map((card, i) => {
    const duration = durations[i] || 2.2;
    const leadMusic = Math.min(duration / 2, durations[i] && card?.leadMusic || 0);
    const tailMusic = Math.min(duration / 2, durations[i] && card?.tailMusic || 0);
    return { ...card, origin: card?.songStart - (card?.preRoll || 0), duration,
      leadMusic, tailMusic, offset: 0, end: duration, start: 0, cue: 0,
      fadeIn: Math.min(0.5, leadMusic || 0.025), fadeOut: Math.min(0.5, tailMusic || 0.025) };
  });
  for (let i = 1; i < parts.length; i++) {
    const left = parts[i - 1], right = parts[i];
    const edit = join(left, right, grids);
    right.cue = left.start + edit.out - left.offset;
    right.start = right.cue - edit.before;
    right.offset = edit.into - edit.before;
    left.end = edit.out + edit.after;
    const fade = edit.before + edit.after;
    // A missing recording still has a visual beat. Ease the audible edge.
    left.fadeOut = fade || Math.min(0.025, left.duration / 3);
    right.fadeIn = fade || Math.min(0.025, right.duration / 3);
  }
  return parts;
}
