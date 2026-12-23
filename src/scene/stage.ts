import * as THREE from 'three';
import type { Cabin } from '@/domain/cabin';
import { FLOOR_LEVEL, lengthOf } from '@/domain/geometry';
import { buildCabin, type CabinModel } from './cabin-model';
import { ADAPTS, isSoftware } from './graphics';
import { buildLandscape } from './landscape';
import { WOOD_COLORS, createMaterials } from './materials';
import { createSky, moodAt } from './sky';

export type View = 'outside' | 'inside';

export interface StageOptions {
  cabin: Cabin;
  /** 0 is midday, 0.5 sunset, 1 night. */
  time: number;
  /** Share of the canvas covered by the page on each side, so the cabin stays centred in what is left. */
  inset?: { right?: number; bottom?: number; left?: number; top?: number };
  interactive: boolean;
  zoom?: boolean;
  spin: boolean;
  reducedMotion: boolean;
  onFirstFrame?: () => void;
  onContextLost?: () => void;
}

interface Tween {
  duration: number;
  elapsed: number;
  update(t: number): void;
  done?(): void;
}

/** The lowest pixel ratio it will go down to. */
const SLOWEST = 0.8;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const damp = (from: number, to: number, speed: number, dt: number) => from + (to - from) * (1 - Math.exp(-speed * dt));

function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,214,150,1)');
  glow.addColorStop(0.25, 'rgba(255,190,110,.35)');
  glow.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Owns the WebGL scene. React only tells it what to show.
 * It lowers its resolution when the device cannot keep up.
 * It stops drawing when nothing changes, when the tab is hidden and when it is off screen.
 */
