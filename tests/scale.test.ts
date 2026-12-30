import { describe, expect, it } from 'vitest';
import * as P from '../src/scale/protocol';
import { Weighing, ScaleError } from '../src/scale/session';
import { SimScale } from '../src/scale/sim';

// Diese beiden Werte und die Aufzeichnung stehen so in openScales eigener Testsuite.
const C1 = 'CA4946D061C9FE534F6044F930EBB69B', C2 = 'FBCE6E2B4BAF80ED969BA26B4A4B9325';
const keys = { cak: '000102030405060708090a0b0c0d0e0f', c1: C1, c2: C2 };
const mac = '38:1E:C7:66:08:D3';
const user = { male: true, age: 40, height: 180, kg: 86 };
const fast = { auth: 200, manager: 50, user: 50, poll: 20, polls: 20, grace: 100 };

describe('echte Aufzeichnung einer Scale 3', () => {
  const join = (reply: boolean, ...f: string[]) => { const c = new P.Collector(reply); let r = null; for (const x of f) r = c.feed(P.fromHex(x)); return r!; };
  const root = P.rootKey(P.fromHex(C1), P.fromHex(C2), mac);
  it('leitet den Hauptschlüssel ab', () => expect(P.toHex(root)).toBe('d680f0f3b50576a74c8815653e8b7243'));
  it('entschlüsselt Sitzungsschlüssel und Messung', () => {
    const w = join(false, 'dc12203b033efce70954e24a3a06ac75603b418e', 'dc12218a68cb34e5250a6c185813b62e6958c13f', 'dc0522a49ddc06');
    expect(w.encrypted).toBe(true);
    const work = P.decrypt(w.data, root);
    expect(P.toHex(work)).toBe('36697370363671706d64386733696b62');
    const m = join(true, 'cd1220ddae5ad500d352ad002d9ab60055a313f1', 'cd12216d4c5b1e4fa529d8fc4225d8db8b3726b3', 'cd0f222285c5b012308c6ee4a7829efa52');
    const r = P.reading(P.decrypt(m.data, work))!;
    expect(r).toMatchObject({ kg: 86.25, fat: 30.1, ohm: 509.8, hr: 97 });
    expect(r.at!.getFullYear()).toBe(2026);
  });
  it('baut dieselben Rahmen wie die Huawei-App', () => {
    const w = join(false, 'dc12203b033efce70954e24a3a06ac75603b418e', 'dc12218a68cb34e5250a6c185813b62e6958c13f', 'dc0522a49ddc06');
    expect(P.frames(w.data, true).map(P.toHex)).toEqual(['dc12203b033efce70954e24a3a06ac75603b418e', 'dc12218a68cb34e5250a6c185813b62e6958c13f', 'dc0522a49ddc06']);
  });
});

describe('Rahmen', () => {
  it('verwirft beschädigte Rahmen', () => {
    const f = P.frames(Uint8Array.of(1, 2, 3), false, true)[0]!; f[3] = 9;
    expect(new P.Collector().feed(f)).toBeNull();
  });
  it('übersteht einen fehlenden Mittelteil', () => {
    const c = new P.Collector(), [a, , z] = P.frames(new Uint8Array(40), false, true), again = P.frames(new Uint8Array(40).fill(7), false, true);
    c.feed(a!); expect(c.feed(z!)).toBeNull();
    let r = null; for (const x of again) r = c.feed(x);
    expect(r!.data.every((b) => b === 7)).toBe(true);
  });
  it('erkennt nur die Scale 3', () => {
    expect(P.isScale3('HUAWEI HEM-B19-8D3')).toBe(true);
    expect(P.isScale3('HUAWEI Scale 3')).toBe(true);
    expect(P.isScale3('HUAWEI Scale 3 Pro')).toBe(false);
    expect(P.isScale3(undefined)).toBe(false);
  });
});

const weigh = (sim: SimScale, o: Partial<ConstructorParameters<typeof Weighing>[1]> = {}) => {
  const w = new Weighing(sim, { mac, keys, user, timing: fast, ...o });
  sim.onDrop = () => w.dropped();
  return w.run();
};

describe('ganze Wiegung gegen eine simulierte Waage', () => {
  it('liefert Gewicht, Fett und Widerstand', async () => {
    const live: number[] = [], phases: string[] = [];
    const sim = new SimScale({ mac, keys, kg: 91.35, fat: 24.2, ohm: 480 });
    const r = await weigh(sim, { onLive: (x) => live.push(x.kg), onPhase: (p) => phases.push(p) });
    expect(r).toMatchObject({ kg: 91.35, fat: 24.2, ohm: 480, hr: 61 });
    expect(live.length).toBeGreaterThan(3);
    expect(phases).toEqual(['anmelden', 'profil', 'messen', 'fertig']);
    expect([sim.user![62], sim.user![63], sim.user![64]]).toEqual([1, 40, 180]);
  });
  it('nimmt das Zusatzbyte neuer Firmware hin', async () => {
    expect((await weigh(new SimScale({ mac, keys, kg: 80, ohm: 500, extraByte: true }))).kg).toBe(80);
  });
  it('nimmt mit Socken das reine Gewicht', async () => {
    const r = await weigh(new SimScale({ mac, keys, kg: 99.9 }));
    expect(r.kg).toBe(99.9); expect(r.ohm).toBeUndefined();
  });
  it('fragt nach, wenn die Waage nur "fertig" meldet', async () => {
    expect((await weigh(new SimScale({ mac, keys, kg: 77.7, ohm: 400, statusOnly: true }))).kg).toBe(77.7);
  });
  it('nennt einen falschen CAK beim Namen', async () => {
    const e = await weigh(new SimScale({ mac, keys: { ...keys, cak: 'ff'.repeat(16) }, kg: 80 })).catch((x) => x);
    expect(e).toBeInstanceOf(ScaleError); expect(e.code).toBe('schluessel');
  });
  it('meldet Verbindungsabbruch statt zu hängen', async () => {
    for (const dropAfter of ['anmelden', 'messen'] as const) {
      const e = await weigh(new SimScale({ mac, keys, kg: 80, ohm: 500, steps: 50, dropAfter })).catch((x) => x);
      expect(e.code).toBe('verbindung');
    }
  });
  it('lässt sich abbrechen', async () => {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 30);
    const e = await weigh(new SimScale({ mac, keys, kg: 80, steps: 1e6 }), { signal: ac.signal }).catch((x) => x);
    expect(e.code).toBe('verbindung');
  });
});
