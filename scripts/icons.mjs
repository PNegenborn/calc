// Generates all app icons from one SVG design: node scripts/icons.mjs
import { Resvg } from '@resvg/resvg-js';
import { writeFileSync } from 'node:fs';

const BG = '#0e1014';
const KEY = '#22262e';
const OP = '#1c2a45';
const EQ = '#3d7bfd';
const TEXT = '#eef1f6';
const OP_TEXT = '#8fb8ff';

/** Four keys (+ − × =) in a 512 × 512 box. */
function keys() {
  const size = 168;
  const gap = 32;
  const o = (512 - 2 * size - gap) / 2;
  const at = (col, row) => [o + col * (size + gap), o + row * (size + gap)];
  const key = ([x, y], fill) => `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="40" fill="${fill}"/>`;
  const line = (x1, y1, x2, y2, color) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="18" stroke-linecap="round"/>`;
  const centre = ([x, y]) => [x + size / 2, y + size / 2];
  const h = 36; // half length of a symbol stroke

  const [px, py] = centre(at(0, 0));
  const [mx, my] = centre(at(1, 0));
  const [tx, ty] = centre(at(0, 1));
  const [ex, ey] = centre(at(1, 1));
  const d = h * Math.SQRT1_2;

  return [
    key(at(0, 0), KEY), line(px - h, py, px + h, py, TEXT), line(px, py - h, px, py + h, TEXT),
    key(at(1, 0), OP), line(mx - h, my, mx + h, my, OP_TEXT),
    key(at(0, 1), KEY), line(tx - d, ty - d, tx + d, ty + d, TEXT), line(tx - d, ty + d, tx + d, ty - d, TEXT),
    key(at(1, 1), EQ), line(ex - h, ey - 17, ex + h, ey - 17, '#fff'), line(ex - h, ey + 17, ex + h, ey + 17, '#fff'),
  ].join('');
}

/** Normal icon: rounded dark tile. */
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${BG}"/>${keys()}</svg>`;

/** Maskable icon: full-bleed background, content inside the 80% safe zone. */
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${BG}"/><g transform="translate(256 256) scale(0.72) translate(-256 -256)">${keys()}</g></svg>`;

const png = (svg, size, file) => {
  const out = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(`public/${file}`, out);
  console.log(`public/${file}`);
};

writeFileSync('public/icon.svg', icon);
console.log('public/icon.svg');
png(icon, 192, 'icon-192.png');
png(icon, 512, 'icon-512.png');
png(maskable, 192, 'maskable-192.png');
png(maskable, 512, 'maskable-512.png');
png(maskable, 180, 'apple-touch-icon.png'); // iOS rounds the corners itself
