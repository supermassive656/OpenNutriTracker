// Blätter für den Tag: Fasten, Wiegen, Essen, Aufschreiben, Training, Schlaf.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { GOALS, earlier, endOf, fastState, firstMeal, fits, guessStart, running, untilMeal, when } from '../core/fast';
import type { Exercise, Fast, Meal, MealKind, NoteKind, State } from '../core/state';
import { uid } from '../core/state';
import type { Hit } from '../core/off';
import { byCode, byName, portion } from '../core/off';
import { MIN, addDays, atDay, clock, dayKey, dayWord, fmtDay, fmtDur, int, kg } from '../core/time';
import type { Reading } from '../scale/protocol';
import { isKey } from '../scale/protocol';
import type { LivePhase } from '../scale/ble';
import { weigh } from '../scale/ble';
import { ScaleError, Weighing } from '../scale/session';
import { SimScale } from '../scale/sim';
import { keepOn, msg, native } from '../native/env';
import { http } from '../native/http';
import { photoSrc, savePhoto } from '../native/storage';
import { copyText, sharePhoto, shareText } from '../native/share';
import { addMeal, addNote, addTraining, addWeight, close, editFast, editMeal, fastEnd, fastStart, haus, keepFood, markUp, marks, now, nowDate, open, removeFast, removeMeal, say, sec, set, setFocus, setSleep, state, today, trend } from '../app/store';
import { Btn, Chips, Field, Gruppe, Icon, Num, Row, Sheet, Switch, Time } from './kit';
import { Foto } from './essen';
import { KINDS } from './mehr';
import { BIG3, Figur, plan3 } from './big3';
import { week } from '../core/week';
import { Belegt, Ueberfahrt } from './ueberfahrt';

