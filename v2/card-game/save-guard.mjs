const REASONS = {
  transition: "That play could not be made. The world is as it was.",
  incompatible: "This save cannot be opened by this version of the game.",
  invariant: "This turn could not be saved. Your last save is kept.",
  storage: "The saved game could not be reached.",
  conflict: "The save changed in another tab.",
};

export class SaveFault extends Error {
  constructor(kind, phase, cause) {
    super(REASONS[kind], { cause });
    this.name = "SaveFault";
    this.kind = kind;
    this.phase = phase;
    this.code = `save.${kind}.${phase}`;
  }
}

const SAFE_ID = /^[a-z][a-z0-9-]{0,39}$/;
const whole = (n) => (Number.isSafeInteger(n) ? n : null);

export function saveDiagnostic(fault, { world, action, build } = {}) {
  const ids = Object.values(action || {}).filter(
    (value) => typeof value === "string" && SAFE_ID.test(value),
  );
  const cause = fault.cause;
  const check =
    typeof cause?.check === "string"
      ? cause.check
      : cause instanceof TypeError || cause instanceof RangeError
        ? `${cause.name}: ${cause.message}`
        : null;
  return {
    code: fault.code,
    check: check && check.slice(0, 160),
    schema: whole(world?.schema),
    turn: whole(world?.turn),
    revision: whole(world?.revision),
    ids: ids.slice(0, 8),
    build: typeof build === "string" ? build.slice(0, 80) : null,
  };
}

let readBack;
export function sealSave(world, { encode, read }, again = false) {
  let text;
  try {
    if (again && readBack?.read === read && JSON.stringify(world) === readBack.text)
      return readBack.text;
    text = encode(world);
  } catch (cause) {
    throw new SaveFault("invariant", "encode", cause);
  }
  try {
    if (!again || readBack?.text !== text || readBack.read !== read) read(text);
    readBack = { text, read };
  } catch (cause) {
    throw new SaveFault("invariant", "readback", cause);
  }
  return text;
}

let lastWritten;
const headOf = (text) => {
  if (lastWritten?.text === text) return lastWritten.head;
  const { run, revision } = JSON.parse(text);
  return { run, revision };
};
const sameRun = (a, b) =>
  a.run?.seed === b.run?.seed && a.run?.id === b.run?.id;

export function canAdoptSave(world, next, saved, oldValue) {
  if (!sameRun(world, next) || !Number.isSafeInteger(next.revision)) return false;
  return next.revision > world.revision ||
    (next.revision === world.revision && !!saved && saved === oldValue &&
      JSON.parse(saved).revision === world.revision);
}

export function writeSave(storage, key, world, codec, expected, mode = "play") {
  const text = sealSave(world, codec, true);
  try {
    const current = expected === undefined ? storage.getItem(key) : expected;
    if (current !== null && mode !== "reset" && mode !== "migrate" && Number.isSafeInteger(world.revision)) {
      const stored = headOf(current);
      if (!sameRun(world, stored) || !Number.isSafeInteger(stored.revision) ||
          stored.revision > world.revision ||
          (stored.revision === world.revision && expected === undefined && current !== text))
        throw new SaveFault("conflict", "write");
    }
    if (storage.getItem(key) !== current) throw new SaveFault("conflict", "write");
    if (mode === "reset" && current !== null) {
      const backup = `${key}.bak`;
      const previous = storage.getItem(backup);
      storage.setItem(backup, current);
      try {
        if (storage.getItem(key) !== current) throw new SaveFault("conflict", "write");
        storage.setItem(key, text);
      } catch (error) {
        if (storage.getItem(backup) === current) {
          if (previous === null) storage.removeItem(backup);
          else storage.setItem(backup, previous);
        }
        throw error;
      }
    } else storage.setItem(key, text);
  } catch (cause) {
    throw faultOf(cause, "storage", "write");
  }
  lastWritten = { text, head: { run: world.run && { ...world.run }, revision: world.revision } };
  return text;
}

const isQuotaError = (error) => {
  const cause = error instanceof SaveFault ? error.cause : error;
  return Boolean(
    cause &&
      (cause.name === "QuotaExceededError" ||
        cause.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
        cause.code === 22 ||
        cause.code === 1014),
  );
};

export function persistSave(
  storage,
  key,
  world,
  codec,
  expected,
  mode = "play",
  { clearCache } = {},
) {
  try {
    return writeSave(storage, key, world, codec, expected, mode);
  } catch (error) {
    if (error?.code !== "save.storage.write" || !isQuotaError(error))
      throw error;
    let freed = Boolean(clearCache?.());
    if (freed) {
      try {
        return writeSave(storage, key, world, codec, expected, mode);
      } catch (retryError) {
        if (
          retryError?.code !== "save.storage.write" ||
          !isQuotaError(retryError)
        )
          throw retryError;
      }
    }
    const backup = `${key}.bak`;
    if (storage.getItem(backup) !== null) {
      storage.removeItem?.(backup);
      freed = true;
    }
    if (mode === "reset")
      return writeSave(storage, key, world, codec, expected, "migrate");
    if (!freed) throw error;
    return writeSave(storage, key, world, codec, expected, mode);
  }
}

export function openSave(text, { read, schema }) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (cause) {
    throw new SaveFault("incompatible", "parse", cause);
  }
  if (parsed?.schema !== schema)
    throw new SaveFault("incompatible", "schema", null);
  try {
    return read(text);
  } catch (cause) {
    throw new SaveFault("incompatible", "rules", cause);
  }
}

export const faultOf = (error, kind, phase) =>
  error instanceof SaveFault ? error : new SaveFault(kind, phase, error);

export const loadFault = (error, text) =>
  faultOf(error, text ? "incompatible" : "storage", "load");

export function attemptPlay(step, codec) {
  let result;
  try {
    result = step();
  } catch (cause) {
    result = { fault: new SaveFault("transition", "play", cause) };
  }
  if (result.ok)
    try {
      if (result.saved) readBack = { text: result.saved, read: codec.read };
      else result.saved = sealSave(result.state, codec);
    } catch (cause) {
      result = { fault: new SaveFault("transition", "successor", cause) };
    }
  return result.fault
    ? { ok: false, error: result.fault.message, fault: result.fault }
    : result;
}
