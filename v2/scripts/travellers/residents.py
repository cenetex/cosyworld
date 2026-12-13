"""Preview stable, unnamed background residents without changing any game save."""

import argparse
import json
import re
from hashlib import sha256
from pathlib import Path

from build import HERE, POND, compile_model

# A version pins the ordered slot choices. These are compatible standing sets.
OUTFITS = ("tails", "uniform", "vest", "short", "overalls")
STYLES = ("crop", "tousled", "queue", "coils")
HEADWEAR = ("studs", "hoops", "spectacles", "rosette", "beard", "straw")
DYES = ("cloth", "lining", "shirt", "trousers")


def resident(recipes, pack, actor):
    def pick(slot, items):
        key = json.dumps(["traveller-1", pack, actor, slot], separators=(",", ":"))
        index = int.from_bytes(sha256(key.encode()).digest()[:8], "big")
        return items[index % len(items)]

    outfits = {r["cut"]: r for r in recipes.values()}
    styles = {r["hair"]: r for r in recipes.values()}
    choices = [recipes[k] for k in sorted(recipes)]
    outfit = outfits[pick("coat", OUTFITS)]
    portrait = styles[pick("hair", STYLES)]
    palette = pick("dye", choices)
    recipe = {**outfit, **{key: palette[key] for key in DYES}}
    for key in ["hair", "face", "lid"]:
        recipe[key] = portrait[key]
    for key in ["skin", "eyes", "hairColor"]:
        recipe[key] = pick(key, choices)[key]
    recipe["face"] = [
        round(v + pick(f"face-{i}", range(-20, 21)) * 0.001, 3)
        for i, v in enumerate(recipe["face"])
    ]
    recipe["details"] = [d for d in outfit["details"] if d not in HEADWEAR]
    recipe["details"] += [
        d for d in portrait["details"] if d in HEADWEAR and d != "beard"
    ]
    return recipe


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack")
    parser.add_argument("actor")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if (
        not re.fullmatch(r"[a-z0-9_-]+", args.actor)
        or args.output.resolve() == POND.resolve()
    ):
        parser.error("Use a simple actor ID and a separate preview directory")
    recipes = json.loads((HERE / "recipes.json").read_text())
    recipe = resident(recipes, args.pack, args.actor)
    args.output.mkdir(parents=True, exist_ok=True)
    compile_model(
        POND / "vale.glb", args.output / (args.actor + ".glb"), args.actor, recipe
    )
