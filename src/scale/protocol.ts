// Funkprotokoll der HUAWEI Scale 3 ("Hagrid" / WSP).
// Portiert aus openScale (HuaweiHagridWspLib.kt) und hacs-huawei-scale, beide GPL-3.0.
// Die Schlüssel CAK, C1 und C2 kommen immer von außen, nie aus diesem Quelltext.
import { ctr } from '@noble/ciphers/aes.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { hmac } from '@noble/hashes/hmac.js';

const u16id = (v: string) => `0000${v}-0000-1000-8000-00805f9b34fb`;
export const SVC = { user: u16id('181c'), time: u16id('1805'), body: u16id('181b'), weight: u16id('181d') };
export const CHR = {
  requestAuth: '02b2a08e-f8b0-4047-b1fd-f4e0efeee679',
  authToken: '32330a04-15d9-421a-91c5-2a2d5c7525c9',
  workKey: 'a3d330f8-b84f-4f48-a78c-f8d1e33b597a',
  bind: '42596cbe-d291-4da3-8ca6-d1ae5d1c9174',
  userInfo: '8cc61d7d-66c0-4802-89c3-38c5a163592e',
  manager: '4338c65e-ed8e-4085-bbea-a25e33ca6b54',
  time: u16id('2a2b'),
  product: '75143e79-f878-4a00-a628-edc40509de7e',
  version: '1f5d3d5c-496d-4290-af03-c7a8d5419741',
  poll: 'bfc36f6e-4150-4a4b-9052-3d359e52962e',
  result: 'ba216311-1787-472b-bef6-3eb29e62293e',
  bodyComp: u16id('2a9c'),
  weight: u16id('2a9d'),
  realtime: '46797c17-d639-488d-9476-4789e8472878',
  history: '0212f42a-5f19-4bc1-ba52-d7ec7ccb71a4',
} as const;

export type Kind = 'requestAuth' | 'authToken' | 'workKey' | 'userInfo' | 'manager' | 'time' | 'product' | 'version' | 'status' | 'realtime' | 'history';
export const NOTIFY: [string, string, Kind][] = [
  [SVC.user, CHR.requestAuth, 'requestAuth'], [SVC.user, CHR.authToken, 'authToken'], [SVC.user, CHR.workKey, 'workKey'],
  [SVC.user, CHR.bind, 'realtime'], [SVC.user, CHR.userInfo, 'userInfo'], [SVC.user, CHR.manager, 'manager'],
  [SVC.time, CHR.time, 'time'], [SVC.time, CHR.product, 'product'], [SVC.time, CHR.version, 'version'],
  [SVC.time, CHR.poll, 'status'], [SVC.time, CHR.result, 'status'],
  [SVC.body, CHR.bodyComp, 'realtime'], [SVC.weight, CHR.weight, 'realtime'],
  [SVC.body, CHR.realtime, 'realtime'], [SVC.body, CHR.history, 'history'],
];

// --- Bytes -------------------------------------------------------------
export const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export const isKey = (h: string | undefined) => !!h && /^[0-9a-fA-F]{32}$/.test(h);
export const concat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const ascii = (s: string) => new TextEncoder().encode(s);
const eq = (a: Uint8Array, b: Uint8Array) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!; return d === 0; };

