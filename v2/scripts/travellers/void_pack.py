"""Give each built-in Void resident a stable shore recipe and a rigged model."""

import argparse
import hashlib
import json
import tempfile
from pathlib import Path

import numpy as np
from build import GAME, HERE, POND, compile_model
from character import FRAMES
from geometry import rgb
from greek_pack import build_pack
from greek_wardrobe import panel
from residents import resident


def capelets(looks):
    groups = {}
    for actor, look in sorted(looks.items()):
        key = tuple(look[k] for k in ("cut", "palette", "hair", "hairColor"))
        groups.setdefault((*key, "straw" in look["details"]), []).append(actor)
    return {group[0] for group in groups.values() if len(group) > 1}


def capelet(body, metal, trim, recipe, tags):
    angle, drop = np.meshgrid(
        np.linspace(-0.24 * np.pi, -1.54 * np.pi, 37),
        [1, 0.97, 0.94, 0.90, 0.87, 0.84, 0.68, 0.48, 0.28, 0.12, 0],
    )
    front = np.maximum(0, np.sin(angle))
    left = np.maximum(0, -np.cos(angle))
    fold = np.sin(11 * angle + 2 * drop) * drop
    broad = max(0, recipe["build"] - 1)
    span = 11 + (26 + 15 * broad) * np.sqrt(drop)
    x = -6 + (span + 1.8 * fold) * np.cos(angle)
    y = 151 - 6 * front - drop * (28 + 14 * left - 20 * front) + fold
    z = (11 + (10 + 10 * broad) * np.sqrt(drop) + 1.5 * fold) * np.sin(angle)
    if recipe.get("stageSculpt"):
        sweep = drop * np.sin(angle + 0.7)
        ridge = np.cos(4 * angle - sweep)
        y += drop**2 * (2.6 * ridge - 3.3 * left)
        z -= 2.8 * drop**2 * np.maximum(0, -np.sin(angle))
        x -= 2.3 * drop**2 * left
        y += (1 - drop)**4 * (2.5 - 3.4 * front)
    colors = rgb(recipe["cloth"]) * (0.91 + 0.16 * fold[..., None])
    colors[:6] = rgb(recipe["lining"])
    colors[[1, 4]] = rgb("f5c465")
    if recipe.get("stageSculpt"):
        colors[:6] *= 1 + 0.19 * fold[:6, :, None]
    tags["fabric"][len(trim.parts)] = 0.78
    panel(trim, np.stack([x, y, z], axis=-1), colors, "Chest")


def compile_cast(directory, export):
    packs = json.loads((GAME / "packs.json").read_text())["packs"]
    avatars = next(p for p in packs if p["id"] == "elysium")["avatars"]
    recipes = json.loads((HERE / "recipes.json").read_text())
    actors, models, owners, looks = {}, {}, {}, {}
    for actor in sorted(avatars):
        digest = hashlib.sha256(("void-1/" + actor).encode()).digest()
        seed = int.from_bytes(digest[:4], "big") % 10000
        if seed in owners:
            raise ValueError(f"{actor} shares guest {seed} with {owners[seed]}")
        owners[seed] = actor
        guest = f"guest-{seed}"
        looks[actor] = dict(
            resident(recipes, "shore", guest, version=4),
            frame=tuple(FRAMES)[digest[4] % len(FRAMES)],
            mood=("warm", "calm", "wry", "stern", "sad", "smile")[digest[5] % 6],
        )
        models[actor] = export / (actor + ".glb")
        actors[actor] = {"model": actor, "seed": seed}
    accents = capelets(looks)
    for seed, actor in owners.items():
        compile_model(
            POND / "vale.glb",
            models[actor],
            f"guest-{seed}",
            looks[actor],
            stage_sculpt=True,
            embellish=capelet if actor in accents else None,
        )
    build_pack(directory, models, actors)
    print(f"{len(actors)} Void residents")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=GAME / "assets/void-stage")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        compile_cast(args.output, Path(temp))
