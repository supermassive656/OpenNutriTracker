// Der Kurs in der Oberfläche: eine Zeile auf "Heute", eine Karte beim Wechsel, ein Blatt mit allem dahinter.
import { useState } from 'preact/hooks';
import type { Art, KursId } from '../core/state';
import { clock, daysBetween, fmtDate, fmtHm, hm } from '../core/time';
import { nights } from '../core/sleep';
import { AUSGANG, KURSBELEGE, KURSE, RANG, ansage, ausblick, dabei, eigen, grund, karte, lage, stand, wertText, zaehlt } from '../core/kurs';
import { SCHRITTE, angebot, bilanz } from '../core/schritt';
import { freierTagHeute, kursGesehen, kursVonSelbst, kursWaehlen, letters, muster, open, schritt, set, state, today } from '../app/store';
import { Btn, Chips, Icon, Row, RowSwitch, Sheet } from './kit';
import { JahreChart, SleepChart } from './charts';
import { rueckSatz, rueckblick } from '../core/rueckblick';

/** Beim Wechsel eine Karte: was die App sieht und was sie jetzt will. Sonst reicht eine Zeile. Nie zwei Dinge zum Lesen auf einmal: Solange eine Nachricht wartet, bleibt es bei der Zeile. */
export function KursKarte() {
  const s = state.value, k = s.kurs; if (!k) return null; if (!k.neu || letters.value.length) return <KursZeile />;
  const x = karte(s, today.value);
  return <section class="platte" aria-label="Neuer Kurs">
    <header><h2>{x.kopf}</h2></header>
    <p class="text">{x.text}</p>
    <div class="reihe" style="margin-top:14px"><Btn art="licht" onClick={kursGesehen}>Alles klar</Btn><Btn onClick={() => open('kurs')}>Mehr dazu</Btn></div>
  </section>;
}
function KursZeile() {
  const s = state.value, k = s.kurs!, t = stand(s, today.value);
  return <button type="button" class="platte kurszeile" onClick={() => open('kurs')}><Icon n="kompass" s={22} /><span><b>{KURSE[k.id].name}</b>{t && <small>{t}</small>}</span><Icon n="weiter" s={18} /></button>;
}

const tage = (n: number) => (n === 0 ? 'seit heute' : n === 1 ? 'seit gestern' : `seit ${n} Tagen`);

