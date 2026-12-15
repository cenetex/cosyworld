import argparse
import json
import struct
import zlib
from pathlib import Path

import numpy as np
from build import POND
from fate_pack import blindfold
from geometry import Trim, rgb, unit
from glb import Pattern
from greek_wardrobe import panel

OUTPUT = POND / "cast"


def mouth_wrap(trim):
    t, f = np.meshgrid(np.arange(48) * np.pi / 24, np.linspace(-1, 1, 11))
    front = np.maximum(0, np.cos(t))
    fold = np.cos(8 * f + 1.6 * np.sin(2 * t))
    y = -3.5 - 2.4 * front + (1.45 + 0.6 * front) * f
    width = 9.8 + 0.7 * f + 0.16 * fold
    depth = 10.35 + 0.38 * f + 0.16 * fold + 0.65 * front**12 * f**4
    color = rgb("faebcf") * (0.87 + 0.13 * fold[..., None])
    color[[0, -1]] = rgb("c9ab85")
    panel(trim, np.stack([width * np.sin(t), y, depth * np.cos(t)], -1), color, "Head", True)


def staff(trim):
    profile = [
        (-98.2, 0, 0.94), (-97.8, 0, 1.15), (-93, 0, 1.21), (-64, 0.8, 1.45),
        (-57, 0.4, 1.96), (-54, 0.2, 1.53), (-31, -0.8, 1.4), (-12, 0, 1.52),
        (12, 0, 1.52), (23, 0.4, 1.68), (27, 0, 2.15), (31, -0.6, 1.77),
        (48, -1.7, 1.93), (55, -0.3, 2.26), (61, 1.2, 3), (64, 0.7, 2.4), (65, 0, 1),
    ]
    y, x, r = np.array(profile).T[:, :, None]
    t = np.arange(16) * np.pi / 8
    grain = np.cos(6 * t + y * 0.071) + 0.5 * np.sin(3 * t + y * 0.14)
    grain[[0, -1]] = 0
    r = r * (1 + 0.045 * grain)
    points = np.stack([x + r * np.sin(t), y + 0 * t, r * np.cos(t)], -1)
    colors = rgb("a47247") * (1 + 0.25 * grain[..., None])
    colors[:3], colors[-1] = rgb("50352a"), rgb("d7a974")
    panel(trim, points, colors, "Hand", True)
    for ring, sign in [(points[0], -1), (points[-1], 1)]:
        faces = np.array([[0, i, i + 1] for i in range(1, len(ring) - 1)])
        trim.add(ring, np.tile([0, sign, 0], (len(ring), 1)), faces[:, ::sign], "94623d", "Hand")
    for x, y, z in [(-0.2, -57, 1.35), (1.35, 27, 1), (2.42, 61, 2)]:
        trim.bead([x, y, z], [1.13, 1.82, 0.93], "78442b", "Hand", 10)
        trim.bead([x, y, z + 0.68], [0.62, 1.05, 0.36], "502c23", "Hand")
    trim.cord([[0, -10, 0], [0, 10, 0]], 1.78, "512923", "Hand", 16)
    a = np.linspace(0, 24 * np.pi, 193)
    path = np.column_stack([1.8 * np.sin(a), np.linspace(-9.5, 9.5, len(a)), 1.8 * np.cos(a)])
    trim.cord(path, 0.23, "985332", "Hand", 5)
    for end in (-10, 10):
        trim.loop([0, end, 0], [1.65, 1.65], 0.4, "bd8851", "Hand", axis=1)


def grain(wood):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    y, x = np.indices((32, 32))
    tone = 243 + (8 * np.sin(x * np.pi / 4 + np.cos(y * np.pi / 16)) if wood else 5 * (-1)**(x + y))
    rows = b"".join(b"\0" + row.tobytes() for row in tone.astype("u1"))
    header = chunk(b"IHDR", struct.pack(">IIBBBBB", 32, 32, 8, 0, 0, 0, 0))
    return b"\x89PNG\r\n\x1a\n" + header + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def save(directory, key, trim):
    anchor = trim.parts[0][-1]
    pos, normal, color, faces, _ = zip(*trim.parts)
    offsets = np.cumsum([0] + [len(p) for p in pos[:-1]])
    indices = np.vstack([f + start for f, start in zip(faces, offsets)])
    p, n, c = np.vstack(pos), np.vstack(normal), np.vstack(color)
    if anchor == "Head":
        rig = Pattern(POND / "vale.glb")
        bind = rig.access[rig.doc["skins"][0]["inverseBindMatrices"]]
        matrix = rig.array(bind, "<f", 16)[rig.joints.index(anchor)].reshape(4, 4)
        p, n = p @ matrix[:3, :3] + matrix[3, :3], n @ matrix[:3, :3]
    uv = np.column_stack([p[:, 0] + 0.5 * p[:, 2], p[:, 1]]) * [18, 4 if anchor == "Hand" else 18]
    lamp = (OUTPUT / "lamp.glb").read_bytes()
    doc = json.loads(lamp[20 : 20 + struct.unpack_from("<I", lamp, 12)[0]])
    doc["asset"].update(generator="CosyWorld Traveller", extras={"anchor": anchor, "units": "m"})
    for group in ("scenes", "nodes", "meshes", "materials", "images"):
        doc[group][0]["name"] = key
    doc["materials"][0]["pbrMetallicRoughness"]["roughnessFactor"] = 0.85
    data = bytearray()
    chunks = {doc["images"][0]["bufferView"]: grain(anchor == "Hand")}
    for acc, values in zip(doc["accessors"], [indices.ravel(), p, unit(n), c.clip(0, 1), uv], strict=True):
        values = values.astype("<H" if acc["componentType"] == 5123 else "<f")
        acc["count"] = len(values)
        if "min" in acc:
            acc.update(min=values.min(0).tolist(), max=values.max(0).tolist())
        chunks[acc["bufferView"]] = values.tobytes()
    for i, view in enumerate(doc["bufferViews"]):
        view.update(byteOffset=len(data), byteLength=len(chunks[i]))
        data.extend(chunks[i])
        data.extend(bytes(-len(data) % 4))
    doc["buffers"][0]["byteLength"] = len(data)
    text = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
    text += b" " * (-len(text) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(text) + len(data), len(text), b"JSON")
    (directory / (key + ".glb")).write_bytes(header + text + struct.pack("<I4s", len(data), b"BIN\0") + data)


def build(directory=OUTPUT):
    directory.mkdir(parents=True, exist_ok=True)
    eyes, mouth, cane = Trim(), Trim(), Trim()
    blindfold(eyes, {"face": [1, 1]})
    for values in eyes.parts[0][:3]:
        grid = values.reshape(9, 49, 3)
        grid[:, [0, -1]] = grid[:, [0, -1]].mean(1, keepdims=True)
    mouth_wrap(mouth)
    staff(cane)
    for key, trim in [("blindfold", eyes), ("mouth-wrap", mouth), ("walking-staff", cane)]:
        save(directory, key, trim)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=OUTPUT)
    build(parser.parse_args().output)
