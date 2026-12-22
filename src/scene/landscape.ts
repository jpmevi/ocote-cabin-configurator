import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise2, seeded } from './random';

const UP = new THREE.Vector3(0, 1, 0);

/** Ground height. Flat where the cabin stands, rolling further out. */
export function groundAt(x: number, z: number) {
  const distance = Math.hypot(x, z * 1.15);
  const rise = THREE.MathUtils.smoothstep(distance, 8.5, 34);
  return (noise2(x * 0.09 + 20, z * 0.09 + 4) - 0.36) * 5.4 * rise + (noise2(x * 0.5, z * 0.5) - 0.5) * 0.09;
}

function paint(geometry: THREE.BufferGeometry, color: (y: number, i: number) => THREE.Color) {
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) color(position.getY(i), i).toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function pine(seed: number) {
  const random = seeded(seed);
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.05, 0.13, 2.4, 6).translate(0, 1.2, 0).toNonIndexed();
  parts.push(paint(trunk, () => new THREE.Color('#4b3a2c')));
  const layers = 8;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const radius = 1.18 * Math.pow(1 - t, 0.85) + 0.13;
    const height = 1.15 - t * 0.35;
    const cone = new THREE.ConeGeometry(radius, height, 11, 1, true);
    const p = cone.attributes.position;
    for (let k = 0; k < p.count; k++) {
      if (p.getY(k) > 0) continue;
      // Alternate long and short tips so the edge reads as branches.
      const reach = (k % 2 ? 0.7 : 1.12) + random() * 0.14;
      p.setXYZ(k, p.getX(k) * reach, p.getY(k) - (k % 2 ? 0 : 0.13), p.getZ(k) * reach);
    }
    cone.rotateY(random() * 6).translate((random() - 0.5) * 0.06, 1.15 + t * 4.3, 0);
    const flat = cone.toNonIndexed();
    const y = 1.15 + t * 4.3;
    const low = new THREE.Color('#24392b');
    const high = new THREE.Color('#5f7a4f');
    parts.push(paint(flat, (py) => low.clone().lerp(high, THREE.MathUtils.clamp((py - y) / height + 0.35 + t * 0.3, 0, 1))));
  }
  const merged = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }))!;
  merged.computeVertexNormals();
  parts.forEach((g) => g.dispose());
  return merged;
}

