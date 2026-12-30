import type { PluginListenerHandle } from '@capacitor/core';
import { Capacitor, registerPlugin } from '@capacitor/core';

export const native = Capacitor.isNativePlatform();

export interface WidgetData { fastet: boolean; start: number; ziel: number; zeile: string; gewicht: string }
interface GeraetPlugin {
  wecker(o: { hour: number; minute: number; label: string; quiet?: boolean }): Promise<void>;
  widget(o: WidgetData): Promise<void>;
  wach(o: { an: boolean }): Promise<void>;
  anheften(): Promise<void>;
  addListener(e: 'geteilt', f: (d: { text: string; datei: boolean }) => void): Promise<PluginListenerHandle>;
}
/** Eigenes kleines Android-Plugin, siehe GeraetPlugin.java */
export const Geraet = registerPlugin<GeraetPlugin>('Geraet');

/** Hält den Bildschirm an, solange eine Messung oder ein Training läuft. Geht er aus, stoppt Android die Suche. */
export const keepOn = (an: boolean) => { if (native) void Geraet.wach({ an }).catch(() => undefined); };

export async function setAlarm(time: string, label: string): Promise<void> {
  const [hour, minute] = time.split(':').map(Number);
  if (!native) return;
  await Geraet.wecker({ hour: hour!, minute: minute!, label });
}

export const msg = (e: unknown): string => {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  return m || 'Unbekannter Fehler';
};