const p2 = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${clock(d)}`;
const When = ({ label, value, set: s }: { label: string; value: Date; set: (d: Date) => void }) => (
  <Field label={label}><input type="datetime-local" value={local(value)} max={local(nowDate())} onChange={(e) => { const d = new Date(e.currentTarget.value); if (!Number.isNaN(d.getTime())) s(d); }} /></Field>
);
/** Uhrzeit zu einem Zeitpunkt, der nicht in der Zukunft liegt. */
const lastAt = (t: string, now: Date) => { const d = atDay(dayKey(now), t); return d > now ? atDay(addDays(dayKey(now), -1), t) : d; };
const tagwort = (d: Date) => { const a = dayKey(d, 0), b = dayKey(nowDate(), 0); return a === b ? '' : a === addDays(b, -1) ? 'gestern ' : `${fmtDay(a)} `; };

// --- Fasten ------------------------------------------------------------
export function FastenBlatt({ arg }: { arg?: unknown }) {
  if (arg && typeof arg === 'object') return <FastenAlt f={arg as Fast} />;
  return running(state.value) ? <FastenLauf /> : <FastenPlan late={arg === 'nachtragen'} />;
}

/** Dauer zur Auswahl, unter jeder steht, wann man damit fertig wäre. Der letzte Punkt reicht bis zum ersten Essen. */
function Dauer({ start, value, set: put }: { start: Date; value: number; set: (h: number) => void }) {
  const p = state.value.plan, bis = untilMeal(p, start), own = bis != null && !GOALS.some((g) => Math.abs(g - bis) < 0.06) ? bis : null, near = (a: number, b: number) => Math.abs(a - b) < 0.03;
  const list: [number, string, string][] = GOALS.map((g) => [g, `${g} h`, clock(endOf(start, g))]);
  if (own != null) list.push([own, `Bis zum ${firstMeal(p.eatFrom)} um ${p.eatFrom}`, fmtDur(own * 60)]);
  const on = list.find(([g]) => near(g, value))?.[0] ?? null;
  return <Gruppe label="Wie lange, und wann bin ich fertig?"><Chips label="Dauer" list={list} breit={own ?? undefined} value={on} set={put} /></Gruppe>;
}

/** Vor dem Start: Wann bin ich fertig, passt das morgen, und wie müsste ich es ändern? */
function FastenPlan({ late }: { late: boolean }) {
  const s = state.value, p = s.plan, t = now.value, alt = earlier(s, t), meal = guessStart(s, t) < t;
  const [von, setVon] = useState<'jetzt' | 'alt' | 'zeit'>(alt && (late || meal) ? 'alt' : 'jetzt'), [zeit, setZeit] = useState(clock(alt?.at ?? t)), [ziel, setZiel] = useState<number | 'essen'>(p.fastGoal);
  const start = von === 'alt' && alt ? alt.at : von === 'zeit' ? lastAt(zeit, t) : t, bis = untilMeal(p, start), h = ziel === 'essen' ? bis ?? p.fastGoal : ziel, end = endOf(start, h);
  const pick = (g: number) => setZiel(GOALS.some((x) => x === g) ? g : 'essen');
  return <Sheet title="Fasten starten">
    <div class="mitte"><p class="unterzeile">{end > t ? 'Fertig' : 'Fertig seit'} {dayWord(end, t)}{end > t ? ' um' : ''}</p><p class="riesig">{clock(end)}</p><p class="unterzeile">{fits(p, start, h, true)}</p></div>
    <Dauer start={start} value={h} set={pick} />
    <Gruppe label="Ab wann"><Chips label="Ab wann" list={[['jetzt', 'Jetzt', clock(t)], ...(alt ? [['alt', alt.what, `${tagwort(alt.at)}${clock(alt.at)}`] as const] : []), ['zeit', 'Andere Zeit', von === 'zeit' ? `${tagwort(start)}${clock(start)}` : 'wählen']]} value={von} set={setVon} /></Gruppe>
    {von === 'zeit' && <Time label="Angefangen um" value={zeit} set={setZeit} />}
    <Btn art="licht" onClick={() => fastStart(von === 'jetzt' ? nowDate() : start, h, true)}>Fasten starten</Btn>
    <p class="leer">Trägst du die nächste Mahlzeit ein, hält der Timer von selbst an.</p>
  </Sheet>;
}

function FastenLauf() {
  const s = state.value, t = sec.value, f = fastState(s, t), run = running(s);
  const [end, setEnd] = useState<string | null>(null), [mehr, setMehr] = useState(false);
  if (!f.on || !run) return null;
  if (mehr) return <Belegt back={() => setMehr(false)} />;
  return <Sheet title="Überfahrt" voll>
    <Ueberfahrt start={f.start} ziel={run.goal} h={f.min / 60} mehr={() => setMehr(true)} />
    <div class="ziel"><h3>{f.done ? `Fertig seit ${clock(f.goalAt)}` : `Fertig ${when(f.goalAt, t)}`}</h3><p>{f.done ? `${fmtDur(f.min)} gefastet.` : `Noch ${fmtDur(f.goalMin - f.min)}.`} {fits(s.plan, f.start, run.goal)}</p></div>
    <Btn art="licht" onClick={() => { fastEnd(); close(); }}>Jetzt beenden</Btn>
    {end == null ? <Btn onClick={() => setEnd(clock(t))}>Ich habe schon früher gegessen</Btn>
      : <div class="reihe unten"><Time label="Gegessen um" value={end} set={setEnd} /><Btn art="licht" onClick={() => { const d = lastAt(end, t); if (d <= f.start) return say('Das wäre vor dem Beginn.'); fastEnd(d); close(); }}>Beenden</Btn></div>}
    <Dauer start={f.start} value={run.goal} set={(goal) => editFast(run, { goal })} />
    <When label="Angefangen" value={f.start} set={(d) => { if (d < nowDate()) editFast(run, { start: d.toISOString() }); }} />
    <Btn art="leise" onClick={() => { removeFast(run); close(); }}>Diesen Lauf verwerfen</Btn>
  </Sheet>;
}
function FastenAlt({ f }: { f: Fast }) {
  const [a, setA] = useState(new Date(f.start)), [z, setZ] = useState(new Date(f.end!)), ok = z > a;
  return <Sheet title="Fasten ändern">
    <When label="Angefangen" value={a} set={setA} /><When label="Beendet" value={z} set={setZ} />
    <p class={ok ? 'leer' : 'fehler'}>{ok ? `${fmtDur((z.getTime() - a.getTime()) / MIN)}` : 'Das Ende liegt vor dem Anfang.'}</p>
    <div class="reihe voll"><Btn art="gefahr" onClick={() => { removeFast(f); close(); }}>Löschen</Btn><Btn art="licht" disabled={!ok} onClick={() => { editFast(f, { start: a.toISOString(), end: z.toISOString() }); close(); }}>Speichern</Btn></div>
  </Sheet>;
}

// --- Wiegen ------------------------------------------------------------
const STEP_TEXT: Record<LivePhase, string> = { suchen: 'Steig barfuß auf die Waage und bleib stehen.', verbinden: 'Gefunden. Stehen bleiben.', anmelden: 'Gefunden. Stehen bleiben.', profil: 'Gleich da. Stehen bleiben.', messen: 'Stehen bleiben, bis die Zahl ruhig ist.', fertig: '' };

export function Wiegen() {
  const s = state.value, sc = s.scale, ready = isKey(sc.cak) && isKey(sc.c1) && isKey(sc.c2) || !native;
  const [ph, setPh] = useState<LivePhase>('suchen'), [live, setLive] = useState<number | null>(null), [err, setErr] = useState(''), [ask, setAsk] = useState<Reading | null>(null), [done, setDone] = useState<{ r: Reading; was: number | null; win: number; start: boolean } | null>(null);
  const ac = useRef<AbortController | null>(null), before = useRef<State | null>(null);
  const user = { male: s.profile.male, age: Math.max(18, today.value.slice(0, 4) as unknown as number - s.profile.birthYear), height: s.profile.height, kg: trend.value?.kg ?? s.profile.startKg };
  const take = (r: Reading) => {
    const was = trend.value?.kg ?? null, lit = haus.value.lit, start = !!state.value.profile.restart;
    before.current = state.value;
    addWeight({ kg: r.kg, src: 'waage', ...(r.fat ? { fat: r.fat } : {}), ...(r.ohm ? { ohm: r.ohm } : {}), ...(r.hr ? { hr: r.hr } : {}) }, true);
    setAsk(null); setDone({ r, was, start, win: Math.max(0, haus.value.lit - lit) });
  };
  const run = async () => {
    ac.current?.abort(); const c = (ac.current = new AbortController());
    setErr(''); setDone(null); setLive(null); setPh('suchen'); keepOn(true);
    const t0 = Date.now(), lines: string[] = [], log = (l: string) => { if (lines.length < 220) lines.push(`${((Date.now() - t0) / 1000).toFixed(1)} ${l}`); };
    const keep = (ok: boolean) => { if (lines.length) set((x) => ({ ...x, diag: { at: nowDate().toISOString(), ok, lines } }), { quiet: true }); };
    try {
      const o = { user, onPhase: setPh, onLive: (r: Reading) => { log(`Zahl ${r.kg}${r.ohm ? ' mit Widerstand' : ''}`); setLive(r.kg); }, onLog: log, signal: c.signal };
      const { reading, mac } = native
        ? await weigh({ mac: sc.mac, keys: { cak: sc.cak!, c1: sc.c1!, c2: sc.c2! }, ...o })
        : await pretend(o, user.kg);
      keep(true);
      if (c.signal.aborted) return;
      if (native) set((x) => ({ ...x, scale: { ...x.scale, mac, last: nowDate().toISOString() } }));
      const last = trend.value?.kg;
      if (last && Math.abs(reading.kg - last) > 7) setAsk(reading); else take(reading);
    } catch (e) { const m = e instanceof ScaleError ? e.message : msg(e); log(m); keep(false); if (!c.signal.aborted) setErr(m); }
    finally { if (ac.current === c) keepOn(false); }
  };
  useEffect(() => { if (ready) void run(); return () => ac.current?.abort(); }, []);

  if (!ready) return <Sheet title="Wiegen"><p>Für die Waage fehlen noch die drei Schlüssel. Sie stehen in deiner Einrichtungsdatei.</p><Btn art="licht" onClick={() => open('laden')}>Einrichtung laden</Btn><Btn onClick={() => open('waage')}>Schlüssel eintippen</Btn><Btn art="leise" onClick={() => open('hand')}>Gewicht von Hand eintragen</Btn></Sheet>;
  return <Sheet title="Wiegen">
    <div class={`waage-anzeige${live != null && !done && !ask ? ' lebt' : ''}`} aria-live="polite">
      {done ? <><p class="riesig">{kg(done.r.kg)}<small>kg</small></p><p>{done.start ? 'Das ist dein Start. Ab hier geht jedes Achtelkilo ein Fenster an.' : done.win ? (done.win === 1 ? 'Ein Fenster mehr brennt.' : `${done.win} Fenster mehr brennen.`) : done.was != null ? `Trend: ${kg(trend.value!.kg)} kg. Einzelne Tage schwanken, der Trend zählt.` : 'Eingetragen. Ab jetzt zählt das Haus.'}</p></>
        : ask ? <><p class="riesig">{kg(ask.kg)}<small>kg</small></p><p>Das weicht stark ab. Bist du das?</p></>
          : err ? <><Icon n="waage" s={54} /><p>{err}</p></>
            : live != null ? <><p class="riesig">{kg(live)}<small>kg</small></p><p>{STEP_TEXT[ph]}</p></>
              : <><span class="fuesse"><svg width="60" height="60" viewBox="0 0 60 60" fill="var(--licht)" aria-hidden="true"><path d="M19 12c6 0 9 6 8 14-.6 5-2 7-1.700 12 .3 6-1.800 10-6.300 10s-7-4-6.500-10c.4-5-1.500-7-1.800-12C10 18 13 12 19 12ZM41 12c-6 0-9 6-8 14 .6 5 2 7 1.700 12-.3 6 1.800 10 6.300 10s7-4 6.500-10c-.4-5 1.500-7 1.800-12C50 18 47 12 41 12Z" /></svg></span><p>{STEP_TEXT[ph]}</p></>}
    </div>
    {done ? <div class="reihe voll"><Btn onClick={() => { const b = before.current; if (b) set((x) => ({ ...x, weights: b.weights, profile: b.profile })); close(); }}>Verwerfen</Btn><Btn art="licht" onClick={close}>Fertig</Btn></div>
      : ask ? <div class="reihe voll"><Btn onClick={() => setAsk(null)}>Nein, verwerfen</Btn><Btn art="licht" onClick={() => take(ask)}>Ja, eintragen</Btn></div>
        : err ? <><Btn art="licht" onClick={() => void run()}>Noch einmal</Btn><Btn onClick={() => open('hand')}>Von Hand eintragen</Btn>{state.value.diag && <Btn art="leise" onClick={() => void copyText(`Waage, ${state.value.diag!.at}\n${state.value.diag!.lines.join('\n')}`).then(() => say('Ablauf kopiert. Schick ihn Claude, dann lässt sich der Fehler finden.'))}>Ablauf für Claude kopieren</Btn>}</>
          : <Btn onClick={close}>Abbrechen</Btn>}
  </Sheet>;
}
/** Im Browser gibt es keine Waage: Dort zeigt eine nachgebaute, wie es aussieht. */
async function pretend(o: { user: { male: boolean; age: number; height: number; kg: number }; onPhase: (p: LivePhase) => void; onLive: (r: Reading) => void; onLog: (l: string) => void; signal: AbortSignal }, near: number) {
  const mac = 'AA:BB:CC:DD:EE:FF', k = (c: string) => c.repeat(32), keys = { cak: k('1'), c1: k('2'), c2: k('3') };
  await new Promise((r) => setTimeout(r, 1400)); o.onPhase('verbinden'); await new Promise((r) => setTimeout(r, 500));
  const sim = new SimScale({ mac, keys, kg: Math.round((near - 0.3) * 20) / 20, fat: 27.4, ohm: 512, steps: 7, every: 260 });
  return { reading: await new Weighing(sim, { mac, keys, ...o }).run(), mac };
}

export function Hand() {
  const [v, setV] = useState<number | null>(null), [t, setT] = useState(nowDate()), ok = v != null && v > 25 && v < 350;
  return <Sheet title="Gewicht eintragen"><Num label="Gewicht" unit="kg" value={v} set={setV} auto /><When label="Wann" value={t} set={setT} />
    <Btn art="licht" disabled={!ok} onClick={() => { addWeight({ kg: v!, src: 'hand', t: t.toISOString() }); close(); }}>Speichern</Btn></Sheet>;
}

// --- Essen -------------------------------------------------------------
interface MealArg { step?: 'essen' | 'snack' | 'abend'; day?: string; edit?: Meal; foto?: boolean }
const askText = (m: { id: string; t: string; name: string; kind: MealKind }) => `Schätz bitte Kalorien und Eiweiß für diese Mahlzeit${m.name ? `: ${m.name}` : ''}. Nimm bei Unsicherheit die Mitte. Schreib am Ende genau diesen Block mit deinen Zahlen, damit ich ihn in die App einfügen kann:\n\n\`\`\`json\n${JSON.stringify({ meals: [{ id: m.id, t: m.t, name: m.name || 'Name', kind: m.kind, kcal: 0, prot: 0 }] })}\n\`\`\``;

