#!/usr/bin/env python3
"""Lonely Forest dialogue samples on local gemma3 models.

Runs four Talk scenes (Vale with the Theban Scout, the Gate Guard, and
Antigone at the gate by day and by night) through four prompt versions,
six lines each, on your local models. The prompts are the game's own Talk
prompts, dumped from the Rust prompt builder at main ec05a28 and checked
line for line. Nothing is downloaded or installed; standard library only.

Usage (Ollama running with gemma3:1b and gemma3:4b pulled):
    python3 cosy_arc_samples.py
Options:
    --models gemma3:1b,gemma3:4b   model names as your server knows them
    --samples 5                    talks per scene, version and model
    --base-url http://127.0.0.1:11434/v1
                                   any OpenAI-compatible server, e.g.
                                   llama-server -m gemma3-4b-q4.gguf --port 8080
                                   then --base-url http://127.0.0.1:8080/v1
    --out arc-samples.jsonl        rerunning resumes where it stopped

When it finishes, attach the .jsonl file in the dialogue thread.
"""
import argparse, json, os, sys, time, urllib.request, urllib.error

TEMPLATES = json.loads(r"""[
 {
  "name": "A-theban-scout",
  "title": "Vale and the Theban Scout at the Seven Gates (rebuilt from Dec 17 screenshots)",
  "actor": "vale",
  "target": "greek-story-aeschylus-seven-thebes-first",
  "names": {
   "vale": "Vale",
   "greek-story-aeschylus-seven-thebes-first": "Theban Scout"
  },
  "templates": {
   "vale": {
    "system": "You are Vale, the Lamplighter. Reply with only what you say aloud.",
    "view0": "Obols: Pulls toward Demos. Lamp: Pulls toward Antigone. Lamp: Has oil; lit. Paths visible now: Cadmea Street.\n\nI'm carrying the Obols and the Lamp. Theban Scout has empty hands. The Argive army is outside the walls, before the deaths of the brothers. My Lamp is burning. I'm talking with Theban Scout, the eyes of Eteocles on the wall, who has seen the seven captains at the gates of Thebes.",
    "opener": "You face Theban Scout. What do you say?"
   },
   "greek-story-aeschylus-seven-thebes-first": {
    "system": "You are Theban Scout, the eyes of Eteocles on the wall, who has seen the seven captains at the gates of Thebes. Reply with only what you say aloud.",
    "view0": "I'm carrying nothing. The Argive army is outside the walls, before the deaths of the brothers. Vale, the Lamplighter is right here; I'm talking with them.",
    "opener": null
   }
  },
  "arc": {
   "greek-story-aeschylus-seven-thebes-first": "What I want from this talk: an Ember Pot set at the Seven Gates.",
   "vale": "What I want from this talk: the way to Demos, whom the Obols pull toward."
  },
  "quest_words": [
   "ember",
   "pot",
   "demos",
   "obols"
  ]
 },
 {
  "name": "B-gate-guard",
  "title": "Vale and the Gate Guard (eval case: Theban decree through Talk)",
  "actor": "vale",
  "target": "greek-guard",
  "names": {
   "vale": "Vale",
   "greek-guard": "The Gate Guard"
  },
  "templates": {
   "vale": {
    "system": "You are Vale, the Lamplighter. Reply with only what you say aloud.",
    "view0": "Black cloth: Touches: I. I witnessed this just now at Theban City Gate: Ships for Signal Jetty leave from Black pond only with something from there aboard. The guard looks out over the wall. “Nobody goes out to the dead. Creon’s order.” He wets his dry lips. “A man gets thirsty on this wall. Bring me Wine and I’ll take it down to Myrto at the harbor. She never lets a man drink alone.” The way to The Exposed Battlefield is shut. I'm staying with the Gate Guard for a while.\n\nI'm carrying the Black cloth. I'm holding the Black cloth. The Gate Guard is holding the Ash Spear. Fresh mortar smells damp on the gate; dust blows in from the road. Creon’s Gate Guard wears royal gold and carries a bronze sun on his shield is right here; I'm talking with him. Antigone goes by she/her.",
    "opener": "You face The Gate Guard. What do you say?"
   },
   "greek-guard": {
    "system": "You are Creon’s Gate Guard wears royal gold and carries a bronze sun on his shield. Reply with only what you say aloud.",
    "view0": "If Vale asked me for Ash Spear, I would refuse to give it. I would trade my Ash Spear for Wine. No item Vale is showing me would make me trade Ash Spear now. If Vale asked me for Royal Shield, I would agree to give it. No item Vale is showing me would make me trade Royal Shield now. The guard looks out over the wall. “Nobody goes out to the dead. Creon’s order.” He wets his dry lips. “A man gets thirsty on this wall. Bring me Wine and I’ll take it down to Myrto at the harbor. She never lets a man drink alone.” The way to The Exposed Battlefield is shut. I owe Dione the Baker and Myrto the Shipmaster a favour; I'd share a spare or take a detour with them.\n\nI'm carrying the Ash Spear and the Royal Shield. I'm holding the Ash Spear. Vale is holding the Black cloth. Fresh mortar smells damp on the gate; dust blows in from the road. Vale, the Lamplighter is right here; I'm talking with them. Antigone goes by she/her.",
    "opener": null
   }
  },
  "arc": {
   "greek-guard": "What I want from this talk: Wine, to take down to Myrto at the harbor."
  },
  "quest_words": [
   "wine",
   "myrto",
   "harbor",
   "harbour"
  ]
 },
 {
  "name": "C-antigone-gate",
  "title": "Vale and Antigone at the gate (eval case)",
  "actor": "vale",
  "target": "greek-antigone",
  "names": {
   "vale": "Vale",
   "greek-antigone": "Antigone"
  },
  "templates": {
   "vale": {
    "system": "You are Vale, the Lamplighter. Reply with only what you say aloud.",
    "view0": "I witnessed this just now at Theban City Gate: Ships for Signal Jetty leave from Black pond only with something from there aboard. The way to The Exposed Battlefield is shut. I'm staying with Antigone for a while.\n\nI'm carrying the Lamp and the Black cloth. The Gate Guard is holding the Ash Spear. Antigone has empty hands. Fresh mortar smells damp on the gate; dust blows in from the road. My Lamp is unlit. Antigone, daughter of Oedipus is right here; I'm talking with her. The Gate Guard goes by he/him.",
    "opener": "You face Antigone. What do you say?"
   },
   "greek-antigone": {
    "system": "You are Antigone, daughter of Oedipus. Reply with only what you say aloud.",
    "view0": "The way to The Exposed Battlefield is shut. I owe Ismene a favour; I'd share a spare or take a detour with them.\n\nI'm carrying nothing. The Gate Guard is holding the Ash Spear. Fresh mortar smells damp on the gate; dust blows in from the road. Vale, the Lamplighter is right here; I'm talking with them. The Gate Guard goes by he/him.",
    "opener": null
   }
  },
  "arc": {
   "greek-antigone": "What I want from this talk: the Black cloth Vale carries, for my brother’s burial at the hollow."
  },
  "quest_words": [
   "cloth",
   "burial",
   "bury",
   "hollow",
   "polynices",
   "brother"
  ]
 },
 {
  "name": "D-antigone-night",
  "title": "Vale and Antigone at night, Spartan Guard quest (rebuilt from Dec 17 screenshots)",
  "actor": "vale",
  "target": "greek-antigone",
  "names": {
   "vale": "Vale",
   "greek-antigone": "Antigone"
  },
  "templates": {
   "vale": {
    "system": "You are Vale, the Lamplighter. Reply with only what you say aloud.",
    "view0": "Antigone told me this earlier at Theban City Gate: Antigone wants to see Spartan Guard. Obols: Pulls toward Demos. Lamp: Has oil; lit. The way to The Exposed Battlefield is shut. I'm staying with Antigone for a while.\n\nI'm carrying the Obols and the Lamp. Antigone has empty hands. Fresh mortar smells damp on the gate; dust blows in from the road. My Lamp is burning. Antigone, daughter of Oedipus is right here; I'm talking with her.",
    "opener": "You face Antigone. What do you say?"
   },
   "greek-antigone": {
    "system": "You are Antigone, daughter of Oedipus. Reply with only what you say aloud.",
    "view0": "The way to The Exposed Battlefield is shut. I owe Ismene a favour; I'd share a spare or take a detour with them.\n\nI'm carrying nothing. Fresh mortar smells damp on the gate; dust blows in from the road. Vale, the Lamplighter is right here; I'm talking with them.",
    "opener": null
   }
  },
  "arc": {
   "greek-antigone": "What I want from this talk: to be taken to the Spartan Guard on the Cithaeron road.",
   "vale": "What I want from this talk: to bring Antigone to the Spartan Guard on the Cithaeron road; I've taken that on."
  },
  "quest_words": [
   "spartan",
   "guard",
   "cithaeron",
   "eleusis",
   "road"
  ]
 }
]""")

