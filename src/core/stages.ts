// Was beim Fasten im Körper passiert, nach Stunden seit dem letzten Bissen.
// Die Kurven laufen durch Messpunkte an Menschen (SOURCES), dazwischen liegen gerade Linien: Mehr weiß niemand.
// Wo nichts gemessen ist, sagt die App das auch.
import { MIN, clock, fmtDur } from './time';

type Pt = readonly [h: number, v: number];
const curve = (p: readonly Pt[]) => (h: number): number => {
  if (h <= p[0]![0]) return p[0]![1];
  for (let i = 1; i < p.length; i++) { const [b, y] = p[i]!, [a, x] = p[i - 1]!; if (h <= b) return x + ((h - a) / (b - a)) * (y - x); }
  return p[p.length - 1]![1];
};

/** Bis hierhin zeigt die App etwas. Längeres Fasten soll sie nicht belohnen. */
export const CAP = 20;

const PER_H = (396 - 251) / 396 / 11; // Rothman 1991: 396 mmol/l nach 4 h, 251 nach 15 h, bis 22 h gleichmäßig
/** Zuckervorrat der Leber, 1 = voll. */
export const liver = curve([[0, 0.65], [4, 1], [CAP, 1 - (CAP - 4) * PER_H]]);
/** Was noch im Magen und im Darm ist. Üblicher Verlauf nach einem Teller, keine Messreihe. */
export const stomach = curve([[0, 1], [1, 0.75], [2, 0.45], [3, 0.2], [4, 0.05], [5, 0]]);
export const gut = curve([[0, 0.15], [1, 0.5], [2, 0.7], [3, 0.65], [4, 0.4], [5, 0.2], [6.5, 0]]);
/** Fettabbau, 1 = Stand nach 24 h. Nach dem Essen gedrückt, nach 4 h zurück, der größte Anstieg liegt zwischen 12 und 24 h. */
export const fat = curve([[0, 0.4], [1, 0.22], [2, 0.2], [4, 0.4], [6, 0.5], [12, 0.62], [24, 1]]);
/** Ketone (β-Hydroxybutyrat) im Blut in mmol/l. 0,5 gilt als Marke für Ketose, im Schnitt nach 21 h. */
export const ketones = curve([[0, 0.06], [1.5, 0.03], [4, 0.06], [12, 0.15], [21, 0.5], [24, 0.65]]);

export type StageId = 'essen' | 'leber' | 'fett' | 'ketone';
export interface Stage { id: StageId; from: number; name: string; next: string }
export const STAGES: readonly Stage[] = [
  { id: 'essen', from: 0, name: 'Verdauen', next: '' },
  { id: 'leber', from: 4, name: 'Leberzucker', next: 'Die Leber übernimmt.' },
  { id: 'fett', from: 12, name: 'Fett zieht an', next: 'Das eigentliche Fasten beginnt.' },
  { id: 'ketone', from: 18, name: 'Ketone', next: 'Ketone kommen dazu.' },
];
export const stageAt = (h: number): Stage => STAGES.reduce((a, s) => (h >= s.from ? s : a), STAGES[0]!);

const pct = (v: number) => `${Math.round(v * 100)} %`;

/** Was gerade los ist, in ein, zwei Sätzen. */
export function nowText(h: number): string {
  if (h >= CAP) return `${CAP} Stunden reichen. Jetzt ist Essen dran.`;
  switch (stageAt(h).id) {
    case 'essen': return 'Magen und Darm arbeiten. Die Leber füllt ihren Zuckervorrat auf, das Fett bleibt fast verschlossen.';
    case 'leber': return `Vom Essen kommt ${h < 6.5 ? 'kaum noch etwas' : 'nichts mehr'}. Die Leber hält den Blutzucker und ist noch zu etwa ${pct(liver(h))} voll.`;
    case 'fett': return h < 13.5 ? `Hier beginnt das eigentliche Fasten: Der Fettabbau zieht jetzt an. Die Leber ist noch zu etwa ${pct(liver(h))} voll.` : `Der Fettabbau steigt in diesen Stunden am stärksten, gleitend und ohne Schalter. Die Leber ist noch zu etwa ${pct(liver(h))} voll.`;
    case 'ketone': return 'Die Leber macht aus Fett Ketone, einen Ersatzbrennstoff fürs Gehirn. Die übliche Marke von 0,5 mmol/l kommt im Schnitt um Stunde 21.';
  }
}

