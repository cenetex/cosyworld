export function buildThebes({ quad, box, beam, cylinder }, { docked, night }) {
  const stone = [0.297, 0.6, 0.385, 0.659];
  const block = [0.389, 0.827, 0.57, 0.904];
  const wood = [0.27, 0.476, 0.291, 0.553];
  const rope = night ? "#907050" : "#ba8a55";
  const iron = night ? "#281f24" : "#473326";
  const grade = (z) => 0.34 + Math.max(0, -z - 2) * 0.134;

  function ground(material, left, right, far, near, uv, slope) {
    const top = slope ? grade(far) : 0.34;
    const base = slope ? grade(near) : 0.34;
    quad(material, [[left, top, far], [right, top, far], [right, base, near], [left, base, near]], uv);
  }
  function waterfront() {
    const tile = [0.012, 0.826, 0.845, 0.994];
    for (let i = -2; i <= 1; i++) {
      const x = i * 8;
      for (let j = 0; j < 5; j++) {
        const z = 4.2 + 2.05 * j;
        const [u, v, s, t] = tile;
        ground("harbor", x, x + 8, z, z + 2.05, [i % 2 ? s : u, j % 2 ? t : v, i % 2 ? u : s, j % 2 ? v : t]);
      }
      box("harbor", [x + 4, 0.12, 4.31], [8, 0.42, 0.22], stone, 0.74);
    }
    for (let i = 0; i < 9; i++) {
      const z = 4.2 - 3.1 * i;
      const uv = i % 2 ? [0.213, 0.879, 0.953, 0.677] : [0.213, 0.677, 0.953, 0.879];
      ground("road", -16, -4.4, z - 3.1, z, uv, true);
      for (let k = 0; k < 3; k++) {
        const at = z - (k + 0.5) * 3.1 / 3;
        const h = grade(at) + 0.24;
        box("harbor", [-4.51, h / 2 - 0.13, at], [0.38, h + 0.26, 1.025], stone, 0.86 + 0.09 * (k % 2));
        box("harbor", [-4.51, h + 0.058, at], [0.46, 0.116, 1.02], block);
      }
    }
  }
  waterfront();
}
