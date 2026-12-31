// Die Landkarte der Gewohnheiten, gezeichnet wie ein altes Videospiel.
// Reine Zeichnung auf eine Leinwand, alle Maße in Punkten zu je 2 CSS-Pixeln.
import type { Mid } from '../core/muster';

export const U = 2;

const INK = '#05040f', BLUE = '#2446B8', GOLD = '#FFC93C';
const HIMMEL = ['#13123a', '#1b194b', '#271f59', '#36296b', '#4b377b'];
// --- Kleine Bilder: X Farbe, o heller, - dunkler --------------------------------
type Pic = Mid;
const ICON: Record<Pic, { c: string; hi: string; lo: string; b: string[] }> = {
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

// --- Wege durch die Fugen ------------------------------------------------------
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
function sky({ R, w }: Pen, high: number, k: number, n: number) {
  const s = high / 5; HIMMEL.forEach((c, i) => R(0, i * s, w, s + 0.5, c));
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd(i * 7) * w), y = Math.floor(rnd(i * 7 + 1) * high), big = rnd(i * 7 + 2) > 0.7, tw = (k + Math.floor(rnd(i * 7 + 5) * 90)) % 90 < 5;
    R(x, y, big ? 2 : 1, big ? 2 : 1, `rgba(255,255,255,${tw ? 0.75 : (0.12 + 0.26 * rnd(i * 7 + 3)).toFixed(2)})`);
  }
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
  sky(p, MAP, k, 22);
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
export const FONTS = ['8px "Press Start 2P"'];