/** Was als Nächstes kommt und wann, bis zum Ziel. */
export function nextText(start: Date, h: number, goal: number): string {
  if (h >= CAP) return '';
  const next = STAGES.find((s) => s.from > h);
  if (next && next.from < goal) return `Als Nächstes in ${fmtDur((next.from - h) * 60)}, um ${clock(start.getTime() + next.from * 60 * MIN)}: ${next.next}`;
  if (h >= goal) return 'Ziel erreicht. Essen, sobald es passt.';
  const id = stageAt(h).id;
  return `So geht es weiter, noch ${fmtDur((goal - h) * 60)} bis zum Ziel.${id === 'fett' ? ' Ketone kämen ab etwa 18 Stunden.' : ''}`;
}

/** Zwei kurze Angaben für den Zeiger auf "Heute". */
export function pointer(h: number, goal: number): { now: string; next: string } {
  if (h >= CAP) return { now: 'Essenszeit', next: `${CAP} Stunden reichen` };
  const next = STAGES.find((s) => s.from > h), now = stageAt(h).name;
  if (next && next.from < goal) return { now, next: `in ${fmtDur((next.from - h) * 60)}: ${next.name}` };
  return { now, next: h >= goal ? 'Ziel erreicht' : `noch ${fmtDur((goal - h) * 60)} bis zum Ziel` };
}

export type TileId = 'hirn' | 'herz' | 'arm' | 'leber' | 'magen' | 'fett' | 'darm' | 'bein' | 'auto';
/** Was ein Feld im Bild bedeutet, zu dieser Stunde. */
export function tileText(id: TileId, h: number): string {
  const k = ketones(h).toFixed(1).replace('.', ',');
  switch (id) {
    case 'magen': return stomach(h) > 0.02 ? `Magen: Er gibt das Essen nach und nach an den Darm weiter. Nach vier bis fünf Stunden ist er meist leer.` : 'Magen: leer. Hunger kommt in Wellen und geht auch ohne Essen wieder weg.';
    case 'darm': return gut(h) > 0.02 ? 'Darm: Hier geht das Essen ins Blut, zuerst zur Leber.' : 'Darm: nichts mehr aufzunehmen.';
    case 'leber': return h < 4 ? 'Leber: Sie füllt gerade ihren Zuckervorrat. Am vollsten ist sie vier bis fünf Stunden nach dem Essen.' : `Leber: noch etwa ${pct(liver(h))}. Sie gibt pro Stunde rund 3 % ab. Leer ist sie auch nach ${CAP} Stunden nicht.`;
    case 'fett': return h < 4 ? 'Fett: Nach dem Essen hält Insulin den Speicher fast geschlossen.' : 'Fett: Je voller das Feld, desto mehr Fett wird abgebaut. Voll wäre der Stand nach 24 Stunden. Einen Schalter gibt es nicht, es wird jede Stunde etwas mehr.';
    case 'hirn': return `Hirn: Es lebt von Zucker, den liefert die Leber. Ketone im Blut: ungefähr ${k} mmol/l${h < 12 ? ', noch ohne Bedeutung' : ', das deckt erst wenige Prozent'}.`;
    case 'herz': return 'Herz: Es verbrennt ohnehin vor allem Fett.';
    case 'arm': case 'bein': return h < 4 ? 'Muskeln: Nach dem Essen nehmen sie Zucker auf und füllen ihren eigenen Vorrat.' : 'Muskeln: In Ruhe nehmen sie jetzt vor allem Fett. Ihren eigenen Zucker behalten sie, bis du dich bewegst.';
    case 'auto': return 'Autophagie, das Aufräumen in den Zellen: Beim Menschen hat niemand gemessen, ab welcher Stunde sie anzieht. Erste Hinweise gibt es bei 18 bis 20 Stunden an mehreren Tagen. Darum das Fragezeichen.';
  }
}

