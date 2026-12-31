"""Installiert die fertige App auf einem Android-Emulator und bedient sie wie ein Mensch.

Aufruf: python3 tests/handy/probe.py <apk> [alt.apk]
Mit zweiter Datei wird geprüft, ob die ältere Version sich selbst auf den Stand im Release bringt.
Bilder landen in shots/.
"""
import base64, datetime as dt, json, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

PKG = 'app.panelka.haus'
os.makedirs('shots', exist_ok=True)

def adb(*a, out=True, check=False, t=60):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=t)
    if check and r.returncode: raise SystemExit(f'adb {a}: {r.stderr.decode()}')
    return r.stdout.decode('utf8', 'replace') if out else r.stdout
def sh(cmd, **k): return adb('shell', cmd, **k)
def shot(name): open(f'shots/{name}.png', 'wb').write(adb('exec-out', 'screencap', '-p', out=False)); print('Bild', name, flush=True)

haenger = 0
def nodes():
    global haenger
    for _ in range(4):
        sh('uiautomator dump /sdcard/u.xml >/dev/null 2>&1'); x = adb('exec-out', 'cat', '/sdcard/u.xml')
        try: l = [n.attrib for n in ET.fromstring(x[x.index('<?xml'):]).iter('node')]
        except Exception: time.sleep(1); continue
        # Der Emulator ohne Grafikkarte braucht manchmal zu lange, dann fragt Android nach. Einmal warten ist in Ordnung, dauernd nicht.
        warte = next((n for n in l if n.get('text') in ('Wait', 'Warten')), None)
        if not warte or not any(re.search("isn't responding|reagiert nicht", n.get('text', '')) for n in l): return l
        haenger += 1; shot(f'haenger-{haenger}'); print('Android fragt nach, Nummer', haenger, [n.get('text') for n in l if n.get('text')][:3], flush=True)
        if haenger > 4: raise SystemExit('Die App hängt immer wieder')
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', warte['bounds'])); sh(f'input tap {(x1 + x2) // 2} {(y1 + y2) // 2}'); time.sleep(5)
    return []
def texts(): return [n.get('text') or n.get('content-desc') for n in nodes() if n.get('text') or n.get('content-desc')]
def find(pat, wait=12, last=False):
    end = time.time() + wait
    while True:
        for n in (reversed(nodes()) if last else nodes()):
            if re.search(pat, n.get('text', '')) or re.search(pat, n.get('content-desc', '')):
                x1, y1, x2, y2 = map(int, re.findall(r'\d+', n['bounds']))
                if x2 > x1 and y2 > y1: return (x1 + x2) // 2, (y1 + y2) // 2
        if time.time() > end: return None
        time.sleep(0.7)
def meldungen(): print('Meldungen der App:', *[l[-300:] for l in adb('logcat', '-d', '-s', 'Capacitor/Console', 'chromium').splitlines() if re.search(' [WE] ', l)][-25:], sep='\n')
def tap(pat, wait=12, must=True, last=False):
    p = find(pat, wait, last)
    if not p:
        shot('fehlt-' + re.sub(r'\W+', '', pat)[:20]); print('Sichtbar:', texts()[:60])
        if must: meldungen(); raise SystemExit(f'Nicht gefunden: {pat}')
        return False
    sh(f'input tap {p[0]} {p[1]}'); time.sleep(1.2); return True
def see(pat, wait=12):
    if not find(pat, wait): shot('fehlt-' + re.sub(r'\W+', '', pat)[:20]); print('Sichtbar:', texts()[:60]); meldungen(); raise SystemExit(f'Nicht zu sehen: {pat}')
    print('ok', pat, flush=True)
def hin(pat, mal=6):
    """Rollt nach unten, bis etwas ganz über der Leiste am unteren Rand steht. Sonst träfe ein Tipp die Leiste."""
    hoch = int(re.search(r'x(\d+)', sh('wm size')).group(1))
    for _ in range(mal):
        p = find(pat, 3)
        if p and p[1] < hoch * .84: return
        sh('input swipe 500 1700 500 1250 400'); time.sleep(1)
    shot('fehlt-' + re.sub(r'\W+', '', pat)[:20]); print('Sichtbar:', texts()[:60]); raise SystemExit(f'Nicht zu erreichen: {pat}')
def alive():
    crash = adb('logcat', '-d', '-b', 'crash')
    if PKG in crash: print(crash[-4000:]); raise SystemExit('Abgestürzt')
def launch(): sh(f'am start -W -n {PKG}/.MainActivity'); time.sleep(4)
def quit_(): sh('input keyevent KEYCODE_HOME'); time.sleep(2); sh(f'am force-stop {PKG}')
def share(text): sh(f"am start -W -a android.intent.action.SEND -t text/plain -n {PKG}/.MainActivity --es android.intent.extra.TEXT '{text}'"); time.sleep(3)

today = dt.date.today()
def setup():
    iso = lambda d, h, m=0: (dt.datetime(d.year, d.month, d.day, h, m)).isoformat() + 'Z'
    d = lambda i: today - dt.timedelta(days=i); spaet = lambda i: (i * 37) % 150 # ausgedachte Nächte: je später ins Bett, desto kürzer, am Wochenende länger
    schlaf = [{'bed': iso(d(i), 0, spaet(i) % 60).replace('T00', f'T{spaet(i) // 60:02d}'), 'wake': iso(d(i), 7 if d(i).weekday() < 5 else 8, (i * 13) % 40), 'min': 420 - spaet(i) + (i * 29) % 50, 'src': 'import'} for i in range(84, 0, -1)]
    w = [{'t': iso(today - dt.timedelta(days=30 - i), 6), 'kg': round(93 - i * .09 + (.4 if i % 3 else -.3), 1), 'src': 'import'} for i in range(0, 30, 2)]
    return {'profile': {'height': 180, 'birthYear': 1985, 'male': True, 'startKg': 95, 'startDay': str(today - dt.timedelta(days=40)), 'goalKg': 80},
            'plan': {'wake': {'now': '06:00', 'goal': '06:00', 'since': str(today), 'from': '06:00'}, 'screensOff': '04:30'}, 'weights': w, 'sleep': schlaf, 'steps': {str(d(i)): 7000 + (i * 911) % 4000 for i in range(84, 0, -1)},
            'fasts': [{'start': (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=9, minutes=41)).isoformat(timespec='seconds'), 'goal': 16}]}
