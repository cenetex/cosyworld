// A repeating two-channel normal map shared by all coats. The pattern is
// sampled in bind space so creases travel with the elbow or knee.
export function weave(gl, uniforms) {
  const n = 128;
  const slopes = new Uint8Array(n * n * 2);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x * 2 * Math.PI) / n,
        v = (y * 2 * Math.PI) / n;
      const fold = 4 * v + 1.4 * Math.sin(2 * u) + 0.7 * Math.sin(v + u);
      const weaveX = Math.sin(19 * u) * Math.cos(18 * v);
      const weaveY = Math.sin(18 * v) * Math.cos(19 * u);
      const at = 2 * (y * n + x);
      slopes[at] = 128 + 28 * weaveX + 30 * Math.cos(fold) * Math.cos(2 * u);
      slopes[at + 1] =
        128 + 25 * weaveY + 70 * Math.cos(fold) + 22 * Math.cos(2 * fold);
    }
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RG8,
    n,
    n,
    0,
    gl.RG,
    gl.UNSIGNED_BYTE,
    slopes,
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.uniform1i(uniforms.weaveMap, 2);
  gl.activeTexture(gl.TEXTURE0);
}
