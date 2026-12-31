import { useEffect } from 'preact/hooks';
import { endOf, fastState, firstMeal, guessStart, when } from '../core/fast';
import { fixedPoints, nextStep } from '../core/plan';
import type { Step } from '../core/plan';
import { sky } from '../core/sun';
import { MIN, WD_LONG, addDays, atDay, clock, dayKey, dayWord, fmtDate, fmtDur, int, kg, weekday } from '../core/time';
import { nights } from '../core/sleep';
import { trendAt } from '../core/trend';
import { estimateBurn, intakeByDay, targetFor } from '../core/burn';
import { setAlarm, msg } from '../native/env';
import { bildlicht, closeDay, licht, doUpdate, fastEnd, fastStart, flash, haus, letterDone, letters, markOff, markUp, now, nurAbhaken, open, points, schritt, sec, sheet, sieg, skip, say, state, tab, today, toggleFocus, trend, updateInfo, zeige } from '../app/store';
import { Btn, Icon, Platte } from './kit';
import { Szene } from './scene';
import { Foto } from './foto';
import { wach } from '../core/wetter';
import { Streifen } from './ueberfahrt';
import { MusterKarte } from './muster';
import { KursKarte } from './kurs';
import { siege } from '../core/schritt';

const two = (n: number) => String(n).padStart(2, '0');

/** Nur diese Ziffern laufen jede Sekunde, der Rest der Seite ruht. */
function Uhr() {
  const s = state.value, t = sec.value, f = fastState(s, t);
  let ms: number, sub: string, vor = '', dann = '';
  if (f.on) {
    ms = t.getTime() - f.start.getTime(); const p = s.plan, from = atDay(dayKey(t), p.eatFrom), w = dayWord(f.goalAt, t);
    if (f.done) { sub = `gefastet, fertig seit ${clock(f.goalAt)}`; if (t < from) dann = `${firstMeal(p.eatFrom)} ab ${p.eatFrom}`; }
    else { sub = 'gefastet'; dann = `fertig ${w === 'heute' ? '' : `${w} `}um ${clock(f.goalAt)}`; }
  }
  else if (t < f.from) { ms = f.from.getTime() - t.getTime(); sub = `bis Essen ab ${clock(f.from)}`; }
  else if (!f.late) { ms = f.until.getTime() - t.getTime(); sub = `bis Küche zu um ${clock(f.until)}`; }
  else { ms = t.getTime() - f.until.getTime(); vor = '+'; sub = `seit Küche zu um ${clock(f.until)}`; }
  const x = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60);
  return <>
    <div class="ziffern" role="timer" aria-label={`${h} Stunden ${m} Minuten ${sub}${dann ? `, ${dann}` : ''}`} onClick={() => open('fasten')}>{vor}{h}:{two(m)}<i>{two(x % 60)}</i></div>
    <p>{sub}{dann && <><br /><b>{dann}</b></>}</p>
    <Btn klein icon="uhr" onClick={() => open('fasten')} sub={f.on ? undefined : `fertig ${when(endOf(guessStart(s, t), s.plan.fastGoal), t).replace(' um', '')}`}>{f.on ? 'Beenden' : 'Fasten starten'}</Btn>
  </>;
}

export async function wecker(label = 'Aufstehen') {
  const t = now.value, s = state.value, day = dayKey(t), up = s.marks[day]?.up;
  const at = up || t > atDay(day, s.plan.wake.now) ? atDay(addDays(day, 1), s.plan.wake.now) : atDay(day, s.plan.wake.now);
  try { await setAlarm(clock(at), label); say(`Wecker auf ${clock(at)} gestellt.`); } catch (e) { say(msg(e)); }
}

function act(step: Step, which: 'cta' | 'alt') {
  const alt = which === 'alt', k = step.klein;
  switch (step.id) {
    case 'nacht': if (k && !alt) { schritt('schirm', 'ja', k.g); markOff(); if (state.value.kurs?.id !== 'schlaf') void wecker(); return; } if (alt && step.alt === 'Ich bin auf') markUp(); else if (alt) open('notiz', 'notiz'); else { markOff(); void wecker(); } return;
    case 'schirm': if (alt) open('notiz', 'notiz'); else void wecker(); return;
    case 'auf': markUp(alt && step.woke ? new Date(step.woke) : undefined); return;
    case 'waage': open('wiegen'); return;
    case 'licht': case 'gehen': if (k) schritt(k.art, !alt ? 'ja' : k.mehr ? 'reicht' : 'kleiner', k.g); return;
    case 'foto': open('essen', { step: 'essen', foto: true }); return;
    case 'essen': case 'snack': case 'abend': if (alt) nurAbhaken(); else open('essen', { step: step.id }); return;
    case 'fasten': if (alt) skip('fasten'); else if (k) { schritt('kueche', 'ja'); fastStart(); } else { fastStart(undefined, undefined, true); open('fasten'); } return;
    case 'warten': open('fasten', 'nachtragen'); return;
    case 'fertig': if (alt) open('essen', {}); else closeDay(); return;
    case 'woche': open('woche'); return;
    case 'training': open('training', step.exercise?.id); return;
  }
}