code = lambda o: 'panelka1:' + base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')

def put(name, text):
    """Legt eine Datei unter Downloads ab, so als hätte der Browser sie geladen. Gibt ihre content-Adresse zurück."""
    open('/tmp/' + name, 'w', encoding='utf8').write(text); adb('push', '/tmp/' + name, '/sdcard/Download/' + name)
    sh(f'content call --method scan_file --uri content://media --arg /sdcard/Download/{name}'); time.sleep(2)
    m = re.findall(r'_id=(\d+), _display_name=' + re.escape(name), sh('content query --uri content://media/external/downloads --projection _id:_display_name'))
    return f'content://media/external/downloads/{m[-1]}' if m else None

def prepare():
    for k in ('window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'): sh(f'settings put global {k} 0')
    sh('settings put system time_12_24 24'); sh('settings put secure immersive_mode_confirmations confirmed'); sh('logcat -c')

def main(apk):
    prepare(); adb('install', '-r', '-g', apk, check=True, t=240); [sh(f'pm revoke {PKG} android.permission.{p}') for p in ('POST_NOTIFICATIONS', 'health.READ_SLEEP', 'health.READ_STEPS', 'health.READ_WEIGHT', 'health.WRITE_WEIGHT', 'health.READ_NUTRITION')]
    print(sh('dumpsys webviewupdate | grep -i "current webview"').strip())
    put('Panelka-Einrichtung.json', json.dumps(setup()))
    print('Netz:', sh('curl -sS -o /dev/null -w "%{http_code}" -m 15 https://api.github.com 2>&1').strip())
    launch(); time.sleep(3); see('Datei auswählen', 40); shot('01-start')
    tap('Datei auswählen'); time.sleep(3); shot('01b-dateiauswahl')
    if not tap('Panelka-Einrichtung', 6, must=False):
        tap('(?i)^(show roots|navigation.*|open navigation.*)$', 3, must=False); tap('^Downloads$', 4, must=False); time.sleep(1); shot('01c-downloads'); tap('Panelka-Einrichtung', 6)
    # Der Dateidialog verschluckt auf dem Emulator manchmal den ersten Tipp
    if not find('^(Allow|Zulassen)$', 15) and find('Panelka-Einrichtung', 2): print('Dateidialog noch offen, noch ein Tipp', flush=True); tap('Panelka-Einrichtung')
    if find('^(Allow|Zulassen)$', 20): shot('02-mitteilungen'); tap('^(Allow|Zulassen)$')
    else: shot('02-ohne-frage'); print('Sichtbar:', texts()[:40]); meldungen(); raise SystemExit('Die App fragt nicht nach Mitteilungen')
    time.sleep(2); see('Beenden'); shot('03-heute'); alive()
    n = sh(f'dumpsys alarm | grep -c "{PKG}"').strip(); print('Geplante Erinnerungen im System (Zeilen):', n); assert int(n or 0) > 0
    # Der Kurs: Aus den späten Nächten findet die App einen Engpass und zeigt ihn als Karte
    hin('^(Dein|Neuer) Kurs: '); hin('^Alles klar$'); shot('03b-kurs'); tap('^Alles klar$'); assert not find('^(Dein|Neuer) Kurs: ', 1), 'Die Karte bleibt liegen'
    hin('^(Mehr|Früher) schlafen'); tap('^(Mehr|Früher) schlafen'); see('^Was zählt$'); shot('03c-kurs'); tap('^Schließen$'); alive(); print('ok Kurs')
    # Die Überfahrt: über den Streifen öffnen, auf der Route mit dem Finger vorausschauen, Quellen lesen
    hin('Überfahrt öffnen'); tap('Überfahrt öffnen'); see('Ganze Fahrt ansehen'); time.sleep(2); shot('04-ueberfahrt'); x, y = find('Durch die Stunden gehen'); b, h = map(int, re.search(r'(\d+)x(\d+)', sh('wm size')).groups())
    sh(f'input swipe {int(b * .45)} {y} {int(b * .93)} {y} 1500'); see('^(Angelegt|Land in Sicht)$', 4); shot('05-vorschau'); time.sleep(6); tap('^Was ist belegt'); see('Das Boot rechnet mit Durchschnitten'); shot('06-belegt'); tap('^Schließen$'); alive()
    tap('^Mehr$'); tap('^Muster'); see('Je später du einschläfst'); time.sleep(2); shot('07-muster'); tap('^Schließen$'); alive(); print('ok Überfahrt und Muster')
    for i, t in enumerate(['Gewicht', 'Essen', 'Schlaf', 'Mehr']): tap(f'^{t}$'); shot(f'1{i}-{t.lower()}')
    # Von Hand wiegen, dann hart beenden: Der Wert muss danach noch da sein.
    tap('^Gewicht$'); tap('^Von Hand$'); sh('input text 88'); time.sleep(.5); shot('20-hand'); tap('^Speichern$'); time.sleep(1.5); shot('21-gewogen')
    quit_(); launch(); see('Beenden'); tap('^Gewicht$'); see('gewogen: 88,0'); print('ok Daten überleben das Beenden')
    # Waage ohne Schlüssel
    tap('^Wiegen$'); see('Schlüssel'); shot('22-waage'); sh('input keyevent KEYCODE_BACK'); time.sleep(1)
    assert not find('Schlüssel eintippen', 1), 'Zurück schließt das Blatt nicht'
    # Text aus einer anderen App wird eine Notiz
    share('Rad aufpumpen'); see('Rad aufpumpen'); shot('23-geteilt'); tap('^Speichern$'); alive()
    # "Öffnen mit": eine Datei aus den Downloads
    uri = put('kachel.json', json.dumps({'foods': [{'id': 'probe', 'name': 'Probekachel', 'kcal': 321, 'prot': 12, 'kind': 'mahlzeit', 'n': 99}], 'modules': {'essen': 'kcal'}}))
    print('Datei:', uri); sh(f'am start -W -a android.intent.action.VIEW -d {uri} -t application/json --grant-read-uri-permission -n {PKG}/.MainActivity'); time.sleep(3)
    tap('^Essen$'); tap('^Eintragen$'); see('Probekachel'); shot('60-kacheln'); print('ok Öffnen mit')
    # Foto aufnehmen: Kamera-App öffnen, auslösen, bestätigen. Je nach Android heißen die Knöpfe anders, deshalb nur melden.
    tap('^Foto$'); time.sleep(6)
    for pat in ('(?i)^(next|got it|while using the app|only this time|allow|ok)$',) * 2: tap(pat, 2, must=False)
    shot('62-kamera'); print('Kamera zeigt:', [t for t in texts() if t][:10])
    tap('(?i)shutter|take photo|capture', 4, must=False); time.sleep(4); shot('63-aufnahme'); tap('(?i)^(done|ok|confirm|use photo|accept)$', 5, must=False); time.sleep(4)
    if not find('Was gab es', 4): sh('input keyevent KEYCODE_BACK'); time.sleep(2)
    shot('64-mit-foto'); print('Foto im Eintrag:', 'ok' if find('Von Claude schätzen|Als Kachel', 2) else 'nein'); alive()
    if not find('^Etwas anderes$', 2): sh('input keyevent KEYCODE_BACK'); time.sleep(1); tap('^Eintragen$')
    # Produktsuche gegen das echte Open Food Facts (darf ausfallen, dann nur melden)
    tap('^Etwas anderes$'); tap('^Produkt suchen$'); time.sleep(1); sh('input text skyr'); sh('input keyevent KEYCODE_ENTER'); time.sleep(9); shot('61-suche'); print('Suche:', [t for t in texts() if re.search('(?i)skyr|antwortet|gefunden', t)][:6])
    sh('input keyevent KEYCODE_BACK'); time.sleep(1); sh('input keyevent KEYCODE_BACK'); time.sleep(1); alive()
    # Health Connect fragt nach den Rechten
    tap('^Mehr$'); sh('input swipe 500 1700 500 700 200'); time.sleep(1); tap('Uhr und FDDB'); shot('24-health'); alive()
    tap('^Erlauben$'); time.sleep(5)
    if tap('(?i)^get started$', 3, must=False): time.sleep(3)
    shot('24b-rechte'); print('Rechte:', [t for t in texts() if t][:14])
    tap('(?i)^allow all', 5, must=False); time.sleep(1); tap('^Allow$', 5, must=False); time.sleep(5); shot('24c-gelesen'); print('Danach:', [t for t in texts() if re.search('Gelesen|erlaubt|frei|Health Connect', t)][:5])
    for _ in range(3):
        if find('^(Uhr und FDDB|Mehr)$', 2): break
        sh('input keyevent KEYCODE_BACK'); time.sleep(1.5)
    # Wecker
    tap('Schließen', must=False); tap('^Schlaf$'); tap('^Wecker stellen$'); time.sleep(3); shot('25-wecker'); print('Wecker:', [l.strip() for l in sh('dumpsys alarm | grep -iE "deskclock|ALARM_CLOCK|alarmclock"').splitlines()][:4]); alive()
    sh('input keyevent KEYCODE_HOME'); launch()
    # Waage mit (falschen) Schlüsseln: Die Suche muss sauber laufen und sich abbrechen lassen
    k = '0123456789ABCDEF' * 2; share(code({'scale': {'cak': k, 'c1': k, 'c2': k}})); tap('^Gewicht$'); tap('^Wiegen$'); time.sleep(4); shot('26-suche'); print('Suche zeigt:', texts()[-8:]); alive()
    sh('input keyevent KEYCODE_BACK'); time.sleep(1); tap('^Heute$'); sh('cmd uimode night yes'); time.sleep(1); shot('27-ende')
    mitteilung()
    schritt()
    abgleich()
    # Widget: anheften und auf dem Startbildschirm ansehen
    tap('^Mehr$'); [sh('input swipe 500 1700 500 500 150') for _ in range(3)]; time.sleep(1); tap('Bereiche und Aussehen'); tap('Fasten-Uhr auf den'); time.sleep(2); shot('50-widget-frage')
    if tap('(?i)^(add to home screen|add automatically|add|hinzufügen.*)$', must=False): time.sleep(2)
    sh('input keyevent KEYCODE_HOME'); time.sleep(3); shot('51-widget'); print('Widget angemeldet:', 'FastenWidget' in sh('dumpsys appwidget')); alive()
    err = [l for l in adb('logcat', '-d', '-s', 'Capacitor/Console:E', 'Capacitor:E').splitlines() if ' E ' in l]; print('Fehlerzeilen:', *err[:20], sep='\n'); print('FERTIG')

