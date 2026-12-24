import { panelEnds } from "./render/portrait-ink.mjs";
import { pressHair, tie, wearer, wraps } from "./render/head-wraps.mjs";
import { curseSet, curseWear, gauge } from "./render/curse-wear.mjs";

export function wrapKit(gl, mesh, slot, update) {
  const tied = new Map(), first = slot.baseVertex ?? 0;
  const sets = new Map();
  let head, body, active = [], tucked = null, facing = null;

  function build(piece) {
    const { lean } = piece, [bone, under] = (piece.bones ?? ["Head", "Head"]).map((name) => mesh.names.indexOf(name));
    const count = piece.position.length / 3;
    const vao = gl.createVertexArray(), buffers = [];
    const bind = (location, data, size, type, normalized = false, usage = gl.STATIC_DRAW) => {
      const buffer = gl.createBuffer();
      buffers.push(buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, type, normalized, 0, 0);
      return buffer;
    };
    const every = (values) => Int8Array.from({ length: 4 * count }, (_, i) => values[i % 4]);
    gl.bindVertexArray(vao);
    const moving = [piece.position, piece.normal].map((data, i) => [bind(i, data, 3, gl.FLOAT, false, gl.DYNAMIC_DRAW), data]);
    bind(2, piece.color, 3, gl.FLOAT);
    bind(3, new Uint8Array(every([bone, under, 0, 0])), 4, gl.UNSIGNED_BYTE);
    bind(4, lean ? Uint8Array.from({ length: 4 * count }, (_, i) => [255 - Math.round(255 * lean[i >> 2]), Math.round(255 * lean[i >> 2]), 0, 0][i % 4]) : new Uint8Array(every([-1, 0, 0, 0])), 4, gl.UNSIGNED_BYTE, true);
    bind(6, piece.rest ?? piece.position, 3, gl.FLOAT);
    bind(7, new Uint8Array(4 * count), 4, gl.UNSIGNED_BYTE);
    bind(8, piece.fibers ?? every([90, 0, 0, -80]), 4, gl.BYTE, true);
    bind(9, piece.lanes, 4, gl.BYTE, true);
    const order = gl.createBuffer();
    buffers.push(order);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, piece.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {
      piece,
      upload() {
        for (const [buffer, data] of moving) {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        }
      },
      strokes: () => [{ material: 0, vao, count, paths: piece.paths.map((path) => ({ kind: "wrap", color: "#4a2a22", ...path })) }],
      draw(part, offset) {
        gl.bindVertexArray(vao);
        gl.uniform1i(part, 0);
        gl.uniform1i(offset, panelEnds.lids);
        gl.drawElements(gl.TRIANGLES, piece.indices.length, gl.UNSIGNED_SHORT, 0);
        gl.uniform1i(offset, 0);
        gl.bindVertexArray(null);
      },
      dispose() {
        for (const buffer of buffers) gl.deleteBuffer(buffer);
        gl.deleteVertexArray(vao);
      },
    };
  }

  function curses(key, names, under, turn) {
    if (!sets.has(key)) {
      body ??= gauge(mesh);
      const level = Float32Array.from(head.strands, (_, i) => head.polar[3 * i + 1]);
      sets.set(key, curseSet(body, head, names, under.map(({ piece }) => piece), turn).map((piece) => {
        const { most } = piece;
        return build({ ...piece, ...(most && { hold: (i, r = Infinity) => Math.min(r, most[i]), raised: level }) });
      }));
    }
    return sets.get(key);
  }

  function dress(names, turn) {
    const cursed = curseWear.filter((name) => names.includes(name));
    const wanted = names.filter((name) => Object.hasOwn(wraps, name)).concat(cursed);
    if (turn === undefined) turn = facing;
    if (turn === facing && wanted.length === active.length && wanted.every((name, i) => name === active[i].piece.name)) return false;
    if (wanted.length && head === undefined) head = wearer(mesh);
    const last = active;
    facing = turn;
    active = head ? wanted.slice(0, wanted.length - cursed.length).map((name) => {
      if (!tied.has(name)) tied.set(name, build(tie(head, name)));
      return tied.get(name);
    }) : [];
    if (head && cursed.length) active = active.concat(curses([...wanted, turn].join(), cursed, active, turn));
    return last.length + active.length > 0;
  }

  function fit(face) {
    if (!head) return;
    const veil = active.find(({ piece }) => piece.tail?.length)?.piece ?? null;
    if (veil !== tucked) {
      for (const [piece, on] of [[tucked, false], [veil, true]]) if (piece) {
        const { tail } = piece, from = 3 * (tail[0] - first), points = slot.full.slice(from, 3 * (tail.at(-1) + 1 - first));
        tail.forEach((i, n) => points.set(on ? piece.tucked.slice(3 * n, 3 * n + 3) : mesh.positions.subarray(3 * i, 3 * i + 3), 3 * (i - tail[0])));
        update(slot, 4 * from, points);
      }
      tucked = veil;
    }
    const pieces = active.map(({ piece }) => piece).filter((piece) => piece.hold);
    for (const { piece, upload } of active) {
      if (!piece.fit) continue;
      piece.fit(face);
      upload();
    }
    for (const piece of pieces) piece.press?.(face);
    const { strands } = head, start = 3 * (strands[0] - first);
    if (!strands.length) return;
    const hair = slot.full.slice(start, 3 * (strands.at(-1) + 1 - first));
    if (pressHair(head, pieces, hair, strands[0])) update(slot, 4 * start, hair);
  }

  return {
    dress, fit,
    get worn() { return active; },
    get bare() { return active.some(({ piece }) => piece.glasses); },
    dispose() { for (const piece of [...tied.values(), ...[...sets.values()].flat()]) piece.dispose(); },
  };
}
