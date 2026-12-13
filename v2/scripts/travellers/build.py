import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from geometry import Trim
from glb import Pattern
from portrait import accessories, hair, sculpt
from wardrobe import tailor

HERE = Path(__file__).resolve().parent
GAME = HERE.parents[1] / "card-game"
POND = GAME / "assets/black-pond"


def compile_model(source, file, name, recipe):
    pattern = Pattern(source)
    body, metal = pattern.panel(0), pattern.panel(1)
    trim = Trim()
    seed = hashlib.sha256(recipe["hair"].encode()).digest()
    sculpt(body, recipe)
    hair(body, trim, recipe, np.random.default_rng(int.from_bytes(seed[:8], "big")))
    accessories(trim, recipe)
    tailor(body, metal, trim, recipe)
    count = body.build(trim.parts) + metal.build()
    count += (
        pattern.access[pattern.doc["meshes"][1]["primitives"][0]["indices"]]["count"]
        // 3
    )
    if count >= 40000:
        raise ValueError(f"{name} exceeds the pond triangle budget")
    pattern.save(file, name, recipe)
    print(f"{name}: {count:,} triangles, {file.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=POND / "vale.glb")
    parser.add_argument("--output", type=Path, default=POND)
    parser.add_argument("--cast", type=Path, default=GAME / "shared-cast.json")
    parser.add_argument("--recipes", type=Path, default=HERE / "recipes.json")
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    names = {
        item["id"]: item["name"]
        for item in json.loads(args.cast.read_text())["avatars"]
    }
    recipes = json.loads(args.recipes.read_text())
    if set(recipes) != set(names) - {"vale"}:
        parser.error("Provide exactly one recipe per visiting traveller")
    for actor, recipe in recipes.items():
        compile_model(args.source, args.output / (actor + ".glb"), names[actor], recipe)