def mitteilung():
    """Die Nachricht am Abend muss wirklich erscheinen, die Endzeit nennen und beim Antippen den Planer öffnen."""
    sh('cmd uimode night no'); tap('^Beenden$'); tap('^Jetzt beenden$'); time.sleep(1); see('Fasten starten'); time.sleep(5); shot('70-knopf'); print('Knopf:', [t for t in texts() if 'fertig' in t][:3])
    n = dt.datetime(*map(int, sh('date +%Y-%m-%d-%H-%M').strip().split('-'))); at = n + dt.timedelta(minutes=2); tag = n - dt.timedelta(hours=5)
    noon = dt.datetime(tag.year, tag.month, tag.day, 12) + dt.timedelta(days=1)
    share(code({'marks': {f'{tag:%Y-%m-%d}': {'frei': False}}, 'plan': {'eatFrom': '12:00', 'eatTo': f'{n:%H:%M}', 'fastGoal': round((noon - at).total_seconds() / 3600, 4)}})); time.sleep(3)
    sh('input keyevent KEYCODE_HOME')
    for i in range(36):
        if 'Jetzt fasten' in sh('dumpsys notification --noredact'): break
        time.sleep(10)
    else: print(sh(f'dumpsys alarm | grep -A3 "{PKG}"')[:3000]); raise SystemExit('Die Mitteilung kam nicht')
    print('Mitteilung nach', i * 10, 's, geplant', f'{at:%H:%M}', 'jetzt', sh('date +%H:%M:%S').strip())
    sh('cmd statusbar expand-notifications'); time.sleep(2); shot('71-mitteilung'); print('Text:', [t for t in texts() if re.search('fasten|Mittag', t)][:4]); see('^Jetzt fasten. Fertig um 12:00$')
    tap('^Jetzt fasten'); time.sleep(3); see('Fertig (heute|morgen)', 20); shot('72-planer')
    tap('^Fasten starten$', last=True); time.sleep(1.5); see('^Jetzt beenden$'); see('Fertig .*um 12:00'); shot('73-laeuft'); sh('input keyevent KEYCODE_BACK'); time.sleep(1); see('^Beenden$'); see('fertig .*um 12:00'); tap('^Beenden$'); time.sleep(1); sh('input swipe 500 1900 500 900 300'); time.sleep(1); tap('^16 h'); time.sleep(1); shot('74-dauer'); sh('input keyevent KEYCODE_BACK'); time.sleep(1); alive(); print('ok Mitteilung erscheint, Antippen öffnet den Planer')

