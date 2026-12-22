import { objectModel } from "./realms/pond-world.mjs";
import { strokePart } from "./render/surface-ink.mjs";
import { kiteArt } from "./kite-art.mjs";
import { cross, geometry, sub, unit } from "./rites-mesh.mjs";
import { activeWeapon, shieldOfGuard, variantOf, wearsShield } from "./rules.mjs";
import { rgb } from "./shore-terrain.mjs";

export function propMount(item) {
  if (item.endsWith("-shield") || item === "greek-ion-gorgon")
    return { bone: "Forearm.L", scale: .66, rot: [0, 0], offset: [0, 0, 0], weapon: "shield" };
  if (item === "greek-strung-bow" || item === "greek-story-sophocles-philoctetes-object")
    return { bone: "Hand.L", scale: .92, rot: [0, Math.PI / 2], offset: [0, 0, 0], weapon: "bow" };
  if (item === "greek-guards-spear")
    return { bone: "Hand.R", scale: 1.24, rot: [0, 0], offset: [0, 0, 0], weapon: "spear" };
  if (/(?:^|-)(?:oar|shovel|ajax-tools|willows-paddle)$/.test(item))
    return { bone: "Hand.R", scale: 1.24, rot: [-.26, 0], offset: [0, .06, 0] };
  if (/(?:^|-)(?:staff|spear|wand|bacchae-object)$/.test(item))
    return { bone: "Hand.R", scale: 1.24, rot: [2.88, 0], offset: [0, .06, 0] };
  if (item === "greek-heralds-wand")
    return { bone: "Hand.R", scale: .92, rot: [2.88, 0], offset: [0, .06, 0] };
  if (item === "greek-jurors-pay")
    return { bone: "Grip", scale: .15, rot: [0, 0], offset: [0, 0, 0] };
  return { bone: "Grip", scale: .36, rot: [0, 0], offset: [0, 0, 0] };
}

const palm = (hand, depth = .095) => [0,1,2].map(i => hand[12+i] + depth * hand[4+i]);
const toward = (a,b,t) => a.map((v,i) => v + (b[i]-v)*t);
const axes = (origin,x,y,z) => new Float32Array([...x,0,...y,0,...z,0,...origin,1]);
const up = [0,1,0], right = [1,0,0], front = [0,0,1];

function along(a,b) {
  const z = sub(b,a);
  const x = unit(cross(Math.abs(z[1]) > .95 * Math.hypot(...z) ? right : up,z));
  return axes(a,x,unit(cross(z,x)),z);
}

function weaponMatrix(weapon,bone,model,combat) {
  if (weapon === "bow") return axes(palm(bone),right,up,front);
  if (weapon === "spear") {
    const hand = palm(bone,.045);
    const advance = combat?.weapon === "spear" ? combat.thrust : 0;
    const ready = combat?.weapon === "spear" ? [0,.26,1] : [-.4,1,.12];
    const aim = unit(toward(ready,sub([0,1.26,2.04],hand),advance));
    const side = unit(cross(up,aim)).map(v => v*.75);
    return axes(hand,side,aim.map(v => v*1.51),cross(side,aim));
  }
  const wrist = model.bone("Hand.L");
  const block = combat?.block ?? 0;
  const normal = unit([combat ? .42-.29*block : .45,.07,1]);
  const x = unit(cross(up,normal));
  const at = normal.map((n,i) => .155*n + .32*bone[12+i] + .68*(wrist ?? bone)[12+i]);
  return axes(at,x,cross(normal,x),normal);
}

function archery(parts,model,bow,combat,cached) {
  const hand = model.bone("Hand.R");
  const origin = Array.from(bow.slice(12,15));
  const offset = (h,z) => [origin[0],origin[1]+h,origin[2]+z];
  const release = combat?.weapon === "bow" ? combat.release ?? -1 : -1;
  const pulled = hand && combat?.weapon === "bow" ? combat.draw : 0;
  const rest = offset(0,-.322);
  const nock = pulled ? toward(rest,palm(hand),Math.min(1,pulled*3)) : rest;
  for (const side of [-1,1]) {
    const tip = offset(side*.46,-.322);
    parts.push({...cached("@cord",""),matrix:along(tip,toward(nock,rest,combat?.loose ?? 0))});
  }
  if (!pulled && release < 0) return;
  const pass = offset(.043,0);
  const target = [0,1.32,2.44];
  const flight = Math.max(0,release);
  const start = toward(nock,sub(target,[0,0,.87]),flight);
  start[1] += .075*Math.sin(Math.PI*flight);
  const axis = unit(toward(unit(sub(pass,nock)),[0,-.16,1],flight));
  parts.push({...cached("@arrow",""),matrix:along(start,start.map((v,i) => v+axis[i]))});
}

function bowPart(item,mesh) {
  if (item === "@cord") mesh.rod([0,0,0],[0,0,1],.0047,.0047,0xffe4ad,5);
  else {
    mesh.rod([0,0,0],[0,0,.8],.011,.009,0xba753c,7);
    mesh.rod([0,0,.77],[0,0,.87],.037,.001,0xd6edfa,5);
    for (const y of [-.036,.036]) mesh.tri([0,0,.025],[0,y,.01],[0,0,.15],0xf9b549);
  }
}

