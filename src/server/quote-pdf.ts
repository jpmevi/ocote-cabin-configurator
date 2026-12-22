import 'server-only';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Cabin } from '@/domain/cabin';
import { describeLine } from '@/domain/describe';
import { BOARD, DECK_DEPTH, DEPTH, areaOf, endOpenings, frontOpenings, lengthOf, roomsOf, wallHeight } from '@/domain/geometry';
import { fill, formatDate, formatMoney, type Dictionary, type Locale } from '@/i18n';
import type { Design } from './schema';

const hex = (value: string) => {
  const n = parseInt(value.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const INK = hex('#191d1a');
const MUTED = hex('#5c655e');
const LINE = hex('#cdd4cd');
const GLASS = hex('#cfdcdc');
const ROOF = hex('#3f4645');
const WOOD: Record<Cabin['wood'], ReturnType<typeof hex>> = {
  larch: hex('#c08b57'), thermo: hex('#7d5135'), silver: hex('#a9a59b'), charred: hex('#34302d'),
};
const WOOD_LINE: typeof WOOD = { larch: hex('#a8743f'), thermo: hex('#643d25'), silver: hex('#8f8b81'), charred: hex('#4a4541') };

/** Draws the front of the cabin from the same measurements the 3D scene uses. */
function elevation(page: PDFPage, cabin: Cabin, x: number, y: number, scale: number) {
  const length = lengthOf(cabin);
  const wall = wallHeight(cabin.roof, DEPTH / 2);
  const left = x + (0.3 + length / 2) * scale;
  const floor = y + 0.42 * scale;
  const rect = (rx: number, ry: number, w: number, h: number, color: ReturnType<typeof hex>) =>
    page.drawRectangle({ x: left + rx * scale, y: floor + ry * scale, width: w * scale, height: h * scale, color });

  if (cabin.roof === 'gable') rect(-length / 2 - 0.26, wall - 0.2, length + 0.52, wallHeight('gable', 0) - wall + 0.35, ROOF);
  rect(-length / 2, -0.2, length, wall + 0.2, WOOD[cabin.wood]);
  for (let bx = -length / 2 + BOARD * 2; bx < length / 2 - 0.01; bx += BOARD * 2) {
    page.drawLine({
      start: { x: left + bx * scale, y: floor - 0.2 * scale }, end: { x: left + bx * scale, y: floor + wall * scale },
      thickness: 0.35, color: WOOD_LINE[cabin.wood],
    });
  }
  if (cabin.roof !== 'gable') rect(-length / 2 - 0.26, wall - 0.05, length + 0.52, cabin.roof === 'green' ? 0.36 : 0.18, cabin.roof === 'green' ? hex('#6f7f4a') : ROOF);
  for (const o of frontOpenings(cabin)) {
    rect(o.start, o.sill, o.width, o.height, hex('#1c1e1d'));
    if (o.kind === 'door') {
      rect(o.start + 0.06, 0.06, 0.24, o.height - 0.12, GLASS);
      rect(o.start + 0.36, 0.06, o.width - 0.42, o.height - 0.12, WOOD[cabin.wood]);
      continue;
    }
    const pane = (o.width - 0.06 * (o.panes + 1)) / o.panes;
    for (let i = 0; i < o.panes; i++) rect(o.start + 0.06 + i * (pane + 0.06), o.sill + 0.06, pane, o.height - 0.12, GLASS);
  }
  if (cabin.deck) rect(-length / 2, -0.2, length, 0.16, hex('#8d6a47'));
  page.drawLine({ start: { x, y }, end: { x: x + (length + 0.6) * scale, y }, thickness: 0.8, color: INK });
}

function plan(page: PDFPage, cabin: Cabin, x: number, y: number, scale: number, font: PDFFont, t: Dictionary) {
  const length = lengthOf(cabin);
  const cx = x + (0.3 + length / 2) * scale;
  const cy = y + (DEPTH / 2) * scale;
  // z grows towards the front, which is at the bottom of the plan.
  const at = (px: number, pz: number) => ({ x: cx + px * scale, y: cy - pz * scale });
  const wall = (x1: number, z1: number, x2: number, z2: number, thickness = 3) =>
    page.drawLine({ start: at(x1, z1), end: at(x2, z2), thickness, color: INK });
  if (cabin.deck) {
    const corner = at(-length / 2, DEPTH / 2 + DECK_DEPTH);
    page.drawRectangle({ ...corner, width: length * scale, height: DECK_DEPTH * scale, borderColor: LINE, borderWidth: 0.8 });
  }
  const [hx, hz] = [length / 2, DEPTH / 2];
  wall(-hx, -hz, hx, -hz);
  wall(-hx, -hz, -hx, hz);
  wall(hx, -hz, hx, hz);
  wall(-hx, hz, hx, hz);
  const open = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    page.drawLine({ start: a, end: b, thickness: 4, color: rgb(1, 1, 1) });
    page.drawLine({ start: a, end: b, thickness: 0.8, color: INK });
  };
  for (const o of frontOpenings(cabin)) open(at(o.start, hz), at(o.start + o.width, hz));
  for (const o of endOpenings(cabin)) open(at(hx, o.start), at(hx, o.start + o.width));
  for (const room of roomsOf(cabin)) {
    if (room.name === 'bath') {
      wall(room.x + room.width, room.z, room.x + room.width, room.z + room.depth, 1.2);
      wall(room.x, room.z + room.depth, room.x + room.width - 0.8, room.z + room.depth, 1.2);
    }
    if (room.name === 'sleep' && cabin.modules > 2) {
      wall(room.x + room.width, room.z, room.x + room.width, room.z + 1.8, 1.2);
      wall(room.x + room.width, room.z + 2.8, room.x + room.width, room.z + room.depth, 1.2);
    }
    const label = t.pdf.rooms[room.name];
    const size = 7.5;
    const centre = at(room.x + room.width / 2, room.z + room.depth / 2);
    page.drawText(label, { x: centre.x - font.widthOfTextAtSize(label, size) / 2, y: centre.y - 3, size, font, color: MUTED });
  }
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

export async function quotePdf(design: Design, t: Dictionary, locale: Locale, link: string) {
  const { cabin, quote } = design;
  const doc = await PDFDocument.create();
  const reference = fill(t.pdf.reference, { slug: design.slug });
  doc.setTitle(`Ocote, ${t.pdf.title}, ${reference}`);
  doc.setLanguage(locale);
  doc.setProducer('Ocote');
  doc.setCreator('Ocote');
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);
  const [left, right] = [48, 547.28];
  const write = (text: string, x: number, y: number, size = 10, font = regular, color = INK) => page.drawText(text, { x, y, size, font, color });
  const writeRight = (text: string, y: number, size = 10, font = regular, color = INK) => write(text, right - font.widthOfTextAtSize(text, size), y, size, font, color);

  write('Ocote', left, 780, 24, bold);
  writeRight(t.pdf.title, 787, 11, bold);
  writeRight(`${reference}. ${fill(t.pdf.date, { date: formatDate(design.createdAt, locale) })}`, 772, 9, regular, MUTED);

  const width = right - left;
  const scale = width / (4 * 2.5 + 0.6);
  elevation(page, cabin, left, 556, scale * 0.8);
  write(t.pdf.front, left, 540, 9, regular, MUTED);
  const planScale = scale * 0.6;
  const planTop = 512;
  plan(page, cabin, left, planTop - DEPTH * planScale, planScale, regular, t);
  const facts = left + (lengthOf(cabin) + 1.2) * planScale;
  write(t.pdf.plan, facts, planTop - 8, 9, regular, MUTED);
  write(`${areaOf(cabin)} m²`, facts, planTop - 32, 20, bold);
  write(`${lengthOf(cabin)} × ${DEPTH} m`, facts, planTop - 49, 10, regular);

  let y = cabin.deck ? 288 : 330;
  for (const line of quote.lines) {
    const { group, option } = describeLine(line, t);
    write(group, left, y, 10, regular, MUTED);
    write(option, left + 92, y);
    writeRight(line.amount ? formatMoney(line.amount, locale) : t.pdf.included, y, 10, regular, line.amount ? INK : MUTED);
    y -= 16;
  }
  page.drawLine({ start: { x: left, y: y + 7 }, end: { x: right, y: y + 7 }, thickness: 0.8, color: INK });
  y -= 11;
  write(t.pdf.total, left, y, 13, bold);
  writeRight(formatMoney(quote.total, locale), y, 13, bold);
  y -= 18;
  write(t.pdf.deposit, left, y);
  writeRight(formatMoney(quote.deposit, locale), y);
  y -= 15;
  write(t.pdf.balance, left, y);
  writeRight(formatMoney(quote.balance, locale), y);

  let foot = 62;
  write(link, left, foot, 9, bold);
  foot -= 13;
  for (const line of wrap(`${t.pdf.note} ${t.pdf.demo}`, regular, 8, width)) {
    write(line, left, foot, 8, regular, MUTED);
    foot -= 10;
  }
  return doc.save();
}
