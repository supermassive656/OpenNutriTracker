// Diagramme. Tippen oder Streichen zeigt den einzelnen Wert in der Zeile darüber.
import { useRef, useState } from 'preact/hooks';
import type { DayWeight } from '../core/trend';
import type { Night } from '../core/sleep';
import { WD_SHORT, addDays, clock, daysBetween, fmtDate, fmtDay, fmtDur, fmtHm, kg, parseDay, weekday } from '../core/time';
import type { Fast } from '../core/state';
import type { Rueckblick } from '../core/rueckblick';
import { vorJahren } from '../core/rueckblick';

const MONATE = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

const W = 372;

/** Spalte unter dem Finger. */
function usePick(n: number, x0: number, x1: number, first: number | null = null) {
  const [i, set] = useState<number | null>(first), ref = useRef<SVGSVGElement>(null);
  const at = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W; set(Math.max(0, Math.min(n - 1, Math.floor(((x - x0) / (x1 - x0)) * n)))); };
  const key = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); set((v) => Math.max(0, Math.min(n - 1, (v ?? n) + (e.key === 'ArrowLeft' ? -1 : 1)))); } };
  return { i: i != null && i < n ? i : null, set, on: { ref, tabIndex: 0, onPointerDown: at, onPointerMove: (e: PointerEvent) => { if (e.buttons || e.pointerType === 'mouse') at(e); }, onKeyDown: key } };
}

