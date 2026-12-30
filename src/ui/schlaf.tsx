import { useState } from 'preact/hooks';
import { nights, sleepStats } from '../core/sleep';
import { wakeHits } from '../core/plan';
import { clock, fmtDur, fmtHm, hm } from '../core/time';
import { doHealth, markUp, marks, open, say, state, today } from '../app/store';
import { native } from '../native/env';
import { Btn, Chips, Platte, Row } from './kit';
import { SleepChart } from './charts';
import { wecker } from './heute';

const s18 = (m: number) => fmtHm(m + 1080);

export function Schlaf() {
  const s = state.value, day = today.value, [n, setN] = useState(14), list = nights(s.sleep, day, n), last = nights(s.sleep, day, 1)[0], w = s.plan.wake, m = marks.value;
  const st = sleepStats(list), hits = wakeHits(s.plan, s.marks, day), a = hm(w.from ?? w.now), z = hm(w.goal), c = hm(w.now);
  const rungs = Math.max(1, Math.ceil((a - z) / w.step) + 1), at = Math.max(0, Math.round((a - c) / w.step)), top = c <= z;
  return <>
    <div class="kopf">{last
      ? <><h1 class="riesig">{fmtDur(last.min).replace(' Min', '')}<small>geschlafen</small></h1><p class="unterzeile">Von {s18(last.bed)} bis {s18(last.wake)}.</p></>
      : <><h1>Schlaf</h1><p class="unterzeile">Für letzte Nacht gibt es noch keine Daten.</p></>}</div>
    <Platte title="Aufstehen" side={top ? 'Ziel erreicht' : `Ziel ${w.goal}`}>
      <p>{top ? <>Halten: <b>{w.now}</b>, auch am Wochenende.</> : <>Jetzt gilt <b>{w.now}</b>. {hits ? `${hits} von ${w.need} geschafft, dann` : `Nach ${w.need} Mal ist`} {fmtHm(Math.max(z, c - w.step))}{hits ? '.' : ' dran.'}</>}</p>
      {rungs > 1 && <><div class="leiter" role="img" aria-label={`Stufe ${at + 1} von ${rungs}`}>{Array.from({ length: rungs }, (_, i) => <i key={i} class={i < at || top ? 'fertig' : ''}>{i === at && !top && <u style={{ width: `${(hits / w.need) * 100}%` }} />}</i>)}</div>
        <div class="leiter-text"><span>{w.from ?? w.now}</span><span>{w.goal}</span></div></>}
      <div class="reihe" style="margin-top:16px">
        {m.up ? <Btn onClick={() => open('schlaf', 'auf')}>Auf seit {clock(m.up)}</Btn> : <Btn art="licht" onClick={() => markUp()}>Ich bin auf</Btn>}
        <Btn icon="wecker" onClick={() => void wecker()}>Wecker stellen</Btn>
      </div>
    </Platte>
    <Platte title="Nächte">
      <div style="margin-bottom:8px"><Chips label="Zeitraum" list={[[14, '14 Nächte'], [28, '28 Nächte'], [84, '12 Wochen']]} value={n} set={setN} /></div>
      {st ? <SleepChart list={list} wake={w.now} goal={w.goal} /> : <p class="leer">Noch keine Nächte. Garmin liefert sie über Health Connect, oder du trägst sie von Hand ein.</p>}
      {st && <div class="werte"><span><b class="zahl">{fmtDur(st.avg)}</b> im Schnitt</span><span><b class="zahl">{s18(st.bed)}</b> eingeschlafen</span><span><b class="zahl">{s18(st.wake)}</b> aufgewacht</span></div>}
      {st && st.n > 4 && <p class="leer" style="margin-top:8px">Aufwachzeit schwankt um {fmtDur(st.spread)} nach beiden Seiten.</p>}
    </Platte>
    <Platte>
      <Row icon="suche" title="Muster" sub="Was mit deinem Schlaf zusammenhängt" onClick={() => open('muster')} />
      <Row icon="stift" title="Nacht von Hand eintragen" onClick={() => open('schlaf', 'nacht')} />
      <Row icon="kabel" title={s.health.on ? 'Jetzt aus Health Connect holen' : 'Uhr verbinden'} sub={s.health.on ? undefined : 'Garmin schickt Schlaf und Schritte von selbst'} onClick={() => { if (!s.health.on || !native) open('health'); else void doHealth(true).then(say); }} />
      <Row icon="regler" title="Zeiten ändern" value={`${w.now}, aus um ${s.plan.screensOff}`} onClick={() => open('plan')} />
    </Platte>
  </>;
}
