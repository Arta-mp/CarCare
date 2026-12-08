// Draws the app icon and writes every size the PWA and iOS need.
// The mark is the home screen's instrument cluster: a health needle over odometer drums.
// Run: node scripts/gen-icons.mjs
import { writeFileSync } from 'node:fs'
import sharp from 'sharp'

const C = {
  tile: '#111112',
  track: '#2a2a2d',
  tick: '#8e8e94',
  accent: '#5b8cff',
  ink: '#f2f2f2',
  drum: '#1f1f22',
}

const cx = 256
const cy = 286
const r = 124
const value = 0.75 // where the needle rests

const at = (t, rad) => [cx - rad * Math.cos(Math.PI * t), cy - rad * Math.sin(Math.PI * t)]
const f = (n) => n.toFixed(1)
const arc = (from, to, rad) => {
  const [x1, y1] = at(from, rad)
  const [x2, y2] = at(to, rad)
  return `M${f(x1)} ${f(y1)}A${rad} ${rad} 0 0 1 ${f(x2)} ${f(y2)}`
}

function mark() {
  const ticks = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => {
      const [x1, y1] = at(t, r - 36)
      const [x2, y2] = at(t, r - 54)
      return `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${C.tick}" stroke-width="10" stroke-linecap="round"/>`
    })
    .join('')
  const [nx, ny] = at(value, r - 30)

  // Odometer drums: three cells, the last showing ۸ (an inverted V) and two dim ۰ dots
  const w = 46
  const h = 60
  const gap = 8
  const top = 350
  const left = cx - (3 * w + 2 * gap) / 2
  const cells = [0, 1, 2]
    .map((i) => {
      const x = left + i * (w + gap)
      const mid = x + w / 2
      const glyph =
        i < 2
          ? `<rect x="${f(mid - 6)}" y="${top + h / 2 - 6}" width="12" height="12" rx="2" transform="rotate(45 ${f(mid)} ${top + h / 2})" fill="${C.ink}" fill-opacity=".38"/>`
          : `<path d="M${f(mid - 12)} ${top + h / 2 + 14}L${f(mid)} ${top + h / 2 - 15}L${f(mid + 12)} ${top + h / 2 + 14}" fill="none" stroke="${C.ink}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`
      return `<rect x="${f(x)}" y="${top}" width="${w}" height="${h}" rx="9" fill="${C.drum}"/>${glyph}`
    })
    .join('')

  return [
    `<path d="${arc(0, 1, r)}" fill="none" stroke="${C.track}" stroke-width="30" stroke-linecap="round"/>`,
    `<path d="${arc(0, value, r)}" fill="none" stroke="${C.accent}" stroke-width="30" stroke-linecap="round"/>`,
    ticks,
    `<line x1="${cx}" y1="${cy}" x2="${f(nx)}" y2="${f(ny)}" stroke="${C.ink}" stroke-width="14" stroke-linecap="round"/>`,
    `<circle cx="${cx}" cy="${cy}" r="20" fill="${C.ink}"/>`,
    `<circle cx="${cx}" cy="${cy}" r="7" fill="${C.tile}"/>`,
    cells,
  ].join('')
}

// The mark is scaled about the center to fill the tile, inside the maskable safe zone
/** radius 0 = full bleed for iOS and maskable icons, which the OS crops itself */
const svg = (radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="${C.tile}"/><g transform="translate(256 262) scale(1.16) translate(-256 -278)">${mark()}</g></svg>\n`

const out = new URL('../public/icons/', import.meta.url)
writeFileSync(new URL('icon.svg', out), svg(112))
const full = Buffer.from(svg(0))
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  await sharp(full, { density: 72 * (size / 512) * 4 }).resize(size, size).png().toFile(new URL(name, out).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
}
console.log('icons written')
