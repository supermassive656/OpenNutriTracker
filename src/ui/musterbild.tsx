// Die Bilder zur Muster-Suche: zwei Größen gegeneinander, ein Verlauf, die Wochentage.
import { useRef, useState } from 'preact/hooks';
import type { Mid, Table } from '../core/muster';
import { MEASURES, WOCHEN, dots, thirds, weekdays, weeks } from '../core/muster';
import { WD_SHORT, daysBetween, fmtDate, fmtDay, weekday } from '../core/time';
import { median } from '../core/stats';

const W = 372, STEPS: Record<Mid, number[]> = { bed: [60, 120, 180, 240], wake: [60, 120, 180, 240], sleep: [60, 120, 180], steps: [2000, 5000, 10000], last: [60, 120, 180], out: [60, 120, 180], fast: [1, 2, 4], sweet: [1, 2, 5], kcal: [250, 500, 1000], train: [5, 10, 20, 30], dkg: [0.2, 0.5, 1, 2] };
/** Gerade Zahlen an der Achse, höchstens `want`. */
function axis(m: Mid, v: number[], want: number) {
  const lo = Math.min(...v), hi = Math.max(...v), pad = Math.max((hi - lo) * 0.06, STEPS[m][0]! * 0.15), a = lo - pad, b = hi + pad, step = STEPS[m].find((s) => (b - a) / s <= want) ?? STEPS[m][STEPS[m].length - 1]!, ticks: number[] = [];
  for (let t = Math.ceil(a / step) * step; t <= b; t += step) ticks.push(Math.round(t * 1000) / 1000 + 0); // + 0 macht aus -0 eine 0
  return { a, b, ticks };
}
const show = (m: Mid, v: number) => (m === 'fast' ? `${v} h` : m === 'sleep' ? `${Math.round(v / 60)} h` : m === 'kcal' ? MEASURES.steps.fmt(v) : MEASURES[m].fmt(v));
const wobble = (i: number) => ((Math.imul(i + 7, 2654435761) >>> 0) / 4294967296 - 0.5);

interface P { x: number; y: number; line: preact.ComponentChildren }
/** Wählt den Punkt, der dem Finger am nächsten liegt. */
function useNear(pts: P[]) {
  const ref = useRef<SVGSVGElement>(null), [i, set] = useState<number | null>(null);
  const at = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(), k = W / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k; let b = -1, d = 1800; pts.forEach((p, j) => { const q = (p.x - x) ** 2 + ((p.y - y) * 0.8) ** 2; if (q < d) { d = q; b = j; } }); set(b < 0 ? null : b); };
  const key = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); set((v) => Math.max(0, Math.min(pts.length - 1, (v ?? pts.length) + (e.key === 'ArrowLeft' ? -1 : 1)))); } };
  return { cur: i != null ? pts[i] : undefined, on: { ref, tabIndex: 0, onPointerDown: at, onPointerMove: (e: PointerEvent) => { if (e.buttons || e.pointerType === 'mouse') at(e); }, onKeyDown: key } };
}
const Lese = ({ cur, was }: { cur?: P; was: string }) => <p class="lesezeile" aria-live="polite">{cur ? cur.line : was}</p>;
const Ring = ({ p }: { p?: P }) => (p ? <circle cx={p.x} cy={p.y} r="5.5" fill="var(--see)" stroke="var(--tinte)" stroke-width="2" /> : null);

/** Über mehr als ein Jahr gehört die Jahreszahl zum Datum. */
const LANG = 330, tag = (t: Table, day: string) => (t.days.length > LANG ? `${fmtDay(day)} ${day.slice(0, 4)}` : fmtDay(day));

/** Die Balken für die drei Drittel. Die Zahl steht darüber, außer sie läge dort auf dem Balken des Nachbarn. */
function balkenFuer(th: ReturnType<typeof thirds>, x: (v: number) => number, y: (v: number) => number, fmt: (v: number) => string, L: number, R: number) {
  const b = (th ?? []).map((q) => { const m = (x(q.x0) + x(q.x1)) / 2, w = Math.max(30, x(q.x1) - x(q.x0) - 8); return { x: Math.max(L, Math.min(R - w, m - w / 2)), w, y: y(q.y), t: fmt(q.y) }; });
  const belegt = (q: (typeof b)[number], mitte: number) => b.some((o) => o !== q && Math.abs(o.y - mitte) < 10 && o.x < q.x + q.w / 2 + 20 && o.x + o.w > q.x + q.w / 2 - 20);
  return b.map((q) => ({ ...q, unten: belegt(q, q.y - 13) && !belegt(q, q.y + 14) }));
}

