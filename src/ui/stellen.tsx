// Blätter zum Einrichten: Zeiten, Verbindungen, Sicherung, Aussehen.
import { useEffect, useState } from 'preact/hooks';
import type { Exercise, Plan } from '../core/state';
import { uid } from '../core/state';
import { summary } from '../core/bridge';
import { SyncError, check, resetSyncCache, restore } from '../core/sync';
import { estimateBurn, targetFor } from '../core/burn';
import { WD_SHORT, clock, dayKey, fmtDate, hm, int, kg } from '../core/time';
import { isKey } from '../scale/protocol';
import { askHealth, healthThere, openHealth } from '../native/health';
import { notifyAllowed } from '../native/notify';
import { REPO_URL, VERSION } from '../native/updates';
import { copyText, saveFile, shareText } from '../native/share';
import { Geraet, msg, native } from '../native/env';
import { http } from '../native/http';
import { applySetup, close, doHealth, doSync, doUpdate, importAny, importFddb, nowDate, open, removeFood, say, set, setPlan, state, syncing, today, updateInfo } from '../app/store';
import { Btn, Chips, Days, Field, Gruppe, Num, Platte, Row, RowSwitch, Sheet, Time } from './kit';

export const go = (url: string) => { window.open(url, native ? '_system' : '_blank', 'noopener'); };
const readFile = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onerror = () => rej(new Error('Die Datei ließ sich nicht lesen.')); r.onload = () => { const b = new Uint8Array(r.result as ArrayBuffer); let t: string; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } res(t); }; r.readAsArrayBuffer(f); });
const Datei = ({ text, take, licht = true }: { text: string; take: (t: string) => string; licht?: boolean }) => {
  const [err, setErr] = useState('');
  return <><label class={`btn ${licht ? 'licht' : 'still'}`}>{text}<input type="file" hidden onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (!f) return; try { const m = take(await readFile(f)); setErr(''); close(); say(m); } catch (x) { setErr(msg(x)); } }} /></label>{err && <p class="fehler">{err}</p>}</>;
};

export function PlanBlatt() {
  const s = state.value, p = s.plan, w = p.wake, put = (x: Partial<Plan>) => setPlan(x), b = estimateBurn(s, today.value), z = targetFor(b.kcal, p.pace, s.profile.male);
  return <Sheet title="Tageszeiten" voll>
    <h3>Essen</h3>
    <div class="felder"><Time label="Ab" value={p.eatFrom} set={(eatFrom) => put({ eatFrom })} /><Time label="Küche zu" value={p.eatTo} set={(eatTo) => put({ eatTo })} /><Time label="Snack" value={p.snack} set={(snack) => put({ snack })} /><Time label="Abendessen" value={p.dinner} set={(dinner) => put({ dinner })} /></div>
    <Gruppe label="Süß-Tage"><Days value={p.sweetDays} set={(sweetDays) => put({ sweetDays })} /></Gruppe>
    <h3>Schlaf</h3>
    <div class="felder"><Time label="Bildschirm aus" value={p.screensOff} set={(screensOff) => put({ screensOff })} /><Time label="Aufstehen zurzeit" value={w.now} set={(now) => put({ wake: { ...w, now, from: hm(now) > hm(w.from ?? now) ? now : w.from ?? now, since: today.value } })} /><Time label="Aufstehen später" value={w.goal} set={(goal) => put({ wake: { ...w, goal } })} /><Num label="Stufe" unit="Min" value={w.step} set={(v) => { if (v && v >= 5 && v <= 120) put({ wake: { ...w, step: v } }); }} /></div>
    <Gruppe label="So oft geschafft, dann früher"><Chips label="So oft geschafft" list={[[2, '2 Mal'], [3, '3 Mal'], [5, '5 Mal'], [7, '7 Mal']]} value={w.need} set={(need) => put({ wake: { ...w, need } })} /></Gruppe>
    <h3>Tempo</h3>
    <Chips label="Kilo pro Woche" list={[[0.25, '0,25'], [0.5, '0,5'], [0.75, '0,75']]} value={p.pace} set={(pace) => put({ pace })} />
    <p class="leer">Kilo pro Woche. Bei {int(b.kcal)} kcal Verbrauch sind das {int(z.kcal)} kcal am Tag.</p>
    <Num label="Eigenes Tagesziel" unit="kcal" value={p.kcal} set={(v) => { if (v == null || (v >= 1500 && v < 6000)) put({ kcal: v }); }} hint="Leer lassen, dann rechnet die App. Unter 1.500 geht nicht." />
  </Sheet>;
}

