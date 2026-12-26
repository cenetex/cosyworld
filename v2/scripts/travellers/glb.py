"""Compile the labelled pond pattern, keeping the existing rig and sparse expressions."""

import json
import struct

import numpy as np
from finery import pieces


class Pattern:
    def __init__(self, file):
        raw = file.read_bytes()
        size = struct.unpack_from("<I", raw, 12)[0]
        self.doc = json.loads(raw[20 : 20 + size])
        self.mesh = self.doc["meshes"][0]
        self.joints = [
            self.doc["nodes"][i]["name"] for i in self.doc["skins"][0]["joints"]
        ]
        self.access = self.doc["accessors"]
        self.chunks = []
        for view in self.doc["bufferViews"]:
            i = 28 + size + view.get("byteOffset", 0)
            self.chunks.append(bytearray(raw[i : i + view["byteLength"]]))

    def array(self, entry, dtype="f", width=3):
        return np.frombuffer(self.chunks[entry["bufferView"]], dtype).reshape(-1, width)

    def replace(self, entry, values):
        self.chunks[entry["bufferView"]] = bytearray(values.tobytes())
        if "min" in entry:
            entry.update(min=values.min(0).tolist(), max=values.max(0).tolist())

    def panel(self, index):
        return Panel(self, index)

    def seated(self, drop):
        # Keep the expressive upper body. Feet, chair and seat stay fixed on Root.
        self.mesh["extras"]["framing"] = {"height": 1.83 - drop, "turn": 0.24}
        idle = self.doc["animations"][0]
        self.doc["animations"] = [idle]
        for channel in idle["channels"]:
            target = channel["target"]
            if (
                self.doc["nodes"][target["node"]]["name"] == "Hips"
                and target["path"] == "translation"
            ):
                tr = self.access[idle["samplers"][channel["sampler"]]["output"]]
                shifted = self.array(tr).copy()
                shifted[:, 1] -= drop
                self.replace(tr, shifted)
                self.doc["nodes"][target["node"]]["translation"] = shifted[0].tolist()

    def save(self, file, name, recipe):
        doc = self.doc
        doc["asset"]["generator"] = "CosyWorld Traveller 2"
        if recipe and recipe.get("version") in (3, 4):
            doc["asset"]["generator"] = f"CosyWorld Traveller {recipe['version']}"
        doc["scenes"][0]["name"] = name
        self.mesh["name"] = name
        if recipe is not None:
            self.mesh["extras"] = {
                "targetNames": self.mesh["extras"]["targetNames"],
                "appearance": recipe,
                "framing": self.mesh["extras"]["framing"],
            }
        if recipe and "palette" in recipe:
            self.mesh["extras"]["pieces"] = pieces(recipe)
        next(node for node in doc["nodes"] if node.get("skin") == 0)["name"] = name
        for mat in doc["materials"][:2]:
            mat["name"] = mat["name"].replace("Vale", name)
        # Drop tracks unused by this locomotion family, then pack aligned GLB views.
        access = {}

        def remap(entry, key):
            index = entry[key]
            entry[key] = access.setdefault(index, len(access))

        for mesh in doc["meshes"]:
            for part in mesh["primitives"]:
                remap(part, "indices")
                for attrs in [part["attributes"], *part.get("targets", [])]:
                    for key in attrs:
                        remap(attrs, key)
        remap(doc["skins"][0], "inverseBindMatrices")
        for clip in doc["animations"]:
            for sampler in clip["samplers"]:
                for key in ["input", "output"]:
                    remap(sampler, key)
        doc["accessors"] = [self.access[i] for i in access]
        views = {}
        for entry in doc["accessors"]:
            for field in [entry, *entry.get("sparse", {}).values()]:
                if isinstance(field, dict) and "bufferView" in field:
                    idx = field["bufferView"]
                    field["bufferView"] = views.setdefault(idx, len(views))
        blob = bytearray()
        doc["bufferViews"] = [doc["bufferViews"][i] for i in views]
        for i, view in zip(views, doc["bufferViews"]):
            chunk = self.chunks[i]
            view.update(byteOffset=len(blob), byteLength=len(chunk))
            blob.extend(chunk)
            blob.extend(bytes(-len(blob) % 4))
        doc["buffers"][0]["byteLength"] = len(blob)
        text = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
        text += b" " * (-len(text) % 4)
        header = struct.pack(
            "<4sIII4s", b"glTF", 2, 28 + len(text) + len(blob), len(text), b"JSON"
        )
        file.write_bytes(
            header + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob
        )


