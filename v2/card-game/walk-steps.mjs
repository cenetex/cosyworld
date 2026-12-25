import { clamp, mix, smooth } from "./math.mjs";

const fine = .04, near = 1.2, steep = .12;
const least = .09, most = .42, shortest = .15, longest = .8;
const halfStride = .56, cadence = .8, slowest = 2.2;
const duty = .6, hip = .09, rungs = 2.6;

const middle = values => values.sort((a, b) => a - b)[values.length >> 1];

export function stairRuns(heights, gap = fine) {
  const level = heights.map((_, i) => middle(heights.slice(Math.max(0, i - 2), i + 3)));
  const risers = [];
  for (let i = 1; i < level.length; i++) {
    const last = risers.at(-1), rise = level[i] - level[i - 1];
    if (Math.abs(rise) < .03) continue;
    if (last && (i - 1 - last.to) * gap < shortest && last.rise * rise > 0) {
      last.to = i;
      last.rise += rise;
    } else risers.push({ from: i - 1, to: i, rise });
  }
  const runs = [];
  let run = [];
  const close = () => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  for (const riser of risers) {
    const size = Math.abs(riser.rise), last = run.at(-1);
    if (size < least || size > most || (riser.to - riser.from) * gap > .24) {
      close();
      continue;
    }
    const tread = last && (riser.from - last.to) * gap;
    if (last && (last.rise * riser.rise < 0 || tread < shortest || tread > longest)) close();
    run.push(riser);
  }
  close();
  return runs.map(risers => risers.slice(1).map((riser, i) => ({ at: (risers[i].to + riser.from) / 2, from: risers[i].to, to: riser.from })));
}

function pacing(slow, length) {
  const count = slow.length - 1, soft = Math.ceil(.4 / fine), sums = [0], effort = [0];
  for (const p of slow) sums.push(sums.at(-1) + p);
  for (let i = 1; i <= count; i++) {
    const a = Math.max(0, i - soft), b = Math.min(count + 1, i + soft);
    effort.push(effort[i - 1] + (sums[b] - sums[a]) / (b - a) * length / count);
  }
  const whole = effort[count];
  function paced(s) {
    const goal = clamp(s) * whole;
    let lo = 0, hi = count;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (effort[mid] < goal) lo = mid;
      else hi = mid;
    }
    return (lo + (goal - effort[lo]) / (effort[hi] - effort[lo])) / count;
  }
  function filmed(center, metres) {
    const half = metres / 2 / whole;
    const share = s => {
      let on = 0;
      for (let i = -8; i <= 8; i++) if (slow[Math.round(paced(s + half * i / 4) * count)] > 1) on += Math.abs(i) > 4 ? 1 : 3;
      return on;
    };
    let best = center, held = share(center);
    for (let i = 1; i <= 40; i++) for (const side of [-1, 1]) {
      const s = center + side * i * .005, on = share(s);
      if (s > half && s < 1 - half && on > held) [best, held] = [s, on];
    }
    return best;
  }
  const spent = q => effort[Math.round(clamp(q) * count)] / whole;
  return { effort: whole, paced, spent, filmed };
}

