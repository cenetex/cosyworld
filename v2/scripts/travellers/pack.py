"""Index the exact trailing animation bytes shared by standing actor GLBs."""

import hashlib
import json
import struct


def catalogue(root, actors):
    shared = None
    models = {}
    for actor in actors:
        data = (root / (actor + ".glb")).read_bytes()
        size = struct.unpack_from("<I", data, 12)[0]
        doc = json.loads(data[20 : 20 + size])
        if not any(clip["name"] == "Walk" for clip in doc["animations"]):
            continue
        offsets = [
            doc["bufferViews"][doc["accessors"][sampler[key]]["bufferView"]].get(
                "byteOffset", 0
            )
            for clip in doc["animations"]
            for sampler in clip["samplers"]
            for key in ("input", "output")
        ]
        tracks = data[28 + size + min(offsets) :]
        if shared is None:
            shared = tracks
        if not tracks or tracks != shared:
            raise ValueError(f"{actor} must use the same standing tracks")
        models[actor] = {"bytes": len(data), "digest": hashlib.sha256(data).hexdigest()}
    return json.dumps({"shared": len(shared), "models": models}, indent=2) + "\n"
