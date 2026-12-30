import { Share } from '@capacitor/share';
import { native } from './env';
import { tempFile } from './storage';

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  }
}
const cancelled = (e: unknown) => /cancel/i.test(String((e as Error)?.message ?? e));

export async function shareText(text: string, title: string): Promise<'geteilt' | 'kopiert' | 'abgebrochen'> {
  if (native || 'share' in navigator) {
    try { if (native) await Share.share({ text, dialogTitle: title }); else await navigator.share({ text }); return 'geteilt'; }
    catch (e) { if (cancelled(e) || (e as Error)?.name === 'AbortError') return 'abgebrochen'; }
  }
  await copyText(text); return 'kopiert';
}

/** Teilt ein Foto samt Text, z. B. an die Claude-App. */
export async function sharePhoto(dataUrl: string, text: string): Promise<'geteilt' | 'kopiert' | 'abgebrochen'> {
  if (!native) { await copyText(text); return 'kopiert'; }
  const uri = await tempFile('essen.jpg', dataUrl.split(',')[1]!, false);
  try { await Share.share({ files: [uri], text, dialogTitle: 'Foto teilen' }); return 'geteilt'; } catch (e) { if (cancelled(e)) return 'abgebrochen'; throw e; }
}

declare const __DEMO__: boolean;
export async function saveFile(name: string, text: string): Promise<void> {
  if (__DEMO__) throw new Error('Das ist die Vorschau, hier gibt es nichts zu sichern.');
  if (native) { const uri = await tempFile(name, text, true); try { await Share.share({ files: [uri], dialogTitle: 'Sicherung ablegen' }); } catch (e) { if (!cancelled(e)) throw e; } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
