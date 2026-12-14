export const tau = Math.PI * 2;

export function dice(seed) {
  let n = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  n ^= n >>> 15;
  return (a = 0, b = 1) => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return a + ((b - a) * n) / 4294967296;
  };
}

export function paint(ctx, seed, colors) {
  const random = dice(seed);
  const box = (c, ...r) => {
    ctx.fillStyle = c;
    ctx.fillRect(...r);
  };
  function path(c, points, width = 0) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    if (width) {
      ctx.strokeStyle = c;
      ctx.lineWidth = width;
      ctx.stroke();
    } else {
      ctx.fillStyle = c;
      ctx.fill();
    }
  }
  function oval(c, x, y, rx, ry = rx, turn = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, tau);
    ctx.fillStyle = c;
    ctx.fill();
  }
  function stops(g, shades) {
    shades.forEach((c, i) => g.addColorStop(i / (shades.length - 1), c));
    return g;
  }
  const wash = (y, end, ...shades) =>
    stops(ctx.createLinearGradient(0, y, 0, end), shades);
  function glow(x, y, r, ...shades) {
    const g = stops(ctx.createRadialGradient(x, y, 0, x, y, r), shades);
    box(g, x - r, y - r, 2 * r, 2 * r);
  }
  ctx.lineJoin = ctx.lineCap = "round";
  return { ctx, ...colors, box, path, oval, wash, glow, random };
}

export function palette(light, place) {
  const colors = {
    dawn: ["#458dcc", "#9edcef", "#ffdbad", "#8f94c1", "#b5b2ce", "#fff5d7", "#89b1ca", "#587f9d", "#2b526b", "#1e2d4b", "#fffbb4"],
    dusk: ["#3f4888", "#e48689", "#ffcb83", "#927197", "#cc889c", "#ffe2a8", "#b97c91", "#795782", "#403d68", "#221d3a", "#ffe480"],
    night: ["#10132f", "#254477", "#5a95ab", "#1d2c54", "#344877", "#93bfd4", "#32547c", "#263861", "#162746", "#0c122d", "#fff7c5"],
  };
  const blue = place === "harbor" && light !== "night";
  const [top, mid, rim, shade, bell, edge, far, hill, grove, ink, lamp] = colors[light];
  return {
    light, night: light === "night", top: blue ? "#1367ad" : top, mid: blue ? "#69c7eb" : mid,
    rim: blue ? "#f7ecd2" : rim, shade: blue ? "#789cca" : shade, bell: blue ? "#b4d4ed" : bell,
    edge: blue ? "#fff8ea" : edge, far: blue ? "#6295b8" : far, hill: blue ? "#427598" : hill,
    grove: blue ? "#28516c" : grove, ink, lamp,
  };
}