export function EssenBlatt({ arg }: { arg?: unknown }) {
  const a = (arg ?? {}) as MealArg, e = a.edit, s = state.value, kcalOn = s.modules.essen === 'kcal', now = nowDate();
  const day = e ? dayKey(e.t) : a.day ?? today.value, past = day !== today.value;
  const [time, setTime] = useState(e ? clock(e.t) : past ? '12:30' : clock(now)), [name, setName] = useState(e?.name ?? ''), [kcal, setKcal] = useState<number | null>(e?.kcal ?? null), [prot, setProt] = useState<number | null>(e?.prot ?? null);
  const [kind, setKind] = useState<MealKind>(e?.kind ?? (a.step === 'snack' ? 'snack' : 'mahlzeit')), [photo, setPhoto] = useState<string | undefined>(e?.photo), [keep, setKeep] = useState(false), [more, setMore] = useState(!!e), [find, setFind] = useState(false);
  const id = useMemo(() => e?.id ?? uid(), []);
  const at = () => { const d = atDay(day, time); return !past && !e && d > now ? now : d; };
  const tiles = useMemo(() => [...s.foods].sort((x, y) => (a.step === 'snack' ? Number(y.kind !== 'mahlzeit') - Number(x.kind !== 'mahlzeit') : a.step ? Number(y.kind === 'mahlzeit') - Number(x.kind === 'mahlzeit') : 0) || (y.n ?? 0) - (x.n ?? 0)).slice(0, more ? 6 : 10), [s.foods, more]);
  const save = () => {
    const m = { t: at().toISOString(), name: name.trim() || (kind === 'mahlzeit' ? 'Mahlzeit' : kind === 'snack' ? 'Snack' : 'Süßes'), kind, kcal: kcal ?? undefined, prot: prot ?? undefined, photo };
    if (e) editMeal(e.id, m); else addMeal({ ...m, id });
    if (keep) keepFood(m.name, m.kcal, m.prot, kind);
    close();
  };
  const pick = async (f: File | undefined) => { if (f) try {
    const foto = await savePhoto(f, id);
    // Beim kleinen Schritt ist mit dem Foto alles getan.
    if (a.foto) { addMeal({ id, t: at().toISOString(), name: 'Mahlzeit', kind: 'mahlzeit', photo: foto }); close(); return; }
    setPhoto(foto); setMore(true); } catch (x) { say(`Das Foto ließ sich nicht lesen: ${msg(x)}`); } };
  const estimate = async () => {
    const text = askText({ id, t: at().toISOString(), name, kind }), src = photo && (await photoSrc(photo));
    const r = src ? await sharePhoto(src, text) : await shareText(text, 'An Claude schicken');
    if (r === 'abgebrochen') return;
    save(); say(r === 'kopiert' ? 'Frage kopiert. Füg sie bei Claude ein, die Antwort danach unter Mehr, Sichern und laden.' : 'Eingetragen. Claudes Antwort kommt unter Mehr, Sichern und laden wieder rein.');
  };
  if (find) return <Suche back={() => setFind(false)} take={(h, g) => { const x = portion(h, g); setName(h.brand && !h.name.includes(h.brand) ? `${h.name}, ${h.brand}` : h.name); setKcal(x.kcal); setProt(x.prot ?? null); if (x.kcal < 260) setKind('snack'); setMore(true); setFind(false); }} />;
  return <Sheet title={e ? 'Eintrag ändern' : past ? `Eintragen für ${fmtDay(day)}` : 'Was gab es?'}>
    {!e && !more && a.foto && <label class="btn licht gross"><Icon n="foto" s={24} />Kamera öffnen<input type="file" accept="image/*" capture="environment" hidden onChange={(x) => void pick(x.currentTarget.files?.[0])} /></label>}
    {!e && !more && <>
      <div class="kacheln">{tiles.map((f) => <button type="button" key={f.id} onClick={() => { addMeal({ t: at().toISOString(), name: f.name, kind: f.kind, ...(kcalOn && f.kcal ? { kcal: f.kcal, prot: f.prot } : {}) }); close(); }}><b>{f.name}</b>{kcalOn && f.kcal > 0 && <small>{int(f.kcal)} kcal{f.prot ? `, ${f.prot} g` : ''}</small>}</button>)}</div>
      <div class="reihe voll"><Btn icon="stift" onClick={() => setMore(true)}>Etwas anderes</Btn><label class="btn still"><Icon n="foto" s={21} />Foto<input type="file" accept="image/*" capture="environment" hidden onChange={(x) => void pick(x.currentTarget.files?.[0])} /></label></div>
      <Time label="Uhrzeit" value={time} set={setTime} />
    </>}
    {more && <>
      {photo && <Foto name={photo} gross />}
      <Field label="Name"><input type="text" value={name} onInput={(x) => setName(x.currentTarget.value)} placeholder="z. B. Linsensuppe" autocapitalize="sentences" /></Field>
      <div class="felder">{kcalOn && <><Num label="Kalorien" unit="kcal" value={kcal} set={setKcal} /><Num label="Eiweiß" unit="g" value={prot} set={setProt} /></>}<div class="ganz"><Time label="Uhrzeit" value={time} set={setTime} /></div></div>
      <Chips label="Art" list={[['mahlzeit', 'Mahlzeit'], ['snack', 'Snack'], ['suess', 'Süßes']]} value={kind} set={setKind} />
      {kcalOn && <div class="reihe voll"><Btn icon="suche" onClick={() => setFind(true)}>Produkt suchen</Btn>{!photo && <label class="btn still"><Icon n="foto" s={21} />Foto<input type="file" accept="image/*" capture="environment" hidden onChange={(x) => void pick(x.currentTarget.files?.[0])} /></label>}</div>}
      {!photo && <label class="btn leise">Foto aus der Galerie<input type="file" accept="image/*" hidden onChange={(x) => void pick(x.currentTarget.files?.[0])} /></label>}
      {kcalOn && kcal == null && (photo || name) && <Btn icon="brief" onClick={() => void estimate()}>Von Claude schätzen lassen</Btn>}
      {!e && <Row title="Als Kachel behalten" sub="Beim nächsten Mal reicht ein Tipp" right={<Switch on={keep} set={setKeep} label="Als Kachel behalten" />} />}
      <div class="reihe voll">{e && <Btn art="gefahr" onClick={() => { removeMeal(e); close(); }}>Löschen</Btn>}<Btn art="licht" onClick={save}>{e ? 'Speichern' : 'Eintragen'}</Btn></div>
    </>}
  </Sheet>;
}

