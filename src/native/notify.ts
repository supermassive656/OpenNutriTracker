import { LocalNotifications } from '@capacitor/local-notifications';
import type { State } from '../core/state';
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
    notifications: want.map((r) => ({ id: r.id, title: r.title, body: r.body, channelId: CH, schedule: { at: r.at, allowWhileIdle: true } })),
  });
  last = key;
}