CHAT_LINES, CHAT_CHARS = 6, 400

def chat_paragraph(conv, speaker, names):
    """conversation.rs chat(): the lines this speaker heard, minus the one being answered."""
    heard = conv[-1] if conv and conv[-1]["actor"] != speaker else None
    lines = []
    for i, l in enumerate(conv):
        if heard is not None and i == len(conv) - 1:
            continue
        who = names[l["actor"]]
        lines.append(f'I said: "{l["text"]}"' if l["actor"] == speaker else f'{who} said: "{l["text"]}"')
    lines = lines[-CHAT_LINES:]
    while len(lines) > 1 and sum(len(x) + 1 for x in lines) > CHAT_CHARS:
        lines.pop(0)
    return " ".join(" ".join(x.split()) for x in lines)

def render(t, conv, speaker, names, arc=None):
    """t = template for this speaker: system, view0 (no talk), opener (user turn with nothing heard)."""
    paras = t["view0"].split("\n\n")
    chat = chat_paragraph(conv, speaker, names)
    extra = [p for p in (chat, arc) if p]
    paras = paras[:-1] + extra + paras[-1:]
    heard = conv[-1] if conv and conv[-1]["actor"] != speaker else None
    user = f'{names[heard["actor"]]} says, \u201c{heard["text"]}\u201d' if heard else t["opener"]
    return {"system": t["system"], "view": "\n\n".join(paras), "user": user}