function planting(marks, heights, runs, along) {
  const count = marks.length - 1, contacts = [];
  const add = (at, tread = false) => {
    const i = Math.round(at), p = marks[i];
    contacts.push({ at: i, x: p.x, z: p.z, y: heights[i], heading: p.heading, tread });
  };
  const fill = to => {
    const from = contacts.at(-1).at, steps = Math.max(1, Math.round((along[to] - along[from]) / halfStride));
    let i = from;
    for (let n = 1; n < steps; n++) {
      while (along[i] < mix(along[from], along[to], n / steps)) i++;
      add(i);
    }
  };
  add(0);
  for (const { at } of runs.flat()) {
    fill(Math.round(at));
    add(at, true);
  }
  fill(count);
  add(count);
  const weights = contacts.map((_, k) => +contacts.slice(Math.max(0, k - 2), k + 3).some(c => c.tread));
  const phases = [];
  for (let i = 0, k = 0; i <= count; i++) {
    while (k < contacts.length - 2 && i >= contacts[k + 1].at) k++;
    const a = contacts[k], b = contacts[k + 1];
    phases.push(k + (along[i] - along[a.at]) / Math.max(1e-6, along[b.at] - along[a.at]));
  }
  const contact = k => contacts[clamp(k, 0, contacts.length - 1)];
  const height = phase => mix(contact(Math.floor(phase)).y, contact(Math.floor(phase) + 1).y, phase - Math.floor(phase));
  function foot(phase, side) {
    const first = Math.floor((phase - duty - side) / 2) * 2 + side;
    const k = phase - first > 2 - duty ? first + 2 : first;
    const from = contact(k), to = contact(k + 2);
    const t = clamp((phase - k - duty) / (2 - 2 * duty)), rise = to.y - from.y;
    const over = smooth(t), up = smooth(clamp(rise > 0 ? t * 1.7 : t * 1.7 - .7));
    const lateral = side ? -hip : hip;
    const heading = from.heading + Math.atan2(Math.sin(to.heading - from.heading), Math.cos(to.heading - from.heading)) * over;
    const peel = smooth(clamp((phase - k - .25) / (duty - .25))) * (1 - smooth(clamp(t / .6)));
    const land = rise < -.03 ? Math.sin(Math.PI * clamp((t - .3) / .7)) : 0;
    return {
      x: mix(from.x, to.x, over) + lateral * Math.cos(heading), z: mix(from.z, to.z, over) - lateral * Math.sin(heading),
      y: mix(from.y, to.y, up) + (.05 + .16 * Math.max(0, rise)) * Math.sin(Math.PI * t),
      heading, pitch: .5 * peel + .3 * land, planted: !t,
    };
  }
  function at(u) {
    const d = clamp(u) * count, i = Math.min(count - 1, Math.floor(d)), phase = mix(phases[i], phases[i + 1], d - i);
    const k = Math.min(contacts.length - 2, Math.floor(phase));
    const grade = clamp((contact(k + 2).y - contact(k - 1).y) / .5, -1, 1);
    const lead = contact(k + 1).y < contact(k).y ? .3 : 0;
    return { phase, weight: mix(weights[k], weights[k + 1], smooth(phase - k)), y: height(phase + lead), grade, feet: [foot(phase, 0), foot(phase, 1)] };
  }
  return { contacts, at };
}

export function footfalls(place, ground, length) {
  const count = Math.ceil(length / fine), marks = Array.from({ length: count + 1 }, (_, i) => place(i / count));
  if (marks.some(p => p.climb)) return pacing(marks.map(p => 1 + (rungs - 1) * (p.climb?.weight ?? 0)), length);
  const reach = Math.ceil(near / fine), look = Math.ceil(.4 / fine), wanted = new Uint8Array(count + 1);
  for (let i = look; i <= count; i++) {
    const a = marks[i - look], b = marks[i];
    if (Math.abs(b.y - a.y) > steep * Math.hypot(b.x - a.x, b.z - a.z))
      wanted.fill(1, Math.max(0, i - look - reach), Math.min(count + 1, i + reach));
  }
  if (!wanted.includes(1)) return null;
  const heights = marks.map((p, i) => wanted[i] ? ground(p) ?? p.y : p.y);
  const runs = stairRuns(heights);
  if (!runs.length) return null;
  const along = [0], slow = marks.map(() => 1);
  for (let i = 1; i <= count; i++) along.push(along[i - 1] + Math.hypot(marks[i].x - marks[i - 1].x, marks[i].z - marks[i - 1].z));
  for (const run of runs) {
    const { from } = run[0], { to } = run.at(-1);
    slow.fill(clamp(halfStride * run.length / (cadence * (along[to] - along[from])), 1.05, slowest), from, to + 1);
  }
  return { ...pacing(slow, length), ...planting(marks, heights, runs, along) };
}
