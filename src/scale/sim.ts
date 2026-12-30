// Eine Waage aus Software, für Tests und die Vorschau im Browser.
// Sie prüft die Anmeldung wie die echte und spricht dieselben Rahmen.
import * as P from './protocol';
import type { Keys, Link } from './session';

export interface SimOpts { mac: string; keys: Keys; kg: number; fat?: number; ohm?: number; steps?: number; every?: number; dropAfter?: 'anmelden' | 'messen'; statusOnly?: boolean; extraByte?: boolean; values?: number[]; mute?: boolean; raw?: boolean }

export class SimScale implements Link {
  private cb = new Map<string, (d: Uint8Array) => void>();
  private col = new Map<string, P.Collector>();
  private a = crypto.getRandomValues(new Uint8Array(16));
  private work: Uint8Array | null = null; private n = 0; private done = false;
  user: Uint8Array | null = null; onDrop: (() => void) | null = null;
  constructor(private o: SimOpts) {}
  has() { return true; }
  async listen(_s: string, c: string, cb: (d: Uint8Array) => void) { this.cb.set(c, cb); }

  private dead = false;
  /** Verbindung weg: Ab hier kommt nichts mehr an und nichts mehr zurück. */
  private die() { setTimeout(() => { this.dead = true; this.onDrop?.(); }, 3); }

  async write(_s: string, c: string, d: Uint8Array) {
    if (this.dead) throw new Error('getrennt');
    let col = this.col.get(c); if (!col) this.col.set(c, (col = new P.Collector(false)));
    const m = col.feed(d); if (!m) return;
    const { keys, mac } = this.o, cak = P.fromHex(keys.cak), pad = this.o.extraByte ? Uint8Array.of(0) : new Uint8Array();
    switch (c) {
      case P.CHR.requestAuth: return this.say(c, P.concat(this.a, pad));
      case P.CHR.authToken: {
        const b = m.data.slice(0, 16), good = P.toHex(m.data) === P.toHex(P.authToken(this.a, b, cak));
        if (good) this.say(c, P.concat(P.scaleToken(this.a, b, cak), pad)); // bei falschem CAK schweigt sie
        return;
      }
      case P.CHR.workKey: {
        const k = P.decrypt(m.data, P.rootKey(P.fromHex(keys.c1), P.fromHex(keys.c2), mac));
        // Falsche C1/C2 ergeben Zufall. Die echte Waage erkennt das an einer inneren Prüfung.
        this.work = k; this.say(c, Uint8Array.of(0));
        if (this.o.dropAfter === 'anmelden') this.die();
        return;
      }
      case P.CHR.manager: return this.say(c, new Uint8Array(70));
      case P.CHR.userInfo: this.user = P.decrypt(m.data, this.work!); return this.say(c, Uint8Array.of(1));
      case P.CHR.realtime: if (!this.o.statusOnly || this.done) this.tick(); return;
      case P.CHR.poll: if (this.o.mute) return; if (this.done || (this.o.statusOnly && ++this.n > 2)) { this.done = true; this.say(c, Uint8Array.of(0)); } else this.say(c, Uint8Array.of(1)); return;
    }
  }
  private tick() {
    // Vorgegebene Zahlenfolge statt Zufall, danach je nach Auftrag Abbruch oder Stille
    if (this.o.values) {
      const v = this.o.values[this.n++];
      if (v == null) { if (this.o.dropAfter === 'messen') this.die(); return; }
      if (this.o.raw) { const g = Math.round(v / 0.005); this.cb.get(P.CHR.weight)?.(Uint8Array.of(0, g & 255, g >> 8)); }
      else this.say(P.CHR.realtime, P.encrypt(this.packet(v, false), this.work!, crypto.getRandomValues(new Uint8Array(16))), true);
      setTimeout(() => this.tick(), this.o.every ?? 5); return;
    }
    const total = this.o.steps ?? 4, last = this.n >= total || !!this.o.statusOnly;
    const wob = last ? 0 : (Math.random() - 0.5) * 3 * (1 - this.n / total);
    this.n++;
    this.say(P.CHR.realtime, P.encrypt(this.packet(this.o.kg + wob, last), this.work!, crypto.getRandomValues(new Uint8Array(16))), true);
    if (this.o.dropAfter === 'messen' && this.n > 2) { this.die(); return; }
    if (!last) setTimeout(() => this.tick(), this.o.every ?? 5); else this.done = true;
  }
  private packet(kg: number, full: boolean): Uint8Array {
    const p = new Uint8Array(26), put = (o: number, v: number) => { p[o] = v & 255; p[o + 1] = v >> 8; }, d = new Date();
    put(0, Math.round(kg * 100)); p.set(P.timeBytes(d).subarray(0, 7), 4);
    if (full) { put(2, Math.round((this.o.fat ?? 0) * 10)); put(12, Math.round((this.o.ohm ?? 0) * 10)); put(24, 61); }
    return p;
  }
  private say(c: string, d: Uint8Array, enc = false) { const cb = this.cb.get(c); if (cb) setTimeout(() => { if (!this.dead) for (const f of P.frames(d, enc, true)) cb(f); }, 1); }
}
