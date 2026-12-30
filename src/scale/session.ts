// Eine Wiegung: anmelden, Profil senden, warten bis die Zahl steht.
// Ablauf wie in openScale (HuaweiHagridWspHandler.kt), der mit dem HEM-B19 läuft.
import * as P from './protocol';

export interface Link {
  has(service: string, chr: string): boolean;
  listen(service: string, chr: string, cb: (d: Uint8Array) => void): Promise<void>;
  write(service: string, chr: string, d: Uint8Array): Promise<void>;
}
export interface Keys { cak: string; c1: string; c2: string }
export type Phase = 'anmelden' | 'profil' | 'messen' | 'fertig';

export class ScaleError extends Error {
  constructor(msg: string, readonly code: 'schluessel' | 'verbindung' | 'zeit' | 'geraet') { super(msg); }
}

export interface Opts {
  mac: string; keys: Keys; user: P.ScaleUser;
  onPhase?: (p: Phase) => void;
  onLive?: (r: P.Reading) => void;
  now?: () => Date;
  random?: (n: number) => Uint8Array;
  timing?: Partial<typeof TIMING>;
  signal?: AbortSignal;
}
export const TIMING = { auth: 8000, manager: 2500, user: 3000, poll: 3000, polls: 30, grace: 6000 };

const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));

type Msg = { kind: P.Kind | 'aus'; data: Uint8Array };

class Inbox {
  private q: Msg[] = []; private waiting: (() => void) | null = null;
  put(m: Msg) { this.q.push(m); this.waiting?.(); }
  /** Nächste Nachricht, die passt. Andere bleiben für später liegen. */
  async take(ms: number, want?: P.Kind): Promise<Msg | null> {
    const end = Date.now() + ms;
    for (;;) {
      const gone = this.q.findIndex((m) => m.kind === 'aus');
      const i = want ? this.q.findIndex((m) => m.kind === want) : 0;
      if (i >= 0 && this.q[i] && this.q[i]!.kind !== 'aus') return this.q.splice(i, 1)[0]!;
      if (gone >= 0) throw new ScaleError('Die Waage hat die Verbindung beendet.', 'verbindung');
      const left = end - Date.now();
      if (left <= 0) return null;
      await new Promise<void>((res) => { const t = setTimeout(done, left); const self = this; function done() { clearTimeout(t); self.waiting = null; res(); } this.waiting = done; });
    }
  }
}

export class Weighing {
  private inbox = new Inbox();
  private work: Uint8Array | null = null;
  private col = new Map<string, P.Collector>();
  constructor(private link: Link, private o: Opts) {}

  dropped() { this.inbox.put({ kind: 'aus', data: new Uint8Array() }); }

