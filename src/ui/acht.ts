// Das Fastenbild: ein Körper aus Kacheln, gezeichnet wie ein altes Videospiel.
// Weiß ist Zucker, Gold ist Fett, Grün sind Ketone. Der Himmel geht über die Stunden von Nacht zu Morgen.
// Reine Zeichnung auf eine Leinwand, alle Maße in Punkten zu je 2 CSS-Pixeln.
import type { StageId, TileId } from '../core/stages';
import type { Mid } from '../core/muster';
import { CAP, STAGES, fat, gut, ketones, liver, stageAt, stomach } from '../core/stages';

export const U = 2;
const T = 30, G = 3, P = T + G, TOP = 9;
export const HIGH = 170, STRIP = 34;

const INK = '#05040f', BLUE = '#2446B8', GOLD = '#FFC93C', GOLD2 = '#E0A52A', SUGAR = '#ECE9FF', SUGAR2 = '#BEB7F0', GREEN = '#B6F56B';
const SKY: [number, string[]][] = [
  [0, ['#0A0920', '#0D0C29', '#110F33', '#15133D', '#191747']],
  [7, ['#0E0D2C', '#15133D', '#1D1A50', '#272263', '#332B73']],
  [13, ['#191747', '#251F5E', '#352A72', '#4A3684', '#664293']],
  [18, ['#2A2A72', '#3B3A8C', '#5A4BA3', '#8A5CAD', '#C276A8']],
];
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i]! - v) * t)).join(' ')})`; };
export function bands(h: number): string[] {
  let k = 0; while (k < SKY.length - 2 && h > SKY[k + 1]![0]) k++;
  const [a, x] = SKY[k]!, [b, y] = SKY[k + 1]!, t = Math.max(0, Math.min(1, (h - a) / (b - a)));
  return x.map((c, i) => mix(c, y[i]!, t));
}

// --- Kleine Bilder: X Farbe, o heller, - dunkler --------------------------------
type Pic = Exclude<TileId, 'auto'> | Mid;
const ICON: Record<Pic, { c: string; hi: string; lo: string; b: string[] }> = {
  hirn: { c: '#F29ABF', hi: '#FFD0E2', lo: '#B4527F', b: ['....XXX.XXX....', '..XoXXX-XXoXX..', '.XoX-XX-X-XXoX.', '.XX-XXX-XX--XX.', 'XXXX-XX-XXXX-XX', 'XX--XXX-X--XXXX', 'XXXXX-X-XXX-XXX', '.X-XXXX-XX-XXX.', '..XX-XX-X-XXX..', '....XXX.XXX....'] },
  herz: { c: '#FF4F6D', hi: '#FFC2CC', lo: '#B31F49', b: ['..XXX.XXX..', '.XooXXXXXX.', 'XXoXXXXXXXX', 'XXXXXXXXXX-', 'XXXXXXXXXX-', '.XXXXXXXX-.', '..XXXXXX-..', '...XXXX-...', '....XX-....', '.....X.....'] },
  leber: { c: '#D8486B', hi: '#FF93A9', lo: '#97234C', b: ['....XXXXXXX....', '.XXooXXXX-XXXX.', 'XXooXXXXX-XXXXX', 'XXoXXXXXX-XXXXX', 'XXXXXXXXX-XXXX.', 'XXXXXXXX-XXX...', 'XXXXXXX--......', '-XXXXX-........', '.-XX--.........'] },
  magen: { c: '#F2875B', hi: '#FFC39F', lo: '#B5502F', b: ['...XX........', '...XX...XX...', '...XXX.XXXXX.', '....XXXXooXXX', '....XXXXXoXXX', '.....XXXXXXXX', '....XXXXXXXX-', '..XXXXXXXXX-.', 'XXXXXXXXXX-..', 'XX--XXXX--...', 'XX...........'] },
  darm: { c: '#EE8FA8', hi: '#FFC9D6', lo: '#A9476B', b: ['ooXXXXXXXXX..', 'XXXXXXXXXXXX.', '--------XXXX.', '.XXXXXXXXXX-.', 'XXXXXXXXXX-..', 'XXX---------.', 'XXXXXXXXXXX..', '-XXXXXXXXXXX.', '.-------XXXX.', '...XXXXXXXX-.', '...XXXXXXX-..'] },
  fett: { c: '#FFE08A', hi: '#FFFFFF', lo: '#C98612', b: ['....X....', '....X....', '...XXX...', '...XXX...', '..XXXXX..', '.XoXXXXX.', '.XoXXXXX.', 'XXoXXXXX-', 'XXXXXXXX-', '.XXXXXX-.', '..XXX--..'] },
  arm: { c: '#F0B491', hi: '#FFE0CC', lo: '#B06F50', b: ['..XXXX.......', '.XXXXXX......', '.XXXXX.......', '..XXX........', '..XXX...XX...', '..XXX.XooXXX.', '..XXXXXoXXXXX', '..-XXXXXXXXXX', '...-XXXXXXXXX', '....--XXXXXXX', '......-------'] },
  bein: { c: '#F0B491', hi: '#FFE0CC', lo: '#B06F50', b: ['XXXX.........', 'XooXXXX......', 'XXooXXXXXX...', '-XXXXooXXXXX.', '.--XXXXXXXXX.', '...---XXXXX-.', '......XXXX-..', '......XXXX...', '.....XXXX....', '.....XXX-....', '.....XXX.....', '.....XXXXX...', '.....XXXXXX..'] },
  bed: { c: '#F4EFDC', hi: '#FFFFFF', lo: '#B9B4E8', b: ['....XXXX...', '..XXXX.....', '.XXXX......', '.XXX.......', 'XXXX.......', 'XXXX.......', 'XXXXX.....X', '.XXXXX...XX', '.-XXXXXXXX.', '..-XXXXXX..', '....----...'] },
  wake: { c: '#FFC93C', hi: '#FFF0B8', lo: '#E08A2A', b: ['.....X.....', '.X...X...X.', '..X.....X..', '....XXX....', '...XooXX...', 'XX.XoXXX.XX', '...XXXX-...', '....X--....', '..X.....X..', '.X...X...X.', '.....X.....'] },
  sleep: { c: '#8FA8F5', hi: '#FFFFFF', lo: '#A8703F', b: ['-............', '-............', '-.ooo........', '-.ooo.XXXXX..', '-.oooXXXXXXX.', '-XXXXXXXXXXXX', '-------------', '-...........-', '-...........-'] },
  steps: { c: '#4FC3C7', hi: '#D8FBFC', lo: '#E9E6FF', b: ['...XXXX......', '..XXXXXX.....', '..XoXXXXX....', '.XXXoXXXXXX..', 'XXXXXoXXXXXXX', 'XXXXXXXXXXXXX', '-------------'] },
  last: { c: '#F5F1FF', hi: '#C9C2F2', lo: '#9A93D0', b: ['..o...o...o..', '.o...o...o...', '..o...o...o..', '.............', 'XXXXXXXXXXXXX', '.XXXXXXXXXX-.', '.XXXXXXXXXX-.', '..XXXXXXXX-..', '....-----....'] },
  fast: { c: '#C98A4B', hi: '#FFC93C', lo: '#8FA8F5', b: ['XXXXXXXXXXX', '.X-------X.', '.X-ooooo-X.', '..X-ooo-X..', '...X-o-X...', '....XoX....', '...X-o-X...', '..X--o--X..', '.X--ooo--X.', '.X-ooooo-X.', 'XXXXXXXXXXX'] },
  sweet: { c: '#FF6FA3', hi: '#FFD0E2', lo: '#C2185B', b: ['X.........X', 'XX.XXXXX.XX', 'XXXXooXXXXX', '.XXoXXX-XX.', '.XXXXX--XX.', 'XXXXX--XXXX', 'XX.XXXXX.XX', 'X.........X'] },
  kcal: { c: '#FF7A3C', hi: '#FFE08A', lo: '#C43D1E', b: ['.....X.....', '....XX.....', '....XXX.X..', '.X.XXXX.XX.', '.XXXXXXXXX.', 'XXXXXXXXXXX', 'XXXXooXXXXX', 'XXXooooXXXX', '-XXoooooXX-', '.-XooooXX-.', '..--ooo--..'] },
  train: { c: '#8E8AA8', hi: '#E4E1F5', lo: '#55516F', b: ['...XXXXX...', '..XX...XX..', '..XX...XX..', '...XX.XX...', '.XXXXXXXXX.', 'XXoXXXXXXX-', 'XoXXXXXXXX-', 'XXXXXXXXXX-', '-XXXXXXXX--', '.---------.'] },
  out: { c: '#5BB85F', hi: '#C6F0A8', lo: '#A8703F', b: ['....XXXX....', '..XXXXXXXX..', '.XXooXXXXXX.', 'XXXoXXXXXXXX', 'XXXXXXXXXXXX', '.XXXXXXXXXX.', '...XXXXXX...', '.....--.....', '.....--.....', '....----....'] },
  dkg: { c: '#C7D3EA', hi: '#B6F56B', lo: '#1D2B16', b: ['.XXXXXXXXXX.', 'XX--------XX', 'XX-o-oo-o-XX', 'XX--------XX', 'XXXXXXXXXXXX', 'XXXXXXXXXXXX', 'XXXXXXXXXXXX', 'XXXXXXXXXXXX', '.XXXXXXXXXX.'] },
};

export interface Tile { id: TileId; x: number; y: number; flip?: boolean }
interface Grid { X: (c: number) => number; Y: (r: number) => number }
const grid = (w: number): Grid => { const x0 = Math.round((w - 5 * T - 4 * G) / 2); return { X: (c) => x0 + c * P, Y: (r) => 7 + r * P }; };
export function tiles(w: number): Tile[] {
  const { X, Y } = grid(w), t = (id: TileId, c: number, r: number, flip = false): Tile => ({ id, x: X(c), y: Y(r), flip });
  return [t('hirn', 2, 0), t('arm', 0, 1), t('leber', 1, 1), t('herz', 2, 1), t('magen', 3, 1), t('arm', 4, 1, true), t('fett', 1, 2), t('darm', 2, 2), t('fett', 3, 2), t('bein', 1, 3), t('bein', 3, 3, true), { id: 'auto', x: Math.max(w - 6 - T, X(3) + P), y: Y(3) }];
}
const LABEL: Record<TileId, string> = { hirn: 'HIRN', herz: 'HERZ', leber: 'LEBER', magen: 'MAGEN', darm: 'DARM', fett: 'FETT', arm: 'ARM', bein: 'BEIN', auto: '' };
/** Welche Felder in welchem Abschnitt leuchten. */
const LIT: Record<StageId, TileId[]> = { essen: ['magen', 'darm'], leber: ['leber'], fett: ['fett'], ketone: ['hirn'] };

// --- Wege durch die Fugen ------------------------------------------------------
interface Way { p: [number, number][]; f: number; c: string; green?: number }
function ways(g: Grid, h: number): Way[] {
  const { X, Y } = g, eat = Math.max(0, 1 - h / 4.5), up = gut(h) / 0.7, out = Math.min(1, 0.12 + Math.max(0, h - 1.5) * 0.25), burn = h < 0.5 ? 0 : fat(h), keto = Math.max(0, (ketones(h) - 0.15) / 0.35);
  return [
    { p: [[X(3) + 8, Y(1) + 26], [X(3) + 8, Y(2) - 3], [X(2) + 21, Y(2) - 3], [X(2) + 21, Y(2) + 4]], f: eat, c: SUGAR },
    { p: [[X(2) + 7, Y(2) + 3], [X(2) + 7, Y(2) - 3], [X(1) + 21, Y(2) - 3], [X(1) + 21, Y(1) + 24]], f: up, c: SUGAR },
    { p: [[X(2) + 3, Y(2) + 24], [X(2) - 3, Y(2) + 24], [X(2) - 3, Y(3) - 3], [X(1) + 21, Y(3) - 3], [X(1) + 21, Y(3) + 4]], f: up * 0.7, c: SUGAR },
    { p: [[X(2) + 24, Y(2) + 13], [X(3) + 4, Y(2) + 13]], f: up * 0.5, c: GOLD },
    { p: [[X(1) + 21, Y(1) + 3], [X(1) + 21, Y(1) - 3], [X(2) + 13, Y(1) - 3], [X(2) + 13, Y(0) + 24]], f: out, c: SUGAR, green: keto },
    { p: [[X(1) + 3, Y(2) + 9], [X(1) - 3, Y(2) + 9], [X(1) - 3, Y(1) + 21], [X(0) + 24, Y(1) + 21]], f: burn, c: GOLD },
    { p: [[X(3) + 24, Y(2) + 9], [X(4) - 3, Y(2) + 9], [X(4) - 3, Y(1) + 21], [X(4) + 4, Y(1) + 21]], f: burn, c: GOLD },
    { p: [[X(3) + 3, Y(2) + 20], [X(3) - 3, Y(2) + 20], [X(3) - 3, Y(1) + 21], [X(2) + 24, Y(1) + 21]], f: burn * 0.8, c: GOLD },
    { p: [[X(1) + 8, Y(2) + 24], [X(1) + 8, Y(3) + 5]], f: burn * 0.8, c: GOLD },
    { p: [[X(3) + 20, Y(2) + 24], [X(3) + 20, Y(3) + 5]], f: burn * 0.8, c: GOLD },
    { p: [[X(1) + 7, Y(2) + 4], [X(1) + 7, Y(1) + 24]], f: keto * 0.8, c: GOLD },
  ];
}
const EVERY = [26, 32, 40, 52, 68, 90, 130, 190];
const every = (f: number) => { const x = 26 / f; return EVERY.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); };
function along(p: [number, number][], s: number): [number, number] | null {
  for (let i = 1; i < p.length; i++) { const [ax, ay] = p[i - 1]!, [bx, by] = p[i]!, l = Math.abs(bx - ax) + Math.abs(by - ay); if (s <= l) return [ax + Math.sign(bx - ax) * Math.min(s, Math.abs(bx - ax)), ay + Math.sign(by - ay) * Math.min(s, Math.abs(by - ay))]; s -= l; }
  return null;
}
const rnd = (i: number) => { let x = Math.imul(i ^ 0x5bd1e995, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

// --- Stift ---------------------------------------------------------------------
type Ctx = CanvasRenderingContext2D;
interface Pen { c: Ctx; u: number; dpr: number; w: number; dot: (size: number) => number; R: (x: number, y: number, w: number, h: number, col: string) => void; text: (s: string, x: number, y: number, size: number, col: string, o?: { right?: boolean; mid?: boolean; shade?: string | null }) => number }
function pen(c: Ctx, w: number, dpr: number): Pen {
  const u = U * dpr;
  // Ein Schriftpunkt soll genau auf Gerätepixel fallen. Wo das die Größe zu sehr ändern würde, bleibt es bei der krummen Zahl.
  const dot = (size: number) => { const q = (size * dpr) / 8, r = Math.round(q); return r && Math.abs(r / q - 1) < 0.16 ? r : q; };
  const R: Pen['R'] = (x, y, bw, bh, col) => { c.fillStyle = col; const a = Math.round(x * u), b = Math.round(y * u); c.fillRect(a, b, Math.round((x + bw) * u) - a, Math.round((y + bh) * u) - b); };
  const text: Pen['text'] = (s, x, y, size, col, o = {}) => {
    const px = dot(size), len = s.length * 8 * px - px, x0 = Math.round(x * u - (o.right ? len : o.mid ? len / 2 : 0)), y0 = Math.round(y * u) + 7 * px;
    c.font = `${8 * px}px "Press Start 2P"`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    if (o.shade !== null) { c.fillStyle = o.shade ?? INK; c.fillText(s, x0 + px, y0 + px); }
    c.fillStyle = col; c.fillText(s, x0, y0); return len / u;
  };
  return { c, u, dpr, w, dot, R, text };
}
function icon({ R }: Pen, id: Pic, cx: number, cy: number, flip = false, big = 0) {
  const { c, hi, lo, b } = ICON[id], bw = b[0]!.length, bh = b.length, x0 = Math.round(cx - bw / 2), y0 = Math.round(cy - bh / 2) - big;
  const at = (r: number, k: number) => b[r]?.[flip ? bw - 1 - k : k] ?? '.';
  for (let r = -1; r <= bh; r++) for (let k = -1; k <= bw; k++) if (at(r, k) === '.' && [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1]].some(([a, z]) => at(r - a!, k - z!) !== '.')) R(x0 + k, y0 + r, 1, 1, INK);
  for (let r = 0; r < bh; r++) for (let k = 0; k < bw; k++) { const v = at(r, k); if (v !== '.') R(x0 + k, y0 + r, 1, 1, v === 'o' ? hi : v === '-' ? lo : c); }
}
function fill({ R }: Pen, x: number, y: number, w: number, h: number, level: number, a: string, b: string) {
  const top = Math.round(level * h * 2) / 2; if (top < 0.5) return;
  R(x, y + h - top, w, top, a); for (let k = 3; k < top; k += 3) R(x, y + h - k - 0.5, w, 0.5, b);
}
/** Schatten oder Goldrand, liegt unter den wandernden Punkten. */
function frame({ R }: Pen, { x, y, id }: Tile, k: number, lit: boolean) {
  if (id === 'auto') return;
  if (lit) { R(x - 3, y - 3, T + 7, T + 7, INK); R(x - 2, y - 2, T + 4, T + 4, k % 16 < 8 ? GOLD : '#FFDD7A'); } else R(x + 1.5, y + 1.5, T, T, INK);
}
function body(p: Pen, t: Tile, h: number, k: number, sel: boolean) {
  const { R, text } = p, { x, y, id } = t;
  if (id === 'auto') {
    const near = h >= 18 ? 1 : h >= 14 ? 0.5 : 0;
    R(x, y, T, T, '#2B2944'); for (let i = 0; i < T; i += 4) { const col = sel ? '#FFFFFF' : near ? '#A7A2DC' : '#6E6A99', n = Math.min(2, T - i); R(x + i, y, n, 1, col); R(x + i, y + T - 1, n, 1, col); R(x, y + i, 1, n, col); R(x + T - 1, y + i, 1, n, col); }
    const ink = near === 1 ? '#D6D2FF' : near ? '#A9A4DA' : '#8782B8';
    text('AUTO-', x + T / 2, y + 3.5, 8, ink, { mid: true }); text('PHAGIE', x + T / 2, y + 9, 8, ink, { mid: true }); text('?', x + T / 2 + 0.5, y + 16.5, 20, near === 1 ? '#FFFFFF' : ink, { mid: true });
    return;
  }
  R(x, y, T, T, BLUE);
  const sweet = id === 'leber' ? liver(h) : id === 'magen' ? stomach(h) : id === 'darm' ? gut(h) : 0, level = id === 'fett' ? fat(h) : sweet, name = LABEL[id];
  R(x, y, T, 1.5, 'rgba(255,255,255,.18)'); R(x, y, 1.5, T, 'rgba(255,255,255,.18)'); R(x, y + T - 1.5, T, 1.5, 'rgba(0,0,0,.3)'); R(x + T - 1.5, y, 1.5, T, 'rgba(0,0,0,.3)');
  // Der Name steht immer auf Blau, darunter liegt der Speicher. Die gestrichelte Linie heißt voll.
  if (id === 'fett') fill(p, x, y + TOP, T, T - TOP, level, GOLD, GOLD2); else if (sweet) fill(p, x, y + TOP, T, T - TOP, level, SUGAR, SUGAR2);
  if (id === 'hirn') fill(p, x, y + TOP, T, T - TOP, Math.max(0, ketones(h) - 0.15) * 0.4, GREEN, '#7DB53C'); // Ketone decken erst wenige Prozent
  if (id === 'leber' || id === 'fett') for (let i = 1; i < T; i += 4) R(x + i, y + TOP - 0.5, 2, 0.5, '#FFFFFF');
  text(name, x + 2.5, y + 2.5, 8, '#FFFFFF');
  const num = id === 'leber' && h >= 4;
  icon(p, id, x + (num ? 9.5 : 15), y + (num ? 15.5 : 18.5), t.flip, id === 'herz' && (k % 8 === 0 || k % 8 === 2) ? 1 : 0);
  if (num) text(String(Math.round(liver(h) * 100)), x + T - 1.5, y + T - 8, 13, '#1B1746', { right: true, shade: '#FFFFFF' });
  if (sel) { R(x - 2, y - 2, T + 4, 1.5, '#FFFFFF'); R(x - 2, y + T + 0.5, T + 4, 1.5, '#FFFFFF'); R(x - 2, y - 2, 1.5, T + 4, '#FFFFFF'); R(x + T + 0.5, y - 2, 1.5, T + 4, '#FFFFFF'); }
}
function sky({ R, w }: Pen, high: number, h: number, k: number, n: number, free?: [number, number, number, number]) {
  const b = bands(h), s = high / 5; b.forEach((c, i) => R(0, i * s, w, s + 0.5, c));
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd(i * 7) * w), y = Math.floor(rnd(i * 7 + 1) * high), big = rnd(i * 7 + 2) > 0.7, tw = (k + Math.floor(rnd(i * 7 + 5) * 90)) % 90 < 5;
    if (free && x > free[0] && y > free[1] && x < free[2] && y < free[3]) continue; // kein Stern hinter der Legende
    R(x, y, big ? 2 : 1, big ? 2 : 1, `rgba(255,255,255,${tw ? 0.75 : (0.12 + 0.26 * rnd(i * 7 + 3)).toFixed(2)})`);
  }
}
function sparks({ R }: Pen, x: number, y: number, k: number, seed: number) {
  for (let i = 0; i < 5; i++) { const cyc = Math.floor((k + i * 5) / 24), on = (k + i * 5) % 24 < 7; if (!on) continue; const a = rnd(seed + cyc * 13 + i * 101), side = Math.floor(a * 4), q = rnd(seed + cyc * 17 + i * 31) * (T + 8) - 4, d = 4 + rnd(seed + cyc * 7 + i) * 2; const [sx, sy] = side === 0 ? [q, -d] : side === 1 ? [q, T + d - 1] : side === 2 ? [-d, q] : [T + d - 1, q]; R(x + Math.round(sx), y + Math.round(sy), i % 2 ? 1 : 2, i % 2 ? 1 : 2, i % 3 ? GOLD : '#FFFFFF'); }
}
function packets({ R }: Pen, list: Way[], k: number) {
  for (const w of list) {
    if (w.f < 0.06) continue;
    const e = every(w.f), base = Math.floor(k / e);
    for (let j = 0; ; j++) { const q = along(w.p, (k % e) + j * e); if (!q) break; const c = w.green && rnd((base - j) * 3 + 11) < w.green * 0.62 ? GREEN : w.c; R(q[0] + 1, q[1] + 1, 3, 3, INK); R(q[0], q[1], 3, 3, c); }
  }
}

export interface Look { h: number; goal: number; end: string; frame: number; peek: boolean; sel: TileId | null }
/** Das große Bild im Fasten-Blatt. `w` in Punkten, `dpr` Gerätepixel je CSS-Pixel. */
export function draw(c: Ctx, w: number, dpr: number, o: Look) {
  const p = pen(c, w, dpr), { R, text } = p, h = Math.max(0, Math.min(CAP, o.h)), k = o.frame, g = grid(w), st = stageAt(h), over = o.h >= CAP;
  sky(p, HIGH, h, k, 34, [0, g.Y(3), 52, g.Y(3) + T]);
  const all = tiles(w), lit = over ? [] : LIT[st.id], hot = all.filter((t) => lit.includes(t.id));
  for (const t of all) if (!hot.includes(t)) frame(p, t, k, false);
  for (const t of hot) frame(p, t, k, true);
  packets(p, ways(g, h), k); // zwischen Rahmen und Kacheln: Sie kommen darunter hervor und verschwinden darunter
  for (const t of all) body(p, t, h, k, o.sel === t.id);
  hot.forEach((t, i) => sparks(p, t.x, t.y, k, i * 977 + 3));
  if (h >= 18) sparks(p, w - 6 - T, g.Y(3), k + 9, 4242);
  if (o.h >= o.goal && !o.peek) sparks(p, w - 6 - 36, 7, k + 4, 777);

  // Überschrift links, Uhr rechts, wie im Video
  const name = (over ? 'Essenszeit' : st.name).toUpperCase(), tw = (name.length * 8 * p.dot(9)) / p.u;
  R(7.5, 8.5, tw + 7, 12.5, INK); R(6, 7, tw + 7, 12.5, GOLD); R(7, 8, tw + 5, 10.5, '#0B0A22'); text(name, 10, 11, 9, GOLD);
  const lw = Math.min(72, w - 6 - (g.X(2) + T + 5)), lx = w - 6 - lw;
  R(lx + 1.5, 8.5, lw, 30, INK); R(lx, 7, lw, 30, '#6E7F3E'); R(lx + 1, 8, lw - 2, 28, '#1D2B16'); text(o.peek ? 'VORSCHAU' : o.h >= o.goal ? 'GESCHAFFT' : 'STUNDEN', lx + 4, 10.5, 7, '#8FA65A', { shade: null });
  const q20 = (((lw - 13) / 2) * p.u) / 20, fs = (Math.abs(Math.round(q20) / q20 - 1) < 0.12 ? Math.round(q20) : q20) * 20, H = Math.floor(o.h + 1e-6), M = Math.floor((o.h - H) * 60 + 1e-6), ds = `${H}${k % 8 < 5 || o.peek ? ':' : ' '}${String(M).padStart(2, '0')}`;
  c.font = `${fs}px VT323`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = GREEN;
  const cw = Math.round(fs * 0.4), dx = Math.round((lx + lw - 4) * p.u) - ds.length * cw; [...ds].forEach((ch, i) => c.fillText(ch, dx + i * cw, Math.round(34 * p.u)));

  // Legende
  const ly = g.Y(3) + 7; ([['ZUCKER', SUGAR], ['FETT', GOLD], ['KETONE', GREEN]] as const).forEach(([t, col], i) => { const dim = t === 'KETONE' && h < 12; R(6.5, ly + i * 8 + 0.5, 3.5, 3.5, INK); R(6, ly + i * 8, 3.5, 3.5, dim ? '#5E6E4A' : col); text(t, 12, ly + i * 8, 7, dim ? '#8782B8' : '#D6D2FF'); });

  // Der Balken: 0 bis 20 Stunden, die weiße Linie ist das Ziel
  const bx = 6, bw = w - 12, by = 146, bh = 9, X = (v: number) => bx + 1 + ((bw - 2) * Math.max(0, Math.min(CAP, v))) / CAP;
  R(bx + 1, by + 1, bw, bh, INK); R(bx, by, bw, bh, '#4B4590'); R(bx + 1, by + 1, bw - 2, bh - 2, '#1B1840');
  const len = X(h) - bx - 1; if (len > 0) { R(bx + 1, by + 1, len, bh - 2, GOLD); for (let q = 4; q < len; q += 5) R(bx + 1 + q, by + 1, Math.min(1, len - q), bh - 2, GOLD2); }
  const gx = X(o.goal); R(gx - 0.5, by - 2, 3, bh + 5, INK); R(gx - 1, by - 2.5, 2, bh + 5, '#FFFFFF');
  const half = 10.5; text(o.end, Math.min(w - 6 - half, Math.max(6 + half, gx)), by + bh + 4.5, 8, '#FFFFFF', { mid: true });
  for (const s of STAGES) if (s.from && Math.abs(s.from - o.goal) > 0.4) { const sx = X(s.from); R(sx - 0.5, by + bh, 1, 2, '#A7A2DC'); if (Math.abs(X(s.from) - gx) > 20) text(`${s.from}H`, sx, by + bh + 4.5, 8, '#A7A2DC', { mid: true }); }
  const px = Math.round(X(h)), pc = o.peek ? GREEN : '#FFFFFF'; for (let i = 0; i < 3; i++) { R(px - 2 + i, by - 6 + i, 5 - 2 * i, 1, pc); }
}

/** Der kleine Zeiger auf "Heute": die Stationen in einer Reihe, die aktuelle leuchtet. */
export function drawStrip(c: Ctx, w: number, dpr: number, h0: number, k: number) {
  const p = pen(c, w, dpr), h = Math.max(0, Math.min(CAP, h0)), st = stageAt(h), ids: TileId[] = ['magen', 'leber', 'fett', 'hirn', 'auto'], s = 24, gap = (w - 12 - ids.length * s) / (ids.length - 1), i0 = STAGES.indexOf(st), t0 = st.from, t1 = STAGES[i0 + 1]?.from ?? CAP;
  sky(p, STRIP, h, k, 14);
  const X = (i: number) => 6 + i * (s + gap), y = 5;
  ids.slice(0, -1).forEach((_, i) => { const a = X(i) + s + 2, b = X(i + 1) - 3, done = i < i0 ? 1 : i === i0 ? (h - t0) / (t1 - t0) : 0, n = Math.floor((b - a) / 4); for (let q = 0; q < n; q++) p.R(a + q * 4 + 1, y + s / 2 - 1, 2, 2, q < done * n && i < 3 ? GOLD : 'rgba(5,4,15,.42)'); });
  ids.forEach((id, i) => {
    const x = X(i), lit = i === i0 && h0 < CAP;
    if (id === 'auto') { const col = h >= 18 ? '#D6D2FF' : '#6E6A99'; p.R(x, y, s, s, '#2B2944'); for (let q = 0; q < s; q += 4) { p.R(x + q, y, 2, 1, col); p.R(x + q + 2, y + s - 1, 2, 1, col); p.R(x, y + q + 2, 1, 2, col); p.R(x + s - 1, y + q, 1, 2, col); } p.text('?', x + s / 2 + 0.5, y + 7, 20, h >= 18 ? '#FFFFFF' : '#8782B8', { mid: true }); return; }
    if (lit) { p.R(x - 3, y - 3, s + 6, s + 6, INK); p.R(x - 2, y - 2, s + 4, s + 4, k % 16 < 8 ? GOLD : '#FFDD7A'); } else p.R(x + 1, y + 1, s, s, INK);
    p.R(x, y, s, s, BLUE); p.R(x, y, s, 1, 'rgba(255,255,255,.18)'); p.R(x, y, 1, s, 'rgba(255,255,255,.18)'); p.R(x, y + s - 1, s, 1, 'rgba(0,0,0,.3)'); p.R(x + s - 1, y, 1, s, 'rgba(0,0,0,.3)');
    fill(p, x, y, s, s, id === 'magen' ? stomach(h) : id === 'leber' ? liver(h) : id === 'fett' ? fat(h) : 0, id === 'fett' ? GOLD : SUGAR, id === 'fett' ? GOLD2 : SUGAR2);
    icon(p, id as Exclude<TileId, 'auto'>, x + s / 2, y + s / 2);
  });
}
/** Ein einzelnes Feld, für die Liste der Abschnitte. */
export function drawTile(c: Ctx, dpr: number, id: TileId) {
  const p = pen(c, 22, dpr), s = 22;
  if (id === 'auto') { p.R(0, 0, s, s, '#2B2944'); for (let q = 0; q < s; q += 4) { const n = Math.min(2, s - q); p.R(q, 0, n, 1, '#A7A2DC'); p.R(q, s - 1, n, 1, '#A7A2DC'); p.R(0, q, 1, n, '#A7A2DC'); p.R(s - 1, q, 1, n, '#A7A2DC'); } p.text('?', s / 2 + 0.5, 6, 20, '#FFFFFF', { mid: true }); return; }
  p.R(0, 0, s, s, BLUE); p.R(0, 0, s, 1, 'rgba(255,255,255,.18)'); p.R(0, 0, 1, s, 'rgba(255,255,255,.18)'); p.R(0, s - 1, s, 1, 'rgba(0,0,0,.3)'); p.R(s - 1, 0, 1, s, 'rgba(0,0,0,.3)'); icon(p, id, s / 2, s / 2);
}
// --- Die Landkarte der Gewohnheiten -------------------------------------------------
export const MAP = 92;
const M = 24, PLACE: [Mid, number, number, string][] = [['bed', 0, 0, 'EINSCHLAFEN'], ['wake', 1, 0, 'AUFWACHEN'], ['steps', 2, 0, 'SCHRITTE'], ['last', 3, 0, 'ESSEN'], ['sleep', 0, 1, 'SCHLAF'], ['dkg', 1, 1, 'GEWICHT'], ['out', 2, 1, 'DRAUSSEN'], ['fast', 3, 1, 'FASTEN']];
export interface Node { id: Mid; n: number; own: boolean }
export interface Link { a: Mid; b: Mid; klar: boolean }
/** Felder der Karte. Vier Spalten im Lauf des Tages: Nacht, Morgen, Tag, Abend. */
export function mapTiles(w: number) { const col = (w - 12) / 4; return PLACE.map(([id, c, r, name]) => ({ id, x: Math.round(6 + (c + 0.5) * col - M / 2), y: r ? 56 : 12, r, name })); }
export function drawMap(c: Ctx, w: number, dpr: number, o: { nodes: Node[]; links: Link[]; sel: Mid | null; frame: number }) {
  const p = pen(c, w, dpr), { R, text } = p, k = o.frame, all = mapTiles(w), of = (id: Mid) => all.find((t) => t.id === id);
  sky(p, MAP, 9, k, 22);
  // Wege: aus dem einen Feld in die Fuge zwischen den Reihen, dort hinüber und in das andere hinein. Die Punkte laufen vom Früheren zum Späteren.
  let lane = 0; const use = new Map<number, number>(); // Ein Weg je Spur, gezählt nach Spalten, damit sich nichts überdeckt
  for (const l of o.links) {
    const a = of(l.a), b = of(l.b); if (!a || !b || a === b) continue;
    const slot = (t: typeof a) => { const i = use.get(t.x) ?? 0; use.set(t.x, i + 1); return t.x + M / 2 - 1 + [0, 6, -6, 3, -3][i % 5]!; }, straight = a.x === b.x && a.r !== b.r;
    const xa = slot(a), xb = straight ? xa : slot(b), ya = a.r ? a.y - 1 : a.y + M - 1, yb = b.r ? b.y - 1 : b.y + M - 1, yl = 40 + (lane++ % 4) * 4;
    const way: [number, number][] = straight ? [[xa, ya], [xa, yb]] : [[xa, ya], [xa, yl], [xb, yl], [xb, yb]], gap = l.klar ? 4 : 7, dim = !!o.sel && o.sel !== l.a && o.sel !== l.b;
    for (let s = Math.floor(k / 2) % gap; ; s += gap) { const q = along(way, s); if (!q) break; R(q[0] + 0.5, q[1] + 0.5, 2, 2, INK); R(q[0], q[1], 2, 2, dim ? '#6E6A99' : l.klar ? GOLD : '#D6D2FF'); }
  }
  for (const t of all) {
    const n = o.nodes.find((q) => q.id === t.id), have = n?.n ?? 0, { x, y } = t, ok = have >= 20, sel = o.sel === t.id;
    if (ok) {
      if (n!.own) { R(x - 3, y - 3, M + 6, M + 6, INK); R(x - 2, y - 2, M + 4, M + 4, GOLD); } else R(x + 1.5, y + 1.5, M, M, INK);
      R(x, y, M, M, BLUE); R(x, y, M, 1, 'rgba(255,255,255,.18)'); R(x, y, 1, M, 'rgba(255,255,255,.18)'); R(x, y + M - 1, M, 1, 'rgba(0,0,0,.3)'); R(x + M - 1, y, 1, M, 'rgba(0,0,0,.3)');
      icon(p, t.id, x + M / 2, y + M / 2);
    } else { // noch nicht dabei: gestrichelt, darin steigt der Stand der Tage
      R(x, y, M, M, '#2B2944'); const f = Math.round((have / 20) * M); if (f) R(x, y + M - f, M, f, '#575282');
      p.c.globalAlpha = 0.45; icon(p, t.id, x + M / 2, y + M / 2); p.c.globalAlpha = 1;
      for (let q = 0; q < M; q += 4) { const m = Math.min(2, M - q); R(x + q, y, m, 1, '#8782B8'); R(x + q, y + M - 1, m, 1, '#8782B8'); R(x, y + q, 1, m, '#8782B8'); R(x + M - 1, y + q, 1, m, '#8782B8'); }
    }
    if (sel) { R(x - 3, y - 3, M + 6, 1.5, '#FFFFFF'); R(x - 3, y + M + 1.5, M + 6, 1.5, '#FFFFFF'); R(x - 3, y - 3, 1.5, M + 6, '#FFFFFF'); R(x + M + 1.5, y - 3, 1.5, M + 6, '#FFFFFF'); }
    text(t.name, x + M / 2, t.r ? y + M + 4 : 3.5, 7, sel ? '#FFFFFF' : ok ? '#D6D2FF' : '#A29DD0', { mid: true });
  }
}
export const FONTS = ['8px "Press Start 2P"', '20px VT323'];
