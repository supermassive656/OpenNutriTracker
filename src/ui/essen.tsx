import { useEffect, useState } from 'preact/hooks';
import { estimateBurn, intakeByDay, targetFor } from '../core/burn';
import { GOALS, endOf, fastDays, fastHours } from '../core/fast';
import type { Meal } from '../core/state';
import { WD_LONG, addDays, atDay, clock, dayKey, fmtDay, fmtDur, int, weekday } from '../core/time';
import { closeDay, open, reopenDay, setGoal, state, today } from '../app/store';
import { photoSrc } from '../native/storage';
import { Btn, Chips, Icon, Platte, Row } from './kit';
import { FastBars } from './charts';

export function Foto({ name, gross }: { name: string; gross?: boolean }) {
  const [src, set] = useState<string | null>(null);
  useEffect(() => { let on = true; void photoSrc(name).then((x) => { if (on) set(x); }); return () => { on = false; }; }, [name]);
  return src ? <img src={src} alt="" class={gross ? 'gross' : ''} /> : null;
}
const kindWord = { mahlzeit: 'Mahlzeit', snack: 'Snack', suess: 'Süßes' } as const;

export function MealRow({ m, kcal }: { m: Meal; kcal: boolean }) {
  const sub = [clock(m.t), m.prot ? `${m.prot} g Eiweiß` : !kcal ? kindWord[m.kind] : ''].filter(Boolean).join(', ');
  return <button type="button" class="zeile" onClick={() => open('essen', { edit: m })}>{m.photo && <Foto name={m.photo} />}<span class="zt"><b>{m.name}</b><small>{sub}</small></span>{kcal && <span class="zw">{m.kcal != null ? int(m.kcal) : '?'}</span>}<Icon n="weiter" s={18} /></button>;
}

export function Essen() {
  const s = state.value, [back, setBack] = useState(0), day = addDays(today.value, -back), kcal = s.modules.essen === 'kcal';
  const meals = s.meals.filter((m) => dayKey(m.t) === day), sum = intakeByDay(meals).get(day) ?? 0, prot = meals.reduce((a, m) => a + (m.prot ?? 0), 0);
  const ziel = s.plan.kcal ?? targetFor(estimateBurn(s, today.value).kcal, s.plan.pace, s.profile.male).kcal;
  const closed = !!s.marks[day]?.closed, sweet = s.plan.sweetDays, wd = weekday(day), nextSweet = [1, 2, 3, 4, 5, 6, 7].map((i) => (wd + i) % 7).find((d) => sweet.includes(d));
  const fd = fastDays(s.fasts, today.value, 14), ran = fd.filter((x) => x.h > 0);
  return <>
    <div class="kopf">
      <div class="tagwahl"><Btn art="leise" icon="zurueck" label="Tag zurück" onClick={() => setBack(back + 1)} /><span>{back === 0 ? 'Heute' : back === 1 ? 'Gestern' : fmtDay(day)}</span><Btn art="leise" icon="weiter" label="Tag vor" disabled={back === 0} onClick={() => setBack(back - 1)} /></div>
      {kcal ? <><h1 class="riesig">{int(sum)}<small>von {int(ziel)} kcal</small></h1><div class="balken"><i class="licht" style={{ width: `${Math.min(100, (sum / ziel) * 100)}%` }} /></div><p class="unterzeile">{prot} g Eiweiß{sum > ziel ? `, ${int(sum - ziel)} kcal über dem Ziel` : meals.length ? `, noch ${int(ziel - sum)} kcal frei` : ''}</p></>
        : <><h1 class="riesig">{s.plan.eatFrom}<small>bis {s.plan.eatTo}</small></h1><p class="unterzeile">Danach ist die Küche zu.</p></>}
    </div>
    <Platte>
      {meals.length ? meals.map((m) => <MealRow key={m.id} m={m} kcal={kcal} />) : <p class="leer">Noch nichts eingetragen.</p>}
      <div class="reihe" style="margin-top:14px"><Btn art="licht" icon="plus" onClick={() => open('essen', { day })}>Eintragen</Btn>
        {kcal && meals.length > 0 && (closed ? <Btn icon="haken" onClick={() => reopenDay(day)}>Vollständig</Btn> : <Btn onClick={() => closeDay(day)}>Das war alles</Btn>)}</div>
      {sweet.length > 0 && <p class="leer" style="margin-top:14px">{sweet.includes(wd) ? 'Süß-Tag: Eine kleine Packung ist drin.' : nextSweet != null ? `Nächster Süß-Tag: ${WD_LONG[nextSweet]}.` : ''}</p>}
    </Platte>
    <Platte title="Fasten" side={ran.length ? `Ø ${fmtDur((ran.reduce((a, x) => a + x.h, 0) / ran.length) * 60)}` : undefined}>
      <div style="margin-bottom:10px"><Chips label="Übliches Ziel in Stunden" list={GOALS.map((g) => [g as number, `${g} h`, clock(endOf(atDay(today.value, s.plan.eatTo), g))] as const)} value={s.plan.fastGoal} set={setGoal} /><p class="leer" style="margin-top:8px">Darunter steht, wann du fertig bist, wenn du um {s.plan.eatTo} aufhörst.</p></div>
      {ran.length ? <FastBars list={fd} goal={s.plan.fastGoal} fasts={s.fasts} edit={(f) => open('fasten', f)} /> : <p class="leer">Hier erscheinen die letzten 14 Tage, sobald ein Fasten zu Ende ist.</p>}
      {s.fasts.some((f) => f.end && fastHours(f) >= s.plan.fastGoal) && <p class="leer" style="margin-top:8px">Längstes: {fmtDur(Math.max(...s.fasts.filter((f) => f.end).map((f) => fastHours(f))) * 60)}.</p>}
    </Platte>
    <Platte>
      <Row icon="datei" title="Aus FDDB übernehmen" sub="Dein Tagebuch als Datei einlesen" onClick={() => open('fddb')} />
      <Row icon="regler" title="Zeiten und Süß-Tage" value={`${s.plan.eatFrom} bis ${s.plan.eatTo}`} onClick={() => open('plan')} />
    </Platte>
  </>;
}