class Panel:
    def __init__(self, pattern, index):
        self.pattern = pattern
        self.part = pattern.mesh["primitives"][index]
        self.sections = pattern.mesh["extras"][["panels", "fittings"][index]]
        self.attrs = [
            pattern.access[self.part["attributes"][key]]
            for key in ["POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0"]
        ]
        self.types = [("<f", 3), ("<f", 3), ("<f", 3), ("B", 4), ("<f", 4)]
        self.p, self.normal, self.color, self.bones, self.weights = [
            pattern.array(a, *typ).copy() for a, typ in zip(self.attrs, self.types)
        ]
        self.keep = np.ones(len(self.p), bool)
        self.plate = np.zeros(len(self.p), bool)
        self.indices = pattern.access[self.part["indices"]]
        self.faces = pattern.array(self.indices, "<H").copy()
        # Vale also supplies the base pattern. Discard his appended finish
        # before deriving any new model, including a repeat bake of Vale.
        if index == 0 and "baseVertices" in pattern.mesh["extras"]:
            end = pattern.mesh["extras"]["baseVertices"]
            self.keep[end:] = False

    def section(self, name):
        return slice(*self.sections[name])

    def remove(self, *names):
        for name in names:
            self.keep[self.section(name)] = False

    def bind(self, bone, p):
        if bone != "Drape":
            return np.tile(
                [self.pattern.joints.index(bone), 0, 0, 0], (len(p), 1)
            ), np.tile([1, 0, 0, 0], (len(p), 1))

        from garments import drape

        return drape(self.pattern.joints, p)

    def build(self, parts=()):
        pattern = self.pattern
        faces = self.faces[self.keep[self.faces].all(axis=1)]
        ids = np.unique(faces)
        remap = np.zeros(len(self.p), int)
        remap[ids] = np.arange(len(ids))
        triangles = [remap[faces]]
        rows = [
            (
                self.p[ids],
                self.normal[ids],
                self.color[ids],
                self.bones[ids],
                self.weights[ids],
            )
        ]
        total = len(ids)
        for p, n, c, f, bone in parts:
            triangles.append(f + total)
            total += len(p)
            rows.append((p, n, c, *self.bind(bone, p)))
        if total >= 65536:
            raise ValueError("Traveller exceeds 16-bit indices")
        for attr, values, (dtype, _) in zip(self.attrs, zip(*rows), self.types):
            data = np.concatenate(values).astype(dtype)
            if attr is self.attrs[2]:
                np.clip(data, 0, 1, out=data)
            attr["count"] = total
            pattern.replace(attr, data)
        for target in self.part["targets"]:
            for i in target.values():
                entry = pattern.access[i]
                entry["count"] = total
                sparse = entry["sparse"]
                dtype = {5121: "B", 5123: "<H"}[sparse["indices"]["componentType"]]
                old = pattern.array(sparse["indices"], dtype, 1).ravel()
                if not self.keep[old].all() and np.any(pattern.array(sparse["values"])):
                    raise ValueError("Cannot cut animated vertices")
                pattern.replace(sparse["indices"], remap[old].astype(dtype))
        idx = np.concatenate(triangles).astype("<H").ravel()
        self.indices["count"] = len(idx)
        pattern.replace(self.indices, idx)
        return len(idx) // 3
