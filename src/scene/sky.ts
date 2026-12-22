import * as THREE from 'three';

interface Mood {
  top: string;
  horizon: string;
  sun: string;
  sunPower: number;
  hemiSky: string;
  hemiGround: string;
  hemiPower: number;
  environment: number;
  exposure: number;
  /** Direction of the main light. */
  from: [number, number, number];
  lamps: number;
  stars: number;
}

/** The light at three moments. Everything between them is interpolated. */
export const MOODS: [Mood, Mood, Mood] = [
  {
    top: '#5b96c4', horizon: '#dbe8ea', sun: '#ffedcf', sunPower: 5, hemiSky: '#d6e6ee', hemiGround: '#9a9468',
    hemiPower: 0.85, environment: 0.62, exposure: 1.08, from: [12, 8.5, 7], lamps: 0.12, stars: 0,
  },
  {
    top: '#4d6a94', horizon: '#f3b48a', sun: '#ff9750', sunPower: 3.6, hemiSky: '#aab6d2', hemiGround: '#7a6250',
    hemiPower: 0.8, environment: 0.42, exposure: 1.06, from: [15, 4.2, 9], lamps: 0.62, stars: 0.06,
  },
  {
    top: '#0d1b33', horizon: '#3d5d7c', sun: '#a9c6f5', sunPower: 1.9, hemiSky: '#5a7bab', hemiGround: '#27302f',
    hemiPower: 0.95, environment: 0.15, exposure: 1.15, from: [-7, 10, 14], lamps: 1, stars: 1,
  },
];

export function moodAt(t: number) {
  const [a, b, k] = t < 0.5 ? [MOODS[0], MOODS[1], t * 2] : [MOODS[1], MOODS[2], (t - 0.5) * 2];
  const s = k * k * (3 - 2 * k);
  const color = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), s);
  const number = (x: number, y: number) => x + (y - x) * s;
  return {
    top: color(a.top, b.top),
    horizon: color(a.horizon, b.horizon),
    sun: color(a.sun, b.sun),
    sunPower: number(a.sunPower, b.sunPower),
    hemiSky: color(a.hemiSky, b.hemiSky),
    hemiGround: color(a.hemiGround, b.hemiGround),
    hemiPower: number(a.hemiPower, b.hemiPower),
    environment: number(a.environment, b.environment),
    exposure: number(a.exposure, b.exposure),
    from: new THREE.Vector3(...a.from).lerp(new THREE.Vector3(...b.from), s),
    lamps: number(a.lamps, b.lamps),
    stars: number(a.stars, b.stars),
  };
}

export function createSky() {
  const uniforms = {
    top: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    stars: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 glow;
      uniform vec3 sunDirection;
      uniform float stars;
      varying vec3 vDirection;

      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

      void main() {
        vec3 d = normalize(vDirection);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 color = mix(horizon, top, pow(h, 0.52));
        float sun = max(dot(d, normalize(sunDirection)), 0.0);
        color += glow * (pow(sun, 6.0) * 0.16 + pow(sun, 60.0) * 0.28) * (1.0 - stars * 0.75);
        if (stars > 0.01 && d.y > 0.03) {
          vec3 cell = floor(d * 170.0);
          float seed = hash(cell);
          vec3 centre = (cell + 0.5) / 170.0;
          float point = smoothstep(0.0024, 0.0002, length(d * 1.0 - normalize(centre)));
          color += vec3(0.85, 0.92, 1.0) * step(0.984, seed) * point * stars * smoothstep(0.03, 0.4, d.y) * (0.4 + fract(seed * 91.0));
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(130, 40, 24), material);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return { mesh, uniforms, dispose: () => { mesh.geometry.dispose(); material.dispose(); } };
}
