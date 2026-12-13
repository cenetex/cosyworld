"""Export the authored cast and stable v4 shore choices for the ink renderer."""

import argparse
import base64
import json
import sys
from pathlib import Path

from finery import CATALOGUE, VALE, piece, pieces
from residents import resident

HERE = Path(__file__).resolve().parent
GAME = HERE.parents[1] / "card-game"
OUTPUT = GAME / "assets/black-pond/ink-cast.json"


def guests(recipes):
    tables = {}
    indices = []
    for i in range(10000):
        recipe = resident(recipes, "shore", f"guest-{i}", version=4)
        for key in ("jewel", "weave"):
            recipe.setdefault(key, None)
        for axis, value in enumerate(recipe.pop("face")):
            recipe[str(axis)] = value
        if not tables:
            tables = {key: {} for key in recipe}
        assert tables.keys() == recipe.keys()
        row = []
        for name, choices in tables.items():
            value = recipe[name]
            if isinstance(value, list):
                value = tuple(value)
            index = choices.setdefault(value, len(choices))
            row.append(index)
        indices.append(row)
    fields = [
        [name, list(table), 1 if len(table) <= 256 else 2]
        for name, table in tables.items()
    ]
    records = bytearray()
    for row in indices:
        for value, (_, _, width) in zip(row, fields, strict=True):
            records.extend(value.to_bytes(width, "little"))
    return {
        "fields": fields,
        "data": base64.b64encode(records).decode("ascii"),
    }


def collect(greek_root):
    recipes = json.loads((HERE / "recipes.json").read_text())
    avatars = json.loads((GAME / "shared-cast.json").read_text())["avatars"]
    pond = [
        dict(id=a["id"], name=a["name"], title=a["title"], **recipes.get(a["id"], {}))
        for a in avatars
    ]
    sys.path.insert(0, str(greek_root / "v2/scripts/travellers"))
    from greek_cast import greek_cast

    manifest = greek_root / "v2/card-game/assets/greek-stage/cast.json"
    roles = json.loads(manifest.read_text())["actors"]
    models = {}
    greek = []
    for key, appearance in greek_cast(roles).items():
        role = roles[key]
        model = role["model"]
        assert models.setdefault(model, appearance) == appearance
        greek.append(
            {"id": key, "model": model, "name": role["name"], "title": role["title"]}
        )
    catalogue = {
        slot: {key: piece(slot, key) for key in options}
        for slot, options in CATALOGUE.items()
    }
    return {
        "pond": pond,
        "greek": greek,
        "models": models,
        "residents": guests(recipes),
        "catalogue": catalogue,
        "vale": pieces(VALE),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--greek-root", type=Path, default=HERE.parents[2])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    source = collect(args.greek_root)
    if args.check:
        if json.loads(OUTPUT.read_text()) != json.loads(json.dumps(source)):
            raise SystemExit("Ink recipes differ from the source cast")
    else:
        OUTPUT.write_text(
            json.dumps(source, ensure_ascii=False, separators=(",", ":")) + "\n"
        )
    print(
        f"{len(source['pond'])} travellers, {len(source['greek'])} roles, "
        f"{len(source['models'])} Greek appearances, 10000 residents"
    )
