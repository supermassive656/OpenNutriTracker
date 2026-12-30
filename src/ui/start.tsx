import { useState } from 'preact/hooks';
import { house } from '../core/trend';
import { sky } from '../core/sun';
import { isKey } from '../scale/protocol';
import { applySetup, now, say, set, state } from '../app/store';
import { msg } from '../native/env';
import { notifyAllowed } from '../native/notify';
import { Btn, Field, Platte, Time } from './kit';
import { Szene } from './scene';
import { WerFelder } from './stellen';

/** Erster Start: Datei laden oder ein paar Fragen. */
export function Start() {
  const [step, setStep] = useState<'wahl' | 'text' | 'fragen'>('wahl'), [t, setT] = useState(''), [err, setErr] = useState(''), himmel = sky(now.value), p = state.value.plan;
  const done = (m?: string) => { if (m) say(m); void notifyAllowed(true).then(() => set((s) => ({ ...s }))); };
  const take = (text: string) => { try { done(applySetup(text)); } catch (e) { setErr(msg(e)); } };
  const plan = (x: Partial<typeof p>) => set((s) => ({ ...s, plan: { ...s.plan, ...x } }));
  return <div class="start">
    <div class="buehne" style={{ '--himmel': himmel.elev > 1.5 ? '#12242f' : '#f1f5f6' }}><Szene h={house(100, 80, 93.4, null)} sky={himmel} hour={now.value.getHours()} body={{ kind: 'mond', part: 0.62 }} /><div class="uhr"><div class="ziffern">Panelka</div><p>Dein Haus am Meer. Jede Etage ein Kilo.</p></div></div>
    <Platte>
      {step === 'wahl' && <><p>Hast du eine Einrichtungsdatei? Dann ist alles in einem Schritt fertig.</p>
        <div class="reihe" style="margin-top:14px"><label class="btn licht breit">Datei auswählen<input type="file" hidden onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) take(await f.text()); }} /></label><Btn onClick={() => setStep('text')}>Text einfügen</Btn><Btn art="leise" onClick={() => { setStep('fragen'); set((s) => ({ ...s, profile: { ...s.profile, restart: true } })); }}>Ohne Datei</Btn></div></>}
      {step === 'text' && <><Field label="Text der Einrichtung"><textarea value={t} onInput={(e) => setT(e.currentTarget.value)} placeholder="panelka1:…" autocapitalize="off" spellcheck={false} /></Field><div class="reihe" style="margin-top:12px"><Btn art="licht" disabled={!t.trim()} onClick={() => take(t)}>Übernehmen</Btn><Btn art="leise" onClick={() => { setStep('wahl'); setErr(''); }}>Zurück</Btn></div></>}
      {step === 'fragen' && <div class="stapel"><WerFelder />
        <div class="felder"><Time label="Essen ab" value={p.eatFrom} set={(eatFrom) => plan({ eatFrom })} /><Time label="Küche zu" value={p.eatTo} set={(eatTo) => plan({ eatTo })} /><Time label="Aufstehen" value={p.wake.now} set={(x) => plan({ wake: { ...p.wake, now: x, from: x } })} /><Time label="Bildschirm aus" value={p.screensOff} set={(screensOff) => plan({ screensOff })} /></div>
        <p class="leer">Alles lässt sich später ändern. Das Startgewicht wird mit der ersten Messung ersetzt.</p>
        <Btn art="licht" disabled={state.value.profile.goalKg >= state.value.profile.startKg} onClick={() => { set((s) => ({ ...s, ready: true, modules: { ...s.modules, waage: true } })); done(isKey(state.value.scale.cak) ? undefined : 'Fertig. Die Waage richtest du unter Mehr ein.'); }}>Fertig</Btn><Btn art="leise" onClick={() => setStep('wahl')}>Zurück</Btn></div>}
      {err && <p class="fehler" style="margin-top:12px">{err}</p>}
    </Platte>
  </div>;
}
