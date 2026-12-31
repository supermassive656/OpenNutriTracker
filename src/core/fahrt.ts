// Die Überfahrt: Was den Körper beim Fasten antreibt, erzählt als Fahrt eines kleinen Boots.
// Essen an Deck, Zucker im Tank, Fett im Laderaum, Hunger als Seegang. Alle Übergänge gleiten.
// Die Kurven laufen durch Messwerte an Menschen (BELEGE), dazwischen weiß es niemand genau, und das sagt die App auch.
import { fmtDur } from './time';

type Pt = readonly [h: number, v: number];
const kurve = (p: readonly Pt[]) => (h: number): number => {
  if (h <= p[0]![0]) return p[0]![1];
  for (let i = 1; i < p.length; i++) { const [b, y] = p[i]!, [a, x] = p[i - 1]!; if (h <= b) return x + ((h - a) / (b - a)) * (y - x); }
  return p[p.length - 1]![1];
};
const kl = (x: number) => Math.max(0, Math.min(1, x));
const sm = (a: number, b: number, x: number) => { const t = kl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Bis hierhin zeigt die App etwas. Längeres Fasten soll sie nicht belohnen. */
export const CAP = 20;

const PRO_H = (396 - 251) / 396 / 11; // Rothman 1991: 396 mmol/l nach 4 h, 251 nach 15 h, bis 22 h gleichmäßig
/** Zuckervorrat der Leber, 1 = voll. Im Bild der Tank. */
export const leber = kurve([[0, 0.65], [4, 1], [CAP, 1 - (CAP - 4) * PRO_H]]);
/** Ketone (β-Hydroxybutyrat) im Blut in mmol/l. 0,5 gilt als Marke für Ketose, im Schnitt nach 21 h (Deru 2021). */
export const ketone = kurve([[0, 0.06], [1.5, 0.03], [4, 0.06], [12, 0.15], [21, 0.5], [24, 0.65]]);
/** Anteil der Energie aus Fett. In der ersten Nacht gut die Hälfte (RQ 0,84), in der zweiten drei Viertel (RQ 0,77), nach dem Essen wenig (Andriessen 2023). */
export const fettanteil = kurve([[0, 0.30], [1, 0.22], [2, 0.20], [3, 0.26], [4, 0.35], [6, 0.43], [8, 0.48], [12, 0.54], [15, 0.60], [18, 0.66], [20, 0.69], [24, 0.74]]);
/** Vom Rest: Wie viel davon noch aus der letzten Mahlzeit kommt. Üblicher Verlauf nach einem Teller, keine Messreihe. */
const vomEssen = kurve([[0, 0.92], [2.5, 0.92], [4, 0.55], [5, 0.25], [6, 0.08], [7, 0]]);

export interface Mischung { essen: number; zucker: number; fett: number }
/** Woher die Energie gerade kommt, zusammen 1. */
export function mischung(h: number): Mischung { const fett = fettanteil(h), e = (1 - fett) * vomEssen(h); return { essen: e, zucker: 1 - fett - e, fett }; }

/** Verbranntes Fett in Gramm seit dem letzten Bissen, grob: zwölf Männer kamen am ersten Fastentag auf 133 g, das sind 5,5 g je Stunde bei rund zwei Dritteln Fettanteil. */
const JE_H = 133 / 24 / 0.68, SCHRITT = 0.05;
const TAFEL = (() => { const t = [0]; for (let i = 1; i <= 24 / SCHRITT; i++) t.push(t[i - 1]! + JE_H * fettanteil((i - 0.5) * SCHRITT) * SCHRITT); return t; })();
export const gramm = (h: number) => { const x = Math.max(0, Math.min(TAFEL.length - 1.001, h / SCHRITT)), i = Math.floor(x); return TAFEL[i]! + (TAFEL[i + 1]! - TAFEL[i]!) * (x - i); };
/** Ein Block Ladung */
export const BLOCK = 5;

/** Seegang, 0 bis 1. Ghrelin steigt über den Tag bis etwa 1 Uhr und fällt bis 9 Uhr (Cummings 2001), dazwischen kommt es in rund acht Wellen, gern zu gewohnten Essenszeiten, und geht ohne Essen wieder (Natalucci 2005). */
export function seegang(d: Date, h: number, erste = '12:00'): number {
  const u = d.getHours() + d.getMinutes() / 60, x = u < 9 ? u + 24 : u, tag = x <= 25 ? sm(9, 25, x) : 1 - sm(25, 33, x);
  const [a, b] = erste.split(':').map(Number), e = (a ?? 12) + (b ?? 0) / 60, welle = Math.max(0, Math.cos(((u - e) / 3) * 2 * Math.PI)) ** 2, mahl = Math.exp(-(((u - e) / 0.8) ** 2));
  return kl(sm(2.5, 5, h) * ((0.12 + 0.88 * tag) * (0.18 + 0.82 * welle) + 0.45 * mahl) * (1 - 0.25 * sm(8, 20, h)));
}

/** Die vier Laternen: ruhige Energie, Reserven offen, klarer Kopf, Zellpflege. Die letzte geht nie ganz an, weil niemand die Stunde kennt. */
export const laternen = (h: number): [number, number, number, number] => [sm(3.5, 5, h), sm(0.40, 0.56, fettanteil(h)), sm(0.10, 0.50, ketone(h)), 0.15 + 0.35 * kl(h / CAP)];
export const AN = 0.5;
export const LATERNEN = ['Ruhige Energie', 'Reserven offen', 'Klarer Kopf', 'Zellpflege'] as const;

export interface Lauf extends Mischung { tank: number; verheizt: number; geladen: number; lampen: [number, number, number, number]; hunger: number; keton: number; see: number; land: number; korb: number; tisch: number }
/** Alles, was das Bild über den Körper wissen muss. */
export function lauf(h: number, ziel: number, hunger: number): Lauf {
  const da = h >= ziel, x = Math.min(h, CAP + 2);
  return { ...mischung(x), tank: leber(x), verheizt: gramm(x) / BLOCK, geladen: 16 + 2 * sm(1, 3.4, x), lampen: laternen(x), hunger: da ? 0 : hunger, keton: kl(ketone(x) / 0.5), see: sm(3.4, 4.4, x), land: kl((h - ziel + 1.5) / 1.5), korb: kl(1 - x / 3.6), tisch: da ? 1 : 0 };
}

export type Station = 'kai' | 'los' | 'see' | 'welle' | 'wechsel' | 'fett' | 'land' | 'da' | 'genug';
export interface Ansage { id: Station; titel: string; text: string }
const ANTEIL: [number, string][] = [[0.29, 'gut ein Viertel'], [0.36, 'etwa ein Drittel'], [0.45, 'gut zwei Fünftel'], [0.52, 'etwa die Hälfte'], [0.57, 'gut die Hälfte'], [0.63, 'etwa drei Fünftel'], [1, 'etwa zwei Drittel']];
export const anteilWort = (h: number) => (h < 3.2 ? 'etwa ein Fünftel' : ANTEIL.find(([a]) => fettanteil(h) <= a)![1]);

/** Wo das Boot gerade ist, in zwei, drei Wörtern und einem Satz. */
export function ansage(h: number, ziel: number, hunger: number): Ansage {
  if (h >= CAP) return { id: 'genug', titel: 'Essen ist dran', text: `${CAP} Stunden reichen. Der Tisch ist gedeckt.` };
  if (h >= ziel) return { id: 'da', titel: 'Angelegt', text: 'Der Tisch ist gedeckt.' };
  if (ziel - h <= 1.25 && h > 5) return { id: 'land', titel: 'Land in Sicht', text: `Noch ${fmtDur((ziel - h) * 60)}, dann ist der Tisch gedeckt.` };
  if (h < 3.5) return { id: 'kai', titel: 'Am Kai', text: 'Das Essen treibt dich an. Was übrig ist, kommt in Tank und Laderaum.' };
  if (hunger > 0.5) return { id: 'welle', titel: 'Seegang', text: 'Hunger kommt in Wellen. Auch diese geht wieder.' };
  if (h < 5.5) return { id: 'los', titel: 'Leinen los', text: 'Vom Essen kommt kaum noch etwas. Jetzt läuft der Tank, Zucker aus der Leber.' };
  if (h < 9.5) return { id: 'see', titel: 'Auf See', text: 'Tank und Laderaum teilen sich die Arbeit, Zucker und Fett.' };
  if (h < 13) return { id: 'wechsel', titel: 'Der Laderaum ist offen', text: `Fett übernimmt: ${anteilWort(h)} deiner Energie kommt jetzt daraus.` };
  return { id: 'fett', titel: 'Fett treibt dich an', text: `Block für Block wird zu Licht und Atem, ${anteilWort(h)} deiner Energie.` };
}

/** Welche Laternen zwischen zwei Blicken angegangen sind. */
export const neuAn = (von: number, bis: number): number[] => { const a = laternen(von), b = laternen(bis); return [0, 1, 2].filter((i) => a[i]! < AN && b[i]! >= AN); };

export type Ding = 'laterne0' | 'laterne1' | 'laterne2' | 'laterne3' | 'kessel' | 'atem' | 'tank' | 'ladung' | 'essen' | 'katze' | 'du' | 'nachtschicht' | 'haus' | 'tisch' | 'delfin' | 'mond';
/** Was ein Ding im Bild bedeutet. Erscheint nur beim Antippen. */
export function erklaere(d: Ding, h: number, hunger: number): { titel: string; text: string } {
  const an = laternen(h), aus = (i: number) => (an[i]! < AN ? ' Noch ist sie aus.' : '');
  switch (d) {
    case 'laterne0': return { titel: 'Ruhige Energie', text: `Nach dem Essen schwankt der Blutzucker. Nach rund vier Stunden hält ihn die Leber gleichmäßig.${aus(0)}` };
    case 'laterne1': return { titel: 'Reserven offen', text: an[1] < AN ? 'Solange Insulin hoch ist, bleibt das meiste Fett im Lager. Danach öffnet es sich langsam, jede Stunde etwas mehr.' : `Insulin ist niedrig, dein Fett zugänglich. Es liefert gerade ${anteilWort(h)} deiner Energie, jede Stunde etwas mehr.` };
    case 'laterne2': return { titel: 'Klarer Kopf', text: `In 71 Studien dachten Menschen nüchtern so gut wie satt. Dazu kommen Ketone aus Fett, Brennstoff fürs Gehirn, ${h < 16 ? 'bisher sehr wenig' : 'langsam mehr'}.` };
    case 'laterne3': return { titel: 'Zellpflege', text: 'Zellen räumen immer auf, beim Fasten vermutlich mehr. Ab wann, hat beim Menschen noch niemand gemessen. Darum flackert sie nur.' };
    case 'nachtschicht': return { titel: 'Die Nachtschicht', text: 'Sie räumt in deinen Zellen auf. Wie viel mehr beim Fasten, hat beim Menschen noch niemand gemessen. Darum siehst du sie nur ab und zu.' };
    case 'kessel': return { titel: 'Der Kessel', text: 'Hier wird alles zu Wärme und Bewegung, auch im Schlaf. Tropfen vom Essen sind weiß, aus dem Tank gelb, aus dem Laderaum golden.' };
    case 'atem': return { titel: 'Dein Atem', text: 'Verbranntes Fett atmest du aus: 84 % werden Kohlendioxid, der Rest wird Wasser.' };
    case 'tank': return { titel: 'Der Tank', text: h < 4 ? 'Zucker in der Leber. Er wird nach dem Essen gerade aufgefüllt.' : `Zucker in der Leber, noch etwa ${Math.round(leber(h) * 20) * 5} %. Leer wird er auch nach ${CAP} Stunden nicht.` };
    case 'ladung': return { titel: 'Die Ladung', text: `Dein Fett. Ein Block sind grob ${BLOCK} Gramm, ungefähr eine Stunde. Bisher etwa ${Math.max(0, Math.round(gramm(h) / 5) * 5)} Gramm. Was davon wegbleibt, entscheidet der ganze Tag.` };
    case 'essen': return { titel: 'Dein Essen', text: 'Zuerst wird verbrannt, was gerade gegessen wurde. Solange bleibt der Laderaum fast zu.' };
    case 'katze': return { titel: 'Der Hunger', text: hunger > 0.45 ? 'Er ist wach. Etwa acht Wellen am Tag, gern zu gewohnten Zeiten, und jede geht auch ohne Essen wieder.' : 'Er schläft. Er kommt in Wellen, etwa acht am Tag, am stärksten nachts gegen eins und am schwächsten gegen neun.' };
    case 'du': return { titel: 'Du', text: 'An Bord sind Wasser, Tee und schwarzer Kaffee.' };
    case 'haus': return { titel: 'Zu Hause', text: 'Deine Häuser. Es leuchten so viele Fenster wie oben im Foto.' };
    case 'tisch': return { titel: 'Der Tisch ist gedeckt', text: 'Guten Appetit.' };
    case 'delfin': return { titel: 'Ein Delfin', text: 'Im Schwarzen Meer leben drei Arten.' };
    case 'mond': return { titel: 'Der Mond', text: 'Er wächst und steigt mit dem Fasten. Voll heißt: Ziel erreicht.' };
  }
}

export interface Quelle { t: string; url: string }
export interface Beleg { titel: string; wann: string; text: string; sicher: 'gemessen' | 'gut belegt' | 'offen'; quellen: Quelle[] }
export const BELEGE: readonly Beleg[] = [
  { titel: 'Essen', wann: '0 bis 4 Stunden', sicher: 'gut belegt', text: 'Zucker und Fett gehen ins Blut, Insulin hält den Fettabbau klein. Die Leber füllt sich, am vollsten ist sie nach vier bis fünf Stunden.', quellen: [{ t: 'Monnier 2009', url: 'https://diabetesjournals.org/care/article/32/suppl_2/S199/26598/' }, { t: 'Anfinsen 2024', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11576092/' }] },
  { titel: 'Tank', wann: 'ab etwa 4 Stunden', sicher: 'gemessen', text: 'Die Leber gibt rund 3 % ihres Zuckers pro Stunde ab. Gemessen wurden 63 % nach 15 Stunden. Dass sie nach 12 oder 16 Stunden leer sei, stimmt nicht.', quellen: [{ t: 'Rothman 1991', url: 'https://www.science.org/doi/10.1126/science.1948033' }] },
  { titel: 'Laderaum', wann: 'gleitend, die ganze Zeit', sicher: 'gemessen', text: 'Zwölf Männer fasteten in einer Atemkammer: In der ersten Nacht kam gut die Hälfte der Energie aus Fett, in der zweiten rund drei Viertel. Am ersten Tag waren es etwa 130 Gramm. Der Anteil hängt auch davon ab, was du zuletzt gegessen hast. Einen Schalter bei 12 oder 16 Stunden gibt es nicht.', quellen: [{ t: 'Andriessen 2023', url: 'https://doi.org/10.1016/j.clnu.2023.10.010' }, { t: 'Klein 1993', url: 'https://doi.org/10.1152/ajpendo.1993.265.5.E801' }, { t: 'Miles-Chan 2015', url: 'https://www.nature.com/articles/ijo201529' }] },
  { titel: 'Seegang', wann: 'etwa acht Wellen am Tag', sicher: 'gemessen', text: 'Das Hungerhormon Ghrelin steigt zu gewohnten Essenszeiten und fällt auch ohne Essen wieder, gezeigt an sechs Menschen über 24 Stunden. Zwischen den Mahlzeiten ist es gegen 1 Uhr am höchsten und gegen 9 Uhr am niedrigsten. Die Höhe der Wellen im Bild ist daraus geschätzt, nicht bei dir gemessen.', quellen: [{ t: 'Natalucci 2005', url: 'https://pubmed.ncbi.nlm.nih.gov/15941923/' }, { t: 'Cummings 2001', url: 'https://pubmed.ncbi.nlm.nih.gov/11473029/' }] },
  { titel: 'Kopf', wann: 'durchgehend', sicher: 'gut belegt', text: '71 Studien mit 3.484 Menschen fanden kaum einen Unterschied zwischen nüchtern und satt, über 12 Stunden einen kleinen Nachteil. Schärfer denkt man nüchtern im Schnitt also nicht. Ketone im Blut erreichen die Marke von 0,5 mmol/l im Schnitt erst nach 21 Stunden.', quellen: [{ t: 'Bamberg und Moreau 2025', url: 'https://doi.org/10.1037/bul0000492' }, { t: 'Deru 2021', url: 'https://journals.lww.com/acsm-msse/Fulltext/2021/09000/The_Effects_of_Exercise_on___Hydroxybutyrate.21.aspx' }] },
  { titel: 'Atem', wann: 'immer', sicher: 'gut belegt', text: 'Aus Fett werden Kohlendioxid und Wasser. 84 % der Masse gehen über die Lunge.', quellen: [{ t: 'Meerman und Brown 2014', url: 'https://doi.org/10.1136/bmj.g7257' }] },
  { titel: 'Zellpflege', wann: 'Zeitpunkt unbekannt', sicher: 'offen', text: 'Autophagie: Zellen bauen Altes ab und verwerten es neu. In Tieren verstärkt Fasten das deutlich. Beim Menschen gibt es nur Hinweise, bei 18 bis 20 Stunden an mehreren Tagen.', quellen: [{ t: 'Jamshed 2019', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6627766/' }, { t: 'Bensalem 2025', url: 'https://physoc.onlinelibrary.wiley.com/doi/full/10.1113/JP287938' }] },
];
