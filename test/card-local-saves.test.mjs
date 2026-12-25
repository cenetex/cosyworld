import { it, expect } from "vitest";
import { createLocalBackups } from "../v2/card-game/local-saves.mjs";

function storage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}
const validate = (text) => {
  if (!JSON.parse(text).schema) throw Error("Invalid save");
};

it("restores a file into a fresh browser and retries an interrupted backup", async () => {
  const disk = { revision: 1, save: '{"schema":7,"turn":4}' };
  const local = storage();
  let fail = false;
  const fetcher = async (_url, options) => {
    if (options) {
      if (fail) throw Error("Offline");
      const data = JSON.parse(options.body);
      expect(data.revision).toBe(disk.revision);
      disk.revision++;
      disk.save = data.save;
    }
    return Response.json(disk);
  };
  const first = createLocalBackups({
    slot: "table",
    storage: local,
    fetcher,
    validate,
  });
  await first.restore();
  expect(local.getItem("table")).toBe(disk.save);
  fail = true;
  const next = '{"schema":7,"turn":5}';
  local.setItem("table", next);
  expect(await first.queue(next)).toBe(false);
  fail = false;
  const afterRestart = createLocalBackups({
    slot: "table",
    storage: local,
    fetcher,
    validate,
  });
  await afterRestart.restore();
  expect(disk.save).toBe(next);
  expect(disk.revision).toBe(2);
});

it("keeps a conflicting copy and reports the stale write", async () => {
  const local = storage();
  const errors = [];
  const backups = createLocalBackups({
    slot: "table",
    storage: local,
    validate,
    onError: (message) => errors.push(message),
    fetcher: async (_url, options) =>
      Response.json(
        { revision: 2, save: '{"schema":7}' },
        { status: options ? 409 : 200 },
      ),
  });
  await backups.restore();
  const text = '{"schema":7,"turn":9}';
  expect(await backups.queue(text)).toBe(false);
  expect(local.getItem("table.conflict")).toBe(text);
  expect(errors[0]).toContain("Another window");
});

it("validates a saved file before replacing the browser copy", async () => {
  const local = storage();
  local.setItem("table", '{"schema":7}');
  const backups = createLocalBackups({
    slot: "table",
    storage: local,
    validate,
    fetcher: async () => Response.json({ revision: 1, save: "{}" }),
  });
  await expect(backups.restore()).rejects.toThrow("Invalid save");
  expect(local.getItem("table")).toBe('{"schema":7}');
});

it("recovers from corrupt backup metadata and allows manual replace after 409", async () => {
  const local = storage();
  local.setItem("table.local-backup", "{not-json");
  let server = { revision: 2, save: '{"schema":7,"turn":2}' };
  const fetcher = async (_url, init) => {
    if (!init) return Response.json(server);
    const body = JSON.parse(init.body);
    if (body.revision !== server.revision)
      return new Response("conflict", { status: 409 });
    server = { revision: server.revision + 1, save: body.save };
    return Response.json(server);
  };
  const errors = [];
  const backups = createLocalBackups({
    slot: "table",
    storage: local,
    validate: () => {},
    fetcher,
    onError: (msg) => errors.push(msg),
  });
  await backups.restore();
  server.revision = 5;
  expect(await backups.queue('{"schema":7,"turn":3}')).toBe(false);
  expect(errors.length).toBe(1);
  expect(await backups.replace('{"schema":7,"turn":6}')).toBe(true);
  expect(server).toEqual({ revision: 6, save: '{"schema":7,"turn":6}' });
});

it.each(["disk", "local"])("keeps both copies through a conflict, restart and choosing %s", async choice => {
  const local = storage(), errors = [];
  const turn = n => JSON.stringify({ schema: 7, turn: n });
  let disk = { revision: 1, save: turn(0) };
  const options = {
    slot: "table", storage: local, validate,
    onError: (message, copy) => errors.push([message, copy]),
    fetcher: async (_url, init) => {
      if (!init) return Response.json(disk);
      const sent = JSON.parse(init.body);
      if (sent.revision !== disk.revision) return Response.json(disk, { status: 409 });
      disk = { revision: disk.revision + 1, save: sent.save };
      return Response.json(disk);
    },
  };
  const first = createLocalBackups(options);
  await first.restore();
  disk = { revision: 2, save: turn(10) };
  for (let n = 1; n <= 3; n++) {
    local.setItem("table", turn(n));
    expect(await first.queue(turn(n))).toBe(false);
  }
  expect(errors).toEqual([[expect.stringContaining("Another window"), turn(1)]]);
  expect(disk.save).toBe(turn(10));
  const choices = [];
  await createLocalBackups({
    ...options,
    chooseSave: copies => {
      choices.push(copies);
      if (choices.length === 1) disk = { revision: 3, save: turn(11) };
      return choice;
    },
  }).restore();
  expect(choices).toEqual([10, 11].map(n => ({ disk: turn(n), local: turn(3), readable: true })));
  expect(local.getItem("table")).toBe(choice === "disk" ? turn(11) : turn(3));
  expect(disk.save).toBe(local.getItem("table"));
  expect(local.getItem("table.before-restore")).toBe(choice === "disk" ? turn(3) : turn(11));
  await createLocalBackups(options).restore();
  expect(errors).toHaveLength(1);
});

it("uses the newest pending save when a stale upload finishes late", async () => {
  let finish;
  const local = storage(), errors = [];
  const backups = createLocalBackups({
    slot: "table", storage: local, validate,
    fetcher: () => new Promise(resolve => { finish = resolve; }),
    onError: (_, copy) => errors.push(copy),
  });
  const first = backups.queue('{"schema":7,"turn":1}');
  const latest = '{"schema":7,"turn":2}';
  const second = backups.queue(latest);
  finish(new Response(null, { status: 409 }));
  expect(await Promise.all([first, second])).toEqual([false, false]);
  expect(errors).toEqual([latest]);
  expect(local.getItem("table.conflict")).toBe(latest);
});

it("can still back up after an empty pagehide flush", async () => {
  let writes = 0;
  const backups = createLocalBackups({
    slot: "table", storage: storage(), validate,
    fetcher: async () => Response.json({ revision: ++writes }),
  });
  expect(await backups.flush()).toBe(true);
  expect(await backups.queue('{"schema":7}')).toBe(true);
  expect(writes).toBe(1);
});

it("keeps the newer browser turn when the first reply is lost", async () => {
  const local = storage();
  const turn = n => JSON.stringify({ schema: 7, turn: n });
  let disk = { revision: 10, save: turn(0) };
  const options = {
    slot: "table", storage: local, validate,
    fetcher: async (_url, request) => {
      if (request) {
        const { revision, save } = JSON.parse(request.body);
        disk = { revision: revision + 1, save };
        if (revision === 10) throw Error("Lost reply");
      }
      return Response.json(disk);
    },
  };
  const first = createLocalBackups(options);
  await first.restore();
  local.setItem("table", turn(1));
  const sent = first.queue(turn(1));
  local.setItem("table", turn(2));
  await Promise.all([sent, first.queue(turn(2))]);
  expect(disk.save).toBe(turn(1));
  const choices = [];
  await createLocalBackups({ ...options, chooseSave: copies => {
    choices.push(copies);
    return "local";
  } }).restore();
  expect(choices).toEqual([{ disk: turn(1), local: turn(2), readable: true }]);
  expect(local.getItem("table")).toBe(turn(2));
  expect(local.getItem("table.before-restore")).toBe(turn(1));
  expect(disk.save).toBe(turn(2));
});
