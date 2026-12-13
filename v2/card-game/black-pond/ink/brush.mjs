// Draw in shot coordinates. Pressure follows the original curve even when
// another layer hides part of the mark. No screen-space noise or frame seed.
export function ink(ctx, d, fill, stroke, width = 1) {
  const path = typeof d === "string" ? new Path2D(d) : d;
  if (ctx.pencil) {
    // Let the paper mask previously drawn features at a filled silhouette.
    // Keep a light construction line for shadow shapes and uninked folds.
    if (fill) {
      ctx.fillStyle = stroke ? "#f6edd9" : "#90796921";
      ctx.fill(path);
    }
    ctx.strokeStyle = stroke ? "#433044" : "#66566675";
    ctx.lineWidth = stroke ? Math.min(2.3, width) : 0.65;
    ctx.stroke(path);
    return;
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(path);
  }
  if (stroke && width > 0) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke(path);
  }
}

export function trace(ctx, points, color) {
  // [x, y, full width] samples along a stroke, from
  // one end to the other. A single ribbon avoids seams in translucent paint.
  if (points.length < 2) return;
  const ribbon = new Path2D();
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < points.length; i++) {
      const j = pass ? points.length - 1 - i : i;
      const [x, y, w] = points[j];
      const a = points[Math.max(0, j - 1)],
        b = points[Math.min(points.length - 1, j + 1)];
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      const k = ((pass ? -1 : 1) * w * 0.5) / (Math.hypot(dx, dy) || 1);
      const u = x - dy * k,
        v = y + dx * k;
      if (!i && !pass) ribbon.moveTo(u, v);
      else ribbon.lineTo(u, v);
    }
  }
  ribbon.closePath();
  ctx.fillStyle = ctx.pencil ? "#443449c7" : color;
  ctx.fill(ribbon);
}

export function cubic(ctx, color, a, b, c, d, steps = 20) {
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps,
      t = 1 - u;
    points.push(
      a.map(
        (p, k) =>
          t * t * t * p +
          3 * t * t * u * b[k] +
          3 * t * u * u * c[k] +
          u * u * u * d[k],
      ),
    );
  }
  trace(ctx, points, color);
}
