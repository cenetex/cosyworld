"""Local preview of the eight travellers plus 10,000 on-demand shore residents."""

import argparse
import json
import re
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
from urllib.parse import urlsplit

from build import GAME, HERE, POND, compile_model
from residents import resident

SCENE = GAME / "black-pond"
CAST = json.loads((GAME / "shared-cast.json").read_text())["avatars"]
RECIPES = json.loads((HERE / "recipes.json").read_text())
FILES = {"/shared-cast.json": GAME / "shared-cast.json"}
FILES.update({f"/assets/black-pond/{a['id']}.glb": POND / f"{a['id']}.glb" for a in CAST})
for name in (
    "travellers.css", "travellers.mjs", "studio-stage.mjs", "traveller-assets.mjs",
    "portrait-ink.mjs", "hair-paint.mjs", "route.mjs", "sequence.mjs",
    "face-view.mjs", "vale.mjs", "motion.mjs", "secondary.mjs", "clips.json",
    "light.mjs", "paint.mjs", "weave.mjs", "cloth.mjs", "cloth-compute.mjs",
):
    FILES["/black-pond/" + name] = SCENE / name
for name in ("greek-models", "void-models", "shore-rig", "shore-combat"):
    FILES[f"/{name}.mjs"] = GAME / f"{name}.mjs"
for stage in ("greek-stage", "void-stage"):
    folder = GAME / "assets" / stage
    FILES[f"/assets/{stage}/cast.json"] = folder / "cast.json"
    for key in json.loads((folder / "cast.json").read_text())["sizes"]:
        FILES[f"/assets/{stage}/{key}.bin"] = folder / f"{key}.bin"
TYPES = {".png": "image/png", ".bin": "application/octet-stream", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css"}
MODEL = "model/gltf-binary"
GUEST = re.compile(r"/assets/black-pond/(guest-(?:0|[1-9][0-9]{0,3}))\.glb")
STUDIO = "/black-pond/travellers.html"
INK = "/black-pond/ink/index.html"
TYPES.update({".html": "text/html; charset=utf-8", ".webp": "image/webp", ".mp3": "audio/mpeg"})


def ink_files(game):
    folder = game / "black-pond/ink"
    if not folder.is_dir() or folder.is_symlink():
        return {}
    files = {
        "/" + item.relative_to(game).as_posix(): item
        for item in folder.iterdir()
        if re.fullmatch(r"index\.html|[a-z][a-z0-9-]*\.(?:mjs|css)", item.name)
        and item.is_file() and not item.is_symlink()
    }
    for name in (
        "black-pond/ink-cast.json", "black-pond/cast/pip.glb", "black-pond/cast/keeper.glb",
        "moth.png", "keeper.png",
        "optimized/stage/png/pond.webp",
        "greek-drama/academy-porch.webp",
        "greek-drama/academy-porch-night.webp",
        "attic/attic-lit.webp",
        "attic/attic-doused.webp",
        "music/pond-1.mp3",
    ):
        files["/assets/" + name] = game / "assets" / name
    return files


for name in ("shore-terrain", "shore-forest", "pack-specials", "pack-sections",
             "landscape/relief", "landscape/pond", "landscape/bank",
             "landscape/lilies", "landscape/surfaces"):
    FILES[f"/{name}.mjs"] = GAME / f"{name}.mjs"
FILES.update(ink_files(GAME))


@lru_cache(maxsize=8)
def generate(actor):
    recipe = resident(RECIPES, "shore", actor, version=4)
    with TemporaryDirectory() as directory:
        output = Path(directory) / "actor.glb"
        compile_model(POND / "vale.glb", output, actor, recipe)
        return output.read_bytes()


def gallery():
    roster = '<script type="application/json" id="resident-list" data-live>[655,12,692,145,822,26,69,0]</script>'
    html = (SCENE / "travellers.html").read_text().replace("</head>", roster + "</head>")
    return html.replace('href="index.html"', 'href="travellers.html"').replace(
        "‹ &nbsp; Black Pond", "Black Pond"
    ).encode()


class Preview(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    model_lock = Lock()

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/":
            self.send_response(302)
            self.send_header("Location", STUDIO)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path == STUDIO:
            data, content_type = gallery(), "text/html; charset=utf-8"
        elif path in FILES:
            file = FILES[path]
            if not file.is_file() or file.is_symlink():
                self.send_error(404)
                return
            data, content_type = file.read_bytes(), TYPES.get(file.suffix, MODEL)
            if path == INK:
                data = data.replace(b"<body>", b'<body data-residents="3d">', 1)
        elif match := GUEST.fullmatch(path):
            with self.model_lock:
                data, content_type = generate(match[1]), MODEL
        elif path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass  # A newer selection cancelled the fetch.


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Preview) as server:
        print(f"Open http://127.0.0.1:{server.server_port}{STUDIO}", flush=True)
        if INK in FILES:
            print(f"Ink http://127.0.0.1:{server.server_port}{INK}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