/** Ein Punkt je Tag, dazu der mittlere Wert für das untere, mittlere und obere Drittel. */
export function Streu({ t, a, b, lag }: { t: Table; a: Mid; b: Mid; lag: number }) {
  const d = dots(t, a, b, lag), A = MEASURES[a], B = MEASURES[b], L = 46, R = W - 6, T = 26, Bo = 196, H = 238;
  const ax = axis(a, d.map((q) => q.x), 6), ay = axis(b, d.map((q) => q.y), 5), x = (v: number) => L + ((v - ax.a) / (ax.b - ax.a)) * (R - L), y = (v: number) => Bo - ((v - ay.a) / (ay.b - ay.a)) * (Bo - T), th = thirds(d), balken = balkenFuer(th, x, y, B.fmt, L, R);
  const pts = d.map((q, i) => ({ x: x(q.x) + (a === 'sweet' ? wobble(i) * 26 : 0), y: y(q.y), line: <><b>{tag(t, q.day)}</b>, {A.name} {A.fmt(q.x)}, {lag ? 'danach ' : ''}{B.name} {B.fmt(q.y)}</> })), { cur, on } = useNear(pts);
  return <>
    <Lese cur={cur} was="Jeder Punkt ist ein Tag. Tipp einen an." />
    <svg class="diagramm" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${B.name} je nach ${A.name}, ${d.length} Tage`} {...on}>
      {ay.ticks.map((v) => <g key={v}><path d={`M${L} ${y(v)}H${R}`} stroke="var(--fuge)" /><text x={L - 7} y={y(v) + 4} text-anchor="end">{show(b, v)}</text></g>)}
      {ax.ticks.map((v) => <text key={v} x={Math.max(L + 10, Math.min(R - 14, x(v)))} y={Bo + 18} text-anchor="middle">{show(a, v)}</text>)}
      <text x={0} y={12} class="stark">{B.name}</text><text x={R} y={H - 5} text-anchor="end" class="stark">{A.name}</text>
      {th && [th[1]!.x0, th[1]!.x1].map((v) => <path key={v} d={`M${x(v)} ${T}V${Bo}`} stroke="var(--rand)" stroke-width="1" stroke-dasharray="1 5" />)}
      <g fill="var(--see)">{pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={pts.length > 300 ? 2 : 3.3} opacity={pts.length > 300 ? 0.3 : 0.42} />)}</g>
      {balken.map((q, i) => <g key={i}><path d={`M${q.x} ${q.y}h${q.w}`} stroke="var(--platte)" stroke-width="8" stroke-linecap="round" /><path d={`M${q.x} ${q.y}h${q.w}`} stroke="var(--marke)" stroke-width="4" stroke-linecap="round" /></g>)}
      {balken.map((q, i) => <text key={i} x={q.x + q.w / 2} y={q.y + (q.unten ? 19 : -8)} text-anchor="middle" class="stark halo">{q.t}</text>)}
      <Ring p={cur} />
    </svg>
    {th && <div class="legende"><span style="color:var(--marke)"><i class="strich" /><em>Mitte für {A.ends[0]}, mittel, {A.ends[1]}</em></span></div>}
  </>;
}

/** Tage als Punkte, darüber die Mitte jeder Woche. Mit Stufe: die Mitte davor und seitdem. */
export function Verlauf({ t, b, split }: { t: Table; b: Mid; split?: number }) {
  const B = MEASURES[b], L = 46, R = W - 6, T = 12, Bo = 190, H = 214, n = t.days.length, lang = n > LANG, wk = weeks(t, b, 200), all = t.v[b].filter((v): v is number => v != null);
  const ay = axis(b, all, 5), x = (i: number) => L + ((i + 0.5) / n) * (R - L), y = (v: number) => Bo - ((v - ay.a) / (ay.b - ay.a)) * (Bo - T), ix = (d: string) => daysBetween(t.days[0]!, d);
  const pts: P[] = []; t.v[b].forEach((v, i) => { if (v != null) pts.push({ x: x(i), y: y(v), line: <><b>{tag(t, t.days[i]!)}</b>, {B.name} {B.fmt(v)}</> }); });
  const { cur, on } = useNear(pts), last = wk.slice(-WOCHEN), parts = split ? [last.slice(0, split), last.slice(split)] : [], every = n <= 35 ? 7 : n <= 130 ? 28 : Math.ceil(n / 4), marks: { i: number; t: string }[] = [];
  if (lang) t.days.forEach((d, i) => { if (/-(01|07)-01$/.test(d)) marks.push({ i, t: `${d.slice(5, 7) === '01' ? 'Jan' : 'Juli'} ${d.slice(2, 4)}` }); }); else for (let i = n - 1; i >= 0; i -= every) marks.push({ i, t: fmtDate(t.days[i]!) });
  return <>
    <Lese cur={cur} was={parts.length ? 'Punkte sind Tage, die Linien die Mitte davor und seitdem.' : 'Punkte sind Tage, die Linie die Mitte jeder Woche.'} />
    <svg class="diagramm" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${B.name} über ${n} Tage`} {...on}>
      {ay.ticks.map((v) => <g key={v}><path d={`M${L} ${y(v)}H${R}`} stroke="var(--fuge)" /><text x={L - 7} y={y(v) + 4} text-anchor="end">{show(b, v)}</text></g>)}
      {marks.map((m) => <text key={m.i} x={Math.max(L + 14, Math.min(R - 16, x(m.i)))} y={H - 5} text-anchor="middle">{m.t}</text>)}
      <g fill="var(--see)">{pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={lang ? 1.6 : n > 150 ? 2.2 : 3} opacity={parts.length ? 0.42 : 0.32} />)}</g>
      {!parts.length && <path d={wk.map((q, i) => `${i && daysBetween(wk[i - 1]!.to, q.from) < 8 ? 'L' : 'M'}${((x(ix(q.from)) + x(ix(q.to))) / 2).toFixed(1)} ${y(q.mid).toFixed(1)}`).join('')} fill="none" stroke="var(--marke)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />}
      {parts.map((p, i) => { if (!p.length) return null; const v = median(p.flatMap((q) => q.v)), xa = x(ix(p[0]!.from)), xb = x(ix(p[p.length - 1]!.to)); return <g key={i}><path d={`M${xa} ${y(v)}H${xb}`} stroke="var(--platte)" stroke-width="8" stroke-linecap="round" /><path d={`M${xa} ${y(v)}H${xb}`} stroke="var(--marke)" stroke-width="4" stroke-linecap="round" /><text x={Math.max(L + 20, Math.min(R - 20, (xa + xb) / 2))} y={y(v) - 8} text-anchor="middle" class="stark halo">{B.fmt(v)}</text></g>; })}
      <Ring p={cur} />
    </svg>
  </>;
}

