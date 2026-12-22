/** Small seeded generator, so the forest and the boards look the same on every visit. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 2D value noise in the range 0..1. */
export function noise2(x: number, y: number) {
  const cell = (cx: number, cy: number) => {
    const s = Math.sin(cx * 127.1 + cy * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const top = cell(ix, iy) * (1 - ux) + cell(ix + 1, iy) * ux;
  const bottom = cell(ix, iy + 1) * (1 - ux) + cell(ix + 1, iy + 1) * ux;
  return top * (1 - uy) + bottom * uy;
}
