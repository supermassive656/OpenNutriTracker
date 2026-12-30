// "Das Bild": erklärt, warum es gerade so aussieht, und lässt vorausschauen: andere Uhrzeit, anderes Wetter, Ziel erreicht.
import { useState } from 'preact/hooks';
import { fastState } from '../core/fast';
import { stimmung } from '../core/stimmung';
import type { Wetter } from '../core/stimmung';
import { wach, wetter } from '../core/wetter';
import { MIN, int } from '../core/time';
import { licht, now, state } from '../app/store';
import { Btn, Chips, Sheet } from './kit';
import { Foto } from './foto';

const PROBE: Record<string, Partial<Wetter>> = {
  klar: { wolken: 0.08, nebel: 0, regen: 0, schnee: 0, dunst: 0.1 }, nebel: { nebel: 0.75, wolken: 0.4, regen: 0, schnee: 0, dunst: 0.3 },
  regen: { regen: 0.85, wolken: 0.9, nebel: 0, schnee: 0, wind: 0.5 }, schnee: { schnee: 0.9, wolken: 0.75, regen: 0, nebel: 0 },
};
const uhr = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function BildBlatt() {
  const s = state.value, t = now.value, L = licht.value, f = fastState(s, t), jetzt = t.getHours() * 60 + t.getMinutes();
  const [zeit, setZeit] = useState<number | null>(null), [art, setArt] = useState('echt'), [ziel, setZiel] = useState(false);
  const d = new Date(t); if (zeit != null) d.setHours(0, zeit, 0, 0);
  const w = wetter(s, zeit != null ? d : t), wx: Wetter = art === 'echt' ? w : { ...w, ...PROBE[art] }, st = stimmung(d, wx), g = Math.round(L.per * 1000);
  const gruende = [
    { id: 'fenster', wort: `${int(L.an)} von ${int(L.n)} Fenstern`, text: `Jedes ist ${int(g)} Gramm im Trend. Es geht Haus für Haus, von unten nach oben. Die übrigen Lichter sind Nachbarn, die gehen nach der Uhr.` },
    { id: 'mond', wort: f.on ? 'Der Mond' : 'Kein Mond', text: f.on ? 'Er wächst und steigt mit dem Fasten. Voll heißt: Ziel erreicht.' : 'Er geht auf, sobald du fastest.' },
    ...w.gruende,
  ];
  return <Sheet title="Das Bild" voll>
    <div class="bildprobe"><Foto an={ziel ? L.n : L.an} ab={L.an} st={st} mond={f.on || ziel ? { t: ziel ? 1 : f.part, hell: 0.4 + 0.6 * st.dunkel } : null} wach={wach(d.getHours() + d.getMinutes() / 60, st.dunkel)} tag={d} label={ziel ? 'So sieht es am Ziel aus.' : 'Das Haus zur gewählten Uhrzeit.'} />
      <span class="zahl">{uhr(zeit ?? jetzt)}</span></div>
    <input class="regler" type="range" min={0} max={1439} step={5} value={zeit ?? jetzt} aria-label="Uhrzeit" aria-valuetext={uhr(zeit ?? jetzt)} onInput={(e) => setZeit(Number((e.target as HTMLInputElement).value))} />
    <Chips label="Wetter" list={[['echt', 'Echt'], ['klar', 'Klar'], ['nebel', 'Nebel'], ['regen', 'Regen'], ['schnee', 'Schnee']]} value={art} set={setArt} />
    <div class="reihe"><Btn art={ziel ? 'still' : 'licht'} onClick={() => setZiel(!ziel)}>{ziel ? 'Zurück zu heute' : 'So sieht es am Ziel aus'}</Btn>{(zeit != null || art !== 'echt') && <Btn art="leise" onClick={() => { setZeit(null); setArt('echt'); }}>Jetzt</Btn>}</div>
    <h3>Warum es heute so aussieht</h3>
    {gruende.map((x) => <p class="grund" key={x.id}><b>{x.wort}</b>{x.text}</p>)}
  </Sheet>;
}
export { MIN };
