"""Rarity is a property of removable wardrobe pieces across all three rosters."""

import json
import unittest
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory

from build import GAME, HERE, POND, compile_model
from finery import CATALOGUE, TRAITS, VALE, pieces
from glb import Pattern
from greek_cast import greek_cast
from rarity import WEIGHTS, choose
from regalia import compatible
from residents import resident

RECIPES = json.loads((HERE / "recipes.json").read_text())


class Wardrobe(unittest.TestCase):
    def test_weight_per_tier(self):
        original = {"a": "rare", "b": "common"}
        expanded = {"c": "rare", **original}
        for i in range(400):
            actor = str(i)
            first = choose("shore", actor, "jewel", original)
            other = choose("shore", actor, "jewel", expanded)
            self.assertEqual(original[first], expanded[other])
            self.assertEqual(
                other, choose("shore", actor, "jewel", dict(reversed(expanded.items())))
            )
        for options in [{}, {"a": "unknown"}]:
            with self.assertRaises(ValueError):
                choose("shore", "visitor", "jewel", options)

    def test_population(self):
        hues, styles, coats, gems = Counter(), set(), set(), set()
        unique = set()
        versions = {3: set(), 4: set()}
        slots = (
            "cut",
            "hair",
            "hairVariant",
            "locks",
            "weave",
            "jewel",
            "cloth",
            "lining",
            "shirt",
            "trousers",
        )
        for i in range(10000):
            actor = f"guest-{i}"
            row = resident(RECIPES, "shore", actor, 4)
            before = resident(RECIPES, "shore", actor, 3)
            for entry in (before, row):
                key = tuple(entry.get(k) for k in slots) + tuple(entry["details"])
                versions[entry["version"]].add(key)
            if i < 32:
                for k in (
                    "skin",
                    "eyes",
                    "face",
                    "lid",
                    "headFamily",
                    "eyeSpacing",
                    "noseShape",
                ):
                    self.assertEqual(row[k], before[k])
                self.assertEqual(
                    row, resident(dict(reversed(RECIPES.items())), "shore", actor, 4)
                )
            hues[CATALOGUE["palette"][row["palette"]]] += 1
            styles.add(row["hair"])
            coats.add(row["cut"])
            if row.get("jewel"):
                gems.add(row["jewel"])
                self.assertTrue(compatible(row, row["jewel"]))
            self.assertFalse(row["cut"] == "uniform" and row["hair"] == "ringlets")
            unique.add(json.dumps(row, sort_keys=True))
        self.assertEqual(len(unique), 10000)
        self.assertEqual(len(versions[3]), 5982)
        self.assertEqual(len(versions[4]), 8126)
        self.assertEqual(styles, {r["hair"] for r in RECIPES.values()})
        self.assertEqual(coats, {r["cut"] for r in RECIPES.values()} - {"seated"})
        self.assertEqual(gems, set(CATALOGUE["jewel"]))
        for tier, fraction in WEIGHTS.items():
            self.assertAlmostEqual(hues[tier] / 10000, fraction / 100, delta=0.012)
        self.assertEqual(hues["legendary"], 87)

    def test_named_pieces(self):
        packs = json.loads((GAME / "packs.json").read_text())["packs"]
        avatars = next(p["avatars"] for p in packs if p["id"] == "greek-drama")
        for recipe in [VALE, *RECIPES.values(), *greek_cast(avatars).values()]:
            self.assertTrue(compatible(recipe, recipe.get("jewel")))
            items = pieces(recipe)
            self.assertTrue(all(p["rarity"] in WEIGHTS for p in items))
            self.assertTrue({"hair", "cut", "palette"} <= {p["slot"] for p in items})
            self.assertFalse({p["id"] for p in items} & TRAITS)
        for name, recipe in {"vale": VALE, **RECIPES}.items():
            mesh = Pattern(POND / (name + ".glb")).mesh
            self.assertEqual(mesh["extras"]["pieces"], pieces(recipe))

    def test_v4_mesh_and_metadata(self):
        with TemporaryDirectory() as tmp:
            for i in (0, 12, 655, 692, 822, 7094):
                actor = f"guest-{i}"
                row = resident(RECIPES, "shore", actor, 4)
                model = Path(tmp) / f"{actor}.glb"
                compile_model(POND / "vale.glb", model, actor, row)
                doc = Pattern(model)
                self.assertEqual(doc.mesh["extras"]["pieces"], pieces(row))
                self.assertEqual(doc.mesh["extras"]["appearance"], row)
                self.assertEqual(doc.doc["asset"]["generator"], "CosyWorld Traveller 4")
