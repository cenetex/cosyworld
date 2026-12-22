import { projectFoot } from "./shore-route.mjs";

const shots = {
  "greek-sanctuary": {
    arrival: [1.6, -.7, 3.7, -.5, 1, .12],
    tall: [2.7, 1.6, 7.45, -.5, .9, -.1],
    speakers: { "greek-tiresias": [.11, -1.26, 2.65, 0, .8, .25] },
  },
  "greek-courtyard": { arrival: [.67, -.8, 4.23, .2, 1, .14] },
  "greek-road-thebes": { arrival: [.67, -.8, 4.23, .2, 1, .14] },
  "greek-athens": { arrival: [1.7, -.8, 3.93, -.05, 1, .14] },
  "willows-camp": { arrival: [2.3, -.8, 3.55, -.25, 1, .14] },
  "attic": { arrival: [2.3, -.8, 3.55, -.25, 1, .14] },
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
  const offset = w > 1.2 * h ? scene.arrival : scene.tall;
  const guide = offset && figures(traveler);
  if (!guide) return null;
  const camera = place(guide.head, offset);
  const everyone = cast.map(figures).filter(Boolean);
  return fits(camera, everyone, w, h, floor) ? { key: `ink:${id}:arrival`, camera } : null;
}
