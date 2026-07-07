// Generates PWA icons from an inline SVG. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

// A tiny "year of days" motif in the fulfillment ramp on a dark tile.
const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="0" fill="#16161a"/>
  <g transform="translate(96,96)">
    <rect x="0"   y="0"   width="88" height="88" rx="20" fill="#454541"/>
    <rect x="116" y="0"   width="88" height="88" rx="20" fill="#3b6fb0"/>
    <rect x="232" y="0"   width="88" height="88" rx="20" fill="#5ea0ee"/>
    <rect x="0"   y="116" width="88" height="88" rx="20" fill="#b15250"/>
    <rect x="116" y="116" width="88" height="88" rx="20" fill="#454541"/>
    <rect x="232" y="116" width="88" height="88" rx="20" fill="#3b6fb0"/>
    <rect x="0"   y="232" width="88" height="88" rx="20" fill="#e35c5b"/>
    <rect x="116" y="232" width="88" height="88" rx="20" fill="#5ea0ee"/>
    <rect x="232" y="232" width="88" height="88" rx="20" fill="#5ea0ee"/>
  </g>
</svg>`;

mkdirSync('static/icons', { recursive: true });
for (const size of [180, 192, 512]) {
	await sharp(Buffer.from(svg)).resize(size, size).png().toFile(`static/icons/icon-${size}.png`);
	console.log(`icon-${size}.png`);
}