const get = async (url: string): Promise<unknown> => { const r = await http(url, { headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
type Detector = { detect(i: ImageBitmap): Promise<{ rawValue: string }[]> };
const Detect = (globalThis as { BarcodeDetector?: new (o?: { formats: string[] }) => Detector }).BarcodeDetector;

function Suche({ back, take }: { back: () => void; take: (h: Hit, gram: number) => void }) {
  const [q, setQ] = useState(''), [list, setList] = useState<Hit[] | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [hit, setHit] = useState<Hit | null>(null), [g, setG] = useState<number | null>(null);
  const choose = (h: Hit) => { setHit(h); setG(h.serving ?? 100); };
  const go = async (text = q) => {
    const t = text.trim(); if (t.length < 2) return;
    (document.activeElement as HTMLElement | null)?.blur(); // Tastatur weg, Platz für Treffer
    setBusy(true); setErr(''); setList(null);
    try { if (/^\d{8,14}$/.test(t)) { const h = await byCode(t, get); if (h) choose(h); else setErr('Dieser Strichcode ist nicht in der Datenbank.'); } else { const r = await byName(t, get); setList(r); if (!r.length) setErr('Nichts gefunden.'); } }
    catch { setErr('Open Food Facts antwortet gerade nicht. Trag die Zahlen von der Packung ein.'); } finally { setBusy(false); }
  };
  const scan = async (f: File | undefined) => {
    if (!f || !Detect) return;
    try { const r = await new Detect({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }).detect(await createImageBitmap(f)); const c = r[0]?.rawValue; if (c) { setQ(c); void go(c); } else setErr('Kein Strichcode erkannt. Näher ran und gerade halten, oder die Zahl darunter eintippen.'); }
    catch { setErr('Strichcodes lesen geht auf diesem Handy nicht. Tipp die Zahl darunter ein.'); }
  };
  if (hit) { const x = portion(hit, g ?? 0); return <Sheet title="Wie viel?"><p><b>{hit.name}</b>{hit.brand && `, ${hit.brand}`}<br /><small>{hit.kcal100} kcal{hit.prot100 != null ? ` und ${kg(hit.prot100)} g Eiweiß` : ''} auf 100 g</small></p><Num label="Menge" unit="g" value={g} set={setG} auto /><p class="riesig" style="font-size:44px">{int(x.kcal)}<small>kcal{x.prot != null ? `, ${x.prot} g Eiweiß` : ''}</small></p><div class="reihe voll"><Btn onClick={() => setHit(null)}>Zurück</Btn><Btn art="licht" disabled={!g} onClick={() => take(hit, g!)}>Übernehmen</Btn></div></Sheet>; }
  return <Sheet title="Produkt suchen" voll>
    <form class="reihe unten" onSubmit={(e) => { e.preventDefault(); void go(); }}><Field label="Name oder Strichcode"><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} enterkeyhint="search" autofocus /></Field><Btn art="licht" icon="suche" label="Suchen" onClick={() => void go()} /></form>
    {Detect && <label class="btn still"><Icon n="strich" s={21} />Strichcode fotografieren<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => void scan(e.currentTarget.files?.[0])} /></label>}
    {busy && <p class="leer">Sucht…</p>}{err && <p class="fehler">{err}</p>}
    {list && <div class="liste">{list.map((h) => <Row key={h.code + h.name} title={h.name} sub={h.brand || undefined} value={`${h.kcal100}`} onClick={() => choose(h)} />)}</div>}
    {list && list.length > 0 && <p class="leer">Zahlen je 100 g, aus Open Food Facts.</p>}
    <Btn art="leise" onClick={back}>Zurück</Btn>
  </Sheet>;
}

// --- Aufschreiben ------------------------------------------------------
export function Notiz({ arg }: { arg?: unknown }) {
  const [t, setT] = useState(typeof arg === 'object' ? (arg as { text: string }).text : ''), [k, setK] = useState<NoteKind>(typeof arg === 'string' ? (arg as NoteKind) : 'notiz'), ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const keep = () => { addNote(t, k); close(); if (t.trim()) say(k === 'wunsch' ? (state.value.sync.token ? 'Notiert. Claude liest es beim nächsten Abgleich.' : 'Notiert. Claude sieht es, sobald ihr verbunden seid.') : 'Notiert.'); };
  return <Sheet title={k === 'wunsch' ? 'Was soll die App können?' : 'Aufschreiben'}>
    <Field label={k === 'gut' ? 'Was hat geklappt?' : k === 'wunsch' ? 'In deinen Worten' : 'Raus damit'}><textarea ref={ref} value={t} onInput={(e) => setT(e.currentTarget.value)} autocapitalize="sentences" /></Field>
    <Chips label="Art" list={KINDS} value={k} set={setK} />
    <Btn art="licht" disabled={!t.trim()} onClick={keep}>Speichern</Btn>
  </Sheet>;
}

// --- Training ----------------------------------------------------------
const buzz = async (long = false) => { try { const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics'); await (long ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Heavy })); } catch { /* ohne geht es auch */ } };

export function TrainingBlatt({ arg }: { arg?: unknown }) {
  const e = state.value.exercises.find((x) => x.id === arg) ?? state.value.exercises[0];
  return e ? <Lauf e={e} /> : null;
}
function Lauf({ e }: { e: Exercise }) {
  const seq = useMemo(() => (e.kind === 'big3' ? plan3() : [{ ex: -1, side: '', what: e.name, sec: e.min * 60, rest: false }]), [e.id]);
  const total = seq.reduce((a, x) => a + x.sec, 0), [t, setT] = useState(0), [run, setRun] = useState(false), t0 = useRef(0), acc = useRef(0);
  useEffect(() => {
    if (!run) return;
    t0.current = Date.now(); keepOn(true);
    const i = setInterval(() => setT(Math.min(total, acc.current + (Date.now() - t0.current) / 1000)), 100);
    return () => { clearInterval(i); acc.current += (Date.now() - t0.current) / 1000; keepOn(false); };
  }, [run]);
  let k = 0, left = t; while (k < seq.length - 1 && left >= seq[k]!.sec) left -= seq[k++]!.sec;
  const cur = seq[k]!, over = t >= total, next = seq.slice(k + 1).find((x) => !x.rest);
  const was = useRef(0); useEffect(() => { if (run && k !== was.current) void buzz(); was.current = k; }, [k]);
  useEffect(() => { if (over && run) { setRun(false); void buzz(true); } }, [over]);
  const finish = () => { addTraining({ t: nowDate().toISOString(), id: e.id, sec: Math.round(t) }); close(); };
  const s = Math.ceil(cur.sec - left), show = e.kind === 'big3' ? String(s) : `${Math.floor(s / 60)}:${p2(s % 60)}`;
  return <Sheet title={e.name}>
    {t === 0 && !run ? <>
      {e.kind === 'big3' ? BIG3.map((b, i) => <div class="zeile" key={b.name}><Figur i={i} s={92} /><span class="zt"><b>{b.name}</b><small>{b.how}</small></span></div>) : e.how && <ul class="liste">{e.how.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).map((x) => <li class="zeile" key={x}><b>{x}</b></li>)}</ul>}
      <p class="leer">{Math.round(total / 60)} Minuten. Das Handy vibriert bei jedem Wechsel.</p><Btn art="licht" onClick={() => setRun(true)}>Los</Btn>
    </> : <>
      <div class="lauf">{e.kind === 'big3' && <Figur i={(cur.rest ? next?.ex : cur.ex) ?? cur.ex} s={210} mirror={(cur.rest ? next?.side : cur.side) === 'links'} />}
        <p class={`riesig${cur.rest ? ' blass' : ''}`}>{over ? 'Fertig' : show}</p><p>{over ? 'Das war alles.' : cur.rest ? `Pause${next ? `, dann ${next.what}${next.side ? ` ${next.side}` : ''}` : ''}` : `${cur.what}${cur.side ? ` ${cur.side}` : ''}`}</p></div>
      <div class="balken gross"><i class="licht" style={{ width: `${(t / total) * 100}%` }} /></div>
      {over ? <Btn art="licht" onClick={finish}>Eintragen</Btn> : <div class="reihe voll"><Btn onClick={() => setRun(!run)}>{run ? 'Pause' : 'Weiter'}</Btn><Btn onClick={finish} disabled={t < 30}>Reicht für heute</Btn></div>}
    </>}
  </Sheet>;
}

// --- Schlaf ------------------------------------------------------------
export function SchlafBlatt({ arg }: { arg?: unknown }) {
  const s = state.value, day = today.value, up = marks.value.up, [d, setD] = useState(0), key = addDays(day, -d);
  const [bed, setBed] = useState(s.plan.screensOff), [wake, setWake] = useState(up ? clock(up) : s.plan.wake.now), [t, setT] = useState(up ? clock(up) : s.plan.wake.now);
  if (arg === 'auf') return <Sheet title="Aufgestanden um"><Time label="Uhrzeit" value={t} set={setT} /><Btn art="licht" onClick={() => { const x = atDay(day, t); if (x > nowDate()) return say('Das liegt in der Zukunft.'); markUp(x); close(); }}>Speichern</Btn></Sheet>;
  const w = atDay(key, wake), b0 = atDay(addDays(key, -1), bed), b = b0 > w ? new Date(b0.getTime() - 86_400_000) : b0, min = (w.getTime() - b.getTime()) / MIN, ok = min > 30 && min < 18 * 60 && w <= nowDate();
  return <Sheet title="Nacht eintragen">
    <Chips label="Welche Nacht" list={[[0, 'Letzte'], [1, 'Davor'], [2, fmtDay(addDays(day, -2)).split(' ').slice(0, 2).join(' ')], [3, fmtDay(addDays(day, -3)).split(' ').slice(0, 2).join(' ')]]} value={d} set={setD} />
    <div class="felder"><Time label="Eingeschlafen" value={bed} set={setBed} /><Time label="Aufgewacht" value={wake} set={setWake} /></div>
    <p class={ok ? 'leer' : 'fehler'}>{ok ? fmtDur(min) : 'Diese Zeiten passen nicht zusammen.'}</p>
    <Btn art="licht" disabled={!ok} onClick={() => { setSleep({ bed: b.toISOString(), wake: w.toISOString(), min: Math.round(min), src: 'hand' }); close(); say('Nacht eingetragen.'); }}>Speichern</Btn>
  </Sheet>;
}

// --- Wochenblick -------------------------------------------------------
export function Woche() {
  const s = state.value, end = today.value, a = week(s, end), b = week(s, addDays(end, -7)), [t, setT] = useState(s.focus && !s.focus.done ? s.focus.text : '');
  const sign = (n: number) => `${n > 0.049 ? '+' : n < -0.049 ? '−' : ''}${kg(Math.abs(n))} kg`, was = (x: string | null) => (x ? `Woche davor: ${x}` : undefined), of = (x: { hit: number; of: number }) => (x.of ? `${x.hit} von ${x.of}` : null);
  const rows = [
    s.modules.waage && { t: 'Gewicht im Trend', v: a.kg == null ? null : sign(a.kg), w: b.kg == null ? null : sign(b.kg) },
    s.modules.schlaf && { t: 'Schlaf im Schnitt', v: a.sleep == null ? null : fmtDur(a.sleep), w: b.sleep == null ? null : fmtDur(b.sleep) },
    s.modules.schlaf && { t: `Bis ${s.plan.wake.now} aufgestanden`, v: of(a.up), w: of(b.up) },
    { t: 'Fastenziel erreicht', v: of(a.fast), w: of(b.fast) },
    { t: 'Schritte am Tag', v: a.steps == null ? null : int(a.steps), w: b.steps == null ? null : int(b.steps) },
  ].filter((r): r is { t: string; v: string | null; w: string | null } => !!r && (r.v != null || r.w != null));
  return <Sheet title={`${fmtDay(addDays(end, -6)).split(' ').slice(1).join(' ')} bis ${fmtDay(end).split(' ').slice(1).join(' ')}`}>
    {rows.length ? <div class="liste">{rows.map((r) => <Row key={r.t} title={r.t} sub={was(r.w)} value={<b class="wochenwert">{r.v ?? '–'}</b>} />)}</div> : <p class="leer">Für diese Woche gibt es noch keine Zahlen.</p>}
    <Field label="Der eine Schritt für die nächste Woche" hint="Einer reicht. Konkret genug zum Abhaken."><textarea value={t} onInput={(e) => setT(e.currentTarget.value)} autocapitalize="sentences" style="min-height:84px" /></Field>
    <Btn art="licht" onClick={() => { setFocus(t); close(); say(t.trim() ? 'Gemerkt. Er steht auf der ersten Seite.' : 'Erledigt.'); }}>{t.trim() ? 'Merken' : 'Ohne Schritt fertig'}</Btn>
  </Sheet>;
}
