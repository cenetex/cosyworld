"""Build the Greek Drama cast, sharing identical mesh and motion blocks."""

import argparse
import collections
import hashlib
import itertools
import json
import struct
import tempfile
import zlib
from pathlib import Path

import numpy as np
from build import GAME, POND, compile_model

OUTPUT = GAME / "assets/greek-stage"


def prepare(raw):
    """Store triangle indices as exact 16-bit steps, reversible in the loader."""
    size = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20 : 20 + size])
    indices = doc["meshes"][0]["primitives"][0]["indices"]
    info = doc["accessors"][indices]
    view = doc["bufferViews"][info["bufferView"]]
    if info["componentType"] != 5123 or view["byteOffset"] or info.get("byteOffset"):
        raise ValueError("First GLB view must be the body index buffer")
    data = bytearray(raw)
    count = info["count"]
    values = np.frombuffer(data, dtype="<u2", offset=28 + size, count=count)
    values[1:] = np.diff(values)
    return bytes(data), count


def chunks(raw):
    """Keep matching GLB attributes aligned even when a garment changes size."""
    size = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20 : 20 + size])
    payload = 28 + size
    yield raw[:payload]
    ends = [payload + v["byteOffset"] for v in doc["bufferViews"]] + [len(raw)]
    if ends[0] != payload:
        raise ValueError("Unaligned traveller payload")
    for start, end in itertools.pairwise(ends):
        for offset in range(start, end, 4096):
            yield raw[offset : min(offset + 4096, end)]


def write_data(path, data):
    """Transpose the four bytes of aligned words to compress like values together."""
    path.write_bytes(zlib.compress(b"".join(data[i::4] for i in range(4)), 6))
    return len(data)


def encode(raw, common):
    raw, count = prepare(raw)
    table = bytearray()
    local = bytearray()
    for block in chunks(raw):
        shared = common.get(block)
        if shared is None:
            local.extend(block)
        table.extend(struct.pack("<II", shared or 0, len(block)))
    return struct.pack("<II", len(table), count) + table + local


def build_pack(directory, models, actors, variants=None):
    frequencies = collections.Counter()
    for source in models.values():
        data, _ = prepare(source.read_bytes())
        frequencies.update(set(chunks(data)))
    bank = bytearray(b"CW02")
    common = {}
    for block, uses in sorted(frequencies.items()):
        if uses >= 4 and len(block) >= 32:
            common[block] = len(bank)
            bank.extend(block)
    directory.mkdir(parents=True, exist_ok=True)
    sizes = {"shared": write_data(directory / "shared.bin", bank)}
    variants = variants or {}
    if models.keys() & variants.keys():
        raise ValueError("A variant cannot replace a cast model")
    manifest = {"actors": actors, "models": {}, "sizes": sizes}
    if variants:
        manifest["variants"] = {}
    for key, source in sorted((models | variants).items()):
        raw = source.read_bytes()
        sizes[key] = write_data(directory / (key + ".bin"), encode(raw, common))
        entries = manifest["variants" if key in variants else "models"]
        entries[key] = [len(raw), hashlib.sha256(raw).hexdigest()]
    (directory / "cast.json").write_text(
        json.dumps(manifest, separators=(",", ":"), ensure_ascii=False) + "\n"
    )


def dishevel(body, metal, trim, recipe, tags):
    from geometry import unit

    for edge in ("cape", "drape"):
        points, normals, _, faces, _ = trim.parts[tags["borders"][edge]]
        grid = points.reshape(-1, faces[0, 2], 3)
        u = np.linspace(-1, 1, grid.shape[1])
        fall = np.linspace(1, 0, len(grid))[:, None]
        if edge == "cape":
            grid[:, :, 1] += fall * (0.13 * u + 0.025 * np.sin(14 * u))
            grid[:, :, 0] -= 0.09 * fall**2
        else:
            grid[:, :, 1] -= (0.04 + 0.048 * fall) * (1 - u**2) * (1 - u)
        down, across = np.gradient(grid, axis=(0, 1))
        normals[:] = unit(np.cross(across, down)).reshape(-1, 3)


def compile_cast(directory, export):
    from greek_cast import VARIANTS, greek_cast, variant_recipe

    packs = json.loads((GAME / "packs.json").read_text())["packs"]
    pack = next(p for p in packs if p["id"] == "greek-drama")
    avatars = pack["avatars"]
    recipes = greek_cast(avatars)
    if set(recipes) != set(avatars):
        raise ValueError("Greek cast must match every pack identity")
    export.mkdir(parents=True, exist_ok=True)
    models, actors, identities = {}, {}, {}
    for actor_id, actor in avatars.items():
        recipe = recipes[actor_id]
        name = actor["name"]
        key = identities.setdefault(
            json.dumps([name, recipe], sort_keys=True), actor_id
        )
        if key not in models:
            file = export / (key + ".glb")
            compile_model(POND / "vale.glb", file, name, recipe, stage_sculpt=True)
            models[key] = file
        actors[actor_id] = {
            "name": name,
            "title": pack["places"][actor["place"]]["name"],
            "text": actor["seed"],
            "model": key,
        }
    variants = {}
    for key, (base, *_) in VARIANTS.items():
        recipe = variant_recipe(recipes[base], key)
        variants[key] = export / (key + ".glb")
        fit = dishevel if key == "greek-ajax-mad" else None
        compile_model(
            POND / "vale.glb", variants[key], avatars[base]["name"], recipe,
            embellish=fit, stage_sculpt=True,
        )
    build_pack(directory, models, actors, variants)
    print(f"{len(actors)} roles, {len(models)} distinct models")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--export", type=Path, help="Also keep standalone GLBs")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        compile_cast(args.output, args.export or Path(temp))
