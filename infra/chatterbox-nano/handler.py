import base64
import binascii
from collections import OrderedDict
import hashlib
import io
import json
import os
from pathlib import Path
import secrets
import tempfile
import time


REVISION = "nano-71ccd1d-v1"
MAX_REFERENCE_BYTES = 512 * 1024
MAX_BODY_BYTES = 4 * ((MAX_REFERENCE_BYTES + 2) // 3) + 8 * 1024
MAX_MP3_BYTES = 2 * 1024 * 1024
MODEL = None
VOICES = OrderedDict()


class BadReference(ValueError):
    pass


def warm_model():
    global MODEL
    if MODEL is None:
        import torch
        from chatterbox.tts_turbo import ChatterboxTurboTTS

        torch.set_num_threads(int(os.environ.get("NANO_THREADS", "3")))
        torch.set_num_interop_threads(1)
        root = Path(os.environ.get("NANO_MODEL_DIR", "/opt/nano-model"))
        MODEL = ChatterboxTurboTTS.from_local(root, device="cpu", nano=True)
    return MODEL


def synthesize(text, reference, timings):
    import soundfile

    try:
        info = soundfile.info(io.BytesIO(reference))
    except soundfile.LibsndfileError as error:
        raise BadReference from error
    if info.format not in ("MP3", "WAV") or not 5 < info.duration <= 60:
        raise BadReference

    started = time.perf_counter()
    model = warm_model()
    timings["model"] = elapsed_ms(started)

    import lameenc
    import torch

    with torch.inference_mode():
        started = time.perf_counter()
        key = hashlib.sha256(reference).digest()
        if key not in VOICES:
            suffix = ".mp3" if info.format == "MP3" else ".wav"
            with tempfile.NamedTemporaryFile(suffix=suffix) as source:
                source.write(reference)
                source.flush()
                model.prepare_conditionals(source.name, exaggeration=0)
            VOICES[key] = model.conds
            if len(VOICES) > 24:
                VOICES.popitem(last=False)
        VOICES.move_to_end(key)
        model.conds = VOICES[key]
        timings["voice"] = elapsed_ms(started)

        started = time.perf_counter()
        audio = model.generate(text).flatten().cpu()
        if not audio.numel() or not torch.isfinite(audio).all():
            raise RuntimeError("Invalid generated samples")
        pcm = (audio.clamp(-1, 1) * 32767).short().numpy().astype("<i2", copy=False)
        timings["speech"] = elapsed_ms(started)

    started = time.perf_counter()
    encoder = lameenc.Encoder()
    encoder.set_channels(1)
    encoder.set_in_sample_rate(model.sr)
    encoder.set_bit_rate(64)
    encoder.set_quality(2)
    mp3 = bytes(encoder.encode(pcm.tobytes()) + encoder.flush())
    timings["mp3"] = elapsed_ms(started)
    if not 0 < len(mp3) <= MAX_MP3_BYTES:
        raise RuntimeError("Invalid generated MP3 size")
    return mp3


def elapsed_ms(start):
    return round((time.perf_counter() - start) * 1000, 1)


def reply(status, payload, timings=None):
    headers = {"Cache-Control": "no-store", "X-Voice-Revision": REVISION}
    if timings is not None:
        headers["Server-Timing"] = ", ".join(f"{name};dur={ms}" for name, ms in timings.items())
    if status == 200 and isinstance(payload, bytes):
        headers["Content-Type"] = "audio/mpeg"
        body = base64.b64encode(payload).decode("ascii")
        return {"statusCode": status, "headers": headers, "body": body, "isBase64Encoded": True}
    headers["Content-Type"] = "application/json"
    return {"statusCode": status, "headers": headers, "body": json.dumps(payload)}


def request_fields(event):
    body = event.get("body") or ""
    if event.get("isBase64Encoded"):
        if len(body) > 4 * ((MAX_BODY_BYTES + 2) // 3):
            raise OverflowError
        body = base64.b64decode(body, validate=True)
    if len(body) > MAX_BODY_BYTES:
        raise OverflowError
    data = json.loads(body)
    if not isinstance(data, dict):
        raise ValueError
    text = data.get("text")
    if not isinstance(text, str) or not text.strip() or len(text) > 1200 or any(ord(c) < 32 for c in text):
        raise ValueError
    source = data.get("reference")
    if not isinstance(source, str):
        raise ValueError
    reference = base64.b64decode(source, validate=True)
    if not reference:
        raise ValueError
    if len(reference) > MAX_REFERENCE_BYTES:
        raise OverflowError
    return text.strip(), reference


def handler(event, _context):
    method = event.get("requestContext", {}).get("http", {}).get("method")
    path = event.get("rawPath")
    if method == "GET" and path == "/healthz":
        return reply(200, {"ok": True, "revision": REVISION, "loaded": MODEL is not None})
    if method != "POST" or path != "/v1/speech":
        return reply(404, {"error": "Unknown route."})

    token = os.environ.get("NANO_VOICE_TOKEN", "")
    headers = {name.lower(): value for name, value in (event.get("headers") or {}).items()}
    auth = headers.get("authorization", "")
    if not token or not secrets.compare_digest(auth.encode(), f"Bearer {token}".encode()):
        return reply(401, {"error": "Authorization required."})

    try:
        text, reference = request_fields(event)
    except OverflowError:
        return reply(413, {"error": "Speech request is too large."})
    except (ValueError, binascii.Error):
        return reply(400, {"error": "Provide text and a base64 audio reference."})

    timings = {}
    started = time.perf_counter()
    try:
        mp3 = synthesize(text, reference, timings)
    except BadReference:
        return reply(400, {"error": "Provide an MP3 or WAV reference longer than five seconds and at most one minute."})
    except Exception as error:
        print(json.dumps({"event": "speech_failed", "errorType": type(error).__name__}), flush=True)
        return reply(500, {"error": "Voice synthesis failed."})
    timings["total"] = elapsed_ms(started)
    print(json.dumps({"event": "speech_generated", "revision": REVISION, "ms": timings}), flush=True)
    return reply(200, mp3, timings)


def prepare_snapshot():
    started = time.perf_counter()
    warm_model()
    print(json.dumps({"event": "snapshot_model_loaded", "ms": elapsed_ms(started)}), flush=True)


def restore_snapshot():
    import torch

    torch.manual_seed(secrets.randbits(64))


if os.environ.get("AWS_LAMBDA_INITIALIZATION_TYPE") == "snap-start":
    from snapshot_restore_py import register_after_restore, register_before_snapshot

    register_before_snapshot(prepare_snapshot)
    register_after_restore(restore_snapshot)
