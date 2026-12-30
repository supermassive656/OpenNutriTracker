// Neue Versionen kommen direkt aus dem GitHub-Release des Projekts.
// Oberfläche: wird im Hintergrund geladen und beim nächsten Verlassen der App aktiv.
// Android-Teil: braucht eine neue APK, darauf weist die App nur hin.
import { App } from '@capacitor/app';
import { CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { native } from './env';

declare const __VERSION__: string;
declare const __REPO__: string;
export const VERSION = __VERSION__;
export const REPO_URL = __REPO__ ? `https://github.com/${__REPO__}` : '';

interface Latest { version: string; native: number; web: string; sha256: string; apk: string; notes?: string }
export type UpdateState = { kind: 'aktuell' } | { kind: 'bereit'; version: string; notes: string } | { kind: 'apk'; version: string; url: string; notes: string } | { kind: 'fehler'; text: string };

export const appReady = () => { if (native) void CapacitorUpdater.notifyAppReady().catch(() => undefined); };

export function newer(a: string, b: string): boolean {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  if (y.some(Number.isNaN)) return false; // Entwicklungsstand nie überschreiben
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d > 0; }
  return false;
}

let done = '';
export async function checkUpdate(): Promise<UpdateState> {
  if (!native || !REPO_URL) return { kind: 'aktuell' };
  try {
    const r = await CapacitorHttp.get({ url: `${REPO_URL}/releases/download/app/latest.json?t=${Date.now()}`, connectTimeout: 10_000, readTimeout: 15_000 });
    if (r.status !== 200) return { kind: 'fehler', text: `GitHub antwortet mit ${r.status}.` };
    const l = (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as Latest;
    const shell = Math.floor(Number((await App.getInfo()).build) / 100_000) || 1;
    if (l.native > shell) return { kind: 'apk', version: l.version, url: l.apk, notes: l.notes ?? '' };
    if (!newer(l.version, VERSION)) return { kind: 'aktuell' };
    if (done !== l.version) {
      const have = (await CapacitorUpdater.list()).bundles.find((b) => b.version === l.version && (b.status === 'success' || b.status === 'pending'));
      const b = have ?? (await CapacitorUpdater.download({ url: `${l.web}?v=${l.version}`, version: l.version, checksum: l.sha256 }));
      await CapacitorUpdater.next({ id: b.id });
      done = l.version;
    }
    return { kind: 'bereit', version: l.version, notes: l.notes ?? '' };
  } catch (e) { return { kind: 'fehler', text: e instanceof Error ? e.message : 'Keine Verbindung.' }; }
}
/** Sofort neu starten statt auf das nächste Verlassen zu warten. */
export async function applyUpdate(): Promise<void> {
  if (native) await CapacitorUpdater.reload();
}
