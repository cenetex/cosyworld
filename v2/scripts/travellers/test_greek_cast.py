"""Checks for the authored cast and the common traveller head contract."""

import json
import unittest
from hashlib import sha256

import numpy as np
from build import GAME, POND
from geometry import Trim, local
from glb import Pattern
from greek_cast import IDENTITIES, greek_cast
from portrait import accessories, hair, sculpt

PACKS = json.loads((GAME / "packs.json").read_text())["packs"]
AVATARS = next(pack["avatars"] for pack in PACKS if pack["id"] == "greek-drama")
CAST = greek_cast(AVATARS)


class GreekDrama(unittest.TestCase):
    def test_stable_roles(self):
        self.assertEqual(len(CAST), 110)
        self.assertEqual(CAST, greek_cast(dict(reversed(AVATARS.items()))))
        self.assertEqual(
            len({json.dumps(r, sort_keys=True) for r in CAST.values()}), 106
        )
        for role, original in IDENTITIES.items():
            self.assertEqual(AVATARS[role]["name"], AVATARS[original]["name"])
            self.assertEqual(CAST[role], CAST[original])
            self.assertIsNot(CAST[role]["details"], CAST[original]["details"])
        self.assertNotEqual(CAST["greek-eteocles"], CAST["greek-creon"])

    def test_heads(self):
        for key, recipe in CAST.items():
            with self.subTest(actor=key):
                self.assertTrue(recipe["greek"])
                self.assertIn(
                    recipe["cut"], {"chiton", "himation", "peplos", "chlamys"}
                )
                self.assertTrue(0.9 <= recipe["build"] <= 1.15)
                for item in (
                    "cloth",
                    "lining",
                    "shirt",
                    "trousers",
                    "trim",
                    "skin",
                    "eyes",
                    "hairColor",
                ):
                    self.assertRegex(recipe[item], "^[a-f0-9]{6}$")
                body = Pattern(POND / "vale.glb").panel(0)
                trim = Trim()
                seed = sha256(recipe["hair"].encode()).digest()
                sculpt(body, recipe)
                hair(
                    body,
                    trim,
                    recipe,
                    np.random.default_rng(int.from_bytes(seed[:8], "big")),
                )
                if recipe["hair"] == "tonsure":
                    self.assertTrue(body.keep[body.section("complexion")].all())
                    self.assertFalse(body.keep[body.section("hair")].any())
                    locks = local(np.vstack([part[0] for part in trim.parts]))
                    self.assertLess(locks[:, 1].max(), 9.8 * recipe["face"][1])
                    self.assertLess(locks[:, 0].min(), -8 * recipe["face"][0])
                    self.assertGreater(locks[:, 0].max(), 8 * recipe["face"][0])
                accessories(trim, recipe)
                self.assertTrue(np.isfinite(body.p).all())
                first, end = body.sections["hair"]
                retained = body.faces[
                    (body.faces[:, 0] >= first) & (body.faces[:, 0] < end)
                ]
                count = body.keep[retained].all(1).sum() + sum(
                    len(p[3]) for p in trim.parts
                )
                self.assertLess(count, 8000)
                for points, normal, colors, faces, bone in trim.parts:
                    self.assertIn(bone, {"Head", "Chest"})
                    self.assertTrue(np.isfinite(points).all())
                    self.assertTrue(np.isfinite(colors).all())
                    self.assertGreater(np.linalg.norm(normal, axis=1).min(), 0.99)
                    self.assertLess(faces.max(), len(points))

    def test_cyclops(self):
        body = Pattern(POND / "vale.glb").panel(0)
        sculpt(body, CAST["greek-story-euripides-cyclops-second"])
        eye = local(body.p[body.section("irisR")])
        self.assertLess(abs(eye[:, 0].mean()), 1.0)
        self.assertGreater(eye[:, 2].min(), 8)
        self.assertLess(local(body.p[body.section("irisL")])[:, 2].max(), 4)


if __name__ == "__main__":
    unittest.main()