export function WeightChart({ pts, line, today, days, goal }: { pts: DayWeight[]; line: DayWeight[]; today: string; days: number; goal: number }) {
  const from = days ? addDays(today, -(days - 1)) : pts[0]!.day, n = Math.max(7, daysBetween(from, today) + 1), start = addDays(today, -(n - 1));
  const L = 34, R = W - 6, T = 10, B = 188, H = 214;
  const p = pts.filter((q) => q.day >= start);
  // Wo wochenlang nichts gemessen wurde, gibt es auch keinen Trend zu zeigen.
  const near = (d: string) => { let a = '', b = ''; for (const q of pts) { if (q.day <= d) a = q.day; if (q.day >= d) { b = q.day; break; } } return a && b ? daysBetween(a, b) <= 14 : !!a && daysBetween(a, today) <= 3; };
  const tr = line.filter((q) => q.day >= start && near(q.day));
  const all = [...p, ...tr, ...(p.length || tr.length ? [] : pts.slice(-1))].map((q) => q.kg), lo0 = Math.min(...all), hi0 = Math.max(...all), pad = Math.max(0.4, (3 - (hi0 - lo0)) / 2);
  const lo = lo0 - pad, hi = hi0 + pad, step = [0.5, 1, 2, 5, 10].find((s) => (hi - lo) / s <= 4.5) ?? 20;
  const x = (d: string) => L + ((daysBetween(start, d) + 0.5) / n) * (R - L), y = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T);
  const { i, on } = usePick(n, L, R), day = i == null ? null : addDays(start, i);
  const ticks: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  let path = '', prev = '';
  for (const q of tr) { path += `${prev && daysBetween(prev, q.day) === 1 ? 'L' : 'M'}${x(q.day).toFixed(1)} ${y(q.kg).toFixed(1)}`; prev = q.day; }
  const m = day ? p.find((q) => q.day === day) : null, t = day ? tr.find((q) => q.day === day) : null, end = tr[tr.length - 1];
  const xl = n <= 31 ? 7 : n <= 100 ? 28 : Math.ceil(n / 5), labels: string[] = []; for (let k = n - 1; k >= 0; k -= xl) labels.push(addDays(start, k));
  return <>
    <p class="lesezeile" aria-live="polite">{day ? <><b>{fmtDay(day)}</b>{m ? `, gewogen ${kg(m.kg)} kg` : ', nicht gewogen'}{t ? `, Trend ${kg(t.kg)}` : ''}</> : 'Tipp in das Bild für einzelne Tage.'}</p>
    <svg class="diagramm" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Gewicht seit ${fmtDate(start)}`} {...on}>
      {ticks.map((v) => <g key={v}><path d={`M${L} ${y(v)}H${R}`} stroke="var(--fuge)" /><text x={L - 7} y={y(v) + 4} text-anchor="end">{kg(v, step < 1 ? 1 : 0)}</text></g>)}
      {goal > lo && goal < hi && <path d={`M${L} ${y(goal)}H${R}`} stroke="var(--marke)" stroke-width="2" />}
      {labels.map((d) => <text key={d} x={Math.min(R - 16, Math.max(L + 14, x(d)))} y={H - 5} text-anchor="middle">{fmtDate(d)}</text>)}
      {day && <path d={`M${x(day)} ${T}V${B}`} stroke="var(--tinte2)" stroke-width="1" />}
      <g fill="var(--tinte2)">{p.map((q) => <circle key={q.day} cx={x(q.day)} cy={y(q.kg)} r={n > 120 ? 2 : 3.2} opacity={q.day === day ? 1 : 0.55} />)}</g>
      <path d={path} fill="none" stroke="var(--see)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      {end && <circle cx={x(end.day)} cy={y(end.kg)} r="5" fill="var(--see)" stroke="var(--platte)" stroke-width="2" />}
    </svg>
    <div class="legende"><span style="color:var(--see)"><i class="strich" /><em>Trend</em></span><span style="color:var(--tinte2)"><i class="punkt" /><em>gewogen</em></span>{goal > lo && goal < hi && <span style="color:var(--marke)"><i class="strich" /><em>Ziel</em></span>}</div>
  </>;
}

export function FastBars({ list, goal, fasts, edit }: { list: { day: string; h: number; goal: number }[]; goal: number; fasts: Fast[]; edit: (f: Fast) => void }) {
  const n = list.length, L = 26, R = W, T = 8, B = 128, H = 152, max = Math.max(goal + 2, ...list.map((d) => d.h)), y = (v: number) => B - (v / max) * (B - T), w = (R - L) / n;
  const { i, on } = usePick(n, L, R), d = i == null ? null : list[i]!;
  const f = d && fasts.filter((q) => q.end && Math.abs((Date.parse(q.end) - Date.parse(q.start)) / 3_600_000 - d.h) < 0.001).pop();
  return <>
    <p class="lesezeile" aria-live="polite">{d ? <><b>{fmtDay(d.day)}</b>{d.h && f ? `, ${fmtDur(d.h * 60)}, von ${clock(f.start)} bis ${clock(f.end!)} ` : ', kein Fasten eingetragen'}{d.h && f ? <button type="button" class="link" onClick={() => edit(f)}>Ändern</button> : null}</> : 'Tipp auf einen Tag für die Zeiten.'}</p>
    <svg class="diagramm" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Gefastete Stunden je Tag" {...on}>
      <path d={`M${L} ${B}H${R}`} stroke="var(--fuge)" /><text x={L - 6} y={y(goal) + 4} text-anchor="end" class="stark">{goal}</text><text x={L - 6} y={B + 1} text-anchor="end">0</text>
      {list.map((q, k) => <g key={q.day}>
        {i === k && <rect x={L + k * w} y={T} width={w} height={B - T} fill="var(--platte2)" />}
        {q.h > 0 && <path d={`M${L + k * w + 3} ${B}V${y(q.h) + 3}q0 -3 3 -3h${w - 12}q3 0 3 3V${B}z`} fill={q.h >= (q.goal || goal) - 0.02 ? 'var(--marke)' : 'var(--see)'} />}
        <text x={L + (k + 0.5) * w} y={H - 6} text-anchor="middle" class={k === n - 1 ? 'stark' : ''}>{WD_SHORT[weekday(q.day)]}</text>
      </g>)}
      <path d={`M${L} ${y(goal)}H${R}`} stroke="var(--tinte)" stroke-width="1.4" stroke-dasharray="2 4" />
    </svg>
    <div class="legende"><span style="color:var(--marke)"><i /><em>Ziel erreicht</em></span><span style="color:var(--see)"><i /><em>kürzer</em></span></div>
  </>;
}

const STRICH = ['', '', '1 6', '7 6'];
/** Einschlafzeit rund um heute, darunter dieselben Wochen der Jahre davor. Oben ist früher. Rechts von heute steht nur, was damals kam. */
export function JahreChart({ r, today }: { r: Rueckblick; today: string }) {
  const n = r.tage.length, L = 38, R = W, T = 16, B = 196, H = 220, all = [r.ziel, ...r.jetzt, ...r.zuege.flatMap((z) => z.punkte)].filter((v): v is number => v != null);
  const lo = Math.floor((Math.min(...all) - 10) / 60) * 60, hi = Math.ceil((Math.max(...all) + 10) / 60) * 60, y = (m: number) => T + ((m - lo) / (hi - lo)) * (B - T), x = (i: number) => L + 4 + (i / (n - 1)) * (R - L - 8), z = r.tage.indexOf(0);
  const { i, on } = usePick(n, L, R), show = (m: number) => fmtHm(Math.round(m) + 1080), every = hi - lo > 420 ? 120 : 60, ticks: number[] = []; for (let m = lo; m <= hi; m += every) ticks.push(m);
  const zug = (p: (number | null)[]) => { let d = '', auf = true; p.forEach((v, k) => { if (v == null) { auf = true; return; } d += `${auf ? 'M' : 'L'}${x(k).toFixed(1)} ${y(v).toFixed(1)}`; auf = false; }); return d; };
  const mon: { i: number; t: string }[] = []; for (let d = r.tage[0]!; d <= r.tage[n - 1]!; d++) { const q = parseDay(addDays(today, d)); if (q.getDate() === 1) mon.push({ i: (d - r.tage[0]!) / 7, t: MONATE[q.getMonth()]! }); }
  const da = i == null ? [] : [...(r.jetzt[i] != null ? [`jetzt ${show(r.jetzt[i]!)}`] : []), ...r.zuege.filter((q) => q.punkte[i] != null).map((q) => `${vorJahren(q.jahre)} ${show(q.punkte[i]!)}`)];
  return <>
    <p class="lesezeile" aria-live="polite">{i == null ? 'Einschlafzeit, oben ist früher. Tipp für einzelne Wochen.' : <><b>Um den {fmtDate(addDays(today, r.tage[i]!))}</b>: {da.length ? da.join(', ') : 'keine Daten'}</>}</p>
    <svg class="diagramm" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Einschlafzeit rund um heute und in denselben Wochen der Jahre davor" {...on}>
      {ticks.map((m) => <g key={m}><path d={`M${L} ${y(m)}H${R}`} stroke="var(--fuge)" /><text x={L - 7} y={y(m) + 4} text-anchor="end">{show(m)}</text></g>)}
      {mon.map((m) => <text key={m.t} x={Math.min(R - 12, x(m.i))} y={H - 5} text-anchor="middle">{m.t}</text>)}
      <path d={`M${L} ${y(r.ziel)}H${R}`} stroke="var(--marke)" stroke-width="2.4" />
      <path d={`M${x(z)} ${T - 2}V${B}`} stroke="var(--tinte2)" stroke-width="1" /><text x={x(z)} y={T - 5} text-anchor="middle" class="stark">heute</text>
      {i != null && i !== z && <path d={`M${x(i)} ${T}V${B}`} stroke="var(--tinte2)" stroke-width="1" stroke-dasharray="2 3" />}
      {r.zuege.map((q) => <path key={q.jahre} d={zug(q.punkte)} fill="none" stroke="var(--tinte2)" stroke-width="2" stroke-dasharray={STRICH[q.jahre] || undefined} stroke-linecap="round" stroke-linejoin="round" />)}
      <path d={zug(r.jetzt)} fill="none" stroke="var(--see)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
      {r.jetzt[z] != null && <circle cx={x(z)} cy={y(r.jetzt[z]!)} r="5.5" fill="var(--see)" stroke="var(--platte)" stroke-width="2" />}
    </svg>
    <div class="legende"><span style="color:var(--see)"><i class="strich" /><em>jetzt</em></span>{r.zuege.map((q) => <span key={q.jahre} style="color:var(--tinte2)"><svg width="18" height="6" aria-hidden="true"><path d="M1 3H17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray={STRICH[q.jahre] || undefined} /></svg><em>{vorJahren(q.jahre)}</em></span>)}<span style="color:var(--marke)"><i class="strich" /><em>geschafft</em></span></div>
  </>;
}

/** Ohne `wake` gibt es kein Ziel und keine Linien. */
export function SleepChart({ list, wake, goal = wake }: { list: (Night | null)[]; wake?: string; goal?: string }) {
  const s18 = (t: string) => { const [h, m] = t.split(':').map(Number); return (h! * 60 + m! - 1080 + 1440) % 1440; };
  const n = list.length, have = list.filter((q): q is Night => !!q), L = 38, R = W, T = 6, B = 206, H = 230;
  const lo = Math.floor(Math.min(s18('23:00'), ...have.map((q) => q.bed)) / 60) * 60, hi = Math.ceil(Math.max(s18('10:00'), wake ? s18(wake) + 20 : 0, ...have.map((q) => q.wake)) / 60) * 60;
  const y = (m: number) => T + ((m - lo) / (hi - lo)) * (B - T), w = (R - L) / n, { i, on } = usePick(n, L, R), d = i == null ? null : list[i];
  const every = hi - lo > 780 ? 180 : 120, ticks: number[] = []; for (let m = Math.ceil(lo / every) * every; m <= hi; m += every) ticks.push(m);
  const day0 = have[0] ? addDays(have[0].day, -list.indexOf(have[0])) : '', show = (m: number) => fmtHm(m + 1080);
  return <>
    <p class="lesezeile" aria-live="polite">{i == null ? 'Tipp auf eine Nacht für die Zeiten.' : d ? <><b>{fmtDay(d.day)}</b>, {show(d.bed)} bis {show(d.wake)}, {fmtDur(d.min)}</> : 'Keine Daten für diese Nacht.'}</p>
    <svg class="diagramm" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Schlafzeiten der letzten Nächte" {...on}>
      {ticks.map((m) => <g key={m}><path d={`M${L} ${y(m)}H${R}`} stroke="var(--fuge)" /><text x={L - 7} y={y(m) + 4} text-anchor="end">{show(m)}</text></g>)}
      {list.map((q, k) => <g key={k}>
        {i === k && <rect x={L + k * w} y={T} width={w} height={B - T} fill="var(--platte2)" />}
        {q && <rect x={L + k * w + (n > 20 ? 1.5 : 4)} y={y(q.bed)} width={w - (n > 20 ? 3 : 8)} height={Math.max(4, y(q.wake) - y(q.bed))} rx="3" fill="var(--see)" />}
        {(n <= 14 || k % 7 === n % 7) && day0 && <text x={L + (k + 0.5) * w} y={H - 6} text-anchor="middle" class={k === n - 1 ? 'stark' : ''}>{n <= 14 ? WD_SHORT[weekday(addDays(day0, k))] : `${parseDay(addDays(day0, k)).getDate()}.`}</text>}
      </g>)}
      {goal && goal !== wake && <path d={`M${L} ${y(s18(goal))}H${R}`} stroke="var(--tinte)" stroke-width="1.4" stroke-dasharray="2 4" />}
      {wake && <path d={`M${L} ${y(s18(wake))}H${R}`} stroke="var(--marke)" stroke-width="2.4" />}
    </svg>
    {wake && <div class="legende"><span style="color:var(--marke)"><i class="strich" /><em>Aufstehziel {wake}</em></span>{goal !== wake && <span style="color:var(--tinte)"><i class="strich punktiert" /><em>später {goal}</em></span>}</div>}
  </>;
}