function grassTuft() {
  const random = seeded(3);
  const vertices: number[] = [];
  const shades: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = random() * Math.PI * 2;
    const lean = 0.05 + random() * 0.09;
    const h = 0.07 + random() * 0.1;
    const [cx, cz] = [Math.cos(a) * 0.05, Math.sin(a) * 0.05];
    const [nx, nz] = [-Math.sin(a) * 0.012, Math.cos(a) * 0.012];
    const tip = [cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean];
    // Both windings, so each side keeps the upward normal.
    vertices.push(cx - nx, 0, cz - nz, cx + nx, 0, cz + nz, ...tip, cx + nx, 0, cz + nz, cx - nx, 0, cz - nz, ...tip);
    for (let side = 0; side < 2; side++) shades.push(0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1.2, 1.2, 1.2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  // Point normals up so the blades take the same light as the ground.
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(vertices.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

export function buildLandscape({ light }: { light: boolean }) {
  const group = new THREE.Group();
  const random = seeded(42);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T) => {
    disposables.push(item);
    return item;
  };

  // Ground
  const ground = keep(new THREE.PlaneGeometry(150, 150, light ? 90 : 150, light ? 90 : 150).rotateX(-Math.PI / 2));
  const p = ground.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, groundAt(p.getX(i), p.getZ(i)));
  const moss = new THREE.Color('#6a7a45');
  const dry = new THREE.Color('#a39a63');
  const earth = new THREE.Color('#82734f');
  paint(ground, (_, i) => {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const n = noise2(x * 0.22, z * 0.22) * 0.65 + noise2(x * 1.1, z * 1.1) * 0.35;
    const color = moss.clone().lerp(dry, THREE.MathUtils.smoothstep(n, 0.3, 0.75));
    return color.lerp(earth, THREE.MathUtils.smoothstep(7 - Math.hypot(x * 0.75, z), 0, 5) * 0.4);
  });
  ground.computeVertexNormals();
  const groundMesh = new THREE.Mesh(ground, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();

  // Grass, denser near the cabin
  const blades = light ? 4200 : 12000;
  const grass = keep(new THREE.InstancedMesh(
    keep(grassTuft()),
    keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })),
    blades,
  ));
  grass.receiveShadow = true;
  for (let i = 0; i < blades; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 2 + Math.pow(random(), 0.72) * 19;
    const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    const underCabin = Math.abs(x) < 5.2 && z > -2.1 && z < 4.3;
    const onPath = Math.abs(x - pathX(z)) < 0.45 && z > 4;
    const s = underCabin || onPath ? 0 : 0.7 + random() * 1.3;
    position.set(x, groundAt(x, z) - 0.01, z);
    quaternion.setFromAxisAngle(UP, random() * 6);
    grass.setMatrixAt(i, matrix.compose(position, quaternion, scale.setScalar(s)));
    grass.setColorAt(i, color.set('#7c8748').lerp(new THREE.Color('#b8a968'), random() * 0.8));
  }
  group.add(grass);

  // Forest. The clearing stays open so no trunk crosses the camera.
  const kinds = light ? 2 : 3;
  const perKind = light ? 34 : 46;
  const bark = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, flatShading: true }));
  for (let k = 0; k < kinds; k++) {
    const trees = keep(new THREE.InstancedMesh(keep(pine(100 + k)), bark, perKind));
    trees.castShadow = true;
    for (let i = 0; i < perKind; i++) {
      const angle = ((i + random() * 0.9) / perKind) * Math.PI * 2 + k * 0.7;
      const radius = 25.5 + Math.pow(random(), 1.1) * 32;
      const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      const s = 0.95 + random() * 1.05;
      position.set(x, groundAt(x, z) - 0.15, z);
      quaternion.setFromAxisAngle(UP, random() * 6);
      trees.setMatrixAt(i, matrix.compose(position, quaternion, scale.set(s * (0.85 + random() * 0.25), s * (0.95 + random() * 0.4), s)));
      trees.setColorAt(i, color.setHSL(0.27 + random() * 0.06, 0.12 + random() * 0.12, 0.72 + random() * 0.22));
    }
    group.add(trees);
  }

  // Path and boulders
  const stone = keep(new THREE.MeshStandardMaterial({ color: '#8f8d84', roughness: 0.95, flatShading: true }));
  const slab = keep(new THREE.CylinderGeometry(0.36, 0.4, 0.09, 9));
  const slabs = keep(new THREE.InstancedMesh(slab, stone, 14));
  slabs.receiveShadow = true;
  for (let i = 0; i < 14; i++) {
    const z = 4.95 + i * 0.86;
    const x = pathX(z) + (random() - 0.5) * 0.14;
    position.set(x, groundAt(x, z) + 0.015, z);
    quaternion.setFromAxisAngle(UP, random() * 6);
    slabs.setMatrixAt(i, matrix.compose(position, quaternion, scale.set(1 + random() * 0.3, 1, 0.75 + random() * 0.2)));
  }
  group.add(slabs);
  const boulder = keep(new THREE.IcosahedronGeometry(0.5, 1));
  const bp = boulder.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const n = 0.78 + noise2(bp.getX(i) * 3 + 5, bp.getY(i) * 3 + bp.getZ(i) * 2) * 0.45;
    bp.setXYZ(i, bp.getX(i) * n, bp.getY(i) * n * 0.7, bp.getZ(i) * n);
  }
  boulder.computeVertexNormals();
  const boulders = keep(new THREE.InstancedMesh(boulder, stone, 20));
  boulders.castShadow = boulders.receiveShadow = true;
  for (let i = 0; i < 20; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 8.6 + random() * 11;
    const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    position.set(x, groundAt(x, z), z);
    quaternion.setFromAxisAngle(UP, random() * 6);
    boulders.setMatrixAt(i, matrix.compose(position, quaternion, scale.setScalar(0.35 + random() * 1.1)));
  }
  group.add(boulders);

  // Mountain silhouettes, softened by the fog
  const hills = keep(new THREE.MeshStandardMaterial({ color: '#4f655e', roughness: 1, flatShading: true }));
  for (const [radius, height, seed] of [[68, 15, 1], [96, 34, 9]] as const) {
    const segments = 110;
    const ring = keep(new THREE.CylinderGeometry(radius + 10, radius, 1, segments, 3, true));
    const rp = ring.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const a = Math.atan2(rp.getZ(i), rp.getX(i));
      const level = rp.getY(i) + 0.5;
      const peak = noise2(Math.cos(a) * 3.2 + seed, Math.sin(a) * 3.2 + seed) * 0.75 + noise2(Math.cos(a) * 11 + seed, Math.sin(a) * 11) * 0.25;
      rp.setY(i, -4 + level * (3 + peak * height));
    }
    ring.computeVertexNormals();
    const mesh = new THREE.Mesh(ring, hills);
    hills.side = THREE.DoubleSide;
    group.add(mesh);
  }

  return { group, dispose: () => disposables.forEach((d) => d.dispose()) };
}

function pathX(z: number) {
  return -0.6 + Math.sin((z - 4.4) * 0.3) * 1.3;
}
