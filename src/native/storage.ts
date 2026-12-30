// Speichert den ganzen Stand als Datei auf dem Handy. Es gibt zwei Plätze, die
// abwechselnd beschrieben werden: Bricht das Schreiben ab, gilt der andere.
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { native } from './env';

const SLOTS = ['stand-a.json', 'stand-b.json'] as const;
interface Box { n: number; at: string; state: unknown }

let n = 0;
let chain: Promise<void> = Promise.resolve();

async function readSlot(name: string): Promise<Box | null> {
  try {
    const raw = native
      ? String((await Filesystem.readFile({ path: name, directory: Directory.Data, encoding: Encoding.UTF8 })).data)
      : localStorage.getItem(name);
    const b = raw ? (JSON.parse(raw) as Box) : null;
    return b && typeof b.n === 'number' && b.state ? b : null;
  } catch { return null; }
}

export async function load(): Promise<unknown> {
  const boxes = (await Promise.all(SLOTS.map(readSlot))).filter((b): b is Box => !!b).sort((a, b) => b.n - a.n);
  n = boxes[0]?.n ?? 0;
  return boxes[0]?.state ?? null;
}

/** Schreibt nacheinander, nie gleichzeitig. */
export function save(state: unknown): Promise<void> {
  const text = JSON.stringify({ n: ++n, at: new Date().toISOString(), state } satisfies Box);
  const slot = SLOTS[n % 2]!;
  const job = async () => {
    if (native) await Filesystem.writeFile({ path: slot, directory: Directory.Data, encoding: Encoding.UTF8, data: text });
    else localStorage.setItem(slot, text);
  };
  const p = chain.then(job);
  chain = p.catch(() => undefined);
  return p;
}

// --- Fotos -------------------------------------------------------------
const mem = new Map<string, string>();

/** Verkleinert ein Foto und legt es ab. Gibt den Namen zurück. */
export async function savePhoto(file: Blob, id: string): Promise<string> {
  const data = await shrink(file, 1100, 0.72);
  const name = `${id}.jpg`;
  if (native) await Filesystem.writeFile({ path: `fotos/${name}`, directory: Directory.Data, data: data.split(',')[1]!, recursive: true });
  mem.set(name, data);
  return name;
}

export async function photoSrc(name: string): Promise<string | null> {
  const have = mem.get(name);
  if (have) return have;
  if (!native) return null;
  try {
    const r = await Filesystem.readFile({ path: `fotos/${name}`, directory: Directory.Data });
    const src = `data:image/jpeg;base64,${r.data as string}`;
    if (mem.size > 30) mem.delete(mem.keys().next().value!);
    mem.set(name, src);
    return src;
  } catch { return null; }
}

export async function dropPhoto(name: string): Promise<void> {
  mem.delete(name);
  if (native) await Filesystem.deleteFile({ path: `fotos/${name}`, directory: Directory.Data }).catch(() => undefined);
}

/** Datei für "Teilen": gibt eine Adresse zurück, die andere Apps lesen dürfen. */
export async function tempFile(name: string, data: string, text: boolean): Promise<string> {
  const r = await Filesystem.writeFile({ path: name, directory: Directory.Cache, data, ...(text ? { encoding: Encoding.UTF8 } : {}) });
  return r.uri;
}

export async function shrink(file: Blob, max: number, q: number): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const f = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * f); c.height = Math.round(bmp.height * f);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/jpeg', q);
}
