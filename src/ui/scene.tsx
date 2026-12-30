// Das Bild auf "Heute": ein Plattenbau am Meer.
//  - Jedes Fenster ist ein Achtelkilo, jede Etage ein Kilo, unten fängt es an.
//  - Beim Fasten steigt der Mond aus dem Meer bis übers Dach. Voll heißt: Ziel erreicht.
//  - Im Essensfenster sinkt die Sonne denselben Weg zurück. Weg heißt: Küche zu.
//  - Der Himmel zeigt die echte Tageszeit.
import { useMemo } from 'preact/hooks';
import type { House } from '../core/trend';
import { WINDOWS } from '../core/trend';
import type { C, Sky } from '../core/sun';
import { css, hex, mix } from '../core/sun';

const W = 412, H = 500, SEA = 424, BASE = 420, PLINTH = 9, X0 = 252, TW = 112;

/** Zufall, der immer gleich ausfällt: Das Haus sieht jeden Tag gleich aus. */
const rnd = (i: number) => { let x = Math.imul(i ^ 0x5bd1e995, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

type P = [number, number];
const bez = (p: [P, P, P, P], t: number): P => {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [0, 1].map((k) => a * p[0][k]! + b * p[1][k]! + c * p[2][k]! + d * p[3][k]!) as P;
};
const cell = (x: number, y: number, w: number, h: number) => `M${x.toFixed(1)} ${y.toFixed(1)}h${w}v${h.toFixed(1)}h${-w}z`;

/** Beleuchteter Teil des Mondes, zunehmend, p von 0 (neu) bis 1 (voll). */
const moon = (r: number, p: number) => `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${(r * Math.abs(1 - 2 * p)).toFixed(2)} ${r} 0 0 ${p < 0.5 ? 0 : 1} 0 ${-r}Z`;

/** Reihenfolge der Fenster je Etage: durcheinander, damit es bewohnt aussieht. */
function order(floor: number): number[] {
  return Array.from({ length: WINDOWS }, (_, i) => i).sort((a, b) => rnd(floor * 31 + a) - rnd(floor * 31 + b));
}
const winX = (c: number) => X0 + 6.5 + c * 11.6 + (c > 3 ? 11.8 : 0);

interface Props { h: House; sky: Sky; hour: number; body: { kind: 'mond' | 'sonne'; part: number } | null; label?: { now: string; goal: string } | null; fresh?: number }

export function Szene({ h, sky, hour, body, label, fresh = -1 }: Props) {
  const ph = Math.max(7.5, Math.min(26, 224 / h.floors)), roof = BASE - PLINTH - ph * h.floors;
  const night = sky.dark, tint = (c: string, k = 0.14, n = '#0b1722', nk = 0.62): C => mix(mix(hex(c), sky.low, k), hex(n), night * nk);
  const path = useMemo<[P, P, P, P]>(() => [[34, 404], [34, 292], [205, 197], [X0 + TW / 2, roof - 44]], [roof]);

  const wall = tint('#d3dadb'), side = mix(wall, [10, 24, 34], 0.26), seam = css(mix(wall, [10, 24, 34], 0.16));
  const glass = css(mix(tint('#7e98a6', 0.2), hex('#14222d'), night * 0.5));

  const win = useMemo(() => {
    const d: Record<'off' | 'best' | 'a' | 'b' | 'c' | 'neu', string> = { off: '', best: '', a: '', b: '', c: '', neu: '' };
    const wh = ph * 0.5;
    for (let f = 0; f < h.floors; f++) order(f).forEach((c, k) => {
      const i = f * WINDOWS + k, q = cell(winX(c), BASE - PLINTH - f * ph - ph * 0.8, 7.8, wh);
      if (i < h.lit) { if (fresh >= 0 && i >= fresh) d.neu += q; else d[(['a', 'b', 'a', 'c'] as const)[Math.floor(rnd(i * 7 + 3) * 4)]!] += q; }
      else if (i < h.best) d.best += q; else d.off += q;
    });
    return d;
  }, [h.floors, h.lit, h.best, ph, fresh]);

  // Nachbarn: Je später es wird, desto mehr gehen schlafen.
  const awake = night < 0.4 ? 0 : hour >= 17 && hour < 22 ? 0.5 : hour === 22 ? 0.38 : hour === 23 ? 0.26 : hour < 2 ? 0.12 : hour < 5 ? 0.04 : 0.3;
  const blocks = useMemo(() => [{ x: 168, w: 66, n: 8, c: 7, p: 9.6 }, { x: 122, w: 42, n: 5, c: 4, p: 9.6 }].map((b, bi) => {
    let on = '', off = ''; const top = BASE - b.n * b.p - 4;
    for (let r = 0; r < b.n; r++) for (let c = 0; c < b.c; c++) { const q = cell(b.x + 4 + c * 8.7, top + 4 + r * b.p, 5, 4.2); if (rnd(bi * 997 + r * 41 + c) < awake) on += q; else off += q; }
    return { ...b, top, on, off };
  }), [awake]);

  const patches = useMemo(() => ['#c98a72', '#8db4a8', '#d9c07c', '#a9b9d0', '#c98a72', '#8db4a8'].map((c, i) => {
    const f = Math.floor(rnd(i * 13 + 1) * h.floors), k = Math.floor(rnd(i * 17 + 5) * 4) * 2;
    return { c, d: cell(winX(k) - 2.2, BASE - PLINTH - (f + 1) * ph + 0.5, 23.6, ph - 1) };
  }), [h.floors, ph]);

  const stars = useMemo(() => Array.from({ length: 54 }, (_, i) => ({ x: rnd(i * 3) * W, y: rnd(i * 3 + 1) * 350, r: 0.5 + rnd(i * 3 + 2) * 0.8 })), []);
  const waves = useMemo(() => [0, 1].map((g) => Array.from({ length: 16 }, (_, i) => { const y = SEA + 8 + rnd(i * 5 + g) * 66, x = rnd(i * 5 + g + 60) * W; return `M${x.toFixed(0)} ${y.toFixed(1)}h${(8 + rnd(i * 9 + g) * 26 * ((y - SEA) / 60 + 0.5)).toFixed(0)}`; }).join('')), []);

  const t = body ? (body.kind === 'mond' ? body.part : 1 - body.part) : 0, [bx, by] = bez(path, t);
  const dots = useMemo(() => { const [a, b, c, d] = path; return `M${a}C${b} ${c} ${d}`; }, [path]);
  const share = h.lit / (h.floors * WINDOWS), lines = 2 + Math.round(share * 14);
  const water1 = css(mix(mix(sky.low, sky.mid, 0.6), mix([32, 112, 140], [16, 62, 82], night), 0.56)), water2 = css(mix(mix(sky.mid, mix([22, 88, 114], [12, 50, 68], night), 0.74), [7, 20, 30], night * 0.55));
  const ink = sky.elev > 1.5 ? '#12242f' : '#eef3f5';
  const levelY = BASE - PLINTH - (h.lit / WINDOWS) * ph, showLevel = levelY - roof > 16;
  const land = css(tint('#8b989c', 0.1)), tree = css(tint('#3f6458', 0.12, '#0a151a', 0.7));

  return (
    <svg class="szene" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" role="img"
      aria-label={`Haus mit ${h.floors} Etagen, eine je Kilo. ${Math.floor(h.lit / WINDOWS)} sind beleuchtet.`}>
      <defs>
        <linearGradient id="hi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={css(sky.top)} /><stop offset=".55" stop-color={css(sky.mid)} /><stop offset="1" stop-color={css(sky.low)} /></linearGradient>
        <linearGradient id="wa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={water1} /><stop offset="1" stop-color={water2} /></linearGradient>
        <radialGradient id="so"><stop offset=".3" stop-color="#ffe3a0" stop-opacity=".75" /><stop offset="1" stop-color="#ffd27a" stop-opacity="0" /></radialGradient>
        <radialGradient id="ab"><stop offset="0" stop-color="#f0794a" stop-opacity=".55" /><stop offset=".5" stop-color="#b9527a" stop-opacity=".22" /><stop offset="1" stop-color="#5a3f7a" stop-opacity="0" /></radialGradient>
        <radialGradient id="mo"><stop offset=".25" stop-color="#f4efdc" stop-opacity=".5" /><stop offset="1" stop-color="#f4efdc" stop-opacity="0" /></radialGradient>
      </defs>
      <rect width={W} height={SEA + 2} fill="url(#hi)" />
      {night > 0.2 && <g fill="#fff" opacity={night * night}>{stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={0.25 + 0.6 * rnd(i + 900)} />)}</g>}

      <path d={dots} fill="none" stroke={ink} stroke-width="1.6" stroke-linecap="round" stroke-dasharray="0 9" opacity=".34" />
      {body?.kind === 'mond' && <g transform={`translate(${bx} ${by})`}>
        {t > 0.25 && night > 0.3 && <circle r={24 + 22 * t} fill="url(#mo)" opacity={night * t} />}
        <circle r="15" fill={css(mix(mix(sky.mid, hex('#f4efdc'), 0.16), [255, 255, 255], night > 0.3 ? 0 : 0.2))} />
        <path d={moon(15, Math.max(0.07, t))} fill={night > 0.3 ? '#f4efdc' : '#ffffff'} opacity={night > 0.3 ? 1 : 0.9} />
      </g>}
      {body?.kind === 'sonne' && night > 0.3 && <ellipse cx={bx} cy={SEA} rx="190" ry={70 + 60 * t} fill="url(#ab)" opacity={night} />}
      {body?.kind === 'sonne' && <g transform={`translate(${bx} ${by})`}><circle r="46" fill="url(#so)" /><circle r="15" fill={by > 330 ? '#f58f4e' : '#ffc64d'} /></g>}

      {blocks.map((b, i) => <g key={i}>
        <rect x={b.x} y={b.top} width={b.w} height={BASE - b.top} fill={css(mix(tint(i ? '#c3ccce' : '#ccd2ce', 0.3), sky.low, 0.22 * (1 - night)))} />
        <path d={b.off} fill={css(mix(tint('#8ba0ab', 0.3), hex('#152430'), night * 0.45))} /><path d={b.on} fill="#e9b254" opacity=".85" />
      </g>)}

      <g>
        <rect x={X0 + TW - 1} y={roof + 1} width="10" height={BASE - roof - 1} fill={css(side)} />
        <rect x={X0 + 40} y={roof - 11} width="32" height="12" fill={css(mix(wall, [10, 24, 34], 0.12))} />
        <path d={`M${X0 + 47} ${roof - 11}v-13M${X0 + 44} ${roof - 20}h6M${X0 + 65} ${roof - 11}v-8`} stroke={css(side)} stroke-width="1.1" fill="none" />
        <rect x={X0} y={roof - 2} width={TW} height={BASE - roof + 2} fill={css(wall)} />
        {patches.map((p, i) => <path key={i} d={p.d} fill={css(tint(p.c, 0.12))} opacity=".85" />)}
        <path d={Array.from({ length: h.floors + 1 }, (_, f) => `M${X0} ${(BASE - PLINTH - f * ph).toFixed(1)}h${TW}`).join('') + [1, 2, 3].map((k) => (k === 2 ? '' : `M${winX(k * 2) - 2.4 - (k === 3 ? 0 : 0)} ${roof}V${BASE - PLINTH}`)).join('')} stroke={seam} stroke-width=".8" fill="none" />
        <rect x={X0 + 51} y={roof - 2} width="10" height={BASE - roof + 2} fill={css(mix(wall, [10, 24, 34], 0.1))} />
        <path d={Array.from({ length: h.floors }, (_, f) => cell(X0 + 53.4, BASE - PLINTH - f * ph - ph * 0.66, 5.2, Math.min(4, ph * 0.36))).join('')} fill={night > 0.5 ? '#8a7443' : glass} opacity={night > 0.5 ? 0.75 : 1} />
        <path d={win.off} fill={glass} />
        <path d={win.best} fill={night > 0.4 ? '#7d6a40' : '#c9b383'} />
        <g class="glut"><path d={win.a} fill="#f6c052" /><path d={win.b} fill="#ffd98c" /><path d={win.c} fill="#eda93b" /></g>
        {win.neu && <path class="neu" d={win.neu} fill="#ffe2a0" />}
        <rect x={X0} y={BASE - PLINTH} width={TW} height={PLINTH} fill={css(mix(wall, [10, 24, 34], 0.3))} />
        <rect x={X0 + 51} y={BASE - PLINTH + 2} width="10" height={PLINTH - 2} fill="#f6c052" />
      </g>

      <g fill={tree}>{[[234, 12], [243, 8], [388, 12], [400, 9], [112, 8]].map(([x, r], i) => <path key={i} d={`M${x! - r!} ${BASE}a${r} ${r! * 1.15} 0 0 1 ${2 * r!} 0z`} />)}</g>
      <rect x="104" y={BASE - 1} width={W} height="7" fill={land} />
      <path d={`M40 ${BASE - 2}h70M40 ${BASE - 2}v10M54 ${BASE}v8M68 ${BASE}v8M82 ${BASE}v8M96 ${BASE}v8`} stroke={land} stroke-width="2.4" fill="none" />
      <path d={`M47 ${BASE - 3}v-9M75 ${BASE - 3}v-9M103 ${BASE - 3}v-9`} stroke={land} stroke-width="1.2" />
      {night > 0.4 && <g fill="#ffd98c">{[47, 75, 103].map((x) => <circle key={x} cx={x} cy={BASE - 13} r="1.7" />)}</g>}

      <rect y={SEA + 1} width={W} height={H - SEA} fill="url(#wa)" />
      <g stroke-linecap="round" fill="none">
        {body && bx < 170 && <path d={Array.from({ length: 6 }, (_, i) => `M${(bx - 11 + i * 0.8 + rnd(i) * 5).toFixed(0)} ${SEA + 9 + i * 8}h${(20 - i * 2.2).toFixed(0)}`).join('')} stroke={body.kind === 'mond' ? '#f4efdc' : '#ffc873'} stroke-width="2" opacity={body.kind === 'mond' ? 0.12 + 0.4 * t * night : 0.5} />}
        <path class="spiegel" d={Array.from({ length: lines }, (_, i) => { const w = 12 + rnd(i * 3 + 7) * 34 * Math.min(1, 0.35 + share); return `M${(X0 + 14 + rnd(i * 3 + 8) * (TW - 28 - w * 0.5)).toFixed(0)} ${(SEA + 7 + i * 4.4).toFixed(1)}h${w.toFixed(0)}`; }).join('')} stroke="#f6c052" stroke-width="1.9" opacity={0.2 + 0.4 * night} />
        <path class="welle" d={waves[0]} stroke={night > 0.5 ? '#9fc0cf' : '#fff'} stroke-width="1.3" opacity={night > 0.5 ? 0.16 : 0.38} />
        <path class="welle zwei" d={waves[1]} stroke={night > 0.5 ? '#9fc0cf' : '#fff'} stroke-width="1.3" opacity={night > 0.5 ? 0.12 : 0.28} />
      </g>
      {label && <g fill={ink} font-size="12.5" font-weight="600" class="marke">
        <path d={`M${X0 + TW + 11} ${roof}h6${showLevel ? `M${X0 + TW + 11} ${levelY}h6` : ''}`} stroke={ink} stroke-width="1.2" opacity=".7" />
        <text x={X0 + TW + 19} y={roof + 4.2}>{label.goal}</text>
        {showLevel && <text x={X0 + TW + 19} y={levelY + (levelY > 400 ? 0 : 4.2)}>{label.now}</text>}
      </g>}
    </svg>
  );
}