const REMIND: [keyof typeof state.value.reminders, string, string][] = [['wake', 'Aufstehen', 'zur Aufstehzeit'], ['schritte', 'Kleine Schritte', 'höchstens einer am Tag, und nach ein paar Tagen Pause'], ['window', 'Essen ab', 'wenn das Fenster aufgeht'], ['fast', 'Fastenziel erreicht', ''], ['snack', 'Snack', ''], ['dinner', 'Abendessen', '15 Minuten vorher'], ['start', 'Fasten starten', 'abends, mit der Uhrzeit, wann du fertig bist'], ['screens', 'Bildschirm aus', '15 Minuten vorher'], ['training', 'Training', '']];
export function Erinnern() {
  const r = state.value.reminders, [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { void notifyAllowed().then(setOk); }, []);
  return <Sheet title="Erinnerungen">
    {native && ok === false && <><p class="fehler">Das Handy lässt Mitteilungen dieser App noch nicht zu.</p><Btn art="licht" onClick={() => void notifyAllowed(true).then((x) => { setOk(x); if (x) set((s) => ({ ...s })); else say('Bitte in den Android-Einstellungen unter Mitteilungen erlauben.'); })}>Erlauben</Btn></>}
    <div class="liste">{REMIND.map(([k, t, sub]) => <RowSwitch key={k} title={t} sub={sub || undefined} on={r[k]} set={(v) => set((s) => ({ ...s, reminders: { ...s.reminders, [k]: v } }))} />)}</div>
    <p class="leer">Kommt nichts an? Manche Handys bremsen Apps im Hintergrund. Bei Honor und Huawei: in den Einstellungen nach „App-Start“ suchen, den Schalter bei Panelka ausschalten, dann Autostart und „Im Hintergrund ausführen“ erlauben. Bei anderen: in den Akku-Einstellungen „nicht optimieren“.</p>
  </Sheet>;
}

export function Module() {
  const s = state.value, m = s.modules, put = (x: Partial<typeof m>) => set((q) => ({ ...q, modules: { ...q.modules, ...x } }));
  return <Sheet title="Bereiche und Aussehen">
    <div class="liste"><RowSwitch title="Gewicht" on={m.waage} set={(waage) => put({ waage })} /><RowSwitch title="Schlaf" on={m.schlaf} set={(schlaf) => put({ schlaf })} /><RowSwitch title="Training" on={m.training} set={(training) => put({ training })} /></div>
    <Gruppe label="Essen"><Chips label="Essen" list={[['aus', 'Aus'], ['zeit', 'Nur Zeiten'], ['kcal', 'Mit Kalorien']]} value={m.essen} set={(essen) => put({ essen })} /></Gruppe>
    <Gruppe label="Aussehen" hint="Automatisch heißt: hell am Tag, dunkel nach Sonnenuntergang."><Chips label="Aussehen" list={[['auto', 'Automatisch'], ['hell', 'Hell'], ['dunkel', 'Dunkel']]} value={s.theme} set={(theme) => set((q) => ({ ...q, theme }))} /></Gruppe>
    {native && <Btn icon="uhr" onClick={() => void Geraet.anheften().catch((e) => say(msg(e)))}>Fasten-Uhr auf den Startbildschirm</Btn>}
    {s.foods.length > 0 && <><h3>Kacheln beim Essen</h3><div class="liste">{s.foods.map((f) => <Row key={f.id} title={f.name} sub={f.kcal ? `${int(f.kcal)} kcal` : undefined} right={<Btn art="leise" icon="muell" label={`${f.name} entfernen`} onClick={() => removeFood(f.id)} />} />)}</div></>}
  </Sheet>;
}

