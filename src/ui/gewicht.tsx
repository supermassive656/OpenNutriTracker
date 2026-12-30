import { useState } from 'preact/hooks';
import { WINDOWS, outlook } from '../core/trend';
import { estimateBurn, targetFor } from '../core/burn';
import { clock, dayKey, fmtDay, fmtMonth, int, kg } from '../core/time';
import { album, haus, licht, line, open, points, removeWeight, state, today, trend } from '../app/store';
import { Btn, Chips, Icon, Platte } from './kit';
import { WeightChart } from './charts';

const SRC = { waage: 'Waage', hand: 'von Hand', health: 'Health Connect', import: 'übernommen' } as const;

export function Gewicht() {
  const s = state.value, pts = points.value, tr = trend.value, h = haus.value, day = today.value, p = s.profile;
  const [days, setDays] = useState(30), [all, setAll] = useState(false);
  const last = pts[pts.length - 1], o = outlook(pts, day, p.goalKg), b = estimateBurn(s, day), ziel = targetFor(b.kcal, s.plan.pace, p.male);
  const L = licht.value, foto = !!album.value, next = p.startKg - (L.an + 1) * L.per, done = Math.floor(h.lit / WINDOWS);
  const steps = [{ kg: p.startKg * 0.95, t: '5 Prozent weniger' }, { kg: p.startKg * 0.9, t: '10 Prozent weniger' }, { kg: p.goalKg, t: 'Ziel' }].filter((e, i, a) => i === a.length - 1 || e.kg > p.goalKg + 0.5);
  const list = [...s.weights].reverse();
  const knobs = <div class="reihe"><Btn art="licht" icon="waage" onClick={() => open('wiegen')}>Wiegen</Btn><Btn onClick={() => open('hand')}>Von Hand</Btn></div>;

  if (!last || !tr) return <><div class="kopf"><h1>Gewicht</h1><p class="unterzeile">Noch keine Messung.</p></div><Platte>{knobs}</Platte></>;
  return <>
    <div class="kopf">
      <h1 class="riesig">{kg(tr.kg)}<small>kg im Trend</small></h1>
      <p class="unterzeile">{last.day === day ? 'Heute' : fmtDay(last.day)} gewogen: {kg(last.kg)} kg{o ? `. ${o.sure ? `${o.perWeek < 0 ? 'Minus' : 'Plus'} ${kg(Math.abs(o.perWeek), 2)} kg pro Woche.` : 'Das Tempo ist noch unklar.'}` : '.'}</p>
    </div>
    <Platte>
      {knobs}
      <div style="margin:18px 0 8px"><Chips label="Zeitraum" list={[[30, '30 Tage'], [90, '90 Tage'], [0, 'Alles']]} value={days} set={setDays} /></div>
      <WeightChart pts={pts} line={line.value} today={day} days={days} goal={p.goalKg} />
    </Platte>
    <Platte title="Das Haus" side={foto ? `${int(L.an)} von ${int(L.n)} Fenstern` : `${done} von ${h.floors} Etagen`}>
      <p>{p.restart ? `Die nächste Messung wird der Start: alles dunkel. Von dort geht ${foto ? `alle ${int(L.per * 1000)} Gramm` : 'jedes Achtelkilo'} ein Fenster an.` : L.an >= L.n ? 'Alle Fenster sind an.' : <>Noch <b>{int(Math.max(10, Math.ceil((tr.kg - next) * 100) * 10))} Gramm</b> im Trend bis zum nächsten Fenster.</>}</p>
      {steps.map((e) => <div class="zeile" key={e.t}><span class="zt"><b>{kg(e.kg)} kg</b><small>{e.t}</small></span><span class="zw">{tr.kg <= e.kg ? 'geschafft' : `noch ${kg(tr.kg - e.kg)}`}</span>{tr.kg <= e.kg && <Icon n="haken" s={20} />}</div>)}
      {o?.when && <p class="leer" style="margin-top:8px">Bleibt das Tempo so, ist das Ziel etwa im {fmtMonth(o.when)} erreicht.</p>}
    </Platte>
    {(s.modules.essen === 'kcal' || p.restart === undefined || s.plan.burnPrior) && <Platte title="Dein Verbrauch" side={b.share > 0 ? `± ${int(b.sd)}` : 'Startwert'}>
      <p class="zahl" style="font-size:34px;font-weight:650;line-height:1.1">{int(b.kcal)} <small>kcal am Tag</small></p>
      {b.share > 0
        ? <><div class="balken"><i style={{ width: `${Math.round(b.share * 100)}%` }} /></div><p class="leer">Zu {Math.round(b.share * 100)} Prozent aus deinen eigenen Zahlen: {b.days} Tage Essen, {b.weighed} Messungen. Der Rest ist noch der Startwert {int(b.prior)}.</p></>
        : <p class="leer">{s.modules.essen === 'kcal' ? <>Selbst rechnen kann die App ab {b.need.days ? `${b.need.days} weiteren vollständigen Tagen Essen` : 'jetzt'}{b.need.weighed ? ` und ${b.need.weighed} weiteren Messungen` : b.need.span ? ` und ${b.need.span} Tagen Abstand dazwischen` : ''}.</> : 'Mit Kalorien im Tagebuch rechnet die App deinen echten Verbrauch aus. Einschalten unter Mehr, Bereiche.'}</p>}
      <p>Für {kg(s.plan.pace, 1)} kg pro Woche wären das <b>{int(s.plan.kcal ?? ziel.kcal)} kcal</b> am Tag{ziel.capped && s.plan.kcal == null ? ', tiefer geht die App nicht' : ''}.</p>
    </Platte>}
    <Platte title="Messungen" side={`${list.length}`}>
      {(all ? list : list.slice(0, 6)).map((w) => <div class="zeile" key={w.t}><span class="zt"><b>{fmtDay(dayKey(w.t))}</b><small>{w.src === 'import' ? SRC.import : `${clock(w.t)}, ${SRC[w.src]}`}{w.fat ? `, Fett ${kg(w.fat)} %` : ''}</small></span><span class="zw">{kg(w.kg)} kg</span><Btn art="leise" icon="muell" label="Messung löschen" onClick={() => removeWeight(w.t)} /></div>)}
      {list.length > 6 && <Btn art="leise" onClick={() => setAll(!all)}>{all ? 'Weniger zeigen' : 'Alle zeigen'}</Btn>}
    </Platte>
  </>;
}
