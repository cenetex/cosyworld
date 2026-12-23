"""Checks for the authored cast and the common traveller head contract."""

import json
import unittest
from hashlib import sha256

import numpy as np
from audit_faces import compare, landmarks, portrait
from build import GAME, POND
from geometry import Trim, local
from glb import Pattern
from greek_cast import IDENTITIES, _appearance, greek_cast
from greek_headwear import drape
from lock_finish import finish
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
                if "veil" in recipe["details"]:
                    self.check_veil(body, trim, recipe)
                accessories(trim, recipe)
                self.assertTrue(np.isfinite(body.p).all())
                first, end = body.sections["hair"]
                retained = body.faces[
                    (body.faces[:, 0] >= first) & (body.faces[:, 0] < end)
                ]
                count = body.keep[retained].all(1).sum() + sum(
                    len(p[3]) for p in trim.parts
                )
                self.assertLess(count, 13000)
                for points, normal, colors, faces, bone in trim.parts:
                    self.assertIn(bone, {"Head", "Chest"})
                    self.assertTrue(np.isfinite(points).all())
                    self.assertTrue(np.isfinite(colors).all())
                    self.assertGreater(np.linalg.norm(normal, axis=1).min(), 0.99)
                    self.assertLess(faces.max(), len(points))

    def test_helmets_cover_the_hair_and_mark_their_metal(self):
        for key in ("greek-attic-guard", "greek-spartan-guard", "greek-story-aeschylus-eumenides-first"):
            recipe = CAST[key]
            body, trim = Pattern(POND / "vale.glb").panel(0), Trim()
            sculpt(body, recipe)
            hair(body, trim, recipe, np.random.default_rng(1))
            count = len(trim.parts)
            accessories(trim, recipe)
            self.assertGreaterEqual(min(trim.metal), count)
            dome, normals, *_ = trim.parts[min(trim.metal)]
            dome = local(dome)
            crown = (dome[:, 1] > 9)
            locks = local(np.vstack([p for p, *_, bone in trim.parts[:count] if bone == "Head"]))
            locks = locks[locks[:, 1] > 9]
            nearest = np.linalg.norm(locks[:, None] - dome[crown], axis=2).argmin(1)
            outward = local(trim.parts[min(trim.metal)][0] + 0.01 * normals)[crown] - dome[crown]
            gap = ((locks - dome[crown][nearest]) * outward[nearest]).sum(1)
            self.assertLess(gap.max(), 0)

    def check_veil(self, body, trim, recipe):
        finish(trim, recipe)
        head = [p for p, *_, bone in trim.parts if bone == "Head"]
        locks = local(np.vstack([body.p[body.section("cap")], *head]))
        cloth = Trim()
        drape(cloth, recipe, *recipe["face"][:2])
        if recipe["hair"] == "plait":
            braid = np.vstack([p for p, *_, bone in trim.parts if bone == "Chest"])
            veil = np.vstack([p for p, *_ in cloth.parts])
            self.assertGreater(np.linalg.norm(braid[:, None] - veil, axis=2).min(), 0.01)
        p, normals, _, faces, _ = cloth.parts[0]
        a, b, c = p[faces].transpose(1, 0, 2)
        area = np.cross(b - a, c - a)
        self.assertTrue(((area * normals[faces].mean(axis=1)).sum(1) > 1e-10).all())

        # Cast a ray behind every head-bound hair vertex in local centimetres.
        # The outer cloth must cover it even at the seam and the nape.
        a, b, c = local(p)[faces].transpose(1, 0, 2)
        dx, dy, dz = (b - a).T
        ex, ey, ez = (c - a).T
        det = dx * ey - dy * ex
        for batch in np.array_split(locks, 12):
            x, y, z = (batch[:, None] - a).transpose(2, 0, 1)
            with np.errstate(divide="ignore", invalid="ignore"):
                u = (x * ey - y * ex) / det
                v = (y * dx - x * dy) / det
                behind = z - u * dz - v * ez > 0.25
            hit = (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9) & behind
            self.assertTrue(hit.any(axis=1).all())

    def test_distinct_faces(self):
        # Vale and all 106 distinct stage faces, at 96 px head height.
        points = landmarks(Pattern(POND / "vale.glb").panel(0))
        faces = {json.dumps(r, sort_keys=True): r for r in CAST.values()}
        rows = [portrait(points, {"face": [1, 1, 1, 1, 0], "lid": 1})]
        rows += [portrait(points, dict(r, stageSculpt=True)) for r in faces.values()]
        self.assertEqual(compare(np.array(rows), 1.2)[0], 0)
        # Other packs that borrow the Greek look keep their original draw.
        row = {"actor": "fate-x", "age": "old", "build": "100", "skin": "tan",
               "hair": "loose", "dye": "ash", "cut": "peplos", "cloth": "sand",
               "under": "linen", "details": ""}
        self.assertFalse({"relief", "lidDrop", "freckles"} & set(_appearance(row)))

    def test_older_lids(self):
        old = CAST["greek-tiresias"]
        self.assertEqual((old["lidDrop"], old["freckles"]), (0.35, False))
        self.assertEqual(CAST["greek-creon"]["lidDrop"], 0.15)
        self.assertNotIn("lidDrop", CAST["greek-antigone"])
        shut, lash = {}, {}
        for drop in (0, old["lidDrop"]):
            body = Pattern(POND / "vale.glb").panel(0)
            sculpt(body, dict(old, lidDrop=drop))
            lash[drop] = local(body.p[3163:3212])[:, 1].mean()
            names = body.pattern.mesh["extras"]["targetNames"]
            entry = body.pattern.access[
                body.part["targets"][names.index("Blink.R")]["POSITION"]
            ]["sparse"]
            ids = body.pattern.array(entry["indices"], "<H", 1).ravel()
            shut[drop] = body.p[ids] + body.pattern.array(entry["values"])
        # The lash line rests lower, and a full blink still closes exactly.
        self.assertLess(lash[0.35], lash[0] - 0.15)
        np.testing.assert_allclose(shut[0], shut[0.35], atol=1e-6)

    def test_cyclops(self):
        body = Pattern(POND / "vale.glb").panel(0)
        sculpt(body, CAST["greek-story-euripides-cyclops-second"])
        eye = local(body.p[body.section("irisR")])
        self.assertLess(abs(eye[:, 0].mean()), 1.0)
        self.assertGreater(eye[:, 2].min(), 8)
        self.assertLess(local(body.p[body.section("irisL")])[:, 2].max(), 4)


if __name__ == "__main__":
    unittest.main()