export function WerFelder() {
  const s = state.value, p = s.profile, put = (x: Partial<typeof p>) => set((q) => ({ ...q, profile: { ...q.profile, ...x } })), in_ = (a: number, b: number, k: keyof typeof p) => (v: number | null) => { if (v != null && v >= a && v <= b) put({ [k]: v }); };
  return <>
    <div class="felder"><Num label="Größe" unit="cm" value={p.height} set={in_(120, 230, 'height')} /><Num label="Geburtsjahr" value={p.birthYear} set={in_(1920, 2012, 'birthYear')} />
      <Num label="Start" unit="kg" value={p.startKg} set={in_(35, 300, 'startKg')} /><Num label="Ziel" unit="kg" value={p.goalKg} set={in_(40, 250, 'goalKg')} /></div>
    <Gruppe label="Für die Rechnung" hint="Körperfett und Startwert des Verbrauchs hängen davon ab."><Chips label="Für die Rechnung" list={[['m', 'Mann'], ['w', 'Frau']]} value={p.male ? 'm' : 'w'} set={(v) => put({ male: v === 'm' })} /></Gruppe>
  </>;
}
export function Wer() {
  const p = state.value.profile;
  return <Sheet title="Größe, Start und Ziel"><WerFelder />
    <RowSwitch title="Nächste Messung ist der neue Start" sub={`Das Haus zählt dann ab dort. Bisher: ${kg(p.startKg)} kg am ${fmtDate(p.startDay)}`} on={!!p.restart} set={(restart) => set((q) => ({ ...q, profile: { ...q.profile, restart } }))} />
    {p.goalKg >= p.startKg && <p class="fehler">Das Ziel liegt nicht unter dem Start. Das Haus hätte dann keine Etagen.</p>}
  </Sheet>;
}

export function Uebungen() {
  const list = state.value.exercises, put = (id: string, x: Partial<Exercise>) => set((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === id ? { ...e, ...x } : e)) }));
  return <Sheet title="Übungen und Tage" voll>
    {list.map((e) => <div class="uebung" key={e.id}>
      <Field label="Name"><input type="text" value={e.name} onChange={(x) => put(e.id, { name: x.currentTarget.value.trim() || e.name })} /></Field>
      <Days value={e.days} set={(days) => put(e.id, { days })} />
      <div class="felder"><Time label="Uhrzeit" value={e.at} set={(at) => put(e.id, { at })} />{e.kind === 'timer' && <Num label="Dauer" unit="Min" value={e.min} set={(v) => { if (v && v > 0 && v <= 240) put(e.id, { min: v }); }} />}</div>
      {e.kind === 'timer' && <Field label="Ablauf, mit Komma getrennt"><input type="text" value={e.how ?? ''} onChange={(x) => put(e.id, { how: x.currentTarget.value })} /></Field>}
      <Btn art="leise" icon="muell" onClick={() => set((s) => ({ ...s, exercises: s.exercises.filter((x) => x.id !== e.id) }))}>Übung entfernen</Btn>
    </div>)}
    <Btn icon="plus" onClick={() => set((s) => ({ ...s, exercises: [...s.exercises, { id: uid(), name: 'Neue Übung', min: 20, days: [1], at: '19:00', kind: 'timer' }] }))}>Übung hinzufügen</Btn>
  </Sheet>;
}