def schritt():
    """Ein kleiner Schritt kommt als Mitteilung und lässt sich gleich dort abhaken."""
    n = dt.datetime(*map(int, sh('date +%Y-%m-%d-%H-%M').strip().split('-'))); tag = (n - dt.timedelta(hours=5)).date()
    if not 9 <= n.hour < 16: return print('Kleiner Schritt übersprungen: im Dunkeln kommt keiner')
    share(code({'marks': {str(tag - dt.timedelta(days=1)): {'frei': False}}, 'kurs': {'id': 'rhythmus', 'hebel': 'morgen', 'seit': str(tag), 'ab': str(tag), 'vorher': None, 'selbst': True, 'log': []}, 'plan': {'wake': {'now': f'{n - dt.timedelta(minutes=23):%H:%M}'}}})); time.sleep(3)
    sh('input keyevent KEYCODE_HOME')
    for i in range(36):
        if 'Rollo hoch' in sh('dumpsys notification --noredact'): break
        time.sleep(10)
    else: print(sh(f'dumpsys alarm | grep -A3 "{PKG}"')[:3000]); raise SystemExit('Der kleine Schritt kam nicht')
    sh('cmd statusbar expand-notifications'); time.sleep(2); see('^Rollo hoch$'); shot('75-schritt')
    if not find('(?i)^gemacht$', 3): x, y = find('^Rollo hoch$'); sh(f'input swipe {x} {y} {x} {y + 500} 400'); time.sleep(1.5); shot('75b-schritt') # aufklappen
    # Wie die Leiste Knöpfe zeigt, ist je Android anders. Fehlt der Knopf, reicht hier, dass die Mitteilung kam.
    if tap('(?i)^gemacht$', 4, must=False): time.sleep(4); see('^Licht$', 20); shot('76-gemacht'); print('ok Kleiner Schritt kommt und lässt sich in der Mitteilung abhaken')
    else: print('ACHTUNG: Kein Knopf „Gemacht“ in der Mitteilung gefunden'); sh('cmd statusbar collapse')
    alive()

