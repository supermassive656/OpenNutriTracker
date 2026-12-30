import { LocalNotifications } from '@capacitor/local-notifications';
import type { State } from '../core/state';
import type { Go } from '../core/remind';
import { remindersFor } from '../core/remind';
import { native } from './env';

const CH = 'plan';
let made = false, last = '';

export async function notifyAllowed(ask = false): Promise<boolean> {
  if (!native) return false;
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== 'granted' && ask) p = await LocalNotifications.requestPermissions();
  return p.display === 'granted';
}

/** Plant alle Erinnerungen neu. Tut nichts, wenn sich nichts geändert hat. */
export async function reschedule(s: State, now = new Date()): Promise<void> {
  if (!native || !s.ready || !(await notifyAllowed())) return;
  const want = remindersFor(s, now);
  const key = JSON.stringify(want);
  if (key === last) return;
  if (!made) { await LocalNotifications.createChannel({ id: CH, name: 'Erinnerungen', importance: 4, vibration: true }); made = true; }
  const old = (await LocalNotifications.getPending()).notifications.map((n) => ({ id: n.id }));
  if (old.length) await LocalNotifications.cancel({ notifications: old });
  if (want.length) await LocalNotifications.schedule({
    notifications: want.map((r) => ({ id: r.id, title: r.title, body: r.body, channelId: CH, ...(r.go ? { extra: { go: r.go } } : {}), schedule: { at: r.at, allowWhileIdle: true } })),
  });
  last = key;
}

/** Meldet, was eine angetippte Mitteilung öffnen soll. Kommt auch an, wenn die App dafür erst startet. */
export function onTapped(f: (go: Go) => void) {
  void LocalNotifications.addListener('localNotificationActionPerformed', (a) => { const go = (a.notification.extra as { go?: Go } | null | undefined)?.go; if (go) f(go); });
}
