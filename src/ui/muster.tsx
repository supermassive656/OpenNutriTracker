// Muster: was die App in den Daten gefunden hat, was sie geprüft und nicht gefunden hat, und Charts zum Selberbauen.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Mid, Muster as M, Table } from '../core/muster';
import { MEASURES, dots, ende, natural, pair, weekdays, weeks } from '../core/muster';
import { int } from '../core/time';
import type { ChartPick } from '../core/state';
import { muster, open, say, seenMuster, setCharts, state } from '../app/store';
import { Btn, Chips, Icon, Platte, Row, Sheet } from './kit';
import { Streu, Verlauf, Wochentage } from './musterbild';
import { MAP, U, drawMap, mapTiles } from './acht';
import { Leinwand } from './leinwand';

const label = (m: M) => (m.status === 'klar' ? (m.note ? 'Klar, aber erklärbar' : 'Klar') : 'Hinweis');
const beleg = (m: M) => (m.status === 'hinweis' ? 'Das kann noch Zufall sein. Mehr Tage klären es.' : m.kind === 'paar' ? `${int(m.n)} ${m.unit}, in der ersten und in der zweiten Hälfte gleich.` : m.kind === 'verlauf' ? `${m.n} Wochen verglichen.` : '');

function Bild({ m, t }: { m: M; t: Table }) {
  // Beim Verlauf nur die Wochen, die auch verglichen wurden.
  const w = m.kind === 'verlauf' ? weeks(t, m.b)[0] : undefined;
  return m.kind === 'paar' ? <Streu t={t} a={m.a!} b={m.b} lag={m.lag} /> : m.kind === 'woche' ? <Wochentage t={t} b={m.b} paar /> : <Verlauf t={w ? ende(t, t.days.length - t.days.indexOf(w.from)) : t} b={m.b} split={m.split} />;
}
/** Eine gefundene Regel. Zugeklappt nur der Satz, aufgeklappt mit Bild und Beleg. */
function Fund({ m, t, auf }: { m: M; t: Table; auf: boolean }) {
  const [on, set] = useState(auf), ref = useRef<HTMLDivElement>(null);
  return <div class="fund" ref={ref}>
    <button type="button" aria-expanded={on} onClick={() => set(!on)}><span class="zt"><b>{m.title}</b><small>{m.detail}</small></span><span class={`marke-klein${m.status === 'klar' ? ' an' : ''}`}>{label(m)}</span></button>
    {on && <div class="fund-bild"><Bild m={m} t={t} />{m.note && <p class="hinweis">{m.note}</p>}{beleg(m) && <p class="leer">{beleg(m)}</p>}</div>}
  </div>;
}

type X = Mid | 'datum' | 'wochentag';
const xName = (x: string) => (x === 'datum' ? 'Datum' : x === 'wochentag' ? 'Wochentag' : MEASURES[x as Mid]?.name ?? x);
const Wahl = ({ label: l, value, list, set }: { label: string; value: string; list: [string, string, boolean][]; set: (v: string) => void }) => (
  <label class="feld"><span>{l}</span><span class="wahl"><select value={value} onChange={(e) => set(e.currentTarget.value)}>{list.map(([v, n, da]) => <option key={v} value={v} disabled={!da}>{n}{da ? '' : ', noch keine Daten'}</option>)}</select><Icon n="weiter" s={18} /></span></label>
);

/** Was an einem selbst gebauten Chart zu sehen ist, in einem Satz. */
function urteil(t: Table, y: Mid, x: X, lag: 0 | 1): string {
  if (x === 'wochentag') { const w = weekdays(t, y).filter((q) => q.auffallend); return w.length ? '' : weeks(t, y, 60).length < 8 ? 'Ab acht Wochen kann die App sagen, ob ein Wochentag auffällt.' : ''; }
  if (x === 'datum') return '';
  const p = pair(t, x, y, lag);
  if (p.status === 'wenig') return `Erst ${p.n} gemeinsame ${p.unit}. Ab 20 rechnet die App.`;
  if (p.p < 0.01 && p.same) return `${p.title} ${p.detail}${p.note ? ` ${p.note}` : ''}`;
  if (p.p < 0.05) return `Vielleicht: ${p.title} Für ein klares Ja ist es zu wackelig.`;
  return `Kein Zusammenhang zu sehen, bei ${p.n} ${p.unit === 'Nächte' ? 'Nächten' : 'Tagen'}.`;
}

