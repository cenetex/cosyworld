"""Run after building: python3 v2/scripts/travellers/check_apron.py [path/to/nell.glb].

Check the fitted skirt against the trousers at 24 Hz in every clip. This covers
strict surface crossings, excluding the overlapping waistband and edge contacts.
"""

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from geometry import Trim
from glb import Pattern
from wardrobe import tailor

GAME = Path(__file__).resolve().parents[2] / "card-game"
POND = GAME / "assets/black-pond"

# Sample the gallery's animation and corrections. Only GPU calls are stubbed.
SAMPLE = """
import { readFileSync } from "node:fs";
import { valeModel } from "./black-pond/vale.mjs";
import { secondaryMotion } from "./black-pond/secondary.mjs";
const raw = readFileSync(process.argv[1]);
const doc = JSON.parse(raw.toString("utf8", 20, 20 + raw.readUInt32LE(12)));
const stub = new Proxy({}, { get: () => () => ({}) });
const actor = valeModel(stub, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const move = secondaryMotion(doc, actor.skin);
const frames = {};
for (const [name, clip] of actor.clips) {
  frames[name] = [];
  for (let i = 0; i < Math.round(clip.duration * 24); i++) {
    actor.pose(i / 24, name);
    move(1 / 24, true, i === 0);
    const pose = Array.from(actor.skin);
    frames[name].push(pose);
    actor.pose(i / 24, name);
    move(0, true, false);
    if (actor.skin.some((n, k) => n !== pose[k])) {
      throw new Error("Paused pose changed at " + name + " frame " + i);
    }
  }
}
console.log(JSON.stringify(frames));
"""


def crosses(a, b):
    """Möller–Trumbore tests of the three edges of b against triangle a."""

    def dot(u, v):
        return np.einsum("ij,ij->i", u, v)

    edge, other = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]
    for i in range(3):
        start = b[:, i]
        direction = b[:, (i + 1) % 3] - start
        h = np.cross(direction, other)
        det = dot(edge, h)
        inv = np.divide(1, det, out=np.zeros_like(det), where=abs(det) > 1e-12)
        offset = start - a[:, 0]
        u = dot(offset, h) * inv
        q = np.cross(offset, edge)
        v = dot(direction, q) * inv
        t = dot(other, q) * inv
        if np.any((u > 0) & (v > 0) & (u + v < 1) & (t > 0) & (t < 1)):
            return True
    return False


def intersect(a, b):
    # Cull disjoint triangle boxes along the X axis, then Y and Z.
    lo, hi = a.min(1), a.max(1)
    bottom, top = b.min(1), b.max(1)
    i, j = np.where((lo[:, 0, None] < top[:, 0]) & (hi[:, 0, None] > bottom[:, 0]))
    keep = ((lo[i, 1:] < top[j, 1:]) & (hi[i, 1:] > bottom[j, 1:])).all(1)
    a, b = a[i[keep]], b[j[keep]]
    return crosses(a, b) or crosses(b, a)


def check(path):
    model = Pattern(path)
    primitive = model.mesh["primitives"][0]
    attrs = primitive["attributes"]
    positions = model.array(model.access[attrs["POSITION"]])
    joints = model.array(model.access[attrs["JOINTS_0"]], "B", 4)
    weights = model.array(model.access[attrs["WEIGHTS_0"]], "f", 4)
    faces = model.array(model.access[primitive["indices"]], "<H", 3)

    def section(rest, count):
        # Match rest positions so unrelated changes to hair/trim cannot shift indices.
        first = np.flatnonzero(np.isclose(positions, rest[0]).all(1))
        start = next(
            i for i in first if np.allclose(positions[i : i + len(rest)], rest)
        )
        region = slice(start, start + len(rest))
        local = faces[((faces >= start) & (faces < region.stop)).all(1)] - start
        if len(local) != count:
            raise AssertionError(f"Expected {count} faces, found {len(local)}")

        def sample(matrices):
            skin = (matrices[joints[region]] * weights[region, :, None, None]).sum(1)
            p = np.einsum("nij,nj->ni", skin[:, :3, :3], positions[region])
            return (p + skin[:, :3, 3])[local]

        return sample

    source = Pattern(POND / "vale.glb")
    body, trim = source.panel(0), Trim()
    tags = tailor(body, source.panel(1), trim, model.mesh["extras"]["appearance"])
    skirt = trim.parts[tags["apron"][0]][0]
    apron = section(skirt[skirt[:, 1] <= 1.0], 320)
    trousers = section(body.p[body.section("trousers")], 1980)
    frames = json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", SAMPLE, path.resolve()], cwd=GAME
        )
    )
    if len(frames) < 10 or not all(frames.values()):
        raise AssertionError("Missing standing clips or poses")
    failures = {}
    for name, poses in frames.items():
        for i, pose in enumerate(poses):
            matrices = np.array(pose, dtype=float).reshape(-1, 4, 4).transpose(0, 2, 1)
            if not np.isfinite(matrices).all() or intersect(
                trousers(matrices), apron(matrices)
            ):
                failures.setdefault(name, []).append(i)
    if failures:
        raise AssertionError(
            f"Invalid poses or skirt/trouser crossings at 24 Hz: {failures}"
        )
    print(f"Clear over {sum(map(len, frames.values()))} poses in {len(frames)} clips")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, nargs="?", default=POND / "nell.glb")
    check(parser.parse_args().model)
