// "Das Bild": erklärt, warum es gerade so aussieht, und lässt vorausschauen: andere Uhrzeit, andere
// Jahreszeit, anderes Wetter, Ziel erreicht.
import { useMemo, useRef, useState } from 'preact/hooks';
import { fastState } from '../core/fast';
import { anzeige, stimmung } from '../core/stimmung';
import type { Wetter } from '../core/stimmung';
import { wach, wetter } from '../core/wetter';
import { MIN, dayKey, fmtDate, int } from '../core/time';
import { album, licht, now, state } from '../app/store';
import { Btn, Chips, Sheet } from './kit';
import { Foto } from './foto';

const PROBE: Record<string, Partial<Wetter>> = {
  klar: { wolken: 0.08, nebel: 0, regen: 0, schnee: 0, dunst: 0.1 }, nebel: { nebel: 0.75, wolken: 0.3, regen: 0, schnee: 0, dunst: 0.3 },
  regen: { regen: 0.85, wolken: 0.9, nebel: 0, schnee: 0, wind: 0.5 }, schnee: { schnee: 0.9, wolken: 0.7, regen: 0, nebel: 0 },
};
/** Ein Tag aus der Mitte jeder Jahreszeit */
const MITTE: Record<string, [number, number]> = { winter: [0, 14], fruehling: [3, 24], sommer: [6, 18], herbst: [9, 24] };
const uhr = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function BildBlatt() {
  const s = state.value, t = now.value, L = licht.value, al = album.value, f = fastState(s, t), jetzt = t.getHours() * 60 + t.getMinutes();
  const [zeit, setZeit] = useState<number | null>(null), [jahr, setJahr] = useState('heute'), [plus, setPlus] = useState(0), [art, setArt] = useState('echt'), [ziel, setZiel] = useState(false), vor = useRef<number | null>(null);
  const m = MITTE[jahr], fern = !!m || plus > 0, d = new Date(t); if (m) d.setMonth(m[0], m[1]); d.setDate(d.getDate() + plus); if (zeit != null) d.setHours(0, zeit, 0, 0);
  const winter = m ? jahr === 'winter' : d.getMonth() === 11 || d.getMonth() < 2, w = wetter(s, zeit != null || fern ? d : t), wx: Wetter = art === 'echt' ? w : { ...w, ...PROBE[art] };
  // Der Balken zeigt den ganzen Tag in den Farben seines Himmels
  const balken = useMemo(() => al ? Array.from({ length: 49 }, (_, i) => { const x = new Date(d); x.setHours(0, i * 30, 0, 0); const q = stimmung(al.paket, x, wx); return anzeige(q.mitte.map((c, k) => c * 0.65 + q.unten[k]! * 0.35)); }).join(',') : '', [al, dayKey(d), art, jahr]);
  if (!al) return null;
  const st = stimmung(al.paket, d, wx), g = Math.round(L.per * 1000), anders = zeit != null || art !== 'echt' || fern;
  const gruende = [
    { id: 'fenster', wort: `${int(L.an)} von ${int(L.n)} Fenstern`, text: `Jedes ist ${int(g)} Gramm im Trend. Es geht Haus für Haus, von unten nach oben. Die übrigen Lichter sind Nachbarn, die gehen nach der Uhr.` },
    { id: 'mond', wort: f.on ? 'Der Mond' : 'Kein Mond', text: f.on ? 'Er wächst und steigt mit dem Fasten. Voll heißt: Ziel erreicht.' : 'Er geht auf, sobald du fastest.' },
    ...(fern ? wetter(s, t) : w).gruende,
    ...(st.feuer > 0 ? [{ id: 'feuer', wort: 'Feuerwerk', text: 'Nur in der Silvesternacht. Kurz nach zwölf ist am meisten los.' }] : []),
    { id: 'bilder', wort: 'Die Bilder', text: 'Sie wechseln mit dem Stand der Sonne und der Jahreszeit. Gibt es für einen Moment mehrere, kommt jeden Tag ein anderes.' },
  ];
  return <Sheet title="Das Bild" voll>
    <div class="bildprobe" style={{ '--himmel': st.hell ? '#12242f' : '#f1f5f6' }}><Foto an={ziel ? L.n : L.an} ab={L.an} st={st} mond={f.on || ziel ? { t: ziel ? 1 : f.part, hell: 0.4 + 0.6 * st.dunkel } : null} wach={wach(d.getHours() + d.getMinutes() / 60, st.dunkel)} tag={d} label={ziel ? 'So sieht es am Ziel aus.' : 'Das Haus zur gewählten Uhrzeit.'} />
      <span class="zahl">{uhr(zeit ?? jetzt)}{fern && <small>{fmtDate(dayKey(d, 0))}</small>}</span></div>
    <input class="regler tagbalken" style={{ '--tag': balken }} type="range" min={0} max={1439} step={3} value={zeit ?? jetzt} aria-label="Uhrzeit" aria-valuetext={uhr(zeit ?? jetzt)} onInput={(e) => setZeit(Number((e.target as HTMLInputElement).value))}
      onPointerDown={() => { vor.current = zeit; }} onPointerCancel={() => setZeit(vor.current)} />{/* Wer hier nur scrollen wollte, verstellt nichts */}
    <Chips label="Jahreszeit" list={[['heute', 'Heute'], ...al.paket.saisons.filter((x) => MITTE[x.id]).map((x) => [x.id, { winter: 'Winter', fruehling: 'Frühling', sommer: 'Sommer', herbst: 'Herbst' }[x.id] ?? x.id] as [string, string])]} value={jahr} set={(x) => { setJahr(x); setPlus(0); if (art === 'schnee' && x !== 'winter' && x !== 'heute') setArt('echt'); }} />
    <Chips label="Wetter" list={[['echt', 'Echt'], ['klar', 'Klar'], ['nebel', 'Nebel'], ['regen', 'Regen'], ...(winter ? [['schnee', 'Schnee'] as [string, string]] : [])]} value={art} set={setArt} />
    <div class="reihe"><Btn art={ziel ? 'still' : 'licht'} onClick={() => setZiel(!ziel)}>{ziel ? 'Zurück zu heute' : 'So sieht es am Ziel aus'}</Btn><Btn art="leise" onClick={() => setPlus(plus + 1)}>Anderer Tag</Btn>{anders && <Btn art="leise" onClick={() => { setZeit(null); setArt('echt'); setJahr('heute'); setPlus(0); }}>Jetzt</Btn>}</div>
    <h3>Warum es heute so aussieht</h3>
    {gruende.map((x) => <p class="grund" key={x.id}><b>{x.wort}</b>{x.text}</p>)}
  </Sheet>;
}
export { MIN };
