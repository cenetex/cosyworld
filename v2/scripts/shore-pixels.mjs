export async function measureCast(canvas) {
  const gl = canvas.getContext("webgl2");
  const { width, height } = canvas;
  async function pixels() {
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise(requestAnimationFrame);
    const result = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, result);
    if (gl.getError() !== gl.NO_ERROR) throw new Error("WebGL error while reading shore");
    return result;
  }
  const before = await pixels();
  const changes = [];
  for (const figure of document.querySelectorAll("[data-shore-model]")) {
    const old = figure.getAttribute("aria-hidden");
    figure.setAttribute("aria-hidden", "true");
    const after = await pixels();
    if (old === null) figure.removeAttribute("aria-hidden");
    else figure.setAttribute("aria-hidden", old);
    const rect = figure.getBoundingClientRect();
    const left = (rect.x + rect.width * 0.5) / canvas.clientWidth;
    const sole = (rect.y + rect.height * 0.88) / canvas.clientHeight;
    let body = 0,
      reflection = 0,
      pigment = 0;
    for (let i = 0; i < before.length; i += 4) {
      const x = ((i / 4) % width) / width,
        y = 1 - Math.floor(i / 4 / width) / height;
      if (Math.abs(x - left) > 0.085) continue;
      const delta =
        Math.abs(before[i] - after[i]) +
        Math.abs(before[i + 1] - after[i + 1]) +
        Math.abs(before[i + 2] - after[i + 2]);
      if (delta < 38) continue;
      if (y < sole - 0.03) {
        body++;
        const low = Math.min(before[i], before[i + 1], before[i + 2]);
        const high = Math.max(before[i], before[i + 1], before[i + 2]);
        if (low < 170 && high - low > Math.min(20, Math.max(8, high * 0.3))) pigment++;
      }
      if (y > sole + 0.14) reflection++;
    }
    changes.push({ id: figure.dataset.shoreModel, body, reflection, pigment });
  }
  await pixels();
  return changes;
}
