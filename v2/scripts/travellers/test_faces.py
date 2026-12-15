"""Test identity, geometry and facial animation on the same standing pattern."""

import json
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path

import numpy as np

from audit_faces import audit, compare, landmarks, portrait
from build import HERE, POND, compile_model
from geometry import local, world
from glb import Pattern
from portrait import face_warp
from residents import resident

RECIPES = json.loads((HERE / "recipes.json").read_text())
MASTER = Pattern(POND / "vale.glb")
BODY = MASTER.panel(0)
PAIRS = [(242, 8638), (3001, 8599)]


def guest(i, version=3):
    return resident(RECIPES, "shore", f"guest-{i}", version)


class Faces(unittest.TestCase):
    def test_named_faces(self):
        points = landmarks(BODY)
        vale = {"face": [1, 1, 1, 1, 0], "lid": 1}
        rows = np.array([portrait(points, r) for r in [vale, *RECIPES.values()]])
        # Compare at 96 px head height without hair, colour or clothing.
        self.assertEqual(compare(rows, 1.5)[0], 0)
        for name, recipe in RECIPES.items():
            with self.subTest(visitor=name):
                self.check_head(Pattern(POND / (name + ".glb")), recipe)

    def test_v3_slots(self):
        rows = [guest(i) for i in range(1000)]
        self.assertEqual(
            sha256(json.dumps(rows[:16], sort_keys=True).encode()).hexdigest(),
            "4fc2b9bdf6637bbf082c4fa5ce3cf964c3da9f927540b505c7c6846b50920a84",
        )
        for i, row in enumerate(rows):
            for key, value in guest(i, 2).items():
                if key not in ("version", "face", "lid"):
                    self.assertEqual(row[key], value, key)
        self.assertEqual(
            len({(r["headFamily"], r["hair"], r["cut"]) for r in rows}), 4 * 4 * 5
        )
        for key in (
            "jawShape",
            "eyeShape",
            "eyeSpacing",
            "browShape",
            "noseShape",
            "mouthShape",
        ):
            self.assertEqual(len({(r["headFamily"], r[key]) for r in rows}), 16, key)

    def test_lookalikes(self):
        points = landmarks(BODY)
        for i, j in PAIRS:
            before, after = [
                np.linalg.norm(
                    portrait(points, guest(i, v)) - portrait(points, guest(j, v))
                )
                for v in (2, 3)
            ]
            self.assertLess(before, 0.5)
            self.assertGreater(after, 3)

    def test_audit_counts_distinct_pairs_across_blocks(self):
        rows = np.arange(260, dtype=float)[:, None]
        rows[-1] = rows[0]
        count, nearest = compare(rows, 0.5)
        self.assertEqual(count, 1)
        self.assertEqual(nearest[0], (0, 259, 0))
        report = audit(RECIPES, "shore", 3, 32, 0.5, [(0, 1)])
        self.assertEqual(json.loads(json.dumps(report))["unique_projected_faces"], 32)

    def test_heads_preserve_pattern_and_morphs(self):
        # Both study pairs and all four families wearing glasses and a straw brim.
        with tempfile.TemporaryDirectory() as folder:
            for i in (242, 8638, 3001, 8599, 104, 7, 58, 247):
                with self.subTest(guest=i):
                    file = Path(folder, f"guest-{i}.glb")
                    recipe = guest(i)
                    compile_model(POND / "vale.glb", file, file.stem, recipe)
                    self.check_head(Pattern(file), recipe)

    def test_stage_planes_and_expression_fit(self):
        anchors = landmarks(BODY)
        with tempfile.TemporaryDirectory() as folder:
            for name, recipe in RECIPES.items():
                with self.subTest(actor=name):
                    file = Path(folder, name + ".glb")
                    compile_model(POND / "vale.glb", file, name, recipe, stage_sculpt=True)
                    model = Pattern(file)
                    self.check_head(model, recipe, stage=True)
                    attrs = model.mesh["primitives"][0]["attributes"]
                    joints = model.array(model.access[attrs["JOINTS_0"]], "B", 4)
                    positions = model.array(model.access[attrs["POSITION"]])
                    hand = positions[joints[:, 0] == model.joints.index("Hand.R")]
                    self.assertLess(hand[:, 1].min(), 0.91)
                    old = face_warp(recipe)(anchors)
                    new = face_warp(dict(recipe, stageSculpt=True))(anchors)
                    np.testing.assert_allclose(old[0], new[0], atol=1e-5)
                    self.assertGreater(new[5, 2] - old[5, 2], 0.2)
                    self.assertGreater(new[21, 2] - old[21, 2], 0.2)
                    for sign, cheek, jaw in [(-1, 7, 9), (1, 12, 14)]:
                        axis = np.array([sign, 0, 1]) / np.sqrt(2)
                        contour = (new[cheek] - new[jaw]) - (old[cheek] - old[jaw])
                        self.assertGreater(contour @ axis, 0.35)

    def check_head(self, model, recipe, stage=False):
        face = BODY.section("face")
        extras = model.mesh["extras"]
        self.assertEqual(extras["appearance"], recipe)
        self.assertEqual(extras["targetNames"], MASTER.mesh["extras"]["targetNames"])
        self.assertEqual(len(model.doc["animations"]), 2 if recipe["cut"] == "seated" else 10)
        mesh = model.mesh["primitives"][0]
        warp = face_warp(dict(recipe, stageSculpt=stage))
        rest = model.array(model.access[mesh["attributes"]["POSITION"]])
        np.testing.assert_allclose(
            rest[face], world(warp(local(BODY.p[face]))), atol=1e-7
        )
        self.assertEqual(len(mesh["targets"]), 10)
        for index, target in enumerate(mesh["targets"]):
            self.assertEqual(set(target), {"POSITION", "NORMAL"})
            for attr, accessor in target.items():
                entry = model.access[accessor]["sparse"]
                indices = model.array(entry["indices"], "<H", 1).ravel()
                delta = model.array(entry["values"])
                self.assertTrue(np.isfinite(delta).all())
                old = MASTER.access[BODY.part["targets"][index][attr]]["sparse"]
                original = MASTER.array(old["values"])
                if index == 9:  # Grip stays on the hand after panel remapping.
                    np.testing.assert_array_equal(delta, original)
                    self.assertGreaterEqual(indices.min(), face.stop)
                    continue
                np.testing.assert_array_equal(
                    indices, MASTER.array(old["indices"], "<H", 1).ravel()
                )
                if attr == "POSITION":
                    expected = world(warp(local(BODY.p[indices] + original), indices))
                    np.testing.assert_allclose(
                        rest[indices] + delta, expected, atol=2e-7
                    )


if __name__ == "__main__":
    unittest.main()