  async run(): Promise<P.Reading> {
    const { link, o } = this, T = { ...TIMING, ...o.timing }, random = o.random ?? rnd;
    if (!link.has(P.SVC.user, P.CHR.requestAuth)) throw new ScaleError('Das ist keine Huawei Scale 3.', 'geraet');
    const stop = () => this.dropped();
    o.signal?.addEventListener('abort', stop);
    try {
      for (const [s, c, k] of P.NOTIFY) {
        if (!link.has(s, c)) continue;
        const must = k === 'requestAuth' || k === 'authToken' || k === 'workKey';
        for (let i = 0; ; i++) {
          try { await link.listen(s, c, (d) => this.incoming(c, k, d)); break; }
          catch (e) { if (i < 2 && must) { await sleep(300); continue; } if (must) throw new ScaleError('Die Waage antwortet nicht. Steig ab und noch einmal drauf.', 'verbindung'); break; }
        }
      }

      o.onPhase?.('anmelden');
      const cak = P.fromHex(o.keys.cak);
      await this.send(P.SVC.user, P.CHR.requestAuth, new Uint8Array());
      const ch = await this.inbox.take(T.auth, 'requestAuth');
      if (!ch || ch.data.length < 16) throw new ScaleError('Die Waage hat sich nicht gemeldet. Steig ab und noch einmal drauf.', 'zeit');
      const a = ch.data.slice(0, 16), b = random(16);
      await this.send(P.SVC.user, P.CHR.authToken, P.authToken(a, b, cak));
      const re = await this.inbox.take(T.auth, 'authToken');
      if (!re || !P.verify(re.data, a, b, cak)) throw new ScaleError('Die Waage lehnt den Schlüssel CAK ab.', 'schluessel');
      const root = P.rootKey(P.fromHex(o.keys.c1), P.fromHex(o.keys.c2), o.mac), work = random(16);
      this.work = work;
      await this.send(P.SVC.user, P.CHR.workKey, P.encrypt(work, root, random(16)), true);
      const ack = await this.inbox.take(T.auth, 'workKey');
      if (!ack || ack.data[0] !== 0) throw new ScaleError('Die Waage lehnt C1 oder C2 ab.', 'schluessel');

      o.onPhase?.('profil');
      if (link.has(P.SVC.time, P.CHR.time)) await this.send(P.SVC.time, P.CHR.time, P.timeBytes(o.now?.() ?? new Date()));
      let huid = '';
      if (link.has(P.SVC.user, P.CHR.manager)) {
        await this.send(P.SVC.user, P.CHR.manager, new Uint8Array());
        const m = await this.inbox.take(T.manager, 'manager');
        if (m) huid = P.managerId(m.data);
      }
      if (link.has(P.SVC.user, P.CHR.userInfo)) {
        const info = P.userInfo(o.user, huid || 'openscale:' + o.mac.replace(/[:-]/g, '').toUpperCase());
        await this.send(P.SVC.user, P.CHR.userInfo, P.encrypt(info, work, random(16)), true);
        await this.inbox.take(T.user, 'userInfo'); // Antwort 01 kommt auch bei Erfolg, zählt also nicht
      }

      o.onPhase?.('messen');
      const r = await this.measure(T);
      o.onPhase?.('fertig');
      return r;
    } finally { o.signal?.removeEventListener('abort', stop); }
  }

  private async measure(T: typeof TIMING): Promise<P.Reading> {
    const { link, o } = this, ask = () => this.send(P.SVC.body, P.CHR.realtime, new Uint8Array());
    await ask();
    const canPoll = link.has(P.SVC.time, P.CHR.poll);
    let best: P.Reading | null = null, asked = false, end = Date.now() + T.poll * T.polls + T.grace;
    let nextPoll = Date.now();
    while (Date.now() < end) {
      if (canPoll && Date.now() >= nextPoll) { await this.send(P.SVC.time, P.CHR.poll, new Uint8Array()); nextPoll = Date.now() + T.poll; }
      const m = await this.inbox.take(Math.max(1, Math.min(end, canPoll ? nextPoll : end) - Date.now()));
      if (!m) continue;
      if (m.kind === 'realtime') {
        const r = P.reading(m.data);
        if (!r) continue;
        best = r; o.onLive?.(r);
        if (r.ohm != null) return r;           // Gewicht und Widerstand: vollständig
      } else if (m.kind === 'status' && m.data[0] === 0) {
        if (best) return best;                 // fertig, aber ohne Widerstand (Socken)
        if (!asked) { asked = true; end = Math.min(end, Date.now() + T.grace); await ask(); }
      }
    }
    if (best) return best;
    throw new ScaleError('Keine Messung angekommen. Barfuß stehen bleiben, bis die Zahl ruhig ist.', 'zeit');
  }

  private incoming(c: string, kind: P.Kind, d: Uint8Array) {
    let col = this.col.get(c);
    if (!col) this.col.set(c, (col = new P.Collector()));
    const m = col.feed(d);
    if (!m) return;
    let data = m.data;
    if (m.encrypted) { if (!this.work) return; try { data = P.decrypt(data, this.work); } catch { return; } }
    this.inbox.put({ kind, data });
  }

  private async send(s: string, c: string, payload: Uint8Array, encrypted = false) {
    try { for (const f of P.frames(payload, encrypted)) await this.link.write(s, c, f); }
    catch { throw new ScaleError('Die Verbindung zur Waage ist abgerissen.', 'verbindung'); }
  }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
