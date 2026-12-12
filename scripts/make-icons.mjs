// Renders apps/web/public/icon.svg to the PNG sizes the PWA, iOS and Google sign-in need.
// Usage: node scripts/make-icons.mjs apps/web/public/icon.svg apps/web/public
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const [, , svgPath, outDir] = process.argv;
const svg = readFileSync(svgPath);
for (const size of [512, 192, 180, 120]) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(`${outDir}/icon-${size}.png`);
}
// Maskable: full-bleed background, logo shrunk into the 80% safe zone.
const inner = await sharp(svg, { density: 300 }).resize(400, 400).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#221D42' } })
  .composite([{ input: inner, top: 56, left: 56 }]).png().toFile(`${outDir}/icon-maskable-512.png`);
console.log('ok');