function Jetzt({ step }: { step: Step }) {
  const plain = !step.cta && !step.alt, k = step.klein, w = step.id === 'nacht' ? [] : siege(state.value, now.value);
  // Zu sehen heißt angeboten: Daraus lernt die App, was liegen bleibt.
  useEffect(() => { if (k && document.visibilityState === 'visible') zeige(k.art); }, [k?.art, today.value]);
  return <section class={`platte jetzt${plain ? ' nur-text' : ''}`} aria-label="Jetzt dran">
    <h2>{step.title}</h2><p>{step.sub}</p>
    {!plain && <div class="reihe">
      {step.cta && <Btn art="licht" onClick={() => act(step, 'cta')}>{step.cta}</Btn>}
      {step.alt && <Btn onClick={() => act(step, 'alt')}>{step.alt}</Btn>}
      {step.skip && <Btn art="leise" onClick={() => skip(step.key, k?.art)}>Heute nicht</Btn>}
    </div>}
    {w.length > 0 && <p class="siege"><span class="nur-vor">Heute geschafft: </span>{w.map((x, i) => <span key={x}><i aria-hidden="true" />{x}{i < w.length - 1 && <span class="nur-vor">, </span>}</span>)}</p>}
  </section>;
}

/** Der Tag als Band: links Aufstehen, rechts Bildschirm aus, hell das Essensfenster. */
function Band() {
  const s = state.value, day = today.value, pts = fixedPoints(s, day), t = now.value.getTime();
  if (pts.length < 2) return null;
  const a = pts[0]!.at.getTime(), z = pts[pts.length - 1]!.at.getTime(), x = (d: number) => 20 + 372 * Math.max(0, Math.min(1, (d - a) / (z - a)));
  const e1 = x(atDay(day, s.plan.eatFrom).getTime()), e2 = x(atDay(day, s.plan.eatTo).getTime());
  let next = pts.filter((p) => p.at.getTime() > t).slice(0, 3);
  if (next.reduce((n, p) => n + p.what.length + 6, 0) > 41) next = next.slice(0, 2); // sonst bricht die Zeile um
  return <Platte klasse="band">
    <svg class="diagramm" viewBox="0 0 412 40" aria-hidden="true">
      <rect x="20" y="12" width="372" height="12" rx="3" fill="var(--platte2)" />
      <rect x={e1} y="12" width={e2 - e1} height="12" fill="var(--licht)" opacity=".85" />
      {pts.map((p, i) => <path key={i} d={`M${x(p.at.getTime())} 12v12`} stroke="var(--platte)" stroke-width="2.5" />)}
      {t > a && <rect x="20" y="12" width={Math.max(0, x(t) - 20)} height="12" fill="var(--platte)" opacity=".62" />}
      {t >= a && t <= z && <rect x={x(t) - 5} y="7" width="10" height="22" rx="2.5" fill="var(--licht)" stroke="var(--platte)" stroke-width="2" />}
    </svg>
    {next.length > 0 ? <div class="danach">{next.map((p) => <span key={p.what}><b class="zahl">{clock(p.at)}</b> {p.what}</span>)}</div> : <p class="leer">Für heute ist alles durch.</p>}
  </Platte>;
}

function Fenster() {
  const s = state.value, day = today.value, tr = trend.value, pts = points.value;
  const cells: { v: string; l: string; go: () => void }[] = [];
  if (s.modules.waage) {
    // Vergleichen nur, wenn vor einer Woche wirklich gewogen wurde.
    const old = pts.some((p) => p.day >= addDays(day, -10) && p.day <= addDays(day, -4)) ? trendAt(addDays(day, -7), pts) : null, d = tr && old ? tr.kg - old.kg : null;
    const last = pts[pts.length - 1], alt = last && last.day < addDays(day, -7);
    cells.push({ v: tr ? `${kg(tr.kg)} kg` : '–', l: alt ? `am ${fmtDate(last.day)}` : d == null ? 'Gewicht' : Math.abs(d) < 0.05 ? 'gleich geblieben' : `${d > 0 ? '+' : '−'}${kg(Math.abs(d))} in 7 Tagen`, go: () => { tab.value = 'gewicht'; } });
  }
  if (s.modules.essen === 'kcal') {
    const k = intakeByDay(s.meals).get(day) ?? 0, ziel = s.plan.kcal ?? targetFor(estimateBurn(s, day).kcal, s.plan.pace, s.profile.male).kcal;
    cells.push({ v: int(k), l: `von ${int(ziel)} kcal`, go: () => { tab.value = 'essen'; } });
  }
  if (s.modules.schlaf) { const n = nights(s.sleep, day, 1)[0]; cells.push({ v: n ? fmtDur(n.min) : '–', l: 'Schlaf', go: () => { tab.value = 'schlaf'; } }); }
  const st = s.steps[day] ?? 0, y = s.steps[addDays(day, -1)];
  if (cells.length < 3 && (st || y)) cells.push(st > 500 || !y ? { v: int(st), l: 'Schritte heute', go: () => open('health') } : { v: int(y), l: 'Schritte gestern', go: () => open('health') });
  return cells.length ? <div class="fenster">{cells.map((c) => <button type="button" key={c.l} onClick={c.go}><b>{c.v}</b><small>{c.l}</small></button>)}</div> : null;
}

