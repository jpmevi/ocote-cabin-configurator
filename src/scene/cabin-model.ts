import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Cabin, Roof } from '@/domain/cabin';
import {
  BOARD,
  DECK_DEPTH,
  DEPTH,
  FLOOR_LEVEL,
  MODULE_LENGTH,
  WALL,
  boardSpans,
  endOpenings,
  frontOpenings,
  lengthOf,
  roomsOf,
  wallHeight,
  type Opening,
} from '@/domain/geometry';
import { WOOD_COLORS, type Materials } from './materials';
import { seeded } from './random';

interface BoardSet {
  mesh: THREE.InstancedMesh;
  position: Float32Array;
  scale: Float32Array;
  turned: Uint8Array;
  tone: Float32Array;
  delay: Float32Array;
}

export interface CabinModel {
  group: THREE.Group;
  roof: THREE.Group;
  lamps: THREE.Vector3[];
  /** 0 = boards still on the ground, 1 = built. */
  setBuilt(progress: number): void;
  /** Moves the cladding colour from one wood to another, board by board. */
  setWood(from: string, to: string, progress: number): void;
  dispose(): void;
}

const HALF_DEPTH = DEPTH / 2;

/** Joins every static mesh that shares a material. Takes the cabin from about 270 draw calls to 50. */
function mergeStatic(parent: THREE.Group, geometries: Set<THREE.BufferGeometry>) {
  parent.updateMatrixWorld(true);
  const toLocal = parent.matrixWorld.clone().invert();
  const batches = new Map<string, { sample: THREE.Mesh; parts: THREE.BufferGeometry[] }>();
  const merged: THREE.Mesh[] = [];
  parent.traverse((object) => {
    if ((object as THREE.InstancedMesh).isInstancedMesh || !(object as THREE.Mesh).isMesh) return;
    const node = object as THREE.Mesh;
    const key = `${(node.material as THREE.Material).uuid}:${node.castShadow}:${node.receiveShadow}`;
    const part = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    part.clearGroups();
    part.applyMatrix4(toLocal.clone().multiply(node.matrixWorld));
    const batch = batches.get(key) ?? { sample: node, parts: [] };
    batch.parts.push(part);
    batches.set(key, batch);
    merged.push(node);
  });
  merged.forEach((mesh) => mesh.removeFromParent());
  for (const { sample, parts } of batches.values()) {
    const geometry = mergeGeometries(parts)!;
    parts.forEach((part) => part.dispose());
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, sample.material);
    mesh.castShadow = sample.castShadow;
    mesh.receiveShadow = sample.receiveShadow;
    parent.add(mesh);
  }
}
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function shapeOf(points: [number, number][], openings: Opening[] = []) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const o of openings) {
    const [a, b, c, d] = [o.start, o.start + o.width, o.sill, o.sill + o.height];
    shape.holes.push(
      new THREE.Path([
        new THREE.Vector2(a, c),
        new THREE.Vector2(a, d),
        new THREE.Vector2(b, d),
        new THREE.Vector2(b, c),
      ]),
    );
  }
  return shape;
}

/** Turns geometry drawn on (z, y) and extruded, so the extrusion runs along x and ends at `x`. */
const alongX = (geometry: THREE.BufferGeometry, x: number) => geometry.rotateY(-Math.PI / 2).translate(x, 0, 0);

function roofProfile(roof: Roof, overhang: number, thickness: number, drop = 0): [number, number][] {
  const edge = HALF_DEPTH + overhang;
  if (roof === 'gable') {
    const slope = (wallHeight(roof, 0) - wallHeight(roof, HALF_DEPTH)) / HALF_DEPTH;
    const eave = wallHeight(roof, HALF_DEPTH) - slope * overhang - drop;
    const ridge = wallHeight(roof, 0) - drop;
    return [
      [-edge, eave],
      [0, ridge],
      [edge, eave],
      [edge, eave + thickness],
      [0, ridge + thickness],
      [-edge, eave + thickness],
    ];
  }
  if (roof === 'shed') {
    const slope = (wallHeight(roof, HALF_DEPTH) - wallHeight(roof, -HALF_DEPTH)) / DEPTH;
    const low = wallHeight(roof, -HALF_DEPTH) - slope * overhang - drop;
    const high = wallHeight(roof, HALF_DEPTH) + slope * overhang - drop;
    return [
      [-edge, low],
      [edge, high],
      [edge, high + thickness],
      [-edge, low + thickness],
    ];
  }
  const y = wallHeight(roof, 0) - drop;
  return [
    [-edge, y],
    [edge, y],
    [edge, y + thickness],
    [-edge, y + thickness],
  ];
}

