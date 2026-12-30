import { describe, expect, it } from 'vitest';
import { CAP, FACTS, STAGES, fat, gut, ketones, liver, nextText, nowText, pointer, stageAt, stomach, tileText } from '../src/core/stages';
import type { TileId } from '../src/core/stages';
import { bands, mapTiles, tiles } from '../src/ui/acht';

describe('Was beim Fasten passiert', () => {
  it('trifft die Messwerte der Studien', () => {
    expect(liver(4)).toBe(1); expect(liver(15)).toBeCloseTo(251 / 396, 6); // Rothman 1991
    expect(Math.round(liver(16) * 100)).toBe(60); expect(liver(CAP)).toBeGreaterThan(0.45);
    expect(ketones(21)).toBe(0.5); expect(ketones(12)).toBeGreaterThanOrEqual(0.1); expect(ketones(12)).toBeLessThanOrEqual(0.2); // Deru 2021, Nacht ohne Essen
    expect(fat(2)).toBeLessThan(fat(0)); expect(fat(24) - fat(12)).toBeCloseTo(0.38, 6); expect(stomach(5)).toBe(0); expect(gut(7)).toBe(0);
  });
  it('steigt und fällt gleitend, ohne Sprung', () => { for (const f of [liver, stomach, gut, fat, ketones]) for (let h = 0; h < CAP; h += 0.1) expect(Math.abs(f(h + 0.1) - f(h))).toBeLessThan(0.05); });
  it('wechselt bei 4, 12 und 18 Stunden den Abschnitt', () => { expect([0, 3.9, 4, 11.9, 12, 17.9, 18, 30].map((h) => stageAt(h).id)).toEqual(['essen', 'essen', 'leber', 'leber', 'fett', 'fett', 'ketone', 'ketone']); expect(STAGES.map((s) => s.from)).toEqual([0, 4, 12, 18]); });
  it('nennt das Nächste mit Uhrzeit, aber nur bis zum Ziel', () => {
    const t = new Date('2026-12-30T20:00:00');
    expect(nextText(t, 1.5, 16)).toBe('Als Nächstes in 2 h 30, um 00:00: Die Leber übernimmt.'); expect(nextText(t, 11, 16)).toBe('Als Nächstes in 1 h, um 08:00: Das eigentliche Fasten beginnt.');
    expect(nextText(t, 13, 16)).toBe('So geht es weiter, noch 3 h bis zum Ziel. Ketone kämen ab etwa 18 Stunden.'); expect(nextText(t, 13, 20)).toMatch(/^Als Nächstes in 5 h, um 14:00: Ketone/); expect(nextText(t, 16.2, 16)).toBe('Ziel erreicht. Essen, sobald es passt.');
    expect(pointer(2, 16)).toEqual({ now: 'Verdauen', next: 'in 2 h: Leberzucker' }); expect(pointer(14, 16)).toEqual({ now: 'Fett zieht an', next: 'noch 2 h bis zum Ziel' });
  });
  it('belohnt nach 20 Stunden nichts mehr', () => { expect(nowText(CAP)).toBe('20 Stunden reichen. Jetzt ist Essen dran.'); expect(nextText(new Date(), 23, 16)).toBe(''); expect(pointer(23, 16).now).toBe('Essenszeit'); });
  it('verspricht bei Autophagie nichts', () => { const f = FACTS.find((x) => x.title === 'Autophagie')!; expect(f.sure).toBe('offen'); expect(tileText('auto', 19)).toMatch(/niemand gemessen/); for (let h = 0; h < 24; h++) expect(nowText(h)).not.toMatch(/Autophagie/); });
  it('hat zu jedem Abschnitt eine Quelle und zu jedem Feld eine Erklärung', () => {
    expect(FACTS.every((f) => f.src.length > 0 && f.src.every((s) => s.url.startsWith('https://')))).toBe(true);
    for (const id of ['hirn', 'herz', 'arm', 'leber', 'magen', 'fett', 'darm', 'bein', 'auto'] as TileId[]) for (const h of [1, 8, 14, 19]) expect(tileText(id, h).length).toBeLessThan(215);
  });
});
describe('Das Bild dazu', () => {
  it('passt auf schmale und breite Handys, ohne dass sich Felder überdecken', () => {
    for (const w of [160, 180, 206, 240]) for (const l of [tiles(w).map((t) => ({ ...t, s: 30 })), mapTiles(w).map((t) => ({ ...t, s: 24 }))]) l.forEach((a, i) => { expect(a.x).toBeGreaterThanOrEqual(-2); expect(a.x + a.s).toBeLessThanOrEqual(w + 2); l.slice(i + 1).forEach((b) => expect(a.x + a.s <= b.x || b.x + b.s <= a.x || a.y + a.s <= b.y || b.y + b.s <= a.y, `${w}: ${a.id} ${b.id}`).toBe(true)); });
  });
  it('wird von Nacht zu Morgen heller', () => { const sum = (h: number) => bands(h).flatMap((c) => (c.match(/\d+/g) ?? []).map(Number)).reduce((a, b) => a + b, 0); for (let h = 0; h < 18; h++) expect(sum(h + 1)).toBeGreaterThan(sum(h)); });
});
