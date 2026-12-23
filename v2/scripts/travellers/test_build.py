import json
import tempfile
import unittest
from pathlib import Path

from build import GAME, HERE, POND, compile_model, master
from geometry import local
from glb import Pattern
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

    def test_drawn_head_is_baked_once_and_blinks_shut(self):
        with tempfile.TemporaryDirectory() as folder:
            first, second = Path(folder, "first.glb"), Path(folder, "second.glb")
            master(POND / "vale.glb", first)
            master(first, second)
            self.assertEqual(first.read_bytes(), second.read_bytes())
            pattern = Pattern(first)
            body = pattern.panel(0)
            names = pattern.mesh["extras"]["targetNames"]
            for name, upper, lower in (("R", 3163, 3212), ("L", 3766, 3815)):
                target = body.part["targets"][names.index("Blink." + name)]
                entry = pattern.access[target["POSITION"]]["sparse"]
                shut = body.p.copy()
                ids = pattern.array(entry["indices"], "<H", 1).ravel()
                shut[ids] += pattern.array(entry["values"])
                lash = local(shut[upper : upper + 49])
                rim = local(shut[lower : lower + 19])
                # No loose lash stands up beside the closed lid.
                offset = upper - 3163
                spikes = local(shut[3269 + offset : 3303 + offset])
                self.assertLess(spikes[:, 1].max(), np.median(lash[:, 1]) + 0.1)
                self.assertLess(spikes[:, 2].max(), lash[:, 2].min())
                for x, y, _ in rim:
                    near = abs(lash[:, 0] - x) < 0.4
                    self.assertLess(lash[near, 1].min(), y + 0.12)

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
