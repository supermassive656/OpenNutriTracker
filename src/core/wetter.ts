// Das Wetter im Foto erzählt den Tag. Es bewertet nicht: Jedes Wetter ist ein schönes Bild,
// und jedes hat genau einen Grund, den die App beim Antippen nennt.
import type { State } from './state';
import type { Wetter } from './stimmung';
import { nights } from './sleep';
import { daily, trendAt } from './trend';
import { addDays, dayKey, fmtDur, int, kg } from './time';

export interface Grund { id: 'luft' | 'wasser' | 'wind' | 'wolken'; wort: string; text: string }
export interface WetterTag extends Wetter { gruende: Grund[] }

const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const zufall = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return (Math.imul(h, 0x2c1b3c6d) >>> 0) / 4294967296; };
/** So viel Wasser schwankt auf der Waage ohnehin von Tag zu Tag (kg). Erst darüber gibt es Niederschlag. */
const RUHIG = 0.4;

export function wetter(s: State, t: Date): WetterTag {
  const day = dayKey(t), h = t.getHours() + t.getMinutes() / 60, g: Grund[] = [], monat = t.getMonth();
  // Nacht -> Luft. Nach einer kurzen Nacht liegt vormittags Nebel, am Nachmittag ist er weg.
  const n = s.modules.schlaf ? nights(s.sleep, day, 1)[0] : null; let nebel = 0, dunst = 0.1;
  if (n) {
    const kurz = sm(7.1, 4.6, n.min / 60), weg = h < 4 ? 0 : 1 - sm(11.5, 16, h); nebel = 0.78 * kurz * weg; dunst = 0.1 + 0.35 * kurz * weg;
    g.push(kurz > 0.08 ? { id: 'luft', wort: weg > 0.05 ? 'Nebel' : 'Der Nebel ist weg', text: `Die Nacht hatte ${fmtDur(n.min)}. Unter 7 Stunden liegt vormittags Nebel, je kürzer, desto dichter.` } : { id: 'luft', wort: 'Klare Luft', text: `Die Nacht hatte ${fmtDur(n.min)}.` });
  }
  // Waage gegen Trend -> Niederschlag. Ein Sprung nach oben ist fast immer Wasser, also fällt Wasser vom Himmel.
  const pts = daily(s.weights), heute = pts.find((p) => p.day === day), alt = trendAt(addDays(day, -1), pts.filter((p) => p.day < day)); let regen = 0, schnee = 0;
  if (heute && alt && pts.length > 2) {
    const mehr = heute.kg - alt.kg, k = sm(RUHIG, 1.5, mehr) * 0.65 + (mehr > RUHIG ? 0.3 : 0);
    if (k > 0) {
      const winter = monat === 11 || monat < 2; if (winter) schnee = k; else regen = k;
      g.push({ id: 'wasser', wort: winter ? 'Schnee' : 'Regen', text: `Die Waage zeigt ${kg(mehr)} kg mehr als der Trend. In einem Tag ist das fast immer Wasser und Essen im Bauch, kein Fett.` });
    } else if (mehr < -RUHIG) g.push({ id: 'wasser', wort: 'Trocken', text: `Die Waage zeigt ${kg(-mehr)} kg weniger als der Trend. Auch das ist vor allem Wasser.` });
  }
  // Schritte -> Wind, vormittags noch die von gestern
  const st = s.steps[day] ?? 0, ge = s.steps[addDays(day, -1)] ?? 0, frueh = h < 12 && ge > st, x = frueh ? ge : st; let wind = 0.1;
  if (x > 0) { wind = 0.08 + 0.72 * Math.min(1.1, x / 9000); g.push({ id: 'wind', wort: x < 2500 ? 'Windstill' : x < 7000 ? 'Leichter Wind' : 'Frischer Wind', text: `${int(x)} Schritte ${frueh ? 'gestern' : 'heute'}. Je mehr du gehst, desto mehr Wind.` }); }
  // Wolken: Zufall, jeden Tag anders, über den Tag langsam wandernd
  const w0 = zufall(day), w1 = zufall(addDays(day, 1)), lauf = w0 + (w1 - w0) * sm(18, 28, h < 4 ? h + 24 : h); let wolken = 0.62 * lauf ** 1.6;
  wolken = Math.max(wolken, (regen + schnee) * 0.9, nebel > 0.25 ? 0.35 : 0); g.push({ id: 'wolken', wort: wolken < 0.15 ? 'Wolkenlos' : wolken < 0.5 ? 'Ein paar Wolken' : 'Viele Wolken', text: 'Die kommen von allein. Jeden Tag anders, ohne Bedeutung.' });
  return { wolken: Math.min(1, wolken), nebel, regen, schnee, wind, dunst, gruende: g };
}

/** Anteil der Nachbarn, die noch Licht haben. */
export function wach(h: number, dunkel: number): number {
  if (dunkel < 0.3) return 0.06 * dunkel;
  const x = h < 4 ? h + 24 : h; return x < 5.5 ? 0.05 : x < 9 ? 0.34 : x < 22 ? 0.52 : x < 23 ? 0.40 : x < 24 ? 0.27 : x < 25.5 ? 0.14 : 0.06;
}