// --- Rahmen ------------------------------------------------------------
export function crcXmodem(d: Uint8Array): number {
  let c = 0;
  for (const b of d) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; }
  return c;
}
export function crcModbus(d: Uint8Array): number {
  let c = 0xffff;
  for (const b of d) { c ^= b; for (let i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xa001 : c >> 1; }
  return c & 0xffff;
}

/** Zerlegt in Rahmen zu 15 Byte. `reply` baut Rahmen der Gegenseite (nur für die Simulation). */
export function frames(payload: Uint8Array, encrypted = false, reply = false): Uint8Array[] {
  const total = Math.max(1, Math.ceil(payload.length / 15));
  if (total > 16) throw new Error('Nachricht zu lang');
  return Array.from({ length: total }, (_, i) => {
    const part = payload.subarray(i * 15, i * 15 + 15), f = new Uint8Array(part.length + 5);
    f[0] = reply ? (encrypted ? 0xcd : 0xbd) : encrypted ? 0xdc : 0xdb;
    f[1] = part.length + 3;
    f[2] = ((total - 1) << 4) | i;
    f.set(part, 3);
    const c = reply ? crcModbus(f.subarray(0, -2)) : crcXmodem(f);
    f[f.length - 2] = c & 0xff; f[f.length - 1] = c >> 8;
    return f;
  });
}

/** Setzt mehrteilige Nachrichten eines Merkmals wieder zusammen. */
export class Collector {
  private want = 0; private enc = false; private parts = new Map<number, Uint8Array>();
  constructor(private readonly reply = true) {}
  feed(f: Uint8Array): { data: Uint8Array; encrypted: boolean } | null {
    if (f.length < 5) return null;
    const [plain, secret] = this.reply ? [0xbd, 0xcd] : [0xdb, 0xdc];
    if (f[0] !== plain && f[0] !== secret) return null;
    const crc = f[f.length - 2]! | (f[f.length - 1]! << 8);
    const zeroed = f.slice(); zeroed[f.length - 2] = 0; zeroed[f.length - 1] = 0;
    if ((this.reply ? crcModbus(f.subarray(0, -2)) : crcXmodem(zeroed)) !== crc) return null;
    const len = f[1]! - 3, total = (f[2]! >> 4) + 1, i = f[2]! & 15, enc = f[0] === secret;
    if (len < 0 || f.length < len + 5 || i >= total) return null;
    const part = f.slice(3, 3 + len);
    if (total === 1) { this.reset(); return { data: part, encrypted: enc }; }
    if (i === 0) { this.reset(); this.want = total; this.enc = enc; }
    else if (this.want !== total || this.enc !== enc) { this.reset(); return null; }
    this.parts.set(i, part);
    if (this.parts.size < total) return null;
    const data = concat(...Array.from({ length: total }, (_, k) => this.parts.get(k)!));
    this.reset();
    return { data, encrypted: enc };
  }
  reset() { this.want = 0; this.enc = false; this.parts.clear(); }
}

// --- Anmeldung und Verschlüsselung --------------------------------------
function token(a: Uint8Array, b: Uint8Array, cak: Uint8Array, suffix: string): Uint8Array {
  const r = concat(a, b);
  return hmac(sha256, hmac(sha256, concat(cak, ascii(suffix)), r), r);
}
export const authToken = (a: Uint8Array, b: Uint8Array, cak: Uint8Array) => concat(b, token(a, b, cak, '1123'));
export const scaleToken = (a: Uint8Array, b: Uint8Array, cak: Uint8Array) => token(a, b, cak, '9856');
export const verify = (r: Uint8Array, a: Uint8Array, b: Uint8Array, cak: Uint8Array) => r.length >= 32 && eq(r.subarray(0, 32), scaleToken(a, b, cak));

export function rootKey(c1: Uint8Array, c2: Uint8Array, mac: string): Uint8Array {
  const m = mac.replace(/[:-]/g, '').toUpperCase();
  if (!/^[0-9A-F]{12}$/.test(m)) throw new Error('Die Bluetooth-Adresse der Waage fehlt.');
  const c3 = ascii(m + '0000');
  const k = sha256(Uint8Array.from(c1, (x, i) => ((x << 4) ^ c2[i]!) & 255)).slice(0, 16);
  return sha256(Uint8Array.from(k, (x, i) => (x >> 6) ^ c3[i]!)).slice(0, 16);
}
export const encrypt = (p: Uint8Array, key: Uint8Array, iv: Uint8Array) => concat(iv, ctr(key, iv).encrypt(p));
export const decrypt = (c: Uint8Array, key: Uint8Array) => { if (c.length < 16) throw new Error('zu kurz'); return ctr(key, c.subarray(0, 16)).decrypt(c.subarray(16)); };

// --- Inhalte -------------------------------------------------------------
export interface ScaleUser { male: boolean; age: number; height: number; kg: number }

export function userInfo(u: ScaleUser, huid: string): Uint8Array {
  const p = new Uint8Array(69), put = (s: string, at: number, n: number) => p.set(ascii(s).subarray(0, n), at);
  const cl = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(n) || 0));
  put(huid, 0, 30); put('u:00000001', 30, 32);
  p[62] = u.male ? 1 : 0;              // Scale 3: Mann = 1
  p[63] = cl(u.age, 255);
  const h = cl(u.height, 65535), w = cl(u.kg * 100, 65535);
  p[64] = h & 255; p[65] = h >> 8; p[66] = w & 255; p[67] = w >> 8;
  return p;
}
export function timeBytes(d: Date): Uint8Array {
  const y = d.getFullYear();
  return Uint8Array.of(y & 255, y >> 8, d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getDay() || 7);
}
/** HUID aus der Verwalter-Auskunft, leer wenn die Waage keine hat. */
export function managerId(p: Uint8Array): string {
  if (p.length <= 30) return '';
  const raw = p.subarray(0, 30), z = raw.indexOf(0), t = raw.subarray(0, z < 0 ? 30 : z);
  return t.every((b) => b >= 0x20 && b < 0x7f) ? new TextDecoder().decode(t).trim() : '';
}

export interface Reading { kg: number; fat?: number; ohm?: number; hr?: number; at?: Date; last?: boolean }
export function reading(p: Uint8Array, stored = false): Reading | null {
  if (!(stored ? [27, 28, 39, 40] : [26, 38]).includes(p.length)) return null;
  const u = (o: number) => p[o]! | (p[o + 1]! << 8);
  const r: Reading = { kg: u(0) / 100 };
  const fat = u(2) / 10, ohm = u(12), hr = u(24), y = u(4);
  if (fat > 0 && fat < 75) r.fat = fat;
  if (ohm > 0) r.ohm = ohm / 10;
  if (hr >= 30 && hr <= 240) r.hr = hr;
  const at = new Date(y, p[6]! - 1, p[7]!, p[8]!, p[9]!, p[10]!);
  if (y >= 2000 && at.getMonth() === p[6]! - 1 && at.getDate() === p[7]) r.at = at;
  if (stored) { if (!r.at) return null; const base = p.length >= 38 ? 38 : 26; r.last = p.length > base + 1 ? p[base + 1] === 0 : undefined; }
  return r.kg > 0 ? r : null;
}

/** Genormte Gewichtsmeldung (0x2A9D), falls die Waage statt der eigenen nur diese schickt. */
export function standardWeight(p: Uint8Array): Reading | null {
  if (p.length < 3) return null;
  const raw = p[1]! | (p[2]! << 8), kg = p[0]! & 1 ? raw * 0.01 * 0.45359237 : raw * 0.005;
  return kg > 5 && kg < 400 ? { kg: Math.round(kg * 100) / 100 } : null;
}

/** Erkennt die Scale 3 am Funknamen. Die Pro-Modelle sprechen denselben Dialekt anders. */
export function isScale3(name: string | undefined): boolean {
  const n = (name ?? '').toUpperCase();
  return !n.includes('PRO') && ['HEM-B19', 'HERM-B19', 'HUAWEI SCALE 3', 'M00D', 'M0CJ', 'DOBBY-B19'].some((m) => n.includes(m));
}
