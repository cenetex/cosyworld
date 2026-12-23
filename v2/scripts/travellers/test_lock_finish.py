"""Validate optional locks on the authored heads and moving assemblies."""

import json
import unittest
from hashlib import sha256

import numpy as np
from build import GAME, HERE, POND
from geometry import Trim, local
from glb import Pattern
from greek_cast import greek_cast
from hair_flow import hair_loose, paint_hair
from lock_finish import finish
from portrait import accessories, hair

RECIPES = json.loads((HERE / "recipes.json").read_text())
PACKS = json.loads((GAME / "packs.json").read_text())["packs"]
CAST = greek_cast(next(p["avatars"] for p in PACKS if p["id"] == "greek-drama"))
FINISHES = ("wisps", "ringlets", "twists")


def centers(part):
    points, _, _, faces, _ = part
    rings = local(points).reshape(-1, faces[0, 2], 3)
    path = rings.mean(1)
    radius = np.linalg.norm(rings - path[:, None], axis=2).max(1)
    samples = np.linspace(0, len(path) - 1, (len(path) - 1) * 10 + 1)
    coords = [np.interp(samples, np.arange(len(path)), x) for x in (*path.T, radius)]
    return np.column_stack(coords[:3]), coords[3]


class LockFinish(unittest.TestCase):
    def test_unchanged(self):
        trim = Trim()
        plain = {k: v for k, v in RECIPES["rue"].items() if k != "locks"}
        for recipe in (None, plain, dict(plain, locks=None)):
            finish(trim, recipe)
        for kind in FINISHES:
            finish(trim, dict(CAST["greek-academy-socrates"], locks=kind))
        self.assertEqual(trim.parts, [])
        with self.assertRaises(ValueError):
            finish(trim, dict(RECIPES["rue"], locks="unknown"))

    def test_vale(self):
        recipe = {"hair": "tousled", "locks": "wisps", "hairColor": "2b2335"}
        a, b = Trim(), Trim()
        finish(a, recipe)
        finish(b, recipe)
        self.assertEqual(sum(len(p[3]) for p in a.parts), 128)
        for left, right in zip(a.parts, b.parts, strict=True):
            np.testing.assert_array_equal(left[0], right[0])
            self.assertGreater(local(left[0])[:, 1].min(), 2.65)

    def test_cast(self):
        for actor, recipe in {**CAST, **RECIPES}.items():
            body = Pattern(POND / "vale.glb").panel(0)
            trim = Trim()
            digest = sha256(recipe["hair"].encode()).digest()
            rng = np.random.default_rng(int.from_bytes(digest[:8], "big"))
            hair(body, trim, recipe, rng)
            for kind in FINISHES:
                with self.subTest(actor=actor, finish=kind):
                    self.check_locks(trim, dict(recipe, locks=kind))

    def check_locks(self, original, recipe):
        def loose(parts):
            return [id(parts[i]) for i, _ in hair_loose(parts, len(parts), recipe)]

        trim = Trim()
        trim.parts = original.parts.copy()
        finish(trim, recipe)
        self.assertEqual(loose(original.parts), loose(trim.parts))
        before = {id(p) for p in original.parts}
        added = [p for p in trim.parts if id(p) not in before]
        if recipe["hair"] == "tonsure":
            self.assertEqual(added, [])
            return
        self.assertGreater(len(added), 0)
        self.assertLessEqual(sum(len(p[3]) for p in added), 780)
        for points, normals, colors, faces, joint in added:
            self.assertEqual(joint, "Head")
            self.assertTrue(np.isfinite(points).all())
            self.assertTrue(np.all((colors >= 0) & (colors <= 1)))
            self.assertLess(faces.max(), len(points))
            np.testing.assert_allclose(np.linalg.norm(normals, axis=1), 1)
            x, y, z = local(points).T
            # Check the animated eye area and the lowest solid hat rim.
            w, h = recipe["face"][:2]
            self.assertFalse(((abs(x) < 5.8 * w) & (y < 2 * h) & (z > 6)).any())
            if {"straw", "helm", "crest", "scarf", "cap", "brim", "wings"} & set(
                recipe["details"]
            ):
                self.assertLess(y.max(), 3.74)

    def test_spectacles(self):
        # Test the actual hinge, arms and rims against the swept locks. Sample
        # between rings too, where the arm crosses the temples.
        recipe = dict(RECIPES["orin"], hair="wave", details=["spectacles"])
        for w, h in ((0.88, 0.86), (1.16, 1.14)):
            recipe["face"] = [w, h]
            frames = Trim()
            accessories(frames, recipe)
            for kind in FINISHES:
                locks = Trim()
                finish(locks, dict(recipe, locks=kind))
                for lock in locks.parts:
                    a, radius = centers(lock)
                    for frame in frames.parts:
                        b, rim = centers(frame)
                        distance = np.linalg.norm(a[:, None] - b, axis=2)
                        self.assertTrue((distance > radius[:, None] + rim).all())

    def test_flow(self):
        examples = (("orin", "twists"), ("nell", "wisps"), ("mara", "ringlets"))
        for actor, kind in examples:
            recipe = dict(RECIPES[actor], locks=kind)
            body = Pattern(POND / "vale.glb").panel(0)
            trim = Trim()
            hair(body, trim, recipe, np.random.default_rng(0))
            before = {id(p) for p in trim.parts}
            finish(trim, recipe)
            ids = np.unique(body.faces[body.keep[body.faces].all(1)])
            flow = np.zeros((len(ids) + sum(len(p[0]) for p in trim.parts), 4))
            paint_hair(flow, body, ids, trim.parts, len(trim.parts), recipe)
            start = len(ids)
            for part in trim.parts:
                end = start + len(part[0])
                if id(part) not in before:
                    guide = flow[start:end]
                    self.assertTrue((guide[:, 3] > 0).all())
                    tangent = guide[:, :3]
                    np.testing.assert_allclose(np.linalg.norm(tangent, axis=1), 1)
                    np.testing.assert_allclose((tangent * part[1]).sum(1), 0, atol=1e-5)
                start = end


if __name__ == "__main__":
    unittest.main()