export interface Source { t: string; url: string }
export interface Fact { tile: TileId; when: string; to?: number; from: number; title: string; text: string; sure: 'gemessen' | 'gut belegt' | 'offen'; src: Source[] }
export const FACTS: readonly Fact[] = [
  { tile: 'magen', when: '0 bis 4 Stunden', to: 4, from: 0, title: 'Das Essen kommt an', sure: 'gut belegt', text: 'Zucker und Fett gehen ins Blut, Insulin hält den Fettabbau klein. Die Leber füllt sich, am vollsten ist sie nach vier bis fünf Stunden.', src: [{ t: 'Monnier 2009', url: 'https://diabetesjournals.org/care/article/32/suppl_2/S199/26598/' }, { t: 'Anfinsen 2024', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11576092/' }] },
  { tile: 'leber', when: '4 bis 12 Stunden', to: 12, from: 4, title: 'Die Leber versorgt dich', sure: 'gemessen', text: 'Sie gibt gleichmäßig Zucker ab, rund 3 % ihres Vorrats pro Stunde. Gemessen wurden 63 % nach 15 Stunden. Dass sie nach 12 oder 16 Stunden leer sei, stimmt nicht.', src: [{ t: 'Rothman 1991', url: 'https://www.science.org/doi/10.1126/science.1948033' }] },
  { tile: 'fett', when: '12 bis 18 Stunden', to: 18, from: 12, title: 'Fett zieht an', sure: 'gut belegt', text: 'Nach einer Nacht ohne Essen kommt je nach Kost ein Drittel bis zwei Drittel der Energie aus Fett. Zwischen 12 und 24 Stunden steigt der Fettabbau am stärksten, gleitend, ohne Schalter bei 16.', src: [{ t: 'Klein 1993', url: 'https://doi.org/10.1152/ajpendo.1993.265.5.E801' }, { t: 'Miles-Chan 2015', url: 'https://www.nature.com/articles/ijo201529' }, { t: 'Anton 2018', url: 'https://onlinelibrary.wiley.com/doi/full/10.1002/oby.22065' }] },
  { tile: 'hirn', when: 'ab etwa 18 Stunden', from: 18, title: 'Ketone kommen dazu', sure: 'gemessen', text: '0,5 mmol/l kamen im Schnitt nach 21 Stunden, mit Sport zu Beginn nach 17½. Die letzte Mahlzeit entscheidet mit: Bei Älteren war die Marke nach wenig Kohlenhydraten im Schnitt nach 12 Stunden da, nach vielen auch in 24 Stunden nicht.', src: [{ t: 'Deru 2021', url: 'https://journals.lww.com/acsm-msse/Fulltext/2021/09000/The_Effects_of_Exercise_on___Hydroxybutyrate.21.aspx' }, { t: 'Studie mit Shakes 2025', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11998415/' }] },
  { tile: 'auto', when: 'Zeitpunkt unbekannt', from: 18, title: 'Autophagie', sure: 'offen', text: 'Zellen bauen Altes ab und verwerten es neu. In Tieren verstärkt Fasten das deutlich. Beim Menschen gibt es nur Hinweise: Ein beteiligtes Gen war nach vier Tagen mit je 18 Stunden um 22 % aktiver. Nach sechs Monaten mit drei 20-Stunden-Tagen pro Woche lief das Aufräumen in Blutzellen stärker.', src: [{ t: 'Jamshed 2019', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6627766/' }, { t: 'Bensalem 2025', url: 'https://physoc.onlinelibrary.wiley.com/doi/full/10.1113/JP287938' }] },
];
