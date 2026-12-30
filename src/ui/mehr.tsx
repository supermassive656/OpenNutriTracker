import { useState } from 'preact/hooks';
import type { NoteKind } from '../core/state';
import { clock, dayKey, fmtDate, weekday } from '../core/time';
import { applyUpdate } from '../native/updates';
import { VERSION } from '../native/updates';
import { addNote, open, removeNote, state, toggleNote, today, updateInfo } from '../app/store';
import { Btn, Chips, Icon, Platte, Row } from './kit';
import type { IconName } from './kit';

export const KINDS: [NoteKind, string][] = [['notiz', 'Notiz'], ['aufgabe', 'Aufgabe'], ['gut', 'Gut'], ['wunsch', 'Wunsch']];
const KIND_ICON: Record<NoteKind, IconName> = { notiz: 'zettel', aufgabe: 'haken', gut: 'plus', wunsch: 'brief' };

function Merkzettel() {
  const [filter, set] = useState<'offen' | NoteKind>('offen'), all = state.value.notes;
  const list = all.filter((n) => (filter === 'offen' ? !n.done && n.kind !== 'gut' && n.kind !== 'wunsch' : n.kind === filter));
  return <Platte title="Merkzettel">
    <Chips label="Welche" list={[['offen', 'Offen'], ['gut', 'Gut'], ['wunsch', 'Wünsche'], ['notiz', 'Notizen']]} value={filter} set={set} />
    <div class="liste" style="margin-top:8px">{list.slice(0, 40).map((n) => <div class="zeile" key={n.id}>
      {n.kind === 'aufgabe' ? <button type="button" class={`kasten${n.done ? ' an' : ''}`} aria-label={n.done ? 'Wieder öffnen' : 'Erledigt'} onClick={() => toggleNote(n.id)}>{n.done && <Icon n="haken" s={18} />}</button> : <Icon n={KIND_ICON[n.kind]} s={20} />}
      <span class={`zt text${n.done ? ' erledigt' : ''}`}><span>{n.text}</span><small>{dayKey(n.t) === today.value ? clock(n.t) : fmtDate(dayKey(n.t))}</small></span>
      <Btn art="leise" icon="muell" label="Löschen" onClick={() => removeNote(n.id)} />
    </div>)}</div>
    {!list.length && <p class="leer">{filter === 'wunsch' ? 'Was soll die App noch können? Schreib es hier rein, Claude liest es beim nächsten Mal.' : filter === 'gut' ? 'Kleine Belege, dass etwas geklappt hat.' : 'Nichts offen.'}</p>}
    <div class="reihe" style="margin-top:12px"><Btn art="licht" icon="plus" onClick={() => open('notiz', filter === 'offen' ? 'aufgabe' : filter)}>Aufschreiben</Btn></div>
  </Platte>;
}

function Training() {
  const s = state.value, day = today.value, wd = weekday(day), done = new Set(s.training.filter((x) => dayKey(x.t) === day).map((x) => x.id));
  return <Platte title="Training">
    {s.exercises.map((e) => { const last = [...s.training].reverse().find((x) => x.id === e.id); return <Row key={e.id} icon="hantel" title={e.name} sub={done.has(e.id) ? 'Heute gemacht' : e.days.includes(wd) ? `Heute um ${e.at}, ${e.min} Minuten` : last ? `Zuletzt ${fmtDate(dayKey(last.t))}` : `${e.min} Minuten`} onClick={() => open('training', e.id)} />; })}
    {!s.exercises.length && <p class="leer">Noch keine Übung angelegt.</p>}
    <Row icon="regler" title="Übungen und Tage" onClick={() => open('uebungen')} />
  </Platte>;
}

export function Mehr() {
  const s = state.value, u = updateInfo.value, on = Object.values(s.reminders).filter(Boolean).length;
  return <>
    <div class="kopf"><h1>Mehr</h1></div>
    {u.kind === 'bereit' && <Platte title="Neue Version" side={u.version}><p class="text">{u.notes}</p><div class="reihe" style="margin-top:12px"><Btn art="licht" onClick={() => void applyUpdate()}>Jetzt neu starten</Btn></div></Platte>}
    <Merkzettel />
    <Platte><Row icon="suche" title="Muster" sub="Was in deinen Daten zusammenhängt" onClick={() => open('muster')} /><Row icon="haus" title="Wochenblick" sub={s.focus && !s.focus.done ? s.focus.text : 'Sieben Tage und der eine Schritt'} onClick={() => open('woche')} /></Platte>
    {s.modules.training && <Training />}
    <Platte title="Verbunden">
      <Row icon="waage" title="Waage" value={s.scale.mac ? 'bereit' : s.scale.cak ? 'Schlüssel da' : 'einrichten'} onClick={() => open('waage')} />
      <Row icon="kabel" title="Uhr und FDDB" sub="über Health Connect" value={s.health.on ? 'an' : 'aus'} onClick={() => open('health')} />
      <Row icon="brief" title="Claude" sub="liest deinen Stand, schickt Änderungen" value={s.sync.token ? (s.sync.error ? 'Problem' : 'an') : 'aus'} onClick={() => open('claude')} />
    </Platte>
    <Platte title="Einstellen">
      <Row icon="uhr" title="Tageszeiten" onClick={() => open('plan')} />
      <Row icon="glocke" title="Erinnerungen" value={`${on} an`} onClick={() => open('erinnern')} />
      <Row icon="mehr" title="Bereiche und Aussehen" onClick={() => open('module')} />
      <Row icon="mensch" title="Größe, Start und Ziel" onClick={() => open('wer')} />
      <Row icon="datei" title="Sichern und laden" onClick={() => open('laden')} />
      <Row icon="info" title="Über die App" value={VERSION} onClick={() => open('ueber')} />
    </Platte>
  </>;
}
export { addNote };