def abgleich():
    """Der ganze Weg App -> GitHub -> App, auf einem eigenen Zweig mit ausgedachten Zahlen."""
    token, repo = os.environ.get('TOKEN'), os.environ.get('GITHUB_REPOSITORY')
    if not token: return print('Abgleich übersprungen')
    def go(): tap('^Mehr$'); sh('input swipe 500 1700 500 700 200'); time.sleep(1); tap('^Claude'); tap('Jetzt abgleichen')
    # Ohne den Probezweig muss die App das öffentliche Repo ablehnen
    share(code({'sync': {'repo': repo, 'token': token}})); go(); see('Das Repo ist öffentlich'); shot('40-oeffentlich'); sh('input keyevent KEYCODE_BACK')
    share(code({'sync': {'repo': repo, 'token': token, 'branch': 'proben-abgleich'}})); go(); see('Zuletzt abgeglichen', 30); time.sleep(3); shot('41-abgeglichen'); sh('input keyevent KEYCODE_BACK'); time.sleep(1)
    # Beim Abgleich kommen auch die Bilder: Auf "Heute" steht dann das Foto statt des gezeichneten Hauses. Ohne Grafikkarte zeichnet der Emulator es langsam, darum lange Geduld.
    tap('^Heute$', 40); see('Von Claude', 90); shot('42-nachricht'); # ohne Scrollen, sonst übersieht man sie
    see('Fenstern sind an', 120); time.sleep(8); shot('43-foto')
    sh('input swipe 500 1700 500 1000 200'); time.sleep(2); tap('^Übernehmen$', 60); time.sleep(3); assert not find('Von Claude', 3), 'Nachricht bleibt liegen'
    tap('^Mehr$', 60); sh('input swipe 500 1700 500 700 200'); time.sleep(1); tap('^Claude', 30); tap('Jetzt abgleichen', 30); time.sleep(8); sh('input keyevent KEYCODE_BACK'); time.sleep(1)
    tap('^Heute$', 40); tap('^Das Bild erklären$', 60); see('^Sommer$', 90); time.sleep(8); shot('44-bild'); tap('^Sommer$', 60); time.sleep(10); shot('44b-sommer')
    uhr = lambda: next((int(t[:2]) * 60 + int(t[3:5]) for t in texts() if re.match(r'\d\d:\d\d, Uhrzeit', t)), -1); vorher = uhr()
    sh('input swipe 500 1900 500 900 300'); time.sleep(1.5); assert vorher >= 0 and uhr() - vorher in (0, 1, 2, 3), f'Beim Scrollen hat sich die Uhrzeit verstellt: {vorher} {uhr()}'
    for _ in range(4): # ohne Grafikkarte rollt das Blatt in kleinen Schritten
        if find('Warum es heute so aussieht', 2): break
        sh('input swipe 500 2150 500 900 500'); time.sleep(1)
    see('Warum es heute so aussieht', 20); shot('44c-warum')
    sh('input keyevent KEYCODE_BACK'); time.sleep(2)
    quit_(); launch(); see('Fenstern sind an', 120); time.sleep(8); shot('45-foto-neustart'); alive(); print('ok Abgleich in beide Richtungen, Foto geladen')

