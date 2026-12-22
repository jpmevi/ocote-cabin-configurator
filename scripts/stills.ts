import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { DEFAULT_CABIN, INTERIORS, WOODS, type Cabin } from '@/domain/cabin';
import type { Stage, StageOptions, View } from '@/scene/stage';

/**
 * Renders the pictures in public/stills from the same 3D scene the visitor uses.
 * Start `npm run dev` first. Run it again after changing the model or the light.
 */
interface Shot {
  name: string;
  size: [number, number];
  cabin?: Partial<Cabin>;
  time?: number;
  view?: View;
  angle: number;
  polar?: number;
  inset?: StageOptions['inset'];
  zoom?: number;
}

const shots: Shot[] = [
  { name: 'hero.webp', size: [1600, 900], angle: 0.5, inset: { right: 0.3, bottom: 0.26, top: 0.04 } },
  { name: 'hero-phone.webp', size: [780, 1688], angle: 0.5, inset: { bottom: 0.38, top: 0.05 } },
  { name: 'design.webp', size: [1400, 1080], angle: 0.62, inset: { bottom: 0.08 } },
  { name: 'design-phone.webp', size: [780, 940], angle: 0.62, inset: { bottom: 0.1, top: 0.06 } },
  { name: 'night.webp', size: [1600, 1000], time: 1, angle: -0.45, polar: 1.5, inset: { right: 0.3, bottom: 0.22 } },
  { name: 'share.jpg', size: [1200, 630], time: 0.42, angle: 0.5, inset: { bottom: 0.03 } },
  ...WOODS.map((wood): Shot => ({ name: `wood-${wood}.webp`, size: [1600, 900], cabin: { wood }, time: 0.12, angle: 0.95, polar: 1.5, zoom: 0.62 })),
  ...INTERIORS.map((interior): Shot => ({ name: `inside-${interior}.webp`, size: [1300, 1100], cabin: { interior }, time: 0.1, view: 'inside', angle: 0.35, zoom: 0.78 })),
];

const only = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await mkdir('public/stills', { recursive: true });
for (const shot of shots.filter((s) => !only || s.name.startsWith(only))) {
  const page = await browser.newPage({ viewport: { width: shot.size[0], height: shot.size[1] } });
  await page.goto('http://localhost:3000/en/design', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: 'main{display:block!important} main>section:first-of-type{position:fixed!important;inset:0} main>section:nth-of-type(2){display:none!important}' });
  await page.waitForFunction(() => 'ocoteStage' in window, undefined, { timeout: 120_000 });
  const cabin = { ...DEFAULT_CABIN, ...shot.cabin };
  const data = await page.evaluate(({ shot: s, cabin: c, type }) => {
    const { ocoteStage: stage } = window as unknown as { ocoteStage: Stage };
    stage.setCabin(c);
    stage.setInset(s.inset ?? {});
    stage.setView(s.view ?? 'outside');
    if (s.zoom) stage.zoom(s.zoom);
    stage.setAngle(s.angle, s.polar);
    stage.setTime(s.time ?? 0, true);
    stage.settle();
    return document.querySelector('canvas')!.toDataURL(type, 0.84);
  }, { shot, cabin, type: shot.name.endsWith('jpg') ? 'image/jpeg' : 'image/webp' });
  const bytes = Buffer.from(data.split(',')[1], 'base64');
  await writeFile(`public/stills/${shot.name}`, bytes);
  console.log(shot.name, `${Math.round(bytes.length / 1024)} KB`);
  await page.close();
}
await browser.close();