// --- Verbindungen ------------------------------------------------------
export function WaageBlatt() {
  const c = state.value.scale, put = (x: Partial<typeof c>) => set((s) => ({ ...s, scale: { ...s.scale, ...x } })), ok = isKey(c.cak) && isKey(c.c1) && isKey(c.c2), [show, setShow] = useState(!ok);
  return <Sheet title="Waage">
    <p>{ok ? c.mac ? `Verbunden${c.last ? `, zuletzt am ${fmtDate(dayKey(c.last))} um ${clock(c.last)}` : ''}.` : 'Schlüssel sind da. Beim ersten Wiegen findet die App deine Waage.' : 'Die HUAWEI Scale 3 spricht nur mit Apps, die ihre drei Schlüssel kennen.'}</p>
    {ok && <Btn art="licht" icon="waage" onClick={() => open('wiegen')}>Jetzt wiegen</Btn>}
    <p class="hinweis">Nur eine App kann mit der Waage reden. Läuft openScale oder Huawei Health im Hintergrund, beende sie vor dem Wiegen.</p>
    {show ? <>{(['cak', 'c1', 'c2'] as const).map((k) => <Field key={k} label={k.toUpperCase()} hint={c[k] && !isKey(c[k]) ? 'Es müssen 32 Zeichen aus 0–9 und A–F sein.' : undefined}><input type="text" value={c[k] ?? ''} autocapitalize="characters" autocomplete="off" spellcheck={false} class="zahl" onInput={(e) => put({ [k]: e.currentTarget.value.replace(/[^0-9a-fA-F]/g, '').toUpperCase() })} /></Field>)}<p class="leer">Die Schlüssel bleiben auf diesem Handy.</p></> : <Btn onClick={() => setShow(true)}>Schlüssel ansehen</Btn>}
    {c.mac && <Btn art="leise" onClick={() => { put({ mac: undefined }); say('Beim nächsten Wiegen sucht die App neu.'); }}>Waage neu suchen</Btn>}
  </Sheet>;
}

export function HealthBlatt() {
  const h = state.value.health, [there, setThere] = useState<boolean | null>(null), [res, setRes] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { void healthThere().then(setThere); }, []);
  const allow = async () => { setBusy(true); try { const got = await askHealth(); if (!got.length) { setRes('Nichts erlaubt. Ohne Freigabe kommen keine Daten.'); return; } set((s) => ({ ...s, health: { ...s.health, on: true } })); setRes(await doHealth(true)); } catch (e) { setRes(msg(e)); } finally { setBusy(false); } };
  return <Sheet title="Uhr und FDDB">
    <p>Android hat eine gemeinsame Ablage für Gesundheitsdaten: Health Connect. Garmin Connect legt dort Schlaf und Schritte ab, FDDB mit Premium die Kalorien. Diese App liest sie von dort.</p>
    {!native ? <p class="hinweis">Das geht nur in der App auf dem Handy.</p> : there === false ? <p class="fehler">Health Connect fehlt auf diesem Handy oder ist zu alt.</p> : <>
      <ol class="schritte"><li><span>In Garmin Connect die Verbindung zu <b>Health Connect</b> einschalten. Sie steckt in den Einstellungen der App.</span></li><li><span>Hier erlauben, was diese App lesen darf: Schlaf, Schritte, Gewicht, Ernährung.</span></li></ol>
      <Btn art={h.on ? 'still' : 'licht'} disabled={busy} onClick={() => void allow()}>{h.on ? 'Freigaben prüfen und neu lesen' : 'Erlauben'}</Btn>
      {h.on && <Btn art="leise" onClick={() => void openHealth()}>Health Connect öffnen</Btn>}
      {h.on && <RowSwitch title="Automatisch lesen" sub={h.last ? `Zuletzt um ${clock(h.last)}` : undefined} on={h.on} set={(on) => set((s) => ({ ...s, health: { ...s.health, on } }))} />}
    </>}
    {res && <p class="hinweis" role="status">{res}</p>}
  </Sheet>;
}

const EXPORT = 'https://fddb.info/db/i18n/exporter/?lang=de&action=diary&type=csv';
export function Fddb() {
  return <Sheet title="Aus FDDB übernehmen">
    <ol class="schritte">
      <li><span>Tagebuch als Datei holen. Du musst dafür im Browser bei FDDB angemeldet sein.</span><Btn onClick={() => go(EXPORT)}>Export öffnen</Btn></li>
      <li><span>Die geladene Datei hier auswählen. Doppeltes wird erkannt.</span><Datei text="Datei auswählen" take={importFddb} /></li>
    </ol>
    <p class="leer">Danach rechnet die App mit Kalorien. Mit FDDB Premium geht es ohne Datei: FDDB schreibt dann in Health Connect, und die App liest dort mit.</p>
    <Btn art="leise" onClick={() => open('health')}>Health Connect verbinden</Btn>
  </Sheet>;
}

