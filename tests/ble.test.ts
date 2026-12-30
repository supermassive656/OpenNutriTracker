// Die Bluetooth-Schicht gegen eine nachgebaute Waage: suchen, verbinden, wiegen, trennen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as P from '../src/scale/protocol';
import { SimScale } from '../src/scale/sim';
import type { SimOpts } from '../src/scale/sim';

const keys = { cak: '000102030405060708090a0b0c0d0e0f', c1: '101112131415161718191a1b1c1d1e1f', c2: '202122232425262728292a2b2c2d2e2f' };
const HERE = 'AA:BB:CC:00:11:22', user = { male: true, age: 40, height: 180, kg: 86 };

/** Verhält sich wie der Funk eines Handys: Die Waage sendet, solange jemand draufsteht. */
const air = {
  adv: [] as { deviceId: string; name?: string; data?: string }[], sim: null as SimScale | null, opts: {} as Partial<SimOpts>,
  on: true, refuse: 0, failListen: '', silentWrite: '', calls: [] as string[], timer: undefined as ReturnType<typeof setInterval> | undefined, lost: null as (() => void) | null,
};
const dv = (d: Uint8Array) => new DataView(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) as ArrayBuffer), u8 = (d: DataView) => new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));

vi.mock('@capacitor-community/bluetooth-le', () => ({
  ScanMode: { SCAN_MODE_LOW_LATENCY: 2 },
  BleClient: {
    initialize: async () => undefined, isEnabled: async () => air.on, requestEnable: async () => { throw new Error('nein'); },
    requestLEScan: async (_o: unknown, cb: (r: unknown) => void) => {
      air.calls.push('suche'); let i = 0;
      air.timer = setInterval(() => { const a = air.adv[i++ % Math.max(1, air.adv.length)]; if (a) cb({ device: { deviceId: a.deviceId, name: a.name }, localName: a.name, rssi: -60, ...(a.data ? { manufacturerData: { 637: dv(new TextEncoder().encode(a.data)) } } : {}) }); }, 2);
    },
    stopLEScan: async () => { air.calls.push('suche aus'); clearInterval(air.timer); },
    connect: async (id: string, lost: () => void) => {
      air.calls.push('verbinden'); if (air.refuse-- > 0) throw new Error('status 133');
      air.lost = lost; air.sim = new SimScale({ mac: id, keys, kg: 91.3, ohm: 480, fat: 27.5, ...air.opts }); air.sim.onDrop = lost;
    },
    disconnect: async () => { air.calls.push('trennen'); },
    getServices: async () => {
      const by = new Map<string, string[]>();
      for (const [s, c] of [...P.NOTIFY.map(([s, c]) => [s, c] as const), [P.SVC.user, P.CHR.userInfo] as const]) by.set(s, [...(by.get(s) ?? []), c]);
      return [...by].map(([uuid, cs]) => ({ uuid: uuid.toUpperCase(), characteristics: [...new Set(cs)].map((c) => ({ uuid: c, properties: { write: c !== P.CHR.manager, writeWithoutResponse: c === P.CHR.manager }, descriptors: [] })) }));
    },
    getMtu: async () => 247,
    startNotifications: async (_i: string, s: string, c: string, cb: (d: DataView) => void) => { if (c === air.failListen) throw new Error('descriptor'); await air.sim!.listen(s, c, (d) => cb(dv(d))); },
    write: async (_i: string, s: string, c: string, d: DataView) => { await air.sim!.write(s, c, u8(d)); if (c === air.silentWrite) throw new Error('Write timeout.'); },
    writeWithoutResponse: async (_i: string, s: string, c: string, d: DataView) => { air.calls.push('ohne Antwort'); await air.sim!.write(s, c, u8(d)); },
  },
}));
const { WAIT, weigh } = await import('../src/scale/ble');
Object.assign(WAIT, { find: 400, other: 60, settle: 1, again: 1, listen: 0, before: 0, after: 0 });

beforeEach(() => { clearInterval(air.timer); Object.assign(air, { adv: [{ deviceId: 'FF:FF:FF:00:00:01', name: 'Fernseher' }, { deviceId: HERE, name: 'HUAWEI HEM-B19-122' }], sim: null, opts: {}, on: true, refuse: 0, failListen: '', silentWrite: '', calls: [], lost: null }); });
const go = (o: { mac?: string; signal?: AbortSignal } = {}) => { const phases: string[] = [], log: string[] = [], live: number[] = []; return { phases, log, live, done: weigh({ keys, user, onPhase: (p) => phases.push(p), onLive: (r) => live.push(r.kg), onLog: (l) => log.push(l), signal: new AbortController().signal, ...o }) }; };

describe('Bluetooth', () => {
  it('findet die Waage unter anderen Geräten und wiegt', async () => {
    const x = go(), r = await x.done;
    expect(r).toMatchObject({ mac: HERE, reading: { kg: 91.3 } });
    expect(x.phases.slice(0, 3)).toEqual(['suchen', 'verbinden', 'anmelden']); expect(x.phases.at(-1)).toBe('fertig');
    expect(air.calls.filter((c) => c !== 'ohne Antwort')).toEqual(['suche', 'suche aus', 'verbinden', 'trennen']); expect(air.calls).toContain('ohne Antwort');
    expect(x.log.join('\n')).not.toMatch(/AA:BB|0001020304/i);
  });
  it('erkennt sie auch, wenn das Modell nur in den Herstellerdaten steht', async () => {
    air.adv = [{ deviceId: HERE, data: 'HEM-B19' }]; expect((await go().done).mac).toBe(HERE);
  });
  it('versucht es nach einer abgelehnten Verbindung noch einmal', async () => {
    air.refuse = 2; expect((await go().done).reading.kg).toBe(91.3); expect(air.calls.filter((c) => c === 'verbinden')).toHaveLength(3);
  });
  it('gibt nach drei Ablehnungen auf und sagt, was zu tun ist', async () => {
    air.refuse = 9; await expect(go().done).rejects.toThrow('noch einmal drauf'); expect(air.calls.at(-1)).toBe('trennen');
  });
  it('nimmt die gemerkte Adresse sofort, eine neue erst nach ein paar Sekunden', async () => {
    let t = Date.now(); expect((await go({ mac: HERE.toLowerCase() }).done).mac).toBe(HERE); const quick = Date.now() - t;
    t = Date.now(); const x = go({ mac: '11:22:33:44:55:66' }); expect((await x.done).mac).toBe(HERE); expect(Date.now() - t).toBeGreaterThanOrEqual(60); expect(quick).toBeLessThan(400);
    expect(x.log[0]).toContain('andere Adresse als zuletzt');
  });
  it('kommt mit einer fehlenden Bestätigung und einer verweigerten Meldung zurecht', async () => {
    air.silentWrite = P.CHR.userInfo; air.failListen = P.CHR.history; expect((await go().done).reading.kg).toBe(91.3);
  });
  it('sagt, dass niemand auf der Waage steht', async () => {
    air.adv = []; await expect(go().done).rejects.toThrow('Keine Waage gefunden'); expect(air.calls).toEqual(['suche', 'suche aus']);
  });
  it('hört beim Abbrechen sofort auf zu suchen', async () => {
    air.adv = []; const c = new AbortController(), p = go({ signal: c.signal }).done; setTimeout(() => c.abort(), 20);
    await expect(p).rejects.toThrow('Abgebrochen'); expect(air.calls).toEqual(['suche', 'suche aus']);
  });
  it('meldet ausgeschaltetes Bluetooth', async () => { air.on = false; await expect(go().done).rejects.toThrow('Bluetooth ist aus.'); });
});
