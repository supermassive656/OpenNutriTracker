// Abgleich mit einem privaten GitHub-Repo. Die App legt ihren Stand ab und
// holt Nachrichten und Planänderungen. Zugang hat nur, wer den Schlüssel hat:
// dieses Handy und Claude über die eigene GitHub-Verbindung.
import type { State } from './state';
import { shareable } from './bridge';
import { clock, dayKey } from './time';

/** `branch` gibt es nur für den Probelauf in der eigenen Werkstatt, sonst gilt der Hauptzweig. */
export interface SyncCfg { repo: string; token: string; branch?: string }
const PROBE = 'proben-abgleich';
export interface Letter { id: string; at: string; text: string; patch?: unknown }

const API = 'https://api.github.com';
export const FILE = 'app/stand.json';
export const INBOX = 'claude/post.json';

export class SyncError extends Error { constructor(msg: string, readonly status: number) { super(msg); } }

const enc = (s: string) => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(o); };
const dec = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

async function call(cfg: SyncCfg, path: string, init: RequestInit = {}, f: typeof fetch = fetch): Promise<Response> {
  const r = await f(`${API}/repos/${cfg.repo}${path}`, {
    ...init, cache: 'no-store',
    headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(init.headers ?? {}) },
  });
  if (r.ok || r.status === 404) return r;
  if (r.status === 401) throw new SyncError('GitHub kennt den Schlüssel nicht mehr. Leg bitte einen neuen an.', 401);
  if (r.status === 403) throw new SyncError('Der Schlüssel darf hier nicht schreiben. Er braucht bei „Contents“ das Recht „Read and write“.', 403);
  throw new SyncError(`GitHub antwortet mit Fehler ${r.status}.`, r.status);
}

const ref = (cfg: SyncCfg) => (cfg.branch ? `?ref=${encodeURIComponent(cfg.branch)}` : '');

/** Prüft Zugang und dass das Repo wirklich privat ist. Gesundheitsdaten gehen nie in ein öffentliches. */
export async function check(cfg: SyncCfg, f: typeof fetch = fetch): Promise<void> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) throw new SyncError('Das Repo fehlt noch, Form: name/repo.', 0);
  const r = await call(cfg, '', {}, f);
  if (r.status === 404) throw new SyncError('Dieses Repo finde ich nicht. Stimmt der Name, und gilt der Schlüssel dafür?', 404);
  const j = await r.json() as { private?: boolean };
  if (!j.private && cfg.branch !== PROBE) throw new SyncError('Das Repo ist öffentlich. Hier kommen nur private infrage.', 0);
}

async function read(cfg: SyncCfg, path: string, f: typeof fetch): Promise<{ text: string; sha: string } | null> {
  const r = await call(cfg, `/contents/${path}${ref(cfg)}`, {}, f);
  if (r.status === 404) return null;
  const j = await r.json() as { content?: string; sha: string; encoding?: string; size?: number };
  if (j.encoding === 'base64' && j.content) return { text: dec(j.content), sha: j.sha };
  // Über 1 MB liefert die Schnittstelle keinen Inhalt mit, der Blob-Weg schon.
  const b = await call(cfg, `/git/blobs/${j.sha}`, {}, f);
  return { text: dec((await b.json() as { content: string }).content), sha: j.sha };
}

/** Dateien eines Ordners mit ihrer Prüfsumme. Leer, wenn es ihn nicht gibt. */
export async function ordner(cfg: SyncCfg, dir: string, f: typeof fetch = fetch): Promise<{ name: string; sha: string }[]> {
  const r = await call(cfg, `/contents/${dir}${ref(cfg)}`, {}, f);
  if (r.status === 404) return [];
  const j = await r.json() as { name: string; sha: string; type: string }[];
  return Array.isArray(j) ? j.filter((x) => x.type === 'file').map(({ name, sha: s }) => ({ name, sha: s })) : [];
}
/** Inhalt als Base64, auch über 1 MB. */
export async function blob(cfg: SyncCfg, s: string, f: typeof fetch = fetch): Promise<string> {
  const r = await call(cfg, `/git/blobs/${s}`, {}, f);
  if (r.status === 404) throw new SyncError('Diese Datei gibt es nicht mehr.', 404);
  return (await r.json() as { content: string }).content.replace(/\s/g, '');
}

let sha: string | null = null;

/** `app` und `post` sagen Claude, welche Version läuft und welche Nachrichten gelesen oder übernommen sind. */
export async function push(cfg: SyncCfg, s: State, now = new Date(), f: typeof fetch = fetch, app = ''): Promise<void> {
  const post = { gelesen: s.sync.seen.filter((x) => !x.startsWith('neu-')), uebernommen: s.sync.took ?? [] };
  // Oben lesbar, der Stand am Stück: Mit Jahren voller Nächte wären die Einrückungen fast so groß wie die Daten, und das bei jedem Hochladen.
  const body = `{\n "at": ${JSON.stringify(now.toISOString())},\n "app": ${JSON.stringify(app)},\n "post": ${JSON.stringify(post)},\n "state": ${JSON.stringify(shareable(s))}\n}`;
  for (let i = 0; i < 2; i++) {
    if (sha == null) {
      const r = await call(cfg, `/contents/${FILE}${ref(cfg)}`, {}, f);
      sha = r.status === 404 ? '' : (await r.json() as { sha: string }).sha;
    }
    try {
      const r = await call(cfg, `/contents/${FILE}`, {
        method: 'PUT',
        body: JSON.stringify({ message: `Stand ${dayKey(now)} ${clock(now)}`, content: enc(body), ...(sha ? { sha } : {}), ...(cfg.branch ? { branch: cfg.branch } : {}) }),
      }, f);
      if (r.status === 404) throw new SyncError('Dieses Repo finde ich nicht mehr.', 404);
      sha = (await r.json() as { content: { sha: string } }).content.sha;
      return;
    } catch (e) {
      // Jemand anderes hat die Datei verändert: neu lesen und einmal wiederholen.
      if (e instanceof SyncError && (e.status === 409 || e.status === 422) && i === 0) { sha = null; continue; }
      throw e;
    }
  }
}

export async function letters(cfg: SyncCfg, f: typeof fetch = fetch): Promise<Letter[]> {
  const r = await read(cfg, INBOX, f);
  if (!r) return [];
  try {
    const j = JSON.parse(r.text) as { post?: unknown };
    return (Array.isArray(j.post) ? j.post : []).filter((x): x is Letter => !!x && typeof x === 'object' && typeof (x as Letter).id === 'string' && typeof (x as Letter).text === 'string');
  } catch { return []; }
}

export async function restore(cfg: SyncCfg, f: typeof fetch = fetch): Promise<unknown> {
  const r = await read(cfg, FILE, f);
  if (!r) throw new SyncError('Im Repo liegt noch keine Sicherung.', 404);
  return (JSON.parse(r.text) as { state: unknown }).state;
}
export const resetSyncCache = () => { sha = null; };