export function buildCabin(cabin: Cabin, m: Materials): CabinModel {
  const length = lengthOf(cabin);
  const half = length / 2;
  const group = new THREE.Group();
  const body = new THREE.Group();
  const roof = new THREE.Group();
  body.position.y = roof.position.y = FLOOR_LEVEL;
  group.add(body, roof);

  const geometries = new Set<THREE.BufferGeometry>();
  const instanced = new Set<THREE.InstancedMesh>();
  const random = seeded(cabin.modules * 11);

  const add = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    { cast = true, receive = true } = {},
  ) => {
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  };
  const box = (
    parent: THREE.Object3D,
    material: THREE.Material,
    size: [number, number, number],
    at: [number, number, number],
    radius = 0,
  ) => {
    const geometry = radius ? new RoundedBoxGeometry(...size, 2, radius) : new THREE.BoxGeometry(...size);
    const mesh = add(parent, geometry, material);
    mesh.position.set(...at);
    return mesh;
  };

  // ---- Walls -------------------------------------------------------------
  const front = frontOpenings(cabin);
  const end = endOpenings(cabin);
  const top = (z: number) => wallHeight(cabin.roof, z);

  const longWall = (z: number, openings: Opening[]) => {
    const y = top(z);
    const outline: [number, number][] = [[-half, 0], [half, 0], [half, y], [-half, y]];
    const core = new THREE.ExtrudeGeometry(shapeOf(outline, openings), { depth: WALL, bevelEnabled: false });
    core.translate(0, 0, z > 0 ? z - WALL : z);
    add(body, core, m.core);
    const lining = new THREE.ShapeGeometry(shapeOf(outline, openings));
    lining.translate(0, 0, z > 0 ? z - WALL - 0.006 : z + WALL + 0.006);
    add(body, lining, m.lining, { cast: false });
  };
  longWall(HALF_DEPTH, front);
  longWall(-HALF_DEPTH, []);

  const endWall = (side: 1 | -1, openings: Opening[]) => {
    const outline: [number, number][] = [[-HALF_DEPTH, 0], [HALF_DEPTH, 0], [HALF_DEPTH, top(HALF_DEPTH)]];
    if (cabin.roof === 'gable') outline.push([0, top(0)]);
    outline.push([-HALF_DEPTH, top(-HALF_DEPTH)]);
    const core = new THREE.ExtrudeGeometry(shapeOf(outline, openings), { depth: WALL, bevelEnabled: false });
    add(body, alongX(core, side > 0 ? half : -half + WALL), m.core);
    const lining = new THREE.ShapeGeometry(shapeOf(outline, openings));
    add(body, alongX(lining, side * (half - WALL - 0.006)), m.lining, { cast: false });
  };
  endWall(1, end);
  endWall(-1, []);

  // ---- Cladding: every board is real geometry, cut around the openings ----
  const boards: { x: number; y: number; z: number; h: number; turned: boolean; delay: number }[] = [];
  const clad = (from: number, to: number, topAt: (u: number) => number, openings: Opening[], place: (u: number) => { x: number; z: number; turned: boolean }) => {
    const count = Math.round((to - from) / BOARD);
    for (let i = 0; i < count; i++) {
      const u = from + (i + 0.5) * BOARD;
      for (const span of boardSpans(u, topAt(u), openings)) {
        const p = place(u);
        boards.push({ ...p, y: (span.from + span.to) / 2, h: span.to - span.from, delay: (p.x + half) / length });
      }
    }
  };
  clad(-half, half, () => top(HALF_DEPTH), front, (u) => ({ x: u, z: HALF_DEPTH + 0.018, turned: false }));
  clad(-half, half, () => top(-HALF_DEPTH), [], (u) => ({ x: u, z: -HALF_DEPTH - 0.018, turned: false }));
  const gableTop = (u: number) => top(u) + 0.1; // runs up into the roof build-up
  clad(-HALF_DEPTH, HALF_DEPTH, gableTop, end, (u) => ({ x: half + 0.018, z: u, turned: true }));
  clad(-HALF_DEPTH, HALF_DEPTH, gableTop, [], (u) => ({ x: -half - 0.018, z: u, turned: true }));

  const boardGeometry = new THREE.BoxGeometry(BOARD - 0.012, 1, 0.034);
  geometries.add(boardGeometry);
  const boardMesh = new THREE.InstancedMesh(boardGeometry, m.boards, boards.length);
  boardMesh.castShadow = boardMesh.receiveShadow = true;
  boardMesh.frustumCulled = false;
  instanced.add(boardMesh);
  body.add(boardMesh);
  const set: BoardSet = {
    mesh: boardMesh,
    position: new Float32Array(boards.length * 3),
    scale: new Float32Array(boards.length),
    turned: new Uint8Array(boards.length),
    tone: new Float32Array(boards.length),
    delay: new Float32Array(boards.length),
  };
  boards.forEach((b, i) => {
    set.position.set([b.x, b.y, b.z], i * 3);
    set.scale[i] = b.h;
    set.turned[i] = b.turned ? 1 : 0;
    set.tone[i] = 0.8 + random() * 0.36;
    set.delay[i] = Math.min(0.62, b.delay * 0.55 + random() * 0.07);
  });

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const straight = new THREE.Quaternion();
  const quarter = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const setBuilt = (progress: number) => {
    for (let i = 0; i < boards.length; i++) {
      const t = easeOut(THREE.MathUtils.clamp((progress - set.delay[i]) / 0.38, 0, 1));
      const h = Math.max(0.001, set.scale[i] * t);
      const foot = set.position[i * 3 + 1] - set.scale[i] / 2;
      position.set(set.position[i * 3], foot + h / 2, set.position[i * 3 + 2]);
      scale.set(1, h, 1);
      quaternion.copy(set.turned[i] ? quarter : straight);
      boardMesh.setMatrixAt(i, matrix.compose(position, quaternion, scale));
    }
    boardMesh.instanceMatrix.needsUpdate = true;
  };

  const colorA = new THREE.Color();
  const colorB = new THREE.Color();
  const setWood = (from: string, to: string, progress: number) => {
    for (let i = 0; i < boards.length; i++) {
      const t = THREE.MathUtils.smoothstep(progress, set.delay[i], set.delay[i] + 0.3);
      colorA.set(from).lerp(colorB.set(to), t).multiplyScalar(set.tone[i]);
      boardMesh.setColorAt(i, colorA);
    }
    if (boardMesh.instanceColor) boardMesh.instanceColor.needsUpdate = true;
  };
  setWood(WOOD_COLORS[cabin.wood], WOOD_COLORS[cabin.wood], 1);
  setBuilt(1);

  // Corner posts hide the board ends.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const h = top(sz * HALF_DEPTH) + 0.2;
      box(body, m.fascia, [0.07, h, 0.07], [sx * (half + 0.022), h / 2 - 0.2, sz * (HALF_DEPTH + 0.022)]);
    }
  }

  // ---- Windows and door ---------------------------------------------------
  const glaze = (o: Opening, wall: 'front' | 'end') => {
    const unit = new THREE.Group();
    const bar = 0.055;
    const depth = 0.13;
    const w = o.width;
    const h = o.height;
    box(unit, m.frame, [w, bar, depth], [0, bar / 2, 0]);
    box(unit, m.frame, [w, bar, depth], [0, h - bar / 2, 0]);
    for (let i = 0; i <= o.panes; i++) {
      const x = THREE.MathUtils.clamp(-w / 2 + (w * i) / o.panes, -w / 2 + bar / 2, w / 2 - bar / 2);
      box(unit, m.frame, [bar, h, depth], [x, h / 2, 0]);
    }
    if (o.kind === 'door') {
      // A timber door with a tall, narrow light.
      box(unit, m.fascia, [w - 0.42, h - bar * 2, 0.05], [0.155, h / 2, 0]);
      const light = add(unit, new THREE.PlaneGeometry(0.28, h - bar * 2), m.glass, { cast: false, receive: false });
      light.position.set(-w / 2 + 0.2, h / 2, 0);
      box(unit, m.steel, [0.025, 0.5, 0.05], [w / 2 - 0.16, 1.05, 0.07]);
    } else {
      const pane = add(unit, new THREE.PlaneGeometry(w - bar, h - bar), m.glass, { cast: false, receive: false });
      pane.position.y = h / 2;
    }
    const middle = o.start + w / 2;
    if (wall === 'front') unit.position.set(middle, o.sill, HALF_DEPTH - 0.03);
    else {
      unit.rotation.y = Math.PI / 2;
      unit.position.set(half - 0.03, o.sill, middle);
    }
    body.add(unit);
  };
  front.forEach((o) => glaze(o, 'front'));
  end.forEach((o) => glaze(o, 'end'));

  // ---- Floor, chassis and screw piles --------------------------------------
  const floor = add(body, new THREE.PlaneGeometry(length - WALL, DEPTH - WALL).rotateX(-Math.PI / 2), m.floor, { cast: false });
  floor.position.y = 0.004;
  const uv = floor.geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * DEPTH, uv.getX(i) * length * 0.5);
  box(body, m.core, [length - 0.04, 0.2, DEPTH - 0.04], [0, -0.1, 0]);
  for (let i = 0; i <= cabin.modules; i++) {
    for (const z of [-1.7, 1.7]) {
      const x = THREE.MathUtils.clamp(-half + i * MODULE_LENGTH, -half + 0.25, half - 0.25);
      const pile = add(group, new THREE.CylinderGeometry(0.055, 0.055, 0.5, 10), m.steel);
      pile.position.set(x, 0.02, z);
    }
  }

  // ---- Roof ----------------------------------------------------------------
  const side = 0.26;
  const eave = cabin.roof === 'green' ? 0.16 : 0.3;
  const thickness = cabin.roof === 'green' ? 0.34 : 0.15;
  const outer = new THREE.ExtrudeGeometry(shapeOf(roofProfile(cabin.roof, eave, thickness)), {
    depth: length + side * 2,
    bevelEnabled: false,
  });
  add(roof, alongX(outer, half + side), cabin.roof === 'green' ? m.fascia : m.metalRoof);
  const ceiling = new THREE.ExtrudeGeometry(shapeOf(roofProfile(cabin.roof, -WALL, 0.02, 0.025)), {
    depth: length - WALL * 2,
    bevelEnabled: false,
  });
  add(roof, alongX(ceiling, half - WALL), m.lining, { cast: false });

  const slopes: { angle: number; z: number; y: number; run: number }[] = [];
  if (cabin.roof === 'gable') {
    const slope = (top(0) - top(HALF_DEPTH)) / HALF_DEPTH;
    const angle = Math.atan(slope);
    const across = HALF_DEPTH + eave;
    for (const s of [1, -1]) {
      slopes.push({ angle: s * angle, z: (s * across) / 2, y: top(0) + thickness - (slope * across) / 2, run: across / Math.cos(angle) });
    }
  } else if (cabin.roof === 'shed') {
    const slope = (top(HALF_DEPTH) - top(-HALF_DEPTH)) / DEPTH;
    slopes.push({
      angle: -Math.atan(slope),
      z: 0,
      y: (top(HALF_DEPTH) + top(-HALF_DEPTH)) / 2 + thickness,
      run: (DEPTH + eave * 2) / Math.cos(Math.atan(slope)),
    });
  }
  if (slopes.length) {
    const seams = Math.round((length + side * 2) / 0.42);
    const seamGeometry = new THREE.BoxGeometry(0.022, 0.045, 1);
    geometries.add(seamGeometry);
    const mesh = new THREE.InstancedMesh(seamGeometry, m.metalRoof, (seams + 1) * slopes.length);
    mesh.castShadow = true;
    instanced.add(mesh);
    let index = 0;
    const tilt = new THREE.Quaternion();
    for (const s of slopes) {
      tilt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), s.angle);
      for (let i = 0; i <= seams; i++) {
        position.set(-half - side + 0.012 + ((length + side * 2 - 0.024) * i) / seams, s.y + 0.02, s.z);
        mesh.setMatrixAt(index++, matrix.compose(position, tilt, scale.set(1, 1, s.run)));
      }
    }
    roof.add(mesh);
    if (cabin.roof === 'gable') box(roof, m.metalRoof, [length + side * 2, 0.05, 0.2], [0, top(0) + thickness + 0.02, 0]);
  } else {
    const y = top(0) + thickness;
    box(roof, m.soil, [length + side * 2 - 0.12, 0.03, DEPTH + eave * 2 - 0.12], [0, y + 0.012, 0]);
    const tuft = new THREE.IcosahedronGeometry(0.1, 0).scale(1, 0.62, 1);
    geometries.add(tuft);
    const count = cabin.modules * 260;
    const mesh = new THREE.InstancedMesh(tuft, m.sedum, count);
    mesh.castShadow = mesh.receiveShadow = true;
    instanced.add(mesh);
    const palette = ['#6f7f3c', '#8a8f45', '#55692f', '#9a7a48', '#7d4f3c'].map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      position.set((random() - 0.5) * (length + 0.3), y + 0.045, (random() - 0.5) * (DEPTH + 0.1));
      quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * 6);
      const s = 0.6 + random() * 1.15;
      mesh.setMatrixAt(i, matrix.compose(position, quaternion, scale.set(s, s * (0.7 + random() * 0.9), s)));
      mesh.setColorAt(i, palette[Math.floor(Math.pow(random(), 2.6) * palette.length)]);
    }
    roof.add(mesh);
  }

  // ---- Extras ----------------------------------------------------------------
  if (cabin.solar) {
    const target = slopes.at(0);
    for (let i = 0; i < cabin.modules; i++) {
      const panel = new THREE.Group();
      box(panel, m.solarFrame, [2.02, 0.035, 1.34], [0, 0, 0]);
      box(panel, m.solar, [1.96, 0.03, 1.28], [0, 0.006, 0]);
      for (let k = 1; k < 4; k++) box(panel, m.solarFrame, [0.008, 0.032, 1.28], [-0.98 + k * 0.49, 0.007, 0]);
      box(panel, m.solarFrame, [1.96, 0.032, 0.008], [0, 0.007, 0]);
      const x = -half + MODULE_LENGTH * (i + 0.5);
      if (target) {
        panel.rotation.x = target.angle;
        panel.position.set(x, target.y + 0.1, target.z);
      } else {
        panel.rotation.x = 0.26;
        panel.position.set(x, top(0) + thickness + 0.32, -0.4);
      }
      roof.add(panel);
    }
  }

  const stoveAt = new THREE.Vector3(half - 0.72, 0, -1.32);
  if (cabin.stove) {
    box(body, m.iron, [0.52, 0.66, 0.44], [stoveAt.x, 0.44, stoveAt.z], 0.03);
    box(body, m.ember, [0.34, 0.24, 0.02], [stoveAt.x, 0.5, stoveAt.z + 0.225]);
    for (const dx of [-0.2, 0.2]) box(body, m.iron, [0.04, 0.14, 0.36], [stoveAt.x + dx, 0.07, stoveAt.z]);
    const roofY = top(stoveAt.z);
    const pipe = add(body, new THREE.CylinderGeometry(0.065, 0.065, roofY - 0.75, 14), m.iron);
    pipe.position.set(stoveAt.x, 0.75 + (roofY - 0.75) / 2, stoveAt.z);
    const topY = Math.max(top(0), top(HALF_DEPTH)) + 0.75;
    const flue = add(roof, new THREE.CylinderGeometry(0.085, 0.085, topY - roofY, 16), m.iron);
    flue.position.set(stoveAt.x, roofY + (topY - roofY) / 2, stoveAt.z);
    const cap = add(roof, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16), m.iron);
    cap.position.set(stoveAt.x, topY + 0.05, stoveAt.z);
  }

  const doorX = (() => {
    const door = front.find((o) => o.kind === 'door')!;
    return door.start + door.width / 2;
  })();
  if (cabin.deck) {
    const rows = Math.round(DECK_DEPTH / 0.15);
    const geometry = new THREE.BoxGeometry(length, 0.035, 0.142);
    geometries.add(geometry);
    const mesh = new THREE.InstancedMesh(geometry, m.deck, rows);
    mesh.castShadow = mesh.receiveShadow = true;
    instanced.add(mesh);
    for (let i = 0; i < rows; i++) {
      position.set(0, -0.03, HALF_DEPTH + 0.12 + i * 0.15);
      mesh.setMatrixAt(i, matrix.compose(position, straight, scale.set(1, 1, 1)));
      mesh.setColorAt(i, colorA.set('#9c7650').multiplyScalar(0.85 + random() * 0.3));
    }
    body.add(mesh);
    const edge = HALF_DEPTH + DECK_DEPTH;
    box(body, m.fascia, [length, 0.17, 0.04], [0, -0.135, edge]);
    for (const s of [-1, 1]) box(body, m.fascia, [0.04, 0.17, DECK_DEPTH], [s * (half - 0.02), -0.135, HALF_DEPTH + DECK_DEPTH / 2]);
    for (let i = 0; i <= cabin.modules; i++) {
      box(group, m.steel, [0.08, 0.4, 0.08], [THREE.MathUtils.clamp(-half + i * MODULE_LENGTH, -half + 0.2, half - 0.2), 0.08, edge - 0.2]);
    }
    box(group, m.deck, [1.5, 0.06, 0.36], [doorX, 0.2, edge + 0.2]).material = m.fascia;
    // Two low chairs and a small table on the living side.
    for (const [x, turn] of [[half - 2.1, 0.32], [half - 0.95, -0.28]] as const) {
      const chair = new THREE.Group();
      const seat = box(chair, m.textile, [0.6, 0.09, 0.62], [0, 0.32, 0], 0.03);
      seat.rotation.x = 0.12;
      const back = box(chair, m.textile, [0.6, 0.62, 0.08], [0, 0.62, -0.34], 0.03);
      back.rotation.x = -0.32;
      for (const s of [-1, 1]) {
        box(chair, m.fascia, [0.045, 0.045, 0.74], [s * 0.33, 0.5, 0]);
        for (const z of [-0.32, 0.32]) box(chair, m.fascia, [0.045, 0.5, 0.045], [s * 0.33, 0.25, z]);
      }
      chair.position.set(x, 0, HALF_DEPTH + 1.12);
      chair.rotation.y = turn;
      body.add(chair);
    }
    const table = add(body, new THREE.CylinderGeometry(0.2, 0.2, 0.03, 24), m.iron);
    table.position.set(half - 1.52, 0.4, HALF_DEPTH + 1.3);
    const stem = add(body, new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8), m.iron);
    stem.position.set(half - 1.52, 0.2, HALF_DEPTH + 1.3);
  } else {
    box(group, m.fascia, [1.4, 0.08, 0.5], [doorX, 0.27, HALF_DEPTH + 0.32]);
    box(group, m.fascia, [1.4, 0.08, 0.4], [doorX, 0.1, HALF_DEPTH + 0.72]);
  }

  // ---- Interior ----------------------------------------------------------------
  const lamps: THREE.Vector3[] = [];
  const pendant = (x: number, z: number, y = 1.75) => {
    const cable = add(roof, new THREE.CylinderGeometry(0.006, 0.006, top(z) - y, 5), m.iron, { cast: false });
    cable.position.set(x, y + (top(z) - y) / 2, z);
    const globe = add(roof, new THREE.SphereGeometry(0.13, 20, 14), m.lamp, { cast: false, receive: false });
    globe.position.set(x, y, z);
    lamps.push(new THREE.Vector3(x, FLOOR_LEVEL + y - 0.1, z));
  };
  const rooms = Object.fromEntries(roomsOf(cabin).map((r) => [r.name, r]));
  const partition = (x: number, z: number, w: number, d: number) => {
    box(body, m.lining, [w, 2.3, d], [x, 1.15, z]);
  };

  // Bed
  const bed = new THREE.Group();
  box(bed, m.joinery, [1.62, 0.26, 2.02], [0, 0.15, 0], 0.02);
  box(bed, m.linen, [1.54, 0.2, 1.94], [0, 0.37, 0], 0.07);
  box(bed, m.textile, [1.6, 0.12, 1.2], [0, 0.45, 0.4], 0.05);
  for (const s of [-0.38, 0.38]) box(bed, m.linen, [0.62, 0.15, 0.4], [s, 0.53, -0.7], 0.06);
  box(bed, m.joinery, [1.7, 0.95, 0.06], [0, 0.48, -1.03], 0.02);
  const sleep = rooms.sleep;
  bed.position.set(sleep.x + sleep.width / 2, 0, -0.72);
  body.add(bed);
  pendant(sleep.x + 0.42, -1.2, 1.5);

  // Bathroom box
  const bath = rooms.bath;
  partition(bath.x + bath.width, bath.z + bath.depth / 2 + WALL / 2, 0.07, bath.depth - WALL);
  partition(bath.x + bath.width / 2 - 0.4, bath.z + bath.depth, bath.width - 0.8, 0.07);
  box(body, m.linen, [0.42, 0.4, 0.58], [bath.x + 0.55, 0.2, bath.z + 0.55], 0.08);
  box(body, m.joinery, [0.62, 0.8, 0.42], [bath.x + bath.width - 0.5, 0.4, bath.z + 0.42], 0.02);
  if (cabin.modules > 2) {
    partition(sleep.x + sleep.width, -1.05, 0.07, 1.6);
    partition(sleep.x + sleep.width, 1.3, 0.07, 1.05);
  } else {
    partition(sleep.x, -1.2, 0.07, 1.3);
  }

  // Kitchen run along the back wall
  const kitchen = rooms.kitchen;
  const kitchenEnd = cabin.stove && cabin.modules > 2 ? half - 1.3 : kitchen.x + kitchen.width - 0.15;
  const run = Math.min(2.6, kitchenEnd - kitchen.x - 0.12);
  const kx = kitchen.x + 0.1 + run / 2;
  box(body, m.joinery, [run, 0.84, 0.58], [kx, 0.43, -1.53], 0.01);
  box(body, m.linen, [run + 0.02, 0.04, 0.61], [kx, 0.87, -1.52]);
  box(body, m.floor, [run, 0.035, 0.24], [kx, 1.5, -1.72]);
  for (let i = 0; i < Math.floor(run / 0.34); i++) {
    const cup = add(body, new THREE.CylinderGeometry(0.045, 0.036, 0.09 + (i % 3) * 0.04, 12), i % 2 ? m.textile : m.linen);
    cup.position.set(kx - run / 2 + 0.2 + i * 0.33, 1.57, -1.72);
  }

  // Dining table
  const living = rooms.living;
  const tableX = cabin.modules === 2 ? living.x + 1.55 : cabin.modules === 3 ? living.x + 2.55 : living.x + 2.9;
  const tableZ = cabin.modules === 2 ? 0.75 : 0.45;
  const top0 = add(body, new THREE.CylinderGeometry(0.52, 0.52, 0.045, 32), m.floor);
  top0.position.set(tableX, 0.73, tableZ);
  const leg = add(body, new THREE.CylinderGeometry(0.05, 0.2, 0.7, 16), m.iron);
  leg.position.set(tableX, 0.36, tableZ);
  for (const s of [-1, 1]) {
    const seat = add(body, new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20), m.joinery);
    seat.position.set(tableX + s * 0.78, 0.45, tableZ + 0.1);
    for (const [dx, dz] of [[0.12, 0.12], [-0.12, 0.12], [0.12, -0.12], [-0.12, -0.12]]) {
      box(body, m.joinery, [0.03, 0.44, 0.03], [tableX + s * 0.78 + dx, 0.22, tableZ + 0.1 + dz]);
    }
  }
  pendant(tableX, tableZ, 1.68);

  // Reading corner by the big end window
  if (cabin.modules > 2) {
    const sofa = new THREE.Group();
    const w = cabin.modules === 4 ? 1.9 : 0.95;
    box(sofa, m.textile, [w, 0.3, 0.82], [0, 0.28, 0], 0.08);
    box(sofa, m.textile, [w, 0.5, 0.22], [0, 0.58, -0.32], 0.08);
    for (const s of [-1, 1]) box(sofa, m.textile, [0.18, 0.42, 0.82], [(s * (w - 0.18)) / 2, 0.42, 0], 0.07);
    if (cabin.modules === 4) {
      sofa.position.set(half - 1.35, 0, 0.1);
      sofa.rotation.y = 0;
    } else {
      sofa.position.set(half - 0.85, 0, 0.55);
      sofa.rotation.y = -0.5;
    }
    body.add(sofa);
    const rug = add(body, new THREE.CylinderGeometry(0.95, 0.95, 0.014, 40), m.linen, { cast: false });
    rug.position.set(half - 1.15, 0.012, 0.85);
    if (cabin.modules === 4) pendant(half - 0.6, 0.9, 1.5);
  }

  mergeStatic(body, geometries);
  mergeStatic(roof, geometries);

  const dispose = () => {
    geometries.forEach((geometry) => geometry.dispose());
    instanced.forEach((mesh) => mesh.dispose());
  };

  return { group, roof, lamps, setBuilt, setWood, dispose };
}