/** Sieben Spalten, je Tag ein Punkt. Golden ist ein Wochentag, der Woche für Woche aus der Reihe fällt. */
export function Wochentage({ t, b, paar }: { t: Table; b: Mid; paar?: boolean }) {
  const B = MEASURES[b], w = weekdays(t, b), L = 46, R = W - 2, T = 30, Bo = 196, H = 220, all = t.v[b].filter((v): v is number => v != null), ay = axis(b, all, 5), y = (v: number) => Bo - ((v - ay.a) / (ay.b - ay.a)) * (Bo - T), cw = (R - L) / 7;
  const pts: P[] = []; t.v[b].forEach((v, i) => { if (v != null) { const d = weekday(t.days[i]!); pts.push({ x: L + (((d + 6) % 7) + 0.5 + wobble(i) * 0.6) * cw, y: y(v), line: <><b>{tag(t, t.days[i]!)}</b>, {B.name} {B.fmt(v)}</> }); } });
  const { cur, on } = useNear(pts), any = w.some((q) => q.auffallend);
  return <>
    <Lese cur={cur} was={any ? 'Golden: fällt Woche für Woche aus der Reihe.' : paar ? 'Auffällig sind nur Sa und So zusammen, einzeln kein Tag.' : 'Kein Wochentag fällt regelmäßig aus der Reihe.'} />
    <svg class="diagramm" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${B.name} je Wochentag`} {...on}>
      {ay.ticks.map((v) => <g key={v}><path d={`M${L} ${y(v)}H${R}`} stroke="var(--fuge)" /><text x={L - 7} y={y(v) + 4} text-anchor="end">{show(b, v)}</text></g>)}
      <g fill="var(--see)">{pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={pts.length > 300 ? 1.8 : 2.8} opacity={pts.length > 300 ? 0.3 : 0.38} />)}</g>
      {w.map((q, i) => { const m = L + (i + 0.5) * cw; return <g key={q.d}><text x={m} y={H - 5} text-anchor="middle" class={q.auffallend ? 'stark' : ''}>{WD_SHORT[q.d]}</text>{q.n > 0 && <><text x={m} y={16} text-anchor="middle" class={q.auffallend ? 'stark' : ''}>{b === 'sleep' ? `${Math.floor(q.y / 60)}:${String(Math.round(q.y % 60)).padStart(2, '0')}` : B.fmt(q.y).replace(' kcal', '')}</text><path d={`M${m - cw / 2 + 5} ${y(q.y)}h${cw - 10}`} stroke="var(--platte)" stroke-width="8" stroke-linecap="round" /><path d={`M${m - cw / 2 + 5} ${y(q.y)}h${cw - 10}`} stroke={q.auffallend ? 'var(--marke)' : 'var(--tinte2)'} stroke-width="4" stroke-linecap="round" /></>}</g>; })}
      <Ring p={cur} />
    </svg>
  </>;
}