def update(old):
    """Die alte App muss sich ohne Zutun auf den neuesten Stand bringen."""
    prepare(); adb('install', '-r', '-g', old, check=True, t=240); launch(); time.sleep(4); share(code(setup())); see('Beenden', 30); time.sleep(5)
    # Beim zweiten Öffnen lädt sie die neue Version, beim dritten läuft sie damit. Mitten in der Bedienung wechselt sie nie.
    quit_(); launch(); see('Beenden', 30); time.sleep(30); before = version(); shot('30b-bereit')
    quit_(); launch(); time.sleep(6); see('Beenden', 30); shot('30c-danach'); after = version()
    print('Version vorher', before, 'nachher', after); shot('31-nach-update'); alive()
    # Bei kleinen Änderungen ist das die einzige Probe auf Android: einmal durch alle Seiten und in die Überfahrt
    for i, t in enumerate(['Gewicht', 'Essen', 'Schlaf', 'Mehr', 'Heute']): tap(f'^{t}$'); time.sleep(1.5); shot(f'32-{i}'); alive()
    if find('Überfahrt öffnen', 2): hin('Überfahrt öffnen'); tap('Überfahrt öffnen'); see('Ganze Fahrt ansehen'); time.sleep(2); shot('33-ueberfahrt'); alive()
    want = os.environ.get('APP_VERSION'); assert not want or want in after, f'Erwartet {want}'
    print('UPDATE OK')
def version():
    tap('^Mehr$'); [sh('input swipe 500 1700 500 500 150') for _ in range(4)]; time.sleep(1); tap('Über die App'); v = next((t for t in texts() if t and re.search(r'Version \S+', t)), ' '.join(t for t in texts() if t)[:200]); shot('30-version-' + str(int(time.time()) % 1000)); sh('input keyevent KEYCODE_BACK'); time.sleep(1); tap('^Heute$'); return v

if sys.argv[1] == 'update': update(sys.argv[2])
else: main(sys.argv[1])