export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.3, 260);
  private materials = createMaterials();
  private sky = createSky();
  private sun = new THREE.DirectionalLight();
  private hemisphere = new THREE.HemisphereLight();
  private lamps = [0, 1, 2].map(() => new THREE.PointLight('#ffb766', 0, 8, 1.7));
  private halos = this.lamps.map(() => new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  private spill = new THREE.SpotLight('#ffb05c', 0, 13, 1.05, 0.9, 1.5);
  private landscape: ReturnType<typeof buildLandscape>;
  private model: CabinModel;
  private cabin: Cabin;
  private environment: THREE.WebGLRenderTarget;
  private tweens = new Map<string, Tween>();
  private observers: { disconnect(): void }[] = [];
  private cleanups: (() => void)[] = [];
  private frame = 0;
  private last = 0;
  private visible = true;
  private dirty = true;
  private started = false;
  private ready = false;
  private gone = false;
  /** Average time between frames while something moves, and how many were counted. */
  private pace = { average: 16, frames: 0 };
  /** Set when the device is slow even at the lowest resolution. The cabin then only moves when asked to. */
  private calm = false;
  private time: number;
  private targetTime: number;
  private view: View = 'outside';
  private lift = 0;
  private idle = 10;
  private swing: 1 | -1 = -1;
  private orbit = { azimuth: 0.62, polar: 1.475, distance: 15 };
  private goal = { azimuth: 0.62, polar: 1.475, distance: 15 };
  private zoomLevel = 1;
  private target = new THREE.Vector3(0, 1.55, 0.3);
  private targetGoal = new THREE.Vector3(0, 1.55, 0.3);
  private inset: Required<NonNullable<StageOptions['inset']>>;
  private insetGoal: Required<NonNullable<StageOptions['inset']>>;

  constructor(private canvas: HTMLCanvasElement, private options: StageOptions) {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // Asking for errors makes the browser wait for each shader, one by one.
    this.renderer.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';
    this.calm = isSoftware(this.renderer.getContext());
    this.renderer.setPixelRatio(this.calm ? SLOWEST : Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.inset = { right: 0, bottom: 0, left: 0, top: 0, ...options.inset };
    this.insetGoal = { ...this.inset };
    this.time = this.targetTime = options.time;
    this.cabin = options.cabin;

    const shadow = this.sun.shadow;
    shadow.mapSize.setScalar(this.calm ? 1024 : small ? 1536 : 2048);
    Object.assign(shadow.camera, { left: -13, right: 13, top: 12, bottom: -10, near: 1, far: 60 });
    shadow.bias = -0.0004;
    shadow.normalBias = 0.03;
    shadow.radius = 3;
    this.sun.castShadow = true;

    this.scene.fog = new THREE.Fog('#dfe5df', 30, 210);
    this.landscape = buildLandscape({ light: small });
    this.scene.add(this.sky.mesh, this.sun, this.sun.target, this.hemisphere, this.landscape.group, this.spill, this.spill.target, ...this.lamps, ...this.halos);

    this.materials.applyInterior(this.cabin.interior);
    this.materials.applyWood(this.cabin.wood);
    this.model = buildCabin(this.cabin, this.materials);
    this.scene.add(this.model.group);
    this.placeLamps();

    this.applyMood(0);
    this.environment = this.bakeEnvironment();
    this.scene.environment = this.environment.texture;
    this.applyMood(this.time);
    this.frameCabin(true);

    this.watch();
    this.resize();
    // The shaders compile in the background, so the page keeps answering meanwhile.
    void this.renderer.compileAsync(this.scene, this.camera).catch(() => {}).then(() => {
      if (this.gone) return;
      this.ready = true;
      this.wake();
    });
  }

  // ---- What the page can ask for -------------------------------------------------

  setCabin(next: Cabin) {
    const previous = this.cabin;
    const changed = (Object.keys(next) as (keyof Cabin)[]).filter((key) => previous[key] !== next[key]);
    if (!changed.length) return;
    this.cabin = next;
    this.finish('build');
    this.finish('wood');
    this.finish('roof');

    if (changed.includes('interior')) this.materials.applyInterior(next.interior);
    if (changed.some((key) => key !== 'wood' && key !== 'interior')) {
      this.scene.remove(this.model.group);
      this.model.dispose();
      this.model = buildCabin(next, this.materials);
      this.scene.add(this.model.group);
      this.placeLamps();
    }
    if (changed.includes('modules') || changed.includes('windows')) {
      this.tween('build', 1.1, (t) => this.model.setBuilt(t));
    }
    if (changed.includes('modules') || changed.includes('roof')) {
      this.tween('roof', 0.9, (t) => { this.lift = Math.max(this.view === 'inside' ? 1 : 0, 1 - ease(t)); });
    }
    if (changed.includes('wood')) {
      const [from, to] = [WOOD_COLORS[previous.wood], WOOD_COLORS[next.wood]];
      this.materials.applyWood(next.wood);
      this.tween('wood', 0.9, (t) => this.model.setWood(from, to, t));
    }
    this.frameCabin(false);
    this.touch();
  }

  setTime(time: number, immediate = false) {
    this.targetTime = THREE.MathUtils.clamp(time, 0, 1);
    if (immediate || this.options.reducedMotion) {
      this.time = this.targetTime;
      this.applyMood(this.time);
    }
    this.touch();
  }

  setView(view: View) {
    if (view === this.view) return;
    this.view = view;
    this.idle = 0;
    const [from, to] = [this.lift, view === 'inside' ? 1 : 0];
    this.finish('roof');
    this.tween('roof', 1, (t) => { this.lift = from + (to - from) * ease(t); });
    this.goal.polar = view === 'inside' ? 0.62 : 1.475;
    this.zoomLevel = 1;
    this.frameCabin(false);
    this.touch();
  }

  setInset(inset: NonNullable<StageOptions['inset']>) {
    this.insetGoal = { right: 0, bottom: 0, left: 0, top: 0, ...inset };
    this.frameCabin(false);
    this.touch();
  }

  /** Points the camera. Used by the opening of the home page while it scrolls. */
  setAngle(azimuth: number, polar?: number) {
    this.goal.azimuth = azimuth;
    if (polar !== undefined) this.goal.polar = polar;
    this.touch();
  }

  /** Turns the short way round to a good view of whatever just changed, then waits before swaying again. */
  lookFrom(azimuth: number, polar: number) {
    const gap = azimuth - this.goal.azimuth;
    this.goal.azimuth += Math.atan2(Math.sin(gap), Math.cos(gap));
    if (this.view === 'outside') this.goal.polar = polar;
    this.idle = -2;
    this.touch();
  }

  turn(by: number) {
    this.goal.azimuth += by;
    this.idle = 0;
    this.touch();
  }

  zoom(by: number) {
    this.zoomLevel = THREE.MathUtils.clamp(this.zoomLevel * by, 0.55, 1.25);
    this.frameCabin(false);
    this.touch();
  }

  /** Jumps to the final state and draws once. */
  settle() {
    for (const key of [...this.tweens.keys()]) this.finish(key);
    this.time = this.targetTime;
    this.applyMood(this.time);
    Object.assign(this.orbit, this.goal);
    this.target.copy(this.targetGoal);
    Object.assign(this.inset, this.insetGoal);
    this.draw();
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.observers.forEach((o) => o.disconnect());
    this.cleanups.forEach((fn) => fn());
    this.model.dispose();
    this.landscape.dispose();
    this.materials.dispose();
    this.sky.dispose();
    this.environment.dispose();
    this.halos.forEach((halo) => { halo.material.map?.dispose(); halo.material.dispose(); });
    this.sun.dispose();
    this.renderer.dispose();
  }

  // ---- Internals --------------------------------------------------------------------

  private tween(key: string, duration: number, update: (t: number) => void) {
    if (this.options.reducedMotion) {
      update(1);
      return;
    }
    update(0);
    this.tweens.set(key, { duration, elapsed: 0, update });
  }

  private finish(key: string) {
    const tween = this.tweens.get(key);
    if (!tween) return;
    tween.update(1);
    this.tweens.delete(key);
  }

  private placeLamps() {
    this.lamps.forEach((lamp, i) => {
      const at = this.model.lamps[i];
      lamp.visible = this.halos[i].visible = Boolean(at);
      if (!at) return;
      lamp.position.copy(at);
      this.halos[i].scale.setScalar(2.2);
      this.halos[i].position.set(at.x, at.y + 0.1, at.z);
    });
    this.spill.position.set(0, FLOOR_LEVEL + 2, 0.4);
    this.spill.target.position.set(0, 0, 5.2);
  }

  private bakeEnvironment() {
    const generator = new THREE.PMREMGenerator(this.renderer);
    const room = new THREE.Scene();
    room.add(this.sky.mesh.clone());
    const floor = new THREE.Mesh(new THREE.CircleGeometry(120, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#59603f' }));
    floor.position.y = -2;
    room.add(floor);
    // A dark tree line gives the glass something to reflect.
    const trees = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 16, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#2c3b2e', side: THREE.BackSide }));
    trees.position.y = 2;
    room.add(trees);
    const target = generator.fromScene(room, 0.02);
    generator.dispose();
    floor.geometry.dispose();
    trees.geometry.dispose();
    return target;
  }

  private applyMood(time: number) {
    const mood = moodAt(time);
    const { uniforms } = this.sky;
    uniforms.top.value.copy(mood.top);
    uniforms.horizon.value.copy(mood.horizon);
    uniforms.glow.value.copy(mood.sun);
    uniforms.sunDirection.value.copy(mood.from);
    uniforms.stars.value = mood.stars;
    this.scene.fog!.color.copy(mood.horizon);
    this.sun.color.copy(mood.sun);
    this.sun.intensity = mood.sunPower;
    this.sun.position.copy(mood.from).normalize().multiplyScalar(28);
    this.hemisphere.color.copy(mood.hemiSky);
    this.hemisphere.groundColor.copy(mood.hemiGround);
    this.hemisphere.intensity = mood.hemiPower;
    this.scene.environmentIntensity = mood.environment;
    this.renderer.toneMappingExposure = mood.exposure;
    this.lamps.forEach((lamp) => { lamp.intensity = mood.lamps * 17; });
    this.halos.forEach((halo) => { halo.material.opacity = Math.max(0, mood.lamps - 0.12) * 0.8; });
    this.spill.intensity = Math.max(0, mood.lamps - 0.12) * 52;
    this.materials.lamp.emissiveIntensity = 0.5 + mood.lamps * 3.2;
    this.materials.ember.emissiveIntensity = 0.7 + mood.lamps * 3;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Picks a distance that fits the cabin in the part of the canvas the page leaves free. */
  private frameCabin(immediate: boolean) {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    const free = (width * (1 - this.insetGoal.right - this.insetGoal.left)) / (height * (1 - this.insetGoal.bottom - this.insetGoal.top));
    const freeHeight = 1 - this.insetGoal.bottom - this.insetGoal.top;
    // Tall screens get a wider lens, so the camera stays inside the clearing.
    const tall = width / height < 0.8;
    const lens = tall ? 48 : 32;
    if (this.camera.fov !== lens) {
      this.camera.fov = lens;
      this.camera.updateProjectionMatrix();
    }
    const fov = THREE.MathUtils.degToRad(lens);
    const reach = (lengthOf(this.cabin) + (this.view === 'inside' ? 6.5 : tall ? 2.2 : 5)) / 2;
    const byWidth = reach / (Math.tan(fov / 2) * Math.max(free, 0.1) * freeHeight);
    const byHeight = (this.view === 'inside' ? 4.6 : 4) / (Math.tan(fov / 2) * freeHeight);
    const distance = THREE.MathUtils.clamp(Math.max(byWidth, byHeight) + 0.8, 9, 20) * this.zoomLevel;
    this.goal.distance = distance;
    this.targetGoal.set(0, this.view === 'inside' ? 0.7 : 2.05, this.view === 'inside' ? 0.3 : 0.6);
    if (immediate) {
      this.orbit.distance = distance;
      this.target.copy(this.targetGoal);
    }
  }

  private placeCamera() {
    const { azimuth, polar, distance } = this.orbit;
    this.camera.position.set(
      this.target.x + distance * Math.sin(polar) * Math.sin(azimuth),
      Math.max(0.9, this.target.y + distance * Math.cos(polar)),
      this.target.z + distance * Math.sin(polar) * Math.cos(azimuth),
    );
    this.camera.lookAt(this.target);
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const x = ((this.inset.right - this.inset.left) / 2) * width;
    const y = ((this.inset.bottom - this.inset.top) / 2) * height;
    this.camera.setViewOffset(width, height, x, y, width, height);
  }

  private resize() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.frameCabin(!this.started);
    this.touch();
  }

  private watch() {
    const size = new ResizeObserver(() => this.resize());
    size.observe(this.canvas);
    const onScreen = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.wake();
    });
    onScreen.observe(this.canvas);
    this.observers.push(size, onScreen);

    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      this.canvas.addEventListener(type, fn, options);
      this.cleanups.push(() => this.canvas.removeEventListener(type, fn, options));
    };
    const onVisibility = () => this.wake();
    document.addEventListener('visibilitychange', onVisibility);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));
    on('webglcontextlost' as keyof HTMLElementEventMap, (event) => {
      event.preventDefault();
      this.options.onContextLost?.();
    });

    if (!this.options.interactive) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let spread = 0;
    let velocity = 0;
    let movedAt = 0;
    on('pointerdown', (event) => {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.canvas.setPointerCapture(event.pointerId);
      this.canvas.dataset.dragging = 'true';
      spread = 0;
    });
    on('pointermove', (event) => {
      const before = pointers.get(event.pointerId);
      if (!before) return;
      const now = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, now);
      this.idle = 0;
      if (pointers.size === 2 && this.options.zoom) {
        const [a, b] = [...pointers.values()];
        const next = Math.hypot(a.x - b.x, a.y - b.y);
        if (spread) this.zoom(spread / next);
        spread = next;
        return;
      }
      const swing = (now.x - before.x) * 0.0062;
      const elapsed = Math.max(1, event.timeStamp - movedAt);
      velocity = velocity * 0.6 + (swing / elapsed) * 0.4;
      movedAt = event.timeStamp;
      this.goal.azimuth -= swing;
      const [low, high] = this.view === 'inside' ? [0.35, 1.2] : [0.95, 1.545];
      this.goal.polar = THREE.MathUtils.clamp(this.goal.polar - (now.y - before.y) * 0.004, low, high);
      this.touch();
    });
    const release = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      spread = 0;
      // Let the cabin carry on in the direction it was thrown.
      if (!pointers.size && !this.options.reducedMotion && event.timeStamp - movedAt < 60) {
        this.goal.azimuth -= THREE.MathUtils.clamp(velocity * 190, -1.1, 1.1);
        this.touch();
      }
      velocity = 0;
      if (!pointers.size) delete this.canvas.dataset.dragging;
    };
    on('pointerup', release);
    on('pointercancel', release);
    if (this.options.zoom) {
      on('wheel', (event) => {
        event.preventDefault();
        this.zoom(Math.exp(event.deltaY * 0.0009));
      }, { passive: false });
    }
  }

  private touch() {
    this.dirty = true;
    this.wake();
  }

  private wake() {
    if (!this.ready || this.frame || !this.visible || document.hidden) return;
    this.last = performance.now();
    this.pace.frames = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Gives up some sharpness when frames take too long, on phones and older laptops above all. */
  private keepPace(milliseconds: number) {
    const { pace } = this;
    pace.frames += 1;
    // The first frames after a pause are always late.
    if (pace.frames < 6 || milliseconds > 1000) return;
    pace.average += (milliseconds - pace.average) * 0.1;
    if (!ADAPTS || pace.frames < 30 || pace.average < 40) return;
    const ratio = this.renderer.getPixelRatio();
    if (ratio > SLOWEST) this.renderer.setPixelRatio(Math.max(SLOWEST, ratio * 0.8));
    else this.calm = true;
    pace.average = 16;
    pace.frames = 0;
  }

  private tick = (now: number) => {
    this.frame = 0;
    // A frame can carry a timestamp from before the loop was woken, so never step backwards.
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    const elapsed = now - this.last;
    this.last = now;
    this.idle += dt;

    let moving = this.dirty;
    this.dirty = false;

    const sways = this.options.spin && !this.options.reducedMotion && !this.calm;
    const spinning = sways && this.view === 'outside' && this.idle > 3;
    if (spinning) {
      // Sways across the front and the glazed end. From the back it simply comes round.
      const angle = Math.atan2(Math.sin(this.goal.azimuth), Math.cos(this.goal.azimuth));
      if (angle > 0.95) this.swing = -1;
      if (angle < -0.7) this.swing = 1;
      this.goal.azimuth += dt * 0.07 * this.swing;
      moving = true;
    }
    for (const [key, tween] of this.tweens) {
      tween.elapsed += dt;
      tween.update(Math.min(1, tween.elapsed / tween.duration));
      if (tween.elapsed >= tween.duration) this.tweens.delete(key);
      this.renderer.shadowMap.needsUpdate = true;
      moving = true;
    }
    if (Math.abs(this.time - this.targetTime) > 0.0008) {
      this.time = damp(this.time, this.targetTime, 3.2, dt);
      this.applyMood(this.time);
      moving = true;
    }
    const speed = this.options.reducedMotion ? 1000 : 5;
    for (const key of ['azimuth', 'polar', 'distance'] as const) {
      const next = damp(this.orbit[key], this.goal[key], speed, dt);
      if (Math.abs(next - this.orbit[key]) > 0.00005) moving = true;
      this.orbit[key] = next;
    }
    for (const key of ['right', 'bottom', 'left', 'top'] as const) {
      const next = damp(this.inset[key], this.insetGoal[key], speed, dt);
      if (Math.abs(next - this.inset[key]) > 0.0001) moving = true;
      this.inset[key] = next;
    }
    this.target.lerp(this.targetGoal, 1 - Math.exp(-speed * dt));

    if (moving) {
      this.keepPace(elapsed);
      this.draw();
    }
    if (moving || sways) {
      if (this.visible && !document.hidden && !this.frame) this.frame = requestAnimationFrame(this.tick);
    }
  };

  private draw() {
    this.model.roof.position.y = FLOOR_LEVEL + this.lift * 3.6;
    this.model.roof.visible = this.lift < 0.97;
    this.halos.forEach((halo, i) => { halo.visible = this.lamps[i].visible && this.lift < 0.3; });
    this.placeCamera();
    if (!this.started) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    if (!this.started) {
      this.started = true;
      this.options.onFirstFrame?.();
    }
  }
}
