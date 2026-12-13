"""Give each built-in Void resident a stable shore recipe and a rigged model."""

import argparse
import hashlib
import json
import tempfile
from pathlib import Path

from build import GAME, HERE, POND, compile_model
from greek_pack import build_pack
from residents import resident


def compile_cast(directory, export):
    packs = json.loads((GAME / "packs.json").read_text())["packs"]
    avatars = next(p for p in packs if p["id"] == "elysium")["avatars"]
    recipes = json.loads((HERE / "recipes.json").read_text())
    actors, models, owners = {}, {}, {}
    for actor in sorted(avatars):
        digest = hashlib.sha256(("void-1/" + actor).encode()).digest()
        seed = int.from_bytes(digest[:4], "big") % 10000
        if seed in owners:
            raise ValueError(f"{actor} shares guest {seed} with {owners[seed]}")
        owners[seed] = actor
        guest = f"guest-{seed}"
        recipe = resident(recipes, "shore", guest, version=3)
        models[actor] = export / (actor + ".glb")
        compile_model(POND / "vale.glb", models[actor], guest, recipe)
        actors[actor] = {"model": actor, "seed": seed}
    build_pack(directory, models, actors)
    print(f"{len(actors)} Void residents")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=GAME / "assets/void-stage")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        compile_cast(args.output, Path(temp))