const NEW_REPO = 'https://github.com/new?name=panelka-daten&visibility=private&description=Daten+aus+meiner+App';
const NEW_KEY = 'https://github.com/settings/personal-access-tokens/new?name=Panelka-App&description=Schreibt+den+Stand+der+App&expires_in=365&contents=write';
export function ClaudeBlatt() {
  const s = state.value, y = s.sync, [repo, setRepo] = useState(y.repo), [key, setKey] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const connect = async () => {
    const cfg = { repo: repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, ''), token: key.trim() };
    setBusy(true); setErr('');
    try { await check(cfg, http); resetSyncCache(); set((q) => ({ ...q, sync: { ...q.sync, repo: cfg.repo, token: cfg.token, error: undefined } })); if (await doSync()) say('Verbunden. Der erste Stand ist abgelegt.'); }
    catch (e) { setErr(e instanceof SyncError ? e.message : `Keine Verbindung zu GitHub (${msg(e).slice(0, 120)}).`); } finally { setBusy(false); }
  };
  const share = <><h3>Ohne GitHub</h3><p>Den Stand als Text in einen Chat geben. Was Claude zurückschreibt, fügst du unter „Sichern und laden“ ein.</p><div class="reihe voll"><Btn onClick={() => void copyText(summary(s, nowDate())).then((ok) => say(ok ? 'Kopiert.' : 'Kopieren ging nicht.'))}>Kopieren</Btn><Btn onClick={() => void shareText(summary(s, nowDate()), 'An Claude schicken')}>Teilen</Btn></div></>;
  if (y.token) return <Sheet title="Claude">
    <p>Verbunden über <b>{y.repo}</b>. {y.last ? `Zuletzt abgeglichen am ${fmtDate(dayKey(y.last, 0))} um ${clock(y.last)}.` : ''}</p>
    {y.error && <p class="fehler">{y.error}</p>}
    <Btn art="licht" disabled={syncing.value} onClick={() => void doSync({ loud: true })}>{syncing.value ? 'Gleicht ab…' : 'Jetzt abgleichen'}</Btn>
    <Btn icon="brief" onClick={() => open('notiz', 'wunsch')}>Wunsch aufschreiben</Btn>
    <p class="hinweis">Dort liegen Gewicht, Essen, Fasten, Schlaf, Merkzettel und Plan. Nicht dabei sind die Schlüssel der Waage, dieser Zugang und Fotos.</p>
    <Btn art="gefahr" onClick={() => { set((q) => ({ ...q, sync: { ...q.sync, token: undefined, error: undefined } })); resetSyncCache(); say('Getrennt. Der Schlüssel ist auf diesem Handy gelöscht.'); }}>Trennen</Btn>
    {share}
  </Sheet>;
  return <Sheet title="Claude verbinden" voll>
    <p>Die App legt deinen Stand in einem privaten GitHub-Repo ab. Dort liest Claude mit und hinterlässt Änderungen, die du hier annimmst oder nicht.</p>
    <ol class="schritte">
      <li><span>Privates Repo anlegen. Name und Sichtbarkeit sind schon ausgefüllt, nur bestätigen.</span><Btn onClick={() => go(NEW_REPO)}>Repo anlegen</Btn></li>
      <li><span>Zugang anlegen. Bei „Repository access“ nur <b>panelka-daten</b> auswählen, dann „Generate token“ und den Schlüssel kopieren.</span><Btn onClick={() => go(NEW_KEY)}>Zugang anlegen</Btn></li>
      <li><span>Beides hier eintragen.</span><Field label="Repo"><input type="text" value={repo} placeholder="dein-name/panelka-daten" autocapitalize="off" autocomplete="off" spellcheck={false} onInput={(e) => setRepo(e.currentTarget.value)} /></Field><Field label="Schlüssel"><input type="password" value={key} placeholder="github_pat_…" autocomplete="off" onInput={(e) => setKey(e.currentTarget.value)} /></Field></li>
    </ol>
    {err && <p class="fehler">{err}</p>}
    <Btn art="licht" disabled={busy || !repo.trim() || !key.trim()} onClick={() => void connect()}>{busy ? 'Prüft…' : 'Verbinden'}</Btn>
    {share}
  </Sheet>;
}

