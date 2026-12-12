const TIMEOUT_MS = 30000;

function headers(token) {
  return { authorization: `Bearer ${token}` };
}

export async function fetchCast(fetch, origin, token, pack, guild = null) {
  try {
    const room = guild ? `&guild=${encodeURIComponent(guild)}` : "";
    const response = await fetch(`${origin}/discord/cast?pack=${encodeURIComponent(pack)}${room}`, {
      headers: headers(token),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 400 && guild) return fetchCast(fetch, origin, token, pack);
    if (response.status !== 200) return null;
    const body = await response.json();
    const residents = (Array.isArray(body?.residents) ? body.residents : []).filter(
      (resident) => typeof resident?.id === "string" && typeof resident?.name === "string",
    );
    return residents.length
      ? residents.map(({ id, name, portrait, avatar }) => ({
          id,
          name,
          portrait: portrait ?? null,
          avatar: avatar ?? null,
        }))
      : null;
  } catch {
    return null;
  }
}

const SAFE = (path) => typeof path === "string" && /^[\w./-]+$/.test(path) && !path.includes("..");

async function stageTables(fetch, origin) {
  try {
    const response = await fetch(`${origin}/card-game/stage.json`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = response.status === 200 ? await response.json() : null;
    return Array.isArray(body?.cast?.one) && Array.isArray(body?.floorSpots?.wide) ? body : null;
  } catch {
    return null;
  }
}

export async function packArt(fetch, origin) {
  try {
    const response = await fetch(`${origin}/card-game/packs.json`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status !== 200) return null;
    const body = await response.json();
    const art = { places: {}, faces: {}, items: {}, stages: {}, stage: await stageTables(fetch, origin) };
    const take = (kind, list, key) => {
      for (const [id, thing] of Object.entries(list ?? {})) if (SAFE(thing?.[key])) art[kind][id] = `${origin}/card-game/${thing[key]}`;
    };
    for (const pack of [body?.hub, ...(Array.isArray(body?.packs) ? body.packs : [])]) {
      take("places", pack?.places, "backdrop");
      for (const [id, place] of Object.entries(pack?.places ?? {})) if (place?.stage && typeof place.stage === "object") art.stages[id] = place.stage;
      take("faces", pack?.avatars, "portrait");
      take("items", pack?.items, "art");
    }
    return Object.keys(art.places).length ? art : null;
  } catch {
    return null;
  }
}

export async function syncInstalls(fetch, origin, token, application, guilds) {
  try {
    const response = await fetch(`${origin}/discord/installs`, {
      method: "POST",
      headers: { ...headers(token), "content-type": "application/json" },
      body: JSON.stringify({ application, guilds }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.status === 200 && (await response.json())?.ok === true;
  } catch {
    return false;
  }
}

export async function ensureWorld(fetch, origin, token, guild) {
  try {
    const response = await fetch(`${origin}/discord/world`, {
      method: "POST",
      headers: { ...headers(token), "content-type": "application/json" },
      body: JSON.stringify({ guild }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== 200) return null;
    const id = (await response.json())?.id;
    return typeof id === "string" && /^[0-9a-f]{48}$/.test(id) ? `${origin}/?world=${id}` : null;
  } catch {
    return null;
  }
}

export async function sceneLines(fetch, origin, token, guild, after = null) {
  try {
    const from = after === null ? "" : `&after=${after}`;
    const response = await fetch(`${origin}/discord/scenes?guild=${encodeURIComponent(guild)}${from}`, {
      headers: headers(token),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = response.status === 200 ? await response.json() : null;
    if (!Number.isSafeInteger(body?.cursor)) return null;
    const text = (line, key) => typeof line?.[key] === "string" && line[key] !== "";
    const lines = (Array.isArray(body.lines) ? body.lines : []).filter((line) => ["place", "id", "name", "text"].every((key) => text(line, key)));
    return { cursor: body.cursor, lines, standing: body.standing ?? null, lying: body.lying ?? null };
  } catch {
    return null;
  }
}

export async function coordinate(fetch, origin, token, body, signal) {
  try {
    const response = await fetch(`${origin}/discord/coordinate`, {
      method: "POST",
      headers: { ...headers(token), "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== 200) return { choice: null, reason: `http-${response.status}` };
    return await response.json();
  } catch {
    return { choice: null, reason: "error" };
  }
}

export async function conversationNotes(fetch, origin, token, body) {
  try {
    const response = await fetch(`${origin}/discord/notes`, {
      method: "POST",
      headers: { ...headers(token), "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.status === 200 ? await response.json() : { notes: null, reason: `http-${response.status}` };
  } catch {
    return { notes: null, reason: "error" };
  }
}

export async function channelLines(fetch, origin, token, body, signal) {
  try {
    const response = await fetch(`${origin}/discord/lines`, {
      method: "POST",
      headers: { ...headers(token), "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== 200) return { lines: [], reason: `http-${response.status}` };
    const parsed = await response.json();
    const lines = (Array.isArray(parsed?.lines) ? parsed.lines : []).filter(
      (line) => typeof line?.id === "string" && typeof line?.text === "string" && line.text,
    );
    if (lines.length) return { lines, reason: null };
    const reason = typeof parsed?.reason === "string" && parsed.reason ? parsed.reason : "empty";
    return { lines, reason };
  } catch (error) {
    return { lines: [], reason: error?.name === "TimeoutError" || error?.name === "AbortError" ? "timeout" : "error" };
  }
}
