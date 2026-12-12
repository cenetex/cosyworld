import { accountRevision } from "./account-revision.mjs";
import { chanceLine } from "./voice-chance.mjs";
import { signedLine } from "./signed-words.mjs";
export function createHostedVoices({
  fetcher = globalThis.fetch,
  world = "",
  proof = signedLine,
} = {}) {
  let state = { signed_in: false };
  let nanoRevision;
  const listeners = new Set();
  const publish = () => listeners.forEach((listener) => listener({ ...state }));
  async function refresh() {
    try {
      const response = await fetcher("/auth/account", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.ok) {
        state = { signed_in: Boolean((await response.json()).authenticated) };
        nanoRevision = response.headers?.get("x-cosyworld-voice-revision");
      }
    } catch {
      /* A static table has no account service. */
    }
    publish();
    return state;
  }
  return {
    refresh,
    world,
    get state() {
      return { ...state };
    },
    subscribe(listener) {
      listeners.add(listener);
      listener({ ...state });
      return () => listeners.delete(listener);
    },
    voices: {
      available: () => state.signed_in,
      get timeoutMs() {
        return nanoRevision ? 50_000 : 25_000;
      },
      get voiceIdentity() {
        const scope = world ? `world:${world}` : "openrouter";
        return nanoRevision ? `${scope}:${nanoRevision}` : scope;
      },
      async clip(speaker, text, signal, reference) {
        if (world && (!reference?.play || !Number.isInteger(reference.line)))
          throw new Error("Choose a saved character line from this world.");
        const response = await fetcher("/card-game/speech", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", ...accountRevision.headers() },
          body: JSON.stringify(
            world
              ? { world, play: reference.play, line: reference.line }
              : {
                  speaker,
                  text,
                  occasion: chanceLine(speaker, text) ? "chance" : "quest",
                  signed: proof(speaker, text),
                },
          ),
          signal,
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error || "This voice needs another try.");
        }
        return response.blob();
      },
    },
  };
}

let shared;
export function hostedVoices() {
  return (shared ||= createHostedVoices({
    world: new URLSearchParams(globalThis.location?.search).get("world") || "",
  }));
}