export function actorProps(world, id, held) {
  const props = [];
  const shield = wearsShield(world, id) && shieldOfGuard(id);
  if (shield) props.push({ item: shield, variant: "", slot: "shield" });
  if (held && held !== "lamp" && held !== shield)
    props.push({ item: held, variant: kiteArt(world, held) ?? variantOf(world, held) ?? "", slot: "held" });
  return props;
}

export function stageProps(world, id, held, covered) {
  const all = actorProps(world, id, held);
  const props = all.filter(({ item }) => !covered(item));
  if (props.length === all.length) return { props };
  const weapon = activeWeapon(world, id);
  const combatProps = all.filter(p => props.includes(p) || p.slot === "shield" ||
    (weapon && propMount(p.item).weapon === weapon));
  return { props, combatProps };
}

function centroid(triangles) {
  const center = [0, 0, 0];
  for (const [a, b, c] of triangles)
    for (let i = 0; i < 3; i++) center[i] += a[i] + b[i] + c[i];
  return center.map(n => n / (triangles.length * 3));
}

function transform({ scale, rot: [pitch, yaw], offset: [u, v, w] }, [gx, gy, gz]) {
  const c = Math.cos(pitch), s = Math.sin(pitch), r = Math.cos(yaw), t = Math.sin(yaw);
  return ([a, b, d]) => {
    const x = a - gx, y = b - gy, z = d - gz, depth = y * s + z * c;
    return [u + scale * (x * r + depth * t), v + scale * (y * c - z * s), w + scale * (depth * r - x * t)];
  };
}

export function propKit(gl, bind) {
  const cache = new Map();
  let white;

  function build(item, variant) {
    const extra = item === "@cord" || item === "@arrow";
    const shape = extra ? { triangles: [], paths: [], grip: [0,0,0] } : objectModel(item, variant);
    if (!extra && !shape?.triangles.length) return null;
    const { triangles, paths, grip } = shape, mount = propMount(item);
    const point = transform(mount, grip ?? centroid(triangles));
    const faces = geometry(triangles.length || 40), palette = new Map();
    if (extra) bowPart(item,faces);
    if (mount.weapon === "shield") {
      for (const x of [-.084,.084])
        faces.rod([x,-.08,-.045],[x,.08,-.14],.016,.016,0x774126,7);
    }
    for (const [a, b, c, k] of triangles) {
      if (!palette.has(k)) palette.set(k, rgb(k));
      faces.tri(point(a), point(b), point(c), palette.get(k));
    }
    const arrays = [], buffers = [];
    function upload(data, columns) {
      const vao = gl.createVertexArray(), buffer = gl.createBuffer();
      arrays.push(vao);
      buffers.push(buffer);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (let i = 0; i < columns; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, columns * 12, i * 12);
      }
      gl.bindVertexArray(null);
      return vao;
    }
    const vao = upload(faces.vertices(), 3), count = faces.vertices().length / 9;
    const anchors = [];
    const lines = mount.weapon === "bow" ? paths.filter(line => line.points.length !== 3) : paths;
    const strokes = lines.map(({ points, ...style }, i) => ({
      ...style, kind: "lamp", id: item + "-" + i,
      points: points.map(p => anchors.push(point(p)) - 1),
    }));
    const mesh = { anchors: ids => upload(new Float32Array(ids.flatMap(i => anchors[i])), 1) };
    const ink = bind(strokes.length ? [strokePart(0, mesh, strokes)] : []);
    if (!white) {
      white = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, white);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4).fill(255));
    }
    return {
      item, ink, bone: mount.bone, weapon: mount.weapon,
      draw(part) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, white);
        gl.bindVertexArray(vao);
        for (const i of [3, 4, 5, 8]) gl.vertexAttrib4f(i, 0, 0, 0, 0);
        gl.uniform1i(part, 0);
        gl.drawArrays(gl.TRIANGLES, 0, count);
        gl.bindVertexArray(null);
      },
      dispose() {
        ink.dispose();
        for (const vao of arrays) gl.deleteVertexArray(vao);
        for (const buffer of buffers) gl.deleteBuffer(buffer);
      },
    };
  }

  function cached(item, variant) {
    const key = item + ":" + variant;
    const entry = cache.has(key) ? cache.get(key) : build(item, variant);
    cache.delete(key);
    cache.set(key, entry);
    if (cache.size > 16) {
      const oldest = cache.keys().next().value;
      cache.get(oldest)?.dispose();
      cache.delete(oldest);
    }
    return entry;
  }

  function mounted(model, grip, props = [], combat) {
    const parts = [];
    parts.hasHeld = false;
    for (const { item, variant, slot } of props) {
      const entry = cached(item, variant);
      if (!entry) continue;
      const bone = entry.bone === "Grip" ? grip : model.bone(entry.bone);
      if (!bone) continue;
      const matrix = entry.weapon ? weaponMatrix(entry.weapon,bone,model,combat) : bone;
      parts.push({ ...entry, matrix });
      if (entry.weapon === "bow" && (item === "greek-strung-bow" || combat?.weapon === "bow"))
        archery(parts,model,matrix,combat,cached);
      if (slot === "held") parts.hasHeld = true;
    }
    return parts;
  }
  mounted.dispose = () => {
    for (const entry of cache.values()) entry?.dispose();
    cache.clear();
    if (white) gl.deleteTexture(white);
    white = null;
  };
  return mounted;
}
