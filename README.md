# Panelka

Eine eigene Android-App für eine Person: Gewicht direkt von der Huawei Scale 3, Fasten-Timer, Essen, Schlaf und alles, was noch dazukommt. („Панелка" ist das bulgarische Wort für Plattenbau.)

**Installieren:** [panelka.apk](../../releases/download/app/panelka.apk) auf dem Handy öffnen. Danach holt sich die App neue Versionen selbst.

## Was hier nicht steht
Persönliche Werte, Schlüssel und Messungen liegen nur auf dem Handy und, falls eingerichtet, in einem privaten Repo. Der Quelltext enthält nur neutrale Vorgaben.

## Aufbau
| Ordner | Inhalt |
|---|---|
| `src/core` | Rechnungen ohne Oberfläche: Trend, Verbrauch, Fasten, „Was ist dran", FDDB-Import, Abgleich |
| `src/scale` | Funkprotokoll der Waage, plus eine simulierte Waage zum Testen |
| `src/native` | Brücken zu Android: Bluetooth, Health Connect, Erinnerungen, Wecker, Widget, Updates |
| `src/ui` | Bildschirme |
| `android` | Android-Hülle (Capacitor) |

```sh
npm ci && npm test && npm run dev
```

Jeder Push auf `panelka` prüft, baut und legt die App unter „Releases" ab. Ändert sich etwas in `android/` oder an den Plugins, muss `native-version.txt` hochgezählt werden: Dann bietet die App eine neue APK an statt nur einer neuen Oberfläche.

## Herkunft und Lizenz
GPL-3.0. Das Waagen-Protokoll stammt aus [openScale](https://github.com/oliexdev/openScale) und [hacs-huawei-scale](https://github.com/Peter-Maguire/hacs-huawei-scale), beide GPL-3.0. Lebensmitteldaten: [Open Food Facts](https://world.openfoodfacts.org), ODbL. Schrift: Sofia Sans, OFL. Sterne: Hipparcos-Katalog in der Fassung von [d3-celestial](https://github.com/ofrohn/d3-celestial), © 2015 Olaf Frohn, BSD-3-Clause. Kein Produkt von Huawei, Garmin, FDDB oder Zero.
