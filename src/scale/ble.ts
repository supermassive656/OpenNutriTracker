// Findet die Waage per Bluetooth und führt eine Wiegung durch.
import { BleClient, ScanMode } from '@capacitor-community/bluetooth-le';
import type { ScanResult } from '@capacitor-community/bluetooth-le';
import type { Reading, ScaleUser } from './protocol';
import { isScale3 } from './protocol';
import type { Keys, Link, Phase } from './session';
import { ScaleError, Weighing } from './session';

export type LivePhase = 'suchen' | 'verbinden' | Phase;

export interface WeighOpts {
  mac?: string; keys: Keys; user: ScaleUser;
  onPhase: (p: LivePhase) => void; onLive: (r: Reading) => void;
  signal: AbortSignal; onLog?: (line: string) => void;
}

let ready = false;
async function init(): Promise<void> {
  if (!ready) {
    try { await BleClient.initialize({ androidNeverForLocation: true }); ready = true; }
    catch { throw new ScaleError('Ohne die Freigabe „Geräte in der Nähe“ findet die App die Waage nicht.', 'verbindung'); }
  }
  if (!(await BleClient.isEnabled())) {
    await BleClient.requestEnable().catch(() => undefined);
    if (!(await BleClient.isEnabled())) throw new ScaleError('Bluetooth ist aus.', 'verbindung');
  }
}

const text = (d: DataView | undefined) => (d ? Array.from({ length: d.byteLength }, (_, i) => { const c = d.getUint8(i); return c > 31 && c < 127 ? String.fromCharCode(c) : ' '; }).join('') : '');
/** Name, Hersteller- und Dienstdaten: Das Modell kann in jedem davon stehen. */
const looksRight = (r: ScanResult) =>
  [r.localName, r.device.name, ...Object.values(r.manufacturerData ?? {}).map(text), ...Object.values(r.serviceData ?? {}).map(text)].some((x) => isScale3(x));

/** Wartezeiten in ms. Nur die Tests drehen daran. */
export const WAIT = { find: 75_000, other: 8000, settle: 800, again: 1800, listen: 160, before: 100, after: 30 };

async function find(mac: string | undefined, signal: AbortSignal, log?: (l: string) => void): Promise<string> {
  let stop = () => {};
  const t0 = Date.now();
  try {
    return await new Promise<string>((res, rej) => {
      const t = setTimeout(() => rej(new ScaleError('Keine Waage gefunden. Sie funkt nur, solange jemand draufsteht. Läuft Huawei Health oder openScale noch? Dann hält die andere App die Verbindung.', 'zeit')), WAIT.find);
      const abort = () => rej(new ScaleError('Abgebrochen', 'zeit'));
      stop = () => { clearTimeout(t); signal.removeEventListener('abort', abort); };
      signal.addEventListener('abort', abort);
      if (signal.aborted) return abort();
      BleClient.requestLEScan({ scanMode: ScanMode.SCAN_MODE_LOW_LATENCY, allowDuplicates: true }, (r) => {
        const known = !!mac && r.device.deviceId.toUpperCase() === mac.toUpperCase();
        // Meldet sich die gemerkte Adresse nicht, zählt nach ein paar Sekunden wieder das Modell: neue Batterien, neues Gerät.
        if (!known && (!looksRight(r) || (mac && Date.now() - t0 < WAIT.other))) return;
        log?.(`gefunden: ${r.localName ?? r.device.name ?? 'ohne Namen'}, Signal ${r.rssi ?? '?'}${mac && !known ? ', andere Adresse als zuletzt' : ''}`); res(r.device.deviceId);
      }).catch(rej);
    });
  } finally { stop(); await BleClient.stopLEScan().catch(() => undefined); }
}

const rest = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const view = (d: Uint8Array) => new DataView(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) as ArrayBuffer);

export async function weigh(o: WeighOpts): Promise<{ reading: Reading; mac: string }> {
  await init();
  o.onPhase('suchen');
  const id = await find(o.mac, o.signal, o.onLog);
  o.onPhase('verbinden');
  let session: Weighing | null = null, gone = false;
  const lost = () => { gone = true; o.onLog?.('getrennt'); session?.dropped(); };
  try {
    // Dieselben Pausen wie in openScale, das mit dieser Waage nachweislich läuft: Sie mag es gemächlich.
    await rest(WAIT.settle);
    // Der erste Versuch scheitert auf Android gern grundlos, der zweite klappt.
    for (let i = 0; ; i++) {
      gone = false;
      try { await BleClient.connect(id, lost, { timeout: 12_000 }); break; }
      catch (e) { o.onLog?.(`Verbindung ${i + 1}: ${String((e as Error)?.message ?? e).slice(0, 80)}`); await BleClient.disconnect(id).catch(() => undefined); if (i >= 2 || o.signal.aborted) throw new ScaleError('Die Waage lässt sich nicht verbinden. Steig ab und noch einmal drauf.', 'verbindung'); await rest(WAIT.again); }
    }
    const have = new Map((await BleClient.getServices(id)).flatMap((s) => s.characteristics.map((c) => [`${s.uuid}|${c.uuid}`.toLowerCase(), c.properties] as const)));
    o.onLog?.(`verbunden, ${have.size} Merkmale, MTU ${await BleClient.getMtu(id).catch(() => '?')}`);
    const link: Link = {
      has: (s, c) => have.has(`${s}|${c}`),
      listen: async (s, c, cb) => { await BleClient.startNotifications(id, s, c, (d) => cb(new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength))), { timeout: 2500 }); await rest(WAIT.listen); },
      write: async (s, c, d) => {
        await rest(WAIT.before);
        const p = have.get(`${s}|${c}`), quiet = p && !p.write && p.writeWithoutResponse;
        // Eine ausgebliebene Bestätigung ist kein Abbruch, solange die Verbindung steht.
        try { await (quiet ? BleClient.writeWithoutResponse(id, s, c, view(d), { timeout: 2500 }) : BleClient.write(id, s, c, view(d), { timeout: 2500 })); } catch (e) { o.onLog?.(`schreiben: ${String((e as Error)?.message ?? e).slice(0, 80)}`); if (gone) throw e; }
        await rest(WAIT.after);
      },
    };
    session = new Weighing(link, { mac: id, keys: o.keys, user: o.user, onPhase: o.onPhase, onLive: o.onLive, onLog: o.onLog, signal: o.signal });
    return { reading: await session.run(), mac: id };
  } finally { await BleClient.disconnect(id).catch(() => undefined); }
}