function Bauen({ t: full }: { t: Table }) {
  const have = (m: Mid) => full.v[m].filter((v) => v != null).length, da = (m: Mid) => have(m) >= 7, ids = Object.keys(MEASURES) as Mid[], first = ids.find(da);
  const [y, setY] = useState<Mid>(da('sleep') ? 'sleep' : first ?? 'sleep'), [x, setX] = useState<X>('wochentag'), [folgt, setFolgt] = useState(false), [days, setDays] = useState(0), top = useRef<HTMLHeadingElement>(null);
  const saved = state.value.muster.charts, xm = x === 'datum' || x === 'wochentag' ? null : x, same = !!xm && MEASURES[xm].night === MEASURES[y].night, lag: 0 | 1 = !xm ? 0 : same ? (folgt || xm === y ? 1 : 0) : natural(xm, y);
  const n = full.days.length, cut = days && days < n ? days : n, t = ende(full, cut);
  const pick = (c: ChartPick) => c.y === y && c.x === x && c.lag === lag, on = saved.some(pick), enough = xm ? dots(t, xm, y, lag).length >= 5 : t.v[y].filter((v) => v != null).length >= 5, satz = enough ? urteil(t, y, x, lag) : '';
  if (!first) return <p class="leer">Sobald eine Woche Daten da ist, kannst du hier Charts bauen.</p>;
  return <>
    <h3 ref={top}>Selbst nachsehen</h3>
    <div class="felder">
      <Wahl label="Zeig mir" value={y} list={ids.map((k) => [k, MEASURES[k].name, da(k)])} set={(v) => setY(v as Mid)} />
      <Wahl label="je nach" value={x} list={[['datum', 'Datum', true], ['wochentag', 'Wochentag', true], ...ids.map((k): [string, string, boolean] => [k, MEASURES[k].name, da(k)])]} set={(v) => setX(v as X)} />
    </div>
    {same && xm !== y && <Chips label="Abstand" list={MEASURES[y].night ? [[0, 'Dieselbe Nacht'], [1, 'Nacht darauf']] : [[0, 'Am selben Tag'], [1, 'Tag darauf']]} value={lag} set={(v) => setFolgt(v === 1)} />}
    {n > 35 && <Chips label="Zeitraum" list={[[28, '4 Wochen'], ...(n > 90 ? [[84, '12 Wochen'] as const] : []), ...(n > 400 ? [[364, '1 Jahr'] as const] : []), [0, 'Alles']]} value={days} set={setDays} />}
    <div>{!enough ? <p class="leer">Davon gibt es noch zu wenige gemeinsame Tage.</p> : xm ? <Streu key={`${xm}${y}${lag}${cut}`} t={t} a={xm} b={y} lag={lag} /> : x === 'datum' ? <Verlauf key={`d${y}${cut}`} t={t} b={y} /> : <Wochentage key={`w${y}${cut}`} t={t} b={y} />}</div>
    {satz && <p>{satz}</p>}
    <Btn icon={on ? 'haken' : 'plus'} onClick={() => { setCharts(on ? saved.filter((c) => !pick(c)) : [...saved, { y, x, lag }]); say(on ? 'Chart entfernt.' : 'Chart gemerkt.'); }}>{on ? 'Gemerkt' : 'Chart merken'}</Btn>
    {saved.length > 0 && <div class="liste">{saved.map((c) => <Row key={`${c.y}${c.x}${c.lag}`} icon="suche" title={`${xName(c.y)} je nach ${xName(c.x)}`} sub={c.lag && c.x in MEASURES && MEASURES[c.x as Mid].night === MEASURES[c.y as Mid]?.night ? (MEASURES[c.y as Mid].night ? 'Nacht darauf' : 'Tag darauf') : undefined} onClick={() => { setY(c.y as Mid); setX(c.x as X); setFolgt(c.lag === 1); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />)}</div>}
  </>;
}

/** Die Landkarte: Felder sind Gewohnheiten, goldene Wege klare Muster. Ein Tipp auf ein Feld filtert die Liste. */
function Karte({ list, n, sel, set }: { list: M[]; n: (m: Mid) => number; sel: Mid | null; set: (m: Mid | null) => void }) {
  const da = list.filter((m) => m.status === 'klar' || m.status === 'hinweis'), nodes = (Object.keys(MEASURES) as Mid[]).map((id) => ({ id, n: n(id), own: da.some((m) => (m.kind !== 'paar' || m.a === m.b) && m.b === id && m.status === 'klar') }));
  const links = da.filter((m) => m.kind === 'paar').map((m) => ({ a: m.a!, b: m.b, klar: m.status === 'klar' }));
  const tap = (e: MouseEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), x = (e.clientX - r.left) / U, y = (e.clientY - r.top) / U, hit = mapTiles(r.width / U).find((t) => x > t.x - 9 && x < t.x + 33 && y > t.y - 10 && y < t.y + 34)?.id ?? null; set(hit === sel ? null : hit); };
  return <div class="acht karte" onClick={tap}><Leinwand high={MAP} ms={250} paint={(c, w, d, k) => drawMap(c, w, d, { nodes, links, sel, frame: k })} /></div>;
}

const DATIV: Record<string, string> = { Tage: 'Tagen', Nächte: 'Nächten', Wochen: 'Wochen' };
export function MusterBlatt() {
  const { list, t } = muster.value, [sel, setSel] = useState<Mid | null>(null), [wie, setWie] = useState(false), n = (m: Mid) => t.v[m].filter((v) => v != null).length;
  const of = (s: M['status']) => list.filter((m) => m.status === s && (!sel || m.a === sel || m.b === sel)), klar = of('klar'), hin = of('hinweis'), nix = of('nichts'), asked = list.filter((m) => m.status !== 'wenig').length;
  const s = state.value.modules, warten = (Object.keys(MEASURES) as Mid[]).filter((m) => n(m) < 20 && (m !== 'train' || s.training) && (m !== 'kcal' || s.essen === 'kcal') && (m !== 'dkg' || s.waage) && (s.essen !== 'aus' || !['last', 'sweet', 'fast'].includes(m)) && (s.schlaf || !['bed', 'wake', 'sleep', 'out'].includes(m)));
  useEffect(() => seenMuster(list.filter((m) => m.status === 'klar').map((m) => m.id)), []);
  return <Sheet title="Muster" voll>
    <Karte list={list} n={n} sel={sel} set={setSel} />
    <p class="leer">{sel ? <>Nur {MEASURES[sel].name}. <button type="button" class="link" onClick={() => setSel(null)}>Alles zeigen</button></> : asked ? `${int(t.days.length)} Tage, ${asked} Fragen geprüft. Gold ist klar, Weiß noch unsicher. Ob das eine die Ursache des anderen ist, kann die App nicht wissen.` : 'Die Felder füllen sich mit jedem Tag. Ab 20 Tagen sucht die App nach Mustern in Schlaf, Bewegung, Fasten, Essen und Gewicht.'}</p>
    {klar.length > 0 && <div class="funde">{klar.map((m, i) => <Fund key={m.id} m={m} t={t} auf={i === 0 && !sel} />)}</div>}
    {hin.length > 0 && <><h3>Noch unsicher</h3><div class="funde">{hin.map((m) => <Fund key={m.id} m={m} t={t} auf={false} />)}</div></>}
    {sel && !klar.length && !hin.length && <p>{n(sel) < 20 ? `Hier sind erst ${n(sel)} von 20 Tagen da.` : 'Hier hat die App noch nichts gefunden.'}</p>}
    {!sel && <Bauen t={t} />}
    {nix.length > 0 && <div><h3>Geprüft, nichts gefunden</h3><div class="liste schmal">{nix.map((m) => <Row key={m.id} title={m.frage} sub={m.klein ? `Zu klein, um zu zählen. ${m.kind === 'paar' ? m.detail : m.title}` : undefined} value={`${int(m.n)} ${m.unit}`} />)}</div></div>}
    {!sel && warten.length > 0 && <div><h3>Fehlen noch Tage</h3><div class="liste schmal">{warten.map((m) => <Row key={m} title={MEASURES[m].name} value={`${n(m)} von 20 ${DATIV[MEASURES[m].night ? 'Nächte' : 'Tage']}`} />)}</div></div>}
    <Btn art="leise" onClick={() => setWie(!wie)}>{wie ? 'Weniger' : 'So rechnet die App'}</Btn>
    {wie && <ul class="regeln">
      <li>Die Fragen stehen vorher fest, und alle zählen mit, auch die ohne Ergebnis. Wer nur lange genug sucht, findet sonst immer etwas (Benjamini-Hochberg).</li>
      <li>Langsame Verläufe und der Unterschied zwischen Werktag und Wochenende werden abgezogen, bevor zwei Größen verglichen werden.</li>
      <li>Verglichen werden Ränge und Mediane. Ein verrückter Tag verschiebt nichts (Spearman, Theil-Sen, Wilcoxon).</li>
      <li>Tage, die ihrem Vortag ähneln, zählen weniger.</li>
      <li>Klar heißt: kaum mit Zufall zu erklären und in beiden Hälften gleich. An 500 erfundenen Menschen ohne jedes Muster schlug das bei etwa 5 von 100 falsch an.</li>
      <li>Schwache Zusammenhänge übersieht die App eher, als dass sie welche erfindet. Ab einem Jahr Daten erkennt sie auch schwächere. Was messbar, aber winzig ist, zählt nicht.</li>
    </ul>}
  </Sheet>;
}

/** Auf "Heute": nur, wenn etwas Neues gefunden wurde. Wartet kurz, damit der Start der App nicht stockt. */
export function MusterKarte() {
  const [da, set] = useState(false);
  useEffect(() => { const i = setTimeout(() => set(true), 1200); return () => clearTimeout(i); }, []);
  if (!da) return null;
  const neu = muster.value.list.filter((m) => m.status === 'klar' && !state.value.muster.seen.includes(m.id));
  if (!neu.length) return null;
  return <Platte title={neu.length === 1 ? 'Neues Muster' : `${neu.length} Muster in deinen Daten`}>
    <p><b>{neu[0]!.title}</b></p><p class="leer">{neu[0]!.detail}</p>
    <div class="reihe" style="margin-top:12px"><Btn art="licht" onClick={() => open('muster')}>Ansehen</Btn><Btn art="leise" onClick={() => seenMuster(neu.map((m) => m.id))}>Gelesen</Btn></div>
  </Platte>;
}