const Post = () => <>{letters.value.map((l) => <section class="platte" key={l.id} aria-label="Nachricht von Claude">
  <header><h2>{l.id.startsWith('neu-') ? 'Neu in der App' : 'Von Claude'}</h2><span class="seite">{fmtDate(dayKey(l.at || now.value, 0))}</span></header>
  <p class="text">{l.text}</p>
  <div class="reihe" style="margin-top:14px">{l.patch ? <><Btn art="licht" onClick={() => letterDone(l, true)}>Übernehmen</Btn><Btn art="leise" onClick={() => letterDone(l, false)}>Lieber nicht</Btn></> : <Btn onClick={() => letterDone(l, false)}>Gelesen</Btn>}</div>
</section>)}</>;

export function Heute() {
  const s = state.value, t = now.value, f = fastState(s, t), neu = flash.value, offen = !!sheet.value, h = neu && offen ? { ...haus.value, lit: neu.from } : haus.value, himmel = sky(t), tr = trend.value;
  const body = f.on ? { kind: 'mond' as const, part: f.part } : t >= f.from && !f.late ? { kind: 'sonne' as const, part: f.part } : null;
  // Neue Fenster gehen erst an, wenn das Wiege-Blatt zu ist und man hinsieht.
  const fresh = neu && !offen ? neu.from : -1;
  useEffect(() => { if (!neu || offen) return; const x = setTimeout(() => { flash.value = null; }, 2600); return () => clearTimeout(x); }, [neu, offen]);
  const u = updateInfo.value, step = nextStep(s, t), nacht = step.id === 'nacht';
  const L = licht.value, bl = bildlicht.value, st = bl?.st, hell = bl ? bl.hell : himmel.elev > 1.5;
  return <>
    <div class={`buehne${st ? ' mit-foto' : ''}`} style={{ '--himmel': hell ? '#12242f' : '#f1f5f6' }}>
      {st ? <Foto an={neu && offen ? neu.from : L.an} ab={neu ? neu.from : undefined} st={st} mond={f.on ? { t: f.part, hell: 0.4 + 0.6 * st.dunkel } : null} wach={wach(t.getHours() + t.getMinutes() / 60, st.dunkel)} tag={t} pause={offen} sieg={sieg.value} label={`${L.an} von ${L.n} Fenstern sind an, jedes ist ${Math.round(L.per * 1000)} Gramm.`} />
        : <Szene h={h} sky={himmel} hour={t.getHours()} body={body} fresh={fresh} label={tr ? { now: kg(tr.kg), goal: kg(s.profile.goalKg, s.profile.goalKg % 1 ? 1 : 0) } : { now: '', goal: kg(s.profile.goalKg, 0) }} />}
      <div class="uhr"><div class="datum">{WD_LONG[weekday(dayKey(t, 0))]}, {fmtDate(dayKey(t, 0))}</div><Uhr /></div>
      {s.modules.waage && <button type="button" class="haus-knopf" aria-label={st ? 'Das Bild erklären' : 'Gewicht ansehen'} onClick={() => { if (st) open('bild'); else tab.value = 'gewicht'; }} />}
    </div>
    <Jetzt step={step} />
    {/* Nachts bleibt der Rest weg: Es gibt dann nichts zu tun und nichts zu lesen. Nachrichten stehen direkt unter dem Schritt, damit man sie ohne Scrollen sieht. */}
    {!nacht && <><Post /><KursKarte />
    {f.on && <Streifen start={f.start} ziel={f.goalMin / 60} h={f.min / 60} pause={offen} go={() => open('fasten')} />}
    {u.kind === 'apk' && <section class="platte"><header><h2>Neue App-Datei</h2><span class="seite">{u.version}</span></header><p class="text">{u.notes}</p><div class="reihe" style="margin-top:14px"><Btn art="licht" onClick={() => { window.open(u.url, '_system'); void doUpdate(true); }}>Laden</Btn></div></section>}
    {s.focus && <section class="platte schritt" aria-label="Schritt der Woche"><button type="button" class={`kasten${s.focus.done ? ' an' : ''}`} aria-label={s.focus.done ? 'Wieder öffnen' : 'Geschafft'} onClick={toggleFocus}>{s.focus.done && <Icon n="haken" s={18} />}</button><button type="button" class={`zt${s.focus.done ? ' erledigt' : ''}`} onClick={() => open('woche')}><span>{s.focus.text}</span><small>Schritt der Woche</small></button></section>}
    <Band />
    <Fenster />
    <MusterKarte /></>}
  </>;
}
export { MIN, fastEnd };
