// Silvester: Feuerwerk über den Häusern. Reine Rechnung, damit es sich ohne Handy und ohne Warten bis Mitternacht prüfen lässt.
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (a: number, b: number) => { let x = Math.imul((a * 7919 + b * 104729) ^ 0x5bd1e995, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

/** Wie viel gerade in die Luft geht, 0 bis 1. Nur in der Nacht vom 31. Dezember auf den 1. Januar. */
export function silvester(d: Date): number {
  const alt = d.getMonth() === 11 && d.getDate() === 31; if (!alt && !(d.getMonth() === 0 && d.getDate() === 1)) return 0;
  const t = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 - (alt ? 24 : 0); if (t < -7 || t > 3) return 0; // Stunden seit Mitternacht
  // Abends einzelne Raketen, kurz vor zwölf wird es unruhig, dann alles auf einmal, und gegen drei ist Ruhe
  return t < 0 ? 0.04 + 0.10 * sm(-3, -0.4, t) + 0.16 * sm(-0.25, 0, t) : 1 - 0.55 * sm(0.3, 0.75, t) - 0.38 * sm(0.75, 2, t) - 0.07 * sm(2.2, 3, t);
}

/** x und y wie im Bild (0 = Mitte, Horizont), Sekunden seit dem Platzen (negativ: steigt noch), Größe, Farbe, Zufallszahl */
export interface Rakete { x: number; y: number; t: number; r: number; farbe: readonly [number, number, number]; z: number }
export const PLAETZE = 14, STEIGT = 0.8, BRENNT = 2.6;
/** Gold überwiegt, dazu Rot, Grün, Eisblau, Violett */
const FARBEN: readonly (readonly [number, number, number])[] = [[1, 0.62, 0.22], [1, 0.70, 0.34], [1, 0.55, 0.16], [1, 0.20, 0.16], [0.30, 1, 0.52], [0.45, 0.78, 1], [0.78, 0.42, 1], [1, 0.90, 0.78]];

/** Was in diesem Augenblick am Himmel ist. Jeder Platz schießt für sich, so gibt es nie mehr als PLAETZE auf einmal. */
export function raketen(zeit: number, menge: number): Rakete[] {
  if (menge <= 0) return []; const o: Rakete[] = [];
  for (let i = 0; i < PLAETZE; i++) {
    const T = 3.5 + 1.9 * rnd(i, 1), s = zeit + 40 * rnd(i, 2), k = Math.floor(s / T), t = s - k * T - STEIGT; if (t > BRENNT || rnd(i + 31, k) > menge) continue;
    // Jede zweite ist weit weg und platzt zwischen und neben den Häusern. Die großen stehen rechts, links steht die Uhr.
    const a = rnd(k, i + 3), b = rnd(k, i + 57), nah = i % 2 === 0;
    o.push({ x: nah ? 0.04 + 0.54 * a : -0.64 + 1.28 * a, y: nah ? 0.72 + 0.42 * b : 0.24 + 0.36 * b, t, r: nah ? 0.17 + 0.17 * rnd(k, i + 91) ** 1.6 : 0.055 + 0.065 * rnd(k, i + 91), farbe: FARBEN[Math.floor(rnd(k, i + 13) * FARBEN.length)]!, z: rnd(k, i + 7) });
  }
  return o;
}