// --- Sichern und laden -------------------------------------------------
export function Einfuegen({ take = importAny }: { take?: (t: string) => string }) {
  const [t, setT] = useState(''), [err, setErr] = useState('');
  return <><Field label="Oder Text einfügen"><textarea value={t} placeholder="panelka1:… oder Claudes Antwort" autocapitalize="off" spellcheck={false} onInput={(e) => setT(e.currentTarget.value)} /></Field>{err && <p class="fehler">{err}</p>}
    <Btn disabled={!t.trim()} onClick={() => { try { const m = take(t); close(); say(m); } catch (e) { setErr(msg(e)); } }}>Übernehmen</Btn></>;
}
export function Laden() {
  const y = state.value.sync, [busy, setBusy] = useState(false);
  const backup = async () => { const { sync: _s, ...rest } = state.value; try { await saveFile(`panelka-sicherung-${today.value}.json`, JSON.stringify(rest)); set((s) => ({ ...s, exported: nowDate().toISOString() })); } catch (e) { say(msg(e)); } };
  return <Sheet title="Sichern und laden">
    <h3>Laden</h3><p>Einrichtung, Sicherung, Claudes Antwort oder FDDB-Tagebuch. Es kommt nur etwas dazu, gelöscht wird nichts.</p>
    <Datei text="Datei auswählen" take={importAny} />
    <Einfuegen />
    <h3>Sichern</h3><p>Eine Datei mit allem außer Fotos und dem GitHub-Zugang. Sie enthält die Schlüssel der Waage.{state.value.exported ? ` Zuletzt am ${fmtDate(dayKey(state.value.exported))}.` : ''}</p>
    <Btn onClick={() => void backup()}>Sicherung ablegen</Btn>
    {y.token && <Btn disabled={busy} onClick={async () => { setBusy(true); try { const m = applySetup(JSON.stringify(await restore({ repo: y.repo, token: y.token!, branch: y.branch }, http))); close(); say(m); } catch (e) { say(msg(e)); } finally { setBusy(false); } }}>Aus GitHub zurückholen</Btn>}
  </Sheet>;
}

export function Ueber() {
  const u = updateInfo.value, [busy, setBusy] = useState(false);
  return <Sheet title="Über die App">
    <p>Panelka ist das bulgarische Wort für Plattenbau. Version {VERSION}.</p>
    <Btn disabled={busy} onClick={async () => { setBusy(true); await doUpdate(true); setBusy(false); }}>{busy ? 'Sucht…' : 'Nach neuer Version suchen'}</Btn>
    {!busy && u.kind !== 'aktuell' && <p class={u.kind === 'fehler' ? 'fehler' : 'hinweis'}>{u.kind === 'fehler' ? u.text : u.kind === 'bereit' ? `Version ${u.version} ist geladen und startet beim nächsten Öffnen.` : `Version ${u.version} braucht eine neue App-Datei.`}</p>}
    {u.kind === 'apk' && <Btn art="licht" onClick={() => go(u.url)}>App-Datei laden</Btn>}
    <p class="leer">Freie Software unter GPL-3.0. Das Protokoll der Waage stammt aus openScale und hacs-huawei-scale, die Produktsuche aus Open Food Facts, die Schrift ist Sofia Sans. Kein Produkt von Huawei, Garmin, FDDB oder Zero.</p>
    {REPO_URL && <Btn art="leise" onClick={() => go(`${REPO_URL}/tree/panelka`)}>Quelltext ansehen</Btn>}
  </Sheet>;
}
export { Platte, WD_SHORT };
