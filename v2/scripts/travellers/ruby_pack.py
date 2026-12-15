"""Fit the Ruby High cast to the traveller rig and pack the shared motion."""

import argparse
import json
import tempfile
from pathlib import Path

from build import GAME, HERE, POND, compile_model
from greek_pack import build_pack
from ruby_wardrobe import dress

OUTPUT = GAME / "assets/ruby-stage"


def compile_cast(directory, export):
    packs = json.loads((GAME / "packs.json").read_text())["packs"]
    roster = next(p for p in packs if p["id"] == "ruby-high")["avatars"]
    recipes = json.loads((HERE / "ruby_looks.json").read_text())
    if set(roster) != set(recipes):
        raise ValueError("Ruby High models must cover exactly the school roster")
    export.mkdir(parents=True, exist_ok=True)
    models, actors = {}, {}
    for key, resident in roster.items():
        recipe = dict(recipes[key], version=3, school=key.removeprefix("ruby-high-"))
        name = resident["name"]
        models[key] = export / (key + ".glb")
        compile_model(POND / "vale.glb", models[key], name, recipe, embellish=dress, stage_sculpt=True)
        actors[key] = {
            "model": key,
            "name": name,
            "appearance": {
                k: recipe[k] for k in ("hair", "face", "cut", "details")
            },
        }
    build_pack(directory, models, actors)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--export", type=Path, help="Keep the standalone GLBs here")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        compile_cast(args.output, args.export or Path(temp))
