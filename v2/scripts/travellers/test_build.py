import json
import tempfile
import unittest
from pathlib import Path

from build import GAME, HERE, POND, compile_model, master
from pack import catalogue
from residents import OUTFITS, STYLES, resident

RECIPES = json.loads((HERE / "recipes.json").read_text())


class Casting(unittest.TestCase):
    def test_pinned_cast(self):
        with tempfile.TemporaryDirectory() as folder:
            cast = json.loads((GAME / "shared-cast.json").read_text())["avatars"]
            source = Path(folder, "vale.glb")
            master(POND / "vale.glb", source)
            self.assertEqual(source.read_bytes(), (POND / "vale.glb").read_bytes())
            for actor in cast:
                if actor["id"] == "vale":
                    continue
                file = Path(folder, actor["id"] + ".glb")
                recipe = RECIPES[actor["id"]]
                compile_model(source, file, actor["name"], recipe)
                self.assertEqual(
                    file.read_bytes(), (POND / file.name).read_bytes(), file.name
                )

            self.assertEqual(
                catalogue(Path(folder), [a["id"] for a in cast]),
                (GAME / "black-pond" / "clips.json").read_text(),
            )

    def test_stable_background_cast(self):
        pairs = {}
        reversed_recipes = dict(reversed(RECIPES.items()))
        for i in range(1000):
            actor = f"guest-{i}"
            recipe = resident(RECIPES, "shore", actor)
            self.assertEqual(recipe, resident(reversed_recipes, "shore", actor))
            pairs.setdefault((recipe["cut"], recipe["hair"]), recipe)
        self.assertEqual(len(pairs), len(OUTFITS) * len(STYLES))
        with tempfile.TemporaryDirectory() as folder:
            for (coat, hair), recipe in pairs.items():
                name = coat + "-" + hair
                compile_model(
                    POND / "vale.glb", Path(folder, name + ".glb"), name, recipe
                )


if __name__ == "__main__":
    unittest.main()
