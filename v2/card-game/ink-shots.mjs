import { projectFoot } from "./shore-route.mjs";

const shots = {
  "greek-sanctuary": {
    arrival: [2.7, 1.6, 7.45, -.5, .9, -.1],
    speakers: { "greek-tiresias": [.11, -1.26, 2.65, 0, .8, .25] },
  },
};

const place = (head, [dx, dy, dz, yaw, zoom, shift]) =>
  [head.x + dx, head.y + dy, head.z + dz, yaw, zoom, shift];

function fits(camera, points, w, h, floor, whole = true) {
  return points.every(({ head, foot }) => {
    const top = projectFoot(head, camera, w, h, floor);
    const bottom = whole ? projectFoot(foot, camera, w, h, floor).top : top.top + .3 * top.pixels;
    return top.depth > .5 && top.left > .04 * w && top.left < .96 * w &&
      top.top > .04 * h && bottom < floor * h;
  });
}

export function inkShot({ id, line, traveler, cast }, figures, w, h, floor) {
  const scene = shots[id];
  if (!scene) return null;
  const speaking = line?.subject;
  if (speaking) {
    const offset = scene.speakers?.[speaking];
    const speaker = offset && figures(speaking);
    if (!speaker) return null;
    const camera = place(speaker.head, offset);
    return fits(camera, [speaker], w, h, floor, false) ? { key: `ink:${id}:${speaking}`, camera } : null;
  }
  const guide = scene.arrival && figures(traveler);
  if (!guide) return null;
  const camera = place(guide.head, scene.arrival);
  const everyone = cast.map(figures).filter(Boolean);
  return fits(camera, everyone, w, h, floor) ? { key: `ink:${id}:arrival`, camera } : null;
}