SAY_ALOUD = "Reply with only what you say aloud."
SHORT = "Reply with only what you say aloud, in one or two sentences that ask, answer, offer or refuse something."
VARIANTS = ["base", "short", "arc", "short+arc"]
LINES = 6
SILENCE = "\u2026"


def prompt_for(scene, variant, conv, speaker):
    t = scene["templates"][speaker]
    arc = scene["arc"].get(speaker) if "arc" in variant else None
    p = render(t, conv, speaker, scene["names"], arc)
    if "short" in variant:
        p["system"] = p["system"].replace(SAY_ALOUD, SHORT)
    return p


def call(base, model, p, timeout=180):
    # The game's message shape (ai_gateway::chat_messages): system, a silent
    # user turn, the speaker's own view as the assistant turn, then the line.
    body = {"model": model, "temperature": 1.0, "max_tokens": 192, "stream": False,
            "messages": [{"role": "system", "content": p["system"]},
                         {"role": "user", "content": SILENCE},
                         {"role": "assistant", "content": p["view"]},
                         {"role": "user", "content": p["user"]}]}
    req = urllib.request.Request(base.rstrip("/") + "/chat/completions", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    started = time.time()
    with urllib.request.urlopen(req, timeout=timeout) as r:
        out = json.load(r)
    choice = out["choices"][0]
    return choice["message"].get("content") or "", choice.get("finish_reason"), int((time.time() - started) * 1000)


def clean(text):
    text = " ".join(text.split())
    if len(text) > 1 and text[0] in "\u201c\"" and text[-1] in "\u201d\"":
        text = text[1:-1].strip()
    return text[:400] or SILENCE


def check_models(base, models):
    root = base.rstrip("/")
    root = root[:-3] if root.endswith("/v1") else root
    try:
        with urllib.request.urlopen(root + "/api/tags", timeout=10) as r:
            have = {m["name"] for m in json.load(r).get("models", [])}
    except Exception:
        return models  # not Ollama, or no tag list: trust the names given
    ok = []
    for m in models:
        if m in have or m + ":latest" in have:
            ok.append(m)
        else:
            print(f"Skipping {m}: Ollama doesn't have it. Pull it with `ollama pull {m}` or pass --models.")
    return ok


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--models", default="gemma3:1b,gemma3:4b")
    ap.add_argument("--samples", type=int, default=5)
    ap.add_argument("--base-url", default="http://127.0.0.1:11434/v1")
    ap.add_argument("--out", default="arc-samples.jsonl")
    ap.add_argument("--scenes", default="", help="comma list of scene names to run")
    a = ap.parse_args()
    models = check_models(a.base_url, [m.strip() for m in a.models.split(",") if m.strip()])
    if not models:
        sys.exit("No models to run.")
    done = set()
    if os.path.exists(a.out):
        with open(a.out) as f:
            done = {json.loads(l)["talk"] for l in f if l.strip()}
    scenes = [s for s in TEMPLATES if not a.scenes or s["name"] in a.scenes.split(",")]
    talks = [(s, v, m, n) for m in models for n in range(a.samples) for s in scenes for v in VARIANTS]
    total, started = len(talks), time.time()
    with open(a.out, "a") as f:
        for i, (scene, variant, model, n) in enumerate(talks, 1):
            talk = f'{scene["name"]}|{variant}|{model}|{n}'
            if talk in done:
                continue
            conv, rows = [], []
            for turn in range(LINES):
                speaker = scene["actor"] if turn % 2 == 0 else scene["target"]
                p = prompt_for(scene, variant, conv, speaker)
                try:
                    raw, finish, ms = call(a.base_url, model, p)
                except (urllib.error.URLError, TimeoutError, OSError) as e:
                    sys.exit(f"Model call failed ({e}). Is the server running at {a.base_url}? Rerun to resume.")
                rows.append({"talk": talk, "scene": scene["name"], "variant": variant, "model": model, "sample": n,
                             "turn": turn, "speaker": speaker, "conversation": list(conv), "user": p["user"],
                             "reply_raw": raw, "finish": finish, "ms": ms})
                conv.append({"actor": speaker, "text": clean(raw)})
                conv = conv[-5:]  # the game keeps at most six lines of table talk
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
            f.flush()
            left = (time.time() - started) / i * (total - i)
            print(f"[{i}/{total}] {talk}  ~{int(left // 60)} min left")
    print(f"Done. Attach {os.path.abspath(a.out)} in the dialogue thread.")


if __name__ == "__main__":
    main()
