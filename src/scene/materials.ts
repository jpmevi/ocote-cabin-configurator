import * as THREE from 'three';
import type { Interior, Wood } from '@/domain/cabin';
import { seeded } from './random';

export const WOOD_COLORS: Record<Wood, string> = {
  larch: '#a9713f',
  thermo: '#6b3f25',
  silver: '#97938a',
  charred: '#24211f',
};

export const INTERIOR_COLORS: Record<Interior, { wall: string; floor: string; joinery: string; textile: string }> = {
  birch: { wall: '#e2c79c', floor: '#c9a574', joinery: '#efe6d6', textile: '#5d7068' },
  clay: { wall: '#cf9b7c', floor: '#a9764c', joinery: '#8a4d34', textile: '#ece2d3' },
  walnut: { wall: '#7a5138', floor: '#5c3b27', joinery: '#2f2a27', textile: '#b9a98d' },
};

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Light vertical grain, tinted later by the material or the instance colour. */
function grain(strength: number, panels: number) {
  const random = seeded(7);
  return canvasTexture(256, 512, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 210; i++) {
      const x = random() * 256;
      const bend = (random() - 0.5) * 10;
      ctx.strokeStyle = `rgba(60,34,16,${(0.04 + random() * 0.16) * strength})`;
      ctx.lineWidth = 0.4 + random() * 1.8;
      ctx.beginPath();
      ctx.moveTo(x, -4);
      ctx.bezierCurveTo(x + bend, 170, x - bend, 340, x, 516);
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const x = 20 + random() * 216;
      const y = 30 + random() * 450;
      for (let r = 7; r > 1; r -= 1.6) {
        ctx.strokeStyle = `rgba(50,26,12,${0.2 * strength})`;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 0.6, r * 1.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (panels > 0) {
      ctx.fillStyle = 'rgba(30,18,10,.55)';
      for (let i = 0; i < panels; i++) ctx.fillRect((i * 256) / panels, 0, 1.6, 512);
    }
  });
}

/**
 * The lamps inside have no shadows, so their light would pass through the walls.
 * Outer surfaces skip the lamps instead, which is far cheaper than shadow maps.
 */
function outsideOnly(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_(POINT|SPOT)_LIGHTS > 0 \)/g, '#if ( 0 > 1 )'),
    );
  };
  material.customProgramCacheKey = () => 'outside-only';
  return material;
}

export function createMaterials() {
  const boardGrain = grain(1, 0);
  boardGrain.colorSpace = THREE.SRGBColorSpace;
  const liningGrain = grain(0.7, 5);
  liningGrain.colorSpace = THREE.SRGBColorSpace;

  const standard = (options: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(options);

  const materials = {
    boards: outsideOnly(standard({ map: boardGrain, roughness: 0.82 })),
    core: standard({ color: '#1d1916', roughness: 1, shadowSide: THREE.DoubleSide }),
    frame: standard({ color: '#1c1e1d', roughness: 0.45, metalness: 0.55 }),
    glass: standard({
      color: '#6f8587',
      roughness: 0.04,
      metalness: 0.65,
      transparent: true,
      opacity: 0.3,
      envMapIntensity: 1.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    lining: standard({ roughness: 0.85, side: THREE.DoubleSide }),
    floor: standard({ map: liningGrain, roughness: 0.65 }),
    joinery: standard({ roughness: 0.6 }),
    textile: standard({ roughness: 1 }),
    linen: standard({ color: '#eeebe3', roughness: 1 }),
    metalRoof: outsideOnly(standard({ color: '#4a5150', roughness: 0.44, metalness: 0.55 })),
    fascia: outsideOnly(standard({ map: boardGrain, roughness: 0.8 })),
    soil: standard({ color: '#4a4030', roughness: 1 }),
    sedum: standard({ color: '#ffffff', roughness: 1, flatShading: true }),
    iron: standard({ color: '#151515', roughness: 0.55, metalness: 0.5 }),
    ember: standard({ color: '#2a0d04', emissive: '#ff7a24', emissiveIntensity: 0.6, roughness: 0.6 }),
    lamp: standard({ color: '#fff4de', emissive: '#ffcf8a', emissiveIntensity: 0.4 }),
    deck: standard({ map: boardGrain, roughness: 0.85 }),
    solar: standard({ color: '#101a2c', roughness: 0.18, metalness: 0.5, envMapIntensity: 1.3 }),
    solarFrame: standard({ color: '#a9aeb0', roughness: 0.4, metalness: 0.7 }),
    steel: standard({ color: '#7f8583', roughness: 0.5, metalness: 0.7 }),
  };

  const applyInterior = (interior: Interior) => {
    const colors = INTERIOR_COLORS[interior];
    materials.lining.color.set(colors.wall);
    materials.lining.map = interior === 'clay' ? null : liningGrain;
    materials.lining.needsUpdate = true;
    materials.floor.color.set(colors.floor);
    materials.joinery.color.set(colors.joinery);
    materials.textile.color.set(colors.textile);
  };

  const applyWood = (wood: Wood) => {
    materials.fascia.color.set(WOOD_COLORS[wood]).multiplyScalar(0.92);
  };

  const dispose = () => {
    Object.values(materials).forEach((material) => material.dispose());
    boardGrain.dispose();
    liningGrain.dispose();
  };

  return { ...materials, applyInterior, applyWood, dispose };
}

export type Materials = ReturnType<typeof createMaterials>;
