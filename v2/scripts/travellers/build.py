import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from cloth import crisp, drape_master
from drawn import redraw
from finery import VALE, pieces
from garments import bind_loose
from geometry import Trim
from glb import Pattern
from hair_flow import hair_loose
from limbs import remake
from lock_finish import finish
from locomotion import clear_hip, prepare
from portrait import accessories, hair, refit, sculpt
from regalia import adorn
from sides import dress_sides
from surfaces import materials
from wardrobe import tailor
from weaves import decorate

HERE = Path(__file__).resolve().parent
GAME = HERE.parents[1] / "card-game"
POND = GAME / "assets/black-pond"


def compile_model(source, file, name, recipe, *, embellish=None, stage_sculpt=False):
    appearance = recipe
    if stage_sculpt:
        recipe = dict(recipe, stageSculpt=True)
    pattern = Pattern(source)
    body, metal = pattern.panel(0), pattern.panel(1)
    trim = Trim()
    seed = hashlib.sha256(recipe["hair"].encode()).digest()
    sculpt(body, recipe)
    hair(body, trim, recipe, np.random.default_rng(int.from_bytes(seed[:8], "big")))
    finish(trim, recipe)
    hair_count = len(trim.parts)
    accessories(trim, recipe)
    adorn(trim, recipe)
    tags = tailor(body, metal, trim, recipe)
    decorate(body, trim, recipe, tags)
    dress_sides(body, metal, trim, recipe, tags)
    # Fit cast-specific pieces before binding, packing and checking the mesh budget.
    if embellish is not None:
        embellish(body, metal, trim, recipe, tags)
    tags["fabric"].update(trim.cloth)
    tags["metal"], tags["plate"] = trim.metal, trim.plate
    held = trim.hair.union(trim.metal, trim.plate, (i for i, _ in tags["loose"]), tags.get("strand", ()), tags["fabric"] if recipe.get("greek") else ())
    for i in set(range(hair_count, len(trim.parts))) - held:
        trim.parts[i] = crisp(trim.parts[i])
    count = body.build(trim.parts) + metal.build()
    count += (
        pattern.access[pattern.doc["meshes"][1]["primitives"][0]["indices"]]["count"]
        // 3
    )
    if count >= 40000:
        raise ValueError(f"{name} exceeds the pond triangle budget: {count}")
    materials(pattern, body, trim.parts, hair_count, recipe, tags)
    bind_loose(
        pattern, trim.parts, hair_loose(trim.parts, hair_count, recipe), recipe, tags
    )
    prepare(pattern, trim.parts, recipe, tags)
    if recipe.get("neck"):
        head = pattern.doc["skins"][0]["joints"][pattern.joints.index("Head")]
        pattern.doc["nodes"][head]["translation"][1] += 0.01 * recipe["neck"]
    if len(pattern.doc["skins"][0]["joints"]) > 48:
        raise ValueError("Traveller exceeds the WebGL skin palette")
    pattern.save(file, name, appearance)
    print(f"{name}: {count:,} triangles, {file.stat().st_size:,} bytes")


def master(source, file):
    pattern = Pattern(source)
    body, trim = pattern.panel(0), Trim()
    redraw(pattern, body, refit)
    finish(trim, dict(VALE, hair="tousled", hairColor="2b2335", face=[1, 1]))
    extras = pattern.mesh["extras"]
    if extras["drawn"] < 2:
        metal = pattern.panel(1)
        drape_master(body, metal)
        metal.build()
    if extras["drawn"] < 3:
        remake(pattern, body)
        extras["drawn"] = 3
    extras["baseVertices"] = int(body.keep.sum())
    extras["pieces"] = pieces(VALE)
    hair_count = len(trim.parts)
    body.build(trim.parts)
    materials(pattern, body, trim.parts, hair_count, None, {})
    prepare(pattern, trim.parts, None, {})
    clear_hip(pattern)
    pattern.save(file, "Vale", None)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=POND / "vale.glb")
    parser.add_argument("--output", type=Path, default=POND)
    parser.add_argument("--cast", type=Path, default=GAME / "shared-cast.json")
    parser.add_argument("--recipes", type=Path, default=HERE / "recipes.json")
    parser.add_argument("--stage-sculpt", action="store_true")
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    names = {
        item["id"]: item["name"]
        for item in json.loads(args.cast.read_text())["avatars"]
    }
    recipes = json.loads(args.recipes.read_text())
    if set(recipes) != set(names) - {"vale"}:
        parser.error("Provide exactly one recipe per visiting traveller")
    master(args.source, args.output / "vale.glb")
    for actor, recipe in recipes.items():
        compile_model(
            args.output / "vale.glb",
            args.output / (actor + ".glb"),
            names[actor],
            recipe,
            stage_sculpt=args.stage_sculpt,
        )