export function KursBlatt() {
  const s = state.value, day = today.value, k = s.kurs, [wahl, setWahl] = useState(false), [quellen, setQuellen] = useState(false); if (!k) return null;
  const K = KURSE[k.id], l = lage(s, day), p = s.plan, sp = s.spur[day]?.s ?? {}, b = bilanz(s, day), d = dabei(s, day), frei = !!s.marks[day]?.frei, auf = s.marks[day]?.up;
  const beleg = eigen(k, muster.value.list), jahre = KURSE[k.id].mess === 'bett' || KURSE[k.id].mess === 'dauer' ? rueckblick(s, day) : null;
  if (quellen) return <Sheet title="Was ist belegt?" voll>
    <ol class="stadien">{KURSBELEGE.map((x) => <li key={x.titel}><h3>{x.titel}</h3><p>{x.text}</p><p class="quelle"><span>Gemessen</span>{x.links.map(([t, u]) => <button type="button" class="link" key={u} onClick={() => window.open(u, '_system')}>{t}</button>)}</p></li>)}</ol>
    <Btn onClick={() => setQuellen(false)}>Zurück</Btn>
  </Sheet>;
  const getan = (a: Art) => (sp[a]?.n ?? -1) >= 0 || (a === 'licht' && !!s.marks[day]?.out), bisWann = (a: Art) => (a === 'auf' ? `Ziel ${p.wake.now}` : a === 'schirm' ? `bis ${p.screensOff}` : a === 'kueche' ? `bis ${p.eatTo}` : undefined);
  // Auch später noch abhaken: Gemacht ist gemacht, egal wann man es einträgt.
  const knopf = (a: Art) => (getan(a) || a === 'auf' || a === 'schirm' ? undefined : a === 'foto' ? <Btn klein onClick={() => open('essen', { step: 'essen', foto: true })}>Foto</Btn> : <Btn klein onClick={() => schritt(a, 'ja', angebot(s, day, a, true)?.g ?? 0)}>Gemacht</Btn>);
  const wert = (a: Art) => (a === 'auf' && auf ? `heute ${clock(auf)}` : getan(a) ? 'heute gemacht' : knopf(a) ? undefined : 'heute offen');
  const leiter = [k.id === 'rhythmus' && p.wake.now !== p.wake.goal && `Aufstehen: ${p.wake.need} Morgen bis ${p.wake.now}, dann ${fmtHm(Math.max(hm(p.wake.goal), hm(p.wake.now) - p.wake.step))}. Ziel ${p.wake.goal}.`, (k.id === 'rhythmus' || k.id === 'schlaf') && p.schirm && `Bildschirm aus: erst bis ${p.screensOff}, dann in Viertelstunden bis ${p.schirm.ziel}.`].filter((x): x is string => !!x);
  return <Sheet title={K.name} voll>
    <p class="leer">{tage(daysBetween(k.seit, day))}{k.selbst ? ', selbst gewählt' : ''}</p>
    <p class="text">{grund(k.id, l)} {ansage(s)}</p>
    {beleg && <p class="text">{beleg}</p>}
    <h3>Was zählt</h3>
    <div class="liste">{zaehlt(s).map((x) => <Row key={x.art} title={x.name} sub={bisWann(x.art)} value={wert(x.art)} right={knopf(x.art)} />)}</div>
    {leiter.map((x) => <p class="leer" key={x}>{x}</p>)}
    {(K.mess === 'bett' || K.mess === 'dauer') && l.naechte.length > 0 && <><h3>Die letzten 14 Nächte</h3><SleepChart list={nights(s.sleep, day, 14)} {...(k.id === 'schlaf' ? {} : { wake: p.wake.now, goal: p.wake.goal })} /></>}
    {jahre && <><h3>Wie es damals weiterging</h3>{rueckSatz(jahre) && <p class="text">{rueckSatz(jahre)}</p>}<JahreChart r={jahre} today={day} /></>}
    {K.ruht && <><h3>Was ruht</h3><p>{K.ruht}.</p></>}
    {K.mess && <><h3>Wie es weitergeht</h3><p>{ausblick(s, day)}{d.tage > 0 && ` Bisher gemacht: ${d.mit} von ${d.tage} Tagen.`}</p></>}
    <h3>Was bei dir klappt</h3>
    {b.some((x) => x.an >= 3) ? <div class="liste">{b.filter((x) => x.an >= 3).map((x) => <Row key={x.art} title={SCHRITTE[x.art].name} sub={x.ruht ? 'macht ein paar Tage Pause' : x.um ? `meist um ${x.um}` : undefined} value={`${x.ja} von ${x.an}`} />)}</div> : <p class="leer">Nach ein paar Tagen steht hier, welche Schritte klappen und wann.</p>}
    {k.log.length > 0 && <><h3>Bisher</h3><div class="liste">{[...k.log].reverse().slice(0, 8).map((x) => <Row key={`${x.id}${x.hebel}${x.von}${x.bis}`} title={KURSE[x.id].name} sub={`${fmtDate(x.von)} bis ${fmtDate(x.bis)}${KURSE[x.id].hebel.length > 1 ? `, ${KURSE[x.id].hebel.find((h) => h.id === x.hebel)?.name}` : ''}: ${AUSGANG[x.warum]}`} value={KURSE[x.id].mess && x.vorher != null ? `${wertText(KURSE[x.id].mess, x.vorher)}, dann ${wertText(KURSE[x.id].mess, x.nachher)}` : undefined} />)}</div></>}
    <h3>Eingreifen</h3>
    <div class="liste"><RowSwitch title="Heute zählt nicht" sub="Der Tag und die Nacht danach fallen aus der Wertung" on={frei} set={freierTagHeute} />
      <RowSwitch title="Nutzung mitschreiben" sub="Wann die App offen ist und welche Seiten. Bleibt auf dem Handy und in deinem Repo." on={s.nutzung} set={(nutzung) => set((q) => ({ ...q, nutzung }))} /></div>
    {wahl ? <Chips label="Kurs wählen" list={RANG.map((id) => [id, KURSE[id].name] as const)} value={k.id} set={(id: KursId) => { kursWaehlen(id); setWahl(false); }} />
      : <div class="reihe"><Btn onClick={() => setWahl(true)}>Anderen Kurs wählen</Btn>{k.selbst && <Btn onClick={kursVonSelbst}>App entscheiden lassen</Btn>}</div>}
    <p class="leer"><button type="button" class="link" onClick={() => setQuellen(true)}>Was ist belegt?</button></p>
  </Sheet>;
}
