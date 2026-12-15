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


def build_pack(directory, models, actors):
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
    entries = {}
    for key, source in sorted(models.items()):
        raw = source.read_bytes()
        sizes[key] = write_data(directory / (key + ".bin"), encode(raw, common))
        entries[key] = [len(raw), hashlib.sha256(raw).hexdigest()]
    manifest = {"actors": actors, "models": entries, "sizes": sizes}
    (directory / "cast.json").write_text(
        json.dumps(manifest, separators=(",", ":"), ensure_ascii=False) + "\n"
    )


def compile_cast(directory, export):
    from greek_cast import greek_cast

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
    build_pack(directory, models, actors)
    print(f"{len(actors)} roles, {len(models)} distinct models")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--export", type=Path, help="Also keep standalone GLBs")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        compile_cast(args.output, args.export or Path(temp))
