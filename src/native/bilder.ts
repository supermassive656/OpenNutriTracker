// Die Bilder vom Haus. Sie liegen nie im öffentlichen Projekt, nur im privaten Repo und auf dem Handy.
// Neue Bilder brauchen kein Update der App: Sie holt sich, was sich geändert hat.
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import type { Paket } from '../ui/bild';
import type { SyncCfg } from '../core/sync';
import { blob, ordner } from '../core/sync';
import { native } from './env';

export interface Album { paket: Paket; bild: (datei: string) => Promise<ImageBitmap> }
interface Liste { dateien: Record<string, string> } // Name -> Prüfsumme
const DIR = 'haus', LISTE = `${DIR}/liste.json`, ort = (name: string, sha: string) => `${DIR}/${sha.slice(0, 12)}-${name}`;
/** In der Vorschau im Browser liegen die Bilder neben der Seite. */
const web = () => (native ? null : document.querySelector('meta[name=bilder]')?.getAttribute('content') ?? null);

const lies = async (path: string, text: boolean) => String((await Filesystem.readFile({ path, directory: Directory.Data, ...(text ? { encoding: Encoding.UTF8 } : {}) })).data);
async function liste(): Promise<Liste | null> { try { return JSON.parse(await lies(LISTE, true)) as Liste; } catch { return null; } }
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const bitmap = (b: Blob) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });

export async function ladeAlbum(): Promise<Album | null> {
  const w = web();
  try {
    if (w) return { paket: await (await fetch(`${w}paket.json`)).json() as Paket, bild: async (d) => bitmap(await (await fetch(w + d)).blob()) };
    if (!native) return null;
    const l = await liste(), p = l?.dateien['paket.json']; if (!l || !p) return null;
    const paket = JSON.parse(new TextDecoder().decode(bytes(await lies(ort('paket.json', p), false)))) as Paket;
    return paket.v === 3 ? { paket, bild: async (d) => {
      const s = l.dateien[d]; if (!s) throw new Error(`${d} fehlt`); const path = ort(d, s);
      // Eine kaputte Datei wird weggeworfen, der nächste Abgleich holt sie neu
      try { return await bitmap(new Blob([bytes(await lies(path, false))])); } catch (e) { for (const x of [path, LISTE]) await Filesystem.deleteFile({ path: x, directory: Directory.Data }).catch(() => undefined); throw e; }
    } } : null;
  } catch { return null; }
}

/** Holt neue oder geänderte Bilder. Die Liste wird erst am Ende umgestellt, ein Abbruch schadet also nicht. */
export async function holeAlbum(cfg: SyncCfg, f: typeof fetch): Promise<boolean> {
  const da = await ordner(cfg, DIR, f); if (!da.some((x) => x.name === 'paket.json')) return false;
  const alt = (await liste())?.dateien ?? {}, neu = Object.fromEntries(da.map((x) => [x.name, x.sha])), los = da.filter((x) => alt[x.name] !== x.sha);
  if (!los.length && Object.keys(alt).length === da.length) return false;
  // Vier gleichzeitig. Was von einem abgebrochenen Versuch schon da ist, wird nicht noch einmal geholt.
  await Filesystem.mkdir({ path: DIR, directory: Directory.Data, recursive: true }).catch(() => undefined);
  const hole = async (x: { name: string; sha: string }) => { const path = ort(x.name, x.sha), schon = await Filesystem.stat({ path, directory: Directory.Data }).then((s) => s.size > 0, () => false); if (!schon) await Filesystem.writeFile({ path, directory: Directory.Data, data: await blob(cfg, x.sha, f), recursive: true }); };
  for (let i = 0; i < los.length; i += 4) await Promise.all(los.slice(i, i + 4).map(hole));
  await Filesystem.writeFile({ path: LISTE, directory: Directory.Data, encoding: Encoding.UTF8, data: JSON.stringify({ dateien: neu } satisfies Liste), recursive: true });
  for (const [n, s] of Object.entries(alt)) if (neu[n] !== s) await Filesystem.deleteFile({ path: ort(n, s), directory: Directory.Data }).catch(() => undefined);
  return true;
}
